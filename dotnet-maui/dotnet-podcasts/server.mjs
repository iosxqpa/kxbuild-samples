#!/usr/bin/env node
// dotnet-podcasts 的 App 用的服务端，最小的一版：代替仓库里那一套（SQL Server、Azurite、API、抓 RSS 的 worker）。
// 只做 App 调的三个接口，返回的字段和仓库里 Podcast.API 的一样：
//   GET /categories                           [{id, genre}]
//   GET /shows?limit=&term=&categoryId=       节目列表（不带单集），推荐的排前面，再按标题
//   GET /shows/<id>                           一个节目，带最近的单集
// 节目源、分类和它们的对应读克隆里的 src/Services/Podcasts/Podcast.Infrastructure/Data/Seed.cs；启动时抓这些 RSS，
// 存一份在 CACHE_DIR/dotnet-podcasts-server/shows.json，一天内再启动直接用它。
// 图片、音频默认从这台电脑转一手（/img 存盘，/audio 照转 Range），手机只要连得上这台电脑；--direct 不转，手机直接连播客网站。
//
//   node dotnet-maui/dotnet-podcasts/server.mjs [--src <克隆目录>] [--port 5003] [--refresh] [--direct]
//
// App 里服务端的地址写在 src/Mobile/Config.cs（APIUrl，默认 http://localhost:5003/），编之前设 PODCASTS_API，
// prepare.mjs 会换掉它，见这个项目的 README。只用 Node 自带的模块，Node 18 或更新的版本。
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv, REPO_ROOT } from '../../lib/common.mjs';

const EPISODES = 30;               // 每个节目留最近的几集
const MAX_AGE = 24 * 3600 * 1000;  // 缓存多久以后重新抓

// ---------- 参数 ----------

loadLocalEnv();
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const has = name => args.includes(name);
if (has('-h') || has('--help')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 15).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const workDir = path.resolve(process.env.WORK_DIR || path.join(REPO_ROOT, 'work'));
const srcDir = path.resolve(opt('--src') ?? latestClone(workDir, 'dotnet-podcasts'));
const port = Number(opt('--port') ?? 5003);
const proxyMedia = !has('--direct');
const cacheDir = path.join(path.resolve(process.env.CACHE_DIR || path.join(workDir, 'cache')), 'dotnet-podcasts-server');
fs.mkdirSync(path.join(cacheDir, 'img'), { recursive: true });

/** WORK_DIR 下这个仓库最新的一份克隆：<名字>、<名字>2、<名字>3 …里号最大的 */
function latestClone(dir, base) {
  const n = d => (d === base ? 1 : Number(d.slice(base.length)));
  const ds = fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => d === base || (d.startsWith(base) && /^[1-9]\d*$/.test(d.slice(base.length)))) : [];
  return path.join(dir, ds.sort((a, b) => n(b) - n(a))[0] ?? base);
}

// ---------- Seed.cs 里的节目源、分类 ----------

function readSeed() {
  const file = path.join(srcDir, 'src/Services/Podcasts/Podcast.Infrastructure/Data/Seed.cs');
  if (!fs.existsSync(file)) throw new Error(`没有 ${file}，用 --src 指定 dotnet-podcasts 的克隆`);
  const text = fs.readFileSync(file, 'utf8');
  const section = name => text.split(new RegExp(`\\b${name}\\s*=\\s*\\{`))[1]?.split('};')[0] ?? '';
  const feeds = [...section('Feeds').matchAll(/new\(new Guid\("([^"]+)"\),\s*"([^"]+)"\s*(?:,\s*(true|false))?\s*\)/g)]
    .map(m => ({ id: m[1], url: m[2], featured: m[3] === 'true' }));
  const categories = [...section('Categories').matchAll(/new\(new Guid\("([^"]+)"\),\s*"([^"]+)"\)/g)].map(m => ({ id: m[1], genre: m[2] }));
  const links = [...section('FeedCategories').matchAll(/new\(new Guid\("([^"]+)"\),\s*new Guid\("([^"]+)"\)\)/g)].map(m => ({ category: m[1], feed: m[2] }));
  return { feeds, categories, links };
}

// ---------- RSS ----------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? all);
const unwrap = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
/** 第一个 <name> 的内容（去掉 CDATA，解实体） */
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(unwrap(m[1])).trim() : '';
};
const attr = (xml, name, a) => decode(xml.match(new RegExp(`<${name}\\s[^>]*?\\b${a}="([^"]*)"`))?.[1] ?? '');
/** HTML 转成纯文字：段落、换行留成换行 */
const text = html => decode(html.replace(/<(br|\/p|\/li|\/h\d)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''))
  .replace(/[ \t\r]+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim();
/** itunes:duration（秒数、mm:ss、hh:mm:ss）写成 .NET TimeSpan 的 hh:mm:ss */
function duration(s) {
  if (!s) return null;
  const parts = s.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  const secs = parts.reduce((t, p) => t * 60 + p, 0);
  const p2 = n => String(Math.floor(n)).padStart(2, '0');
  return `${p2(secs / 3600)}:${p2((secs % 3600) / 60)}:${p2(secs % 60)}`;
}
const isoDate = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
/** 由字符串定下来的 GUID（同一集每次启动 id 都一样，App 的「稍后收听」靠它） */
const guidOf = s => {
  const h = crypto.createHash('sha1').update(s).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function parseFeed(xml, feed, genres) {
  const head = xml.split(/<item[\s>]/)[0];
  const episodes = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([it]) => ({
    id: guidOf(`${feed.id}:${tag(it, 'guid') || attr(it, 'enclosure', 'url')}`),
    title: tag(it, 'title'),
    published: isoDate(tag(it, 'pubDate')),
    url: attr(it, 'enclosure', 'url'),
    description: text(tag(it, 'description') || tag(it, 'itunes:summary') || tag(it, 'content:encoded')).slice(0, 4000),
    duration: duration(tag(it, 'itunes:duration')),
  })).filter(e => e.url && e.published).sort((a, b) => b.published.localeCompare(a.published)).slice(0, EPISODES);
  if (!episodes.length) return null;
  return {
    id: feed.id,
    title: tag(head, 'title'),
    author: tag(head, 'itunes:author') || tag(head, 'managingEditor') || tag(head, 'itunes:name'),
    description: text(tag(head, 'description') || tag(head, 'itunes:summary')),
    image: attr(head, 'itunes:image', 'href') || tag(tag(head, 'image'), 'url'),
    updated: episodes[0].published,
    link: tag(head, 'link'),
    email: tag(head, 'itunes:email'),
    language: tag(head, 'language'),
    isFeatured: feed.featured,
    categories: genres,
    episodes,
  };
}

async function fetchShows(seed) {
  const genresOf = id => seed.links.filter(l => l.feed === id).map(l => seed.categories.find(c => c.id === l.category)).filter(Boolean);
  const results = await Promise.all(seed.feeds.map(async feed => {
    try {
      const r = await fetch(feed.url, { headers: { 'user-agent': 'Mozilla/5.0 (podcasts sample server)' }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const show = parseFeed(await r.text(), feed, genresOf(feed.id));
      if (!show) throw new Error('没有能放的单集');
      console.log(`  ${show.title}：${show.episodes.length} 集`);
      return show;
    } catch (e) {
      console.log(`  跳过 ${feed.url}：${e.cause?.code ?? e.message}`);
      return null;
    }
  }));
  return results.filter(Boolean);
}

async function loadShows(seed) {
  const file = path.join(cacheDir, 'shows.json');
  if (!has('--refresh') && fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < MAX_AGE) {
    console.log(`用缓存：${file}（--refresh 重新抓）`);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  console.log(`抓 ${seed.feeds.length} 个 RSS：`);
  const shows = await fetchShows(seed);
  if (!shows.length) throw new Error('一个 RSS 都没抓到');
  fs.writeFileSync(file, JSON.stringify(shows));
  return shows;
}

// ---------- 接口 ----------

const seed = readSeed();
const shows = await loadShows(seed);
// 只转节目数据里出现过的图片、音频地址，不当成随便什么网址都转的代理
const allowed = new Set(shows.flatMap(s => [s.image, ...s.episodes.map(e => e.url)]));

/** 图片、音频的地址：转一手时换成这台电脑上的 /img、/audio，主机名用 App 请求里的那个 */
const media = (req, kind, u) => (proxyMedia && u ? `http://${req.headers.host}/${kind}?u=${encodeURIComponent(u)}` : u);
const showDto = (req, s, withEpisodes) => ({
  ...s,
  image: media(req, 'img', s.image),
  episodes: withEpisodes ? s.episodes.map(e => ({ ...e, url: media(req, 'audio', e.url) })) : [],
});

function sendJson(res, status, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': data.length });
  res.end(data);
}

/** 图片：第一次从源站取，存盘，以后直接给 */
async function sendImage(req, res, u) {
  const key = crypto.createHash('sha1').update(u).digest('hex');
  const file = path.join(cacheDir, 'img', key), typeFile = `${file}.type`;
  if (!fs.existsSync(file)) {
    const r = await fetch(u, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) return sendJson(res, 502, { error: `HTTP ${r.status}` });
    fs.writeFileSync(`${file}.part`, Buffer.from(await r.arrayBuffer()));
    fs.renameSync(`${file}.part`, file);
    fs.writeFileSync(typeFile, r.headers.get('content-type') ?? 'image/jpeg');
  }
  res.writeHead(200, { 'content-type': fs.readFileSync(typeFile, 'utf8'), 'content-length': fs.statSync(file).size, 'cache-control': 'max-age=86400' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/** 音频：照转，带上 Range（AVPlayer 靠它分段取、拖进度） */
async function sendAudio(req, res, u) {
  const ac = new AbortController();
  res.on('close', () => ac.abort());
  const headers = { 'user-agent': 'Mozilla/5.0 (podcasts sample server)' };
  if (req.headers.range) headers.range = req.headers.range;
  const r = await fetch(u, { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers, signal: ac.signal });
  const out = {};
  for (const h of ['content-type', 'content-range', 'accept-ranges', 'last-modified', 'etag']) if (r.headers.get(h)) out[h] = r.headers.get(h);
  if (r.headers.get('content-length') && !r.headers.get('content-encoding')) out['content-length'] = r.headers.get('content-length');
  res.writeHead(r.status, out);
  if (!r.body || req.method === 'HEAD') return res.end();
  await pipeline(Readable.fromWeb(r.body), res).catch(() => {});
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const t0 = Date.now();
  res.on('finish', () => console.log(`${new Date().toISOString().slice(11, 19)} ${req.method} ${url.pathname}${url.pathname.startsWith('/audio') || url.pathname.startsWith('/img') ? '' : url.search} → ${res.statusCode}（${Date.now() - t0} ms）`));
  try {
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const q = url.searchParams;
    if (p === '/categories') return sendJson(res, 200, seed.categories);
    if (p === '/shows') {
      const term = (q.get('term') ?? '').toLowerCase(), cat = q.get('categoryId');
      const list = shows
        .filter(s => !term || s.title.toLowerCase().includes(term))
        .filter(s => !cat || s.categories.some(c => c.id === cat))
        .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.title.localeCompare(b.title))
        .slice(0, Number(q.get('limit')) || 20);
      return sendJson(res, 200, list.map(s => showDto(req, s, false)));
    }
    const m = p.match(/^\/shows\/([0-9a-f-]{36})$/i);
    if (m) {
      const s = shows.find(x => x.id === m[1].toLowerCase());
      return s ? sendJson(res, 200, showDto(req, s, true)) : sendJson(res, 404, { error: 'not found' });
    }
    if (p === '/img' || p === '/audio') {
      if (!allowed.has(q.get('u'))) return sendJson(res, 403, { error: '不是节目里的地址' });
      return await (p === '/img' ? sendImage : sendAudio)(req, res, q.get('u'));
    }
    if (p === '/version') return sendJson(res, 200, '1.0');
    sendJson(res, 404, { error: 'not found' });
  } catch (e) {
    if (!res.headersSent) sendJson(res, 502, { error: e.cause?.code ?? e.message });
    else res.destroy();
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`\n${shows.length} 个节目，${seed.categories.length} 个分类；${proxyMedia ? '图片、音频从这台电脑转' : '图片、音频手机直接连源站'}`);
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a?.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log(`在听 ${port} 端口。App 的 APIUrl（编之前设 PODCASTS_API）用这台电脑手机连得上的地址：`);
  for (const ip of ips) console.log(`  http://${ip}:${port}/`);
});
