// 各技术栈共用的步骤：参数、本机设置、克隆、打补丁、日志、绕开 kxbuild 问题的步骤。
// 由 <技术栈>/lib/common.mjs 引入，不单独运行。
// 只用 Node 自带的模块；外部命令只用 git 和 kxbuild 工具链里的（kxbuild、pod、kxbuildfix）。
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import tls from 'node:tls';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** 仓库根目录 */
export const REPO_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const isWin = process.platform === 'win32';

// ---------- 输出、出错 ----------

export const say = msg => console.log(`\n==> ${msg}`);

/** 停下来：die 抛出它，最外层打印「错误：…」，退出码 1 */
export class Die extends Error {}
export function die(msg) { throw new Die(msg); }

/** 运行 main，die 了就打印错误、退出码 1 */
export async function runMain(fn) {
  try {
    await fn();
  } catch (e) {
    if (!(e instanceof Die)) throw e;
    console.error(`错误：${e.message}`);
    process.exitCode = 1;
  }
}

/** 这个模块是不是用 node 直接运行的（不是被别的模块引入的） */
export function isMain(url) {
  if (!process.argv[1]) return false;
  try { return pathToFileURL(fs.realpathSync(process.argv[1])).href === url; } catch { return false; }
}

/** 文件最后 n 行 */
export function tail(file, n) {
  const lines = fs.readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');
  console.log(lines.slice(-n).join('\n'));
}

/** 打印文字里匹配的行（像 grep -E … | grep -v … | cut -c1-<width> | head -<max>）。numbers：行首加行号 */
export function printMatches(text, re, { exclude, max = Infinity, width = Infinity, numbers = false } = {}) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length && out.length < max; i++) {
    const l = numbers ? `${i + 1}:${lines[i]}` : lines[i];
    if (re.test(lines[i]) && !(exclude && exclude.test(l))) out.push(l.slice(0, width));
  }
  if (out.length) console.log(out.join('\n'));
  return out.length;
}

// ---------- 文件 ----------

export const isDir = f => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
export const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
export const isSymlink = f => { try { return fs.lstatSync(f).isSymbolicLink(); } catch { return false; } };
export const readText = f => fs.readFileSync(f, 'utf8');
export const readIfExists = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

/** 能不能运行（Windows 上只看是不是文件） */
export function isExecutable(f) {
  if (!isFile(f)) return false;
  if (isWin) return true;
  try { fs.accessSync(f, fs.constants.X_OK); return true; } catch { return false; }
}

/** 改一个文件：fn 收到原来的内容，返回新的；内容变了才写。返回变没变 */
export function editFile(file, fn) {
  const before = fs.readFileSync(file, 'utf8'), after = fn(before);
  if (after === before) return false;
  fs.writeFileSync(file, after);
  return true;
}

/** 往一个「键=值」或「export 键=值」一行一项的文件里设一项：去掉同名的那几行，在末尾加上 line */
export function setLine(file, prefix, line) {
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const kept = text.split('\n').filter(l => !l.startsWith(prefix));
  let out = kept.join('\n');
  if (out && !out.endsWith('\n')) out += '\n';
  fs.writeFileSync(file, out + line + '\n');
}

/** 去掉以 prefix 开头的行。返回去掉了没有 */
export function removeLines(file, prefix) {
  if (!fs.existsSync(file)) return false;
  return editFile(file, t => t.split('\n').filter(l => !l.startsWith(prefix)).join('\n'));
}

/** 软链 link → target（像 ln -sfn）。已经有同名的真目录时（Windows、macOS 不分大小写，链到的就是它自己）不动。
 * Windows 上建目录联接（junction），不用管理员权限 */
export function symlink(target, link) {
  if (isSymlink(link)) fs.unlinkSync(link);
  else if (fs.existsSync(link)) return;
  if (isWin) fs.symlinkSync(path.resolve(path.dirname(link), target), link, 'junction');
  else fs.symlinkSync(target, link);
}

/** 复制一个文件或软链，保留权限和修改时间（像 cp -a 一个文件） */
export function copyEntry(src, dst) {
  const st = fs.lstatSync(src);
  if (isSymlink(dst) || (st.isSymbolicLink() && fs.existsSync(dst))) fs.rmSync(dst, { force: true });
  if (st.isSymbolicLink()) { fs.symlinkSync(fs.readlinkSync(src), dst); return; }
  fs.copyFileSync(src, dst);
  if (!isWin) fs.chmodSync(dst, st.mode & 0o7777);
  fs.utimesSync(dst, st.atime, st.mtime);
}

/** 把目录 src 的内容合进 dst（像 rsync -a src/ dst/，不删 dst 里多出来的） */
export function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(s, d);
    else copyEntry(s, d);
  }
}

/** 目录下所有的文件和软链，相对路径（用 / 分隔）。skip：跳过这些名字的目录 */
export function listFiles(dir, { skip = new Set() } = {}) {
  const out = [];
  const walk = rel => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!skip.has(e.name)) walk(r); }
      else if (e.isFile() || e.isSymbolicLink()) out.push(r);
    }
  };
  walk('');
  return out;
}

const sha256Hex = (...bufs) => { const h = crypto.createHash('sha256'); for (const b of bufs) h.update(b); return h.digest('hex'); };
/** 文件的 sha256 */
export const sha256File = f => sha256Hex(fs.readFileSync(f));
// 克隆的 .git 里的记号（补丁、装过的依赖）：几个文件连起来的 sha256，写成 sha256sum 读标准输入时的样子「<hex>  -」，
// 和以前的脚本留下的记号通用
export const markOf = (...files) => `${sha256Hex(...files.map(f => fs.readFileSync(f)))}  -`;
export const readMark = f => readIfExists(f).replace(/\n+$/, '');

// ---------- 运行命令 ----------

/** 在 PATH 里找命令，找不到是 null。Windows 上按 PATHEXT 找 .exe、.cmd …… */
export function which(cmd, envPath = process.env.PATH) {
  if (cmd.includes('/') || (isWin && cmd.includes('\\'))) return isExecutable(cmd) ? cmd : null;
  const exts = isWin ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  const names = isWin && !exts.some(x => cmd.toLowerCase().endsWith(x.toLowerCase())) ? exts.map(x => cmd + x) : [cmd];
  for (const dir of (envPath || '').split(path.delimiter)) {
    if (!dir) continue;
    for (const n of names) if (isExecutable(path.join(dir, n))) return path.join(dir, n);
  }
  return null;
}

export function needCmd(cmd, hint) {
  if (!which(cmd)) die(`找不到命令 ${cmd}。${hint}`);
}

// Windows 上 .cmd、.bat（npm、npx、corepack、flutter……）要交给 cmd.exe 运行
function spawnTarget(cmd, args, env) {
  if (!isWin) return [cmd, args, {}];
  const full = which(cmd, env.PATH ?? env.Path) ?? cmd;
  if (!/\.(cmd|bat)$/i.test(full)) return [full, args, {}];
  const q = s => (s === '' || /[\s"^&|<>()%!]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [[full, ...args].map(q).join(' '), [], { shell: true }];
}

/**
 * 运行一条命令，返回 { code, out }。
 *   cwd、env（加在现在的环境变量上）
 *   log      输出（标准输出和错误输出）接在这个文件后面
 *   capture  true：返回标准输出，错误输出照常显示；'all'：两个都返回
 *   stdout   'ignore'：不要标准输出；或者一个文件名：写进这个文件
 *   quiet    不显示错误输出
 *   check    退出码不是 0 时停下来（默认）；false 不管
 *   fail     停下来时说的话，或者返回这句话的函数（可以先打印日志里的报错）
 */
export function exec(cmd, args = [], opts = {}) {
  const env = opts.env ? { ...process.env, ...opts.env } : process.env;
  const err = opts.quiet ? 'ignore' : 'inherit';
  let fd, stdio = ['inherit', 'inherit', err];
  if (opts.log) { fd = fs.openSync(opts.log, 'a'); stdio = ['inherit', fd, fd]; }
  else if (opts.capture) stdio = ['inherit', 'pipe', opts.capture === 'all' ? 'pipe' : err];
  else if (opts.stdout === 'ignore') stdio = ['inherit', 'ignore', err];
  else if (opts.stdout) { fd = fs.openSync(opts.stdout, 'w'); stdio = ['inherit', fd, err]; }
  const [file, argv, extra] = spawnTarget(cmd, args, env);
  const r = spawnSync(file, argv, { cwd: opts.cwd, env, stdio, encoding: 'utf8', maxBuffer: 1 << 30, ...extra });
  if (fd !== undefined) fs.closeSync(fd);
  let code = r.status ?? 1, out = (r.stdout ?? '') + (opts.capture === 'all' ? r.stderr ?? '' : '');
  if (r.error) {
    code = r.error.code === 'ENOENT' ? 127 : 1;
    const msg = r.error.code === 'ENOENT' ? `${cmd}：找不到这个命令` : `${cmd}：${r.error.message}`;
    if (opts.log) fs.appendFileSync(opts.log, msg + '\n');
    else if (opts.capture === 'all') out += msg + '\n';
    else if (!opts.quiet) console.error(msg);
  }
  if (code !== 0 && (opts.fail || opts.check !== false)) {
    const f = opts.fail;
    die(typeof f === 'function' ? f(code) : f ?? `${[cmd, ...args].join(' ')} 失败（退出码 ${code}）`);
  }
  return { code, out };
}

/** 把「%s」换成版本号的命令前缀（如 "mise exec node@%s --"）放在命令前面运行；没设前缀就直接运行 */
export function execWithPrefix(prefix, version, cmd, args = [], opts = {}) {
  if (!prefix) return exec(cmd, args, opts);
  const [p0, ...rest] = prefix.replace(/%s/g, version).trim().split(/\s+/);
  return exec(p0, [...rest, cmd, ...args], opts);
}

/** git apply：在 dir 里打补丁（路径相对于 dir，a/、b/ 开头），代替 patch -p1 -d dir。
 * dir 在别的 git 仓库里面（比如克隆里的 node_modules）也只看 dir：不往上找仓库。成功是 true */
export function gitApplyIn(dir, patch, flags = [], { quiet = false } = {}) {
  const real = fs.realpathSync(dir);
  return exec('git', ['apply', ...flags, path.resolve(patch)], {
    cwd: real, env: { GIT_CEILING_DIRECTORIES: path.dirname(real) }, quiet, check: false,
  }).code === 0;
}

// ---------- 下载 ----------

// 设了 https_proxy（或 HTTPS_PROXY）时走这个 HTTP 代理：先 CONNECT 到目标，再在这条连接上走 TLS
function proxyFor(url) {
  const p = process.env.https_proxy || process.env.HTTPS_PROXY;
  const no = (process.env.no_proxy || process.env.NO_PROXY || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!p || no.some(n => n === '*' || url.hostname === n.replace(/^\./, '') || url.hostname.endsWith(n.startsWith('.') ? n : `.${n}`))) return null;
  return new URL(p.includes('://') ? p : `http://${p}`);
}

function get(url) {
  return new Promise((resolve, reject) => {
    const proxy = proxyFor(url);
    const req = r => r.on('response', resolve).on('error', reject).end();
    if (!proxy) { req(https.request(url)); return; }
    const auth = proxy.username ? { 'Proxy-Authorization': `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}` } : {};
    http.request({ host: proxy.hostname, port: proxy.port || 80, method: 'CONNECT', path: `${url.hostname}:${url.port || 443}`, headers: auth })
      .on('connect', (res, socket) => {
        if (res.statusCode !== 200) { socket.destroy(); reject(new Error(`代理 ${proxy.host} 连不上 ${url.host}：${res.statusCode}`)); return; }
        req(https.request(url, { agent: false, createConnection: () => tls.connect({ socket, servername: url.hostname }) }));
      })
      .on('error', reject).end();
  });
}

/** 下载到 file（像 curl -fsSL --retry 3）：先写到 <文件>.part，下完再换成正式的名字 */
export async function download(url, file) {
  let err;
  for (let i = 0; i < 4; i++) {
    try {
      let u = new URL(url), res;
      for (let hops = 0; ; hops++) {
        res = await get(u);
        if (![301, 302, 303, 307, 308].includes(res.statusCode) || hops > 10) break;
        res.resume();
        u = new URL(res.headers.location, u);
      }
      if (res.statusCode !== 200) { res.resume(); throw new Error(`HTTP ${res.statusCode}`); }
      await pipeline(res, fs.createWriteStream(`${file}.part`));
      fs.renameSync(`${file}.part`, file);
      return;
    } catch (e) { err = e; }
  }
  die(`下载失败：${url}（${err.message}）`);
}

// ---------- kxbuild 的版本 ----------

/** 现在装的 kxbuild 的版本。1.0.2026121815 起 kxbuild version 打出来的名字是 kxapp */
export function kxbuildVersion() {
  const { out } = exec('kxbuild', ['version'], { capture: 'all', check: false });
  return out.match(/(?:kxbuild|kxapp) Version=([^ \n]+)/)?.[1] ?? '';
}

/** 比较两个版本号（像 sort -V）：a 比 b 旧是负数 */
export function compareVersions(a, b) {
  const pa = a.split(/[.-]/), pb = b.split(/[.-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? '', y = pb[i] ?? '';
    const d = /^\d+$/.test(x) && /^\d+$/.test(y) ? Number(x) - Number(y) : x.localeCompare(y);
    if (d) return d;
  }
  return 0;
}

// ---------- 本机设置、app.conf ----------

// 值：单引号里的原样；双引号里的、不带引号的把 $名字、${名字} 换成环境变量，开头的 ~/ 换成家目录；不带引号的「 #」后面是注释
function envValue(raw) {
  let v = raw.trim();
  if (/^'.*'$/.test(v)) return v.slice(1, -1);
  if (/^".*"$/.test(v)) v = v.slice(1, -1);
  else v = v.replace(/\s+#.*$/, '');
  v = v.replace(/\$\{(\w+)\}|\$(\w+)/g, (_, a, b) => process.env[a ?? b] ?? '');
  return v.replace(/^~(?=\/|$)/, os.homedir());
}

/** 仓库根目录下的 local.env（不进 git）：一行一个「名字=值」，# 开头的是注释。命令行上已经设了的环境变量优先 */
export function loadLocalEnv(file = path.join(REPO_ROOT, 'local.env')) {
  if (!fs.existsSync(file)) return;
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((l, i) => {
    const t = l.trim();
    if (!t || t.startsWith('#')) return;
    const m = t.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!m) die(`${file} 第 ${i + 1} 行看不懂：${t}。每行写「名字=值」，比如 WORK_DIR=/data/op`);
    if (!process.env[m[1]]) process.env[m[1]] = envValue(m[2]);
  });
}

/** 读 app.conf：一行一个「名字=值」，# 开头的是注释 */
export function readConf(file) {
  const conf = {};
  for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m) conf[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
  }
  return conf;
}

/** 「A=1 B=2」这样的环境变量写法（app.conf 的 INSTALL_ENV、POD_ENV）变成对象 */
export function envWords(s) {
  const env = {};
  for (const w of (s ?? '').split(/\s+/).filter(Boolean)) {
    const at = w.indexOf('=');
    if (at <= 0) die(`环境变量要写成「名字=值」：${w}`);
    env[w.slice(0, at)] = w.slice(at + 1);
  }
  return env;
}

// ---------- 参数 ----------

/** 各技术栈 build.mjs 共用的说明。title：第一行；patchOnly：--patch-only 做什么；env：这个技术栈另外的环境变量 */
export function stackUsage(stack, title, { patchOnly = '只克隆、打补丁', env = '' } = {}) {
  const cmd = `node ${stack}/build.mjs`;
  return `${title}

  ${cmd} --list                  列出项目
  ${cmd} <项目> [--install]      编译；--install 编完装到连着的 iPhone
  ${cmd} <项目> --patch-only     ${patchOnly}
  ${cmd} <项目> --prepare-only   做到编译之前为止
  （在仓库根目录也可以用 node build.mjs ${stack}/<项目>，或者直接 node build.mjs <项目>）

用哪一份克隆（默认用已有的，没有就克隆）：
  --new          克隆到新目录 <仓库名>2、<仓库名>3……，旧的留着对照；之后不加参数就用这个最新的
  --fresh        换一份干净的克隆：从现在这份取提交克隆到旁边，再换掉它（不用重新下载）
  --dir <目录>   用 WORK_DIR 下的这个目录
--skips          列出这个项目绕开了哪些 kxbuild 问题，在现在的克隆里能不能跳过
--skip [问题]    不做绕开这个 kxbuild 问题的那一步（看 kxbuild 修没修好），可以写几次；不写问题就跳过所有能跳过的
--extra <名字>   打上这个项目的额外补丁（extras/<名字>.patch，给上游加的小功能），可以写几次；--extras 全打；不写就是原版

环境变量（也可以写在仓库根目录的 local.env 里）：
  WORK_DIR            上游克隆到哪里，默认是仓库根目录下的 work/
  LOG_DIR             日志放哪里，默认是 WORK_DIR/logs/，每个项目在 <技术栈>/<项目>/ 下
  CACHE_DIR           下载、做出来给几个项目共用的东西放哪里，默认是 WORK_DIR/cache/
${env}`.replace(/\n+$/, '');
}

/** 解析各技术栈 build.mjs 共用的参数。--list、--help 当场处理完，返回 null；没写项目时打印说明，退出码 1 */
export function parseArgs(argv, { stackDir, usage, listApps }) {
  const o = { app: '', stopAfter: '', buildArgs: [], sourceMode: '', sourceDir: '', skip: [], skipAll: false, showSkips: false, extra: [], extraAll: false };
  const setMode = (m, dir = '') => {
    if (o.sourceMode) die('--fresh、--new、--dir 只能用一个');
    o.sourceMode = m; o.sourceDir = dir;
  };
  const args = [...argv];
  while (args.length) {
    const a = args.shift();
    if (a === '--list') { listApps(); return null; }
    if (a === '-h' || a === '--help') { console.log(usage); return null; }
    if (a === '--skips') o.showSkips = true;
    else if (a === '--install') o.buildArgs.push('--install');
    else if (a === '--patch-only') o.stopAfter = 'patch';
    else if (a === '--prepare-only') o.stopAfter = 'prepare';
    else if (a === '--fresh' || a === '--new') setMode(a.slice(2));
    else if (a === '--skip') {
      // 只写 --skip（后面没有、是别的参数或者项目名）：跳过所有能跳过的
      const next = args[0];
      if (next === undefined || next.startsWith('-') || fs.existsSync(path.join(stackDir, next, 'app.conf'))) o.skipAll = true;
      else o.skip.push(args.shift());
    } else if (a === '--dir') {
      if (!args.length) die(`${a} 后面要跟一个值`);
      setMode('dir', args.shift());
    } else if (a.startsWith('--dir=')) setMode('dir', a.slice(6));
    else if (a.startsWith('--skip=')) o.skip.push(a.slice(7));
    else if (a === '--extras') o.extraAll = true;
    else if (a === '--extra') {
      if (!args.length) die(`${a} 后面要跟额外补丁的名字`);
      o.extra.push(args.shift());
    } else if (a.startsWith('--extra=')) o.extra.push(a.slice(8));
    else if (a.startsWith('-')) die(`不认识的参数：${a}`);
    else {
      if (o.app) die('一次只编一个项目');
      o.app = a;
    }
  }
  if (!o.app) { console.log(usage); process.exitCode = 1; return null; }
  return o;
}

/** 字符串在终端里占几格（中文两格） */
const width = s => [...s].reduce((n, c) => n + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(c) ? 2 : 1), 0);
/** 按列对齐打印一行：cols 是 [文字, 宽度] …，最后一列不补空格 */
export const row = (...cols) => console.log(cols.map(([s, w], i) => (i < cols.length - 1 ? s + ' '.repeat(Math.max(1, w + 1 - width(s))) : s)).join(''));

/** 技术栈目录里的项目（有 app.conf 的子目录），排好序 */
export const appsIn = stackDir => fs.readdirSync(stackDir, { withFileTypes: true })
  .filter(e => e.isDirectory() && fs.existsSync(path.join(stackDir, e.name, 'app.conf')))
  .map(e => e.name).sort((a, b) => a.localeCompare(b, 'en'));

/** 上游写成 owner/repo (子目录) */
export const upstreamOf = c => `${c.REPO.replace(/^https:\/\/github\.com\//, '')}${c.SUBDIR ? ` (${c.SUBDIR})` : ''}`;

// ---------- 绕开 kxbuild 问题的步骤 ----------

/**
 * 绕开 kxbuild 问题的一步，放在 prepare.mjs 的某一段（beforeDoctor 等）的步骤里：
 *   export const afterPod = [kxbuildWorkaround('<问题>', <做的函数>, <撤回的函数>)];
 * 默认都做；--skip <问题> 时不做，有撤回的函数就运行它，把以前运行留下的改动改回去（每次都会重新生成的文件，撤回写成空函数）。
 * 没有撤回的函数的，只能在新克隆里跳过。<问题> 是 codews/projects 里这个问题的 id，check 靠这一行找到它。
 */
export function kxbuildWorkaround(id, run, undo) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`问题的 id 只能用小写字母、数字和 -：${id}`);
  if (typeof run !== 'function') throw new Error(`绕开 ${id} 的步骤要是一个函数`);
  return { workaround: true, id, run, undo };
}

/** 一个模块里写的绕开 kxbuild 问题的步骤：keys 是放步骤的那几项（prepare.mjs 的几段） */
const workaroundsOf = (mod, keys) => keys.flatMap(k => [mod?.[k]].flat().filter(s => s?.workaround));

// ---------- 一次编译 ----------

/** 一个项目的一次编译：各技术栈的 Build 继承它，加上自己的步骤 */
export class Build {
  /** 技术栈的名字、prepare.mjs 能写的几段、取子模块时多加的参数、技术栈自己绕开 kxbuild 问题的步骤（在 flow 里用 b.step(…) 做），子类覆盖 */
  static stack = '';
  static hooks = [];
  static submoduleArgs = [];
  static workarounds = [];

  constructor({ stackDir, opts, conf }) {
    this.stack = this.constructor.stack;
    this.stackDir = stackDir;
    this.app = opts.app;
    this.confDir = path.join(stackDir, opts.app);
    this.conf = conf;
    this.commit7 = conf.COMMIT.slice(0, 7);
    Object.assign(this, opts);
    this.skip = [...opts.skip];
    this.buildSettings = [];
  }

  /** kxbuild build 时另加的构建设置（-D 名字=值），prepare.mjs 在编译之前的哪一段里加都行 */
  addBuildSetting(setting) {
    if (!this.buildSettings.includes(setting)) this.buildSettings.push(setting);
    console.log(`编译时加 -D ${setting}`);
  }

  /** kxbuild build 在 -c Release 后面的参数：另加的构建设置，再是命令行上的（--install） */
  buildFlags(args) { return [...this.buildSettings.flatMap(s => ['-D', s]), ...args]; }

  /** 运行命令：子类可以在前面加上切版本的前缀（FLUTTER_CMD_PREFIX、NODE_CMD_PREFIX） */
  run(cmd, args, opts) { return exec(cmd, args, opts); }
  /** 运行命令，不加切版本的前缀 */
  exec(cmd, args, opts) { return exec(cmd, args, opts); }

  /** 用 run 运行一条命令，只显示标准输出的最后 n 行（像 cmd | tail -n） */
  runTail(cmd, args, n) {
    const { code, out } = this.run(cmd, args, { capture: true, check: false });
    if (out) console.log(out.replace(/\n$/, '').split('\n').slice(-n).join('\n'));
    if (code !== 0) die(`${[cmd, ...args].join(' ')} 失败（退出码 ${code}）`);
  }

  /**
   * 定下各个目录：
   *   workDir    上游克隆到哪里，默认是仓库根目录下的 work/（WORK_DIR）
   *   logDir     日志放哪里，默认是 workDir/logs/（LOG_DIR）；每个项目一个子目录 <技术栈>/<项目>/，不在克隆里面，删掉克隆也还在
   *   cacheDir   下载、做出来的东西（几个项目、几份克隆共用）放哪里，默认是 workDir/cache/（CACHE_DIR）
   *   srcDir     上游仓库的克隆：workDir/<仓库名>（app.conf 写了 CLONE_NAME 就用它，两个项目的仓库同名时用），
   *              --new 一次多一个 <仓库名>2、<仓库名>3……，不加参数时用编号最大的那个，--dir 指定别的
   *   appDir     里面的工程（srcDir/SUBDIR）
   *   appLogDir  这个项目的日志目录
   */
  setupDirs() {
    const env = process.env;
    this.workDir = path.resolve(env.WORK_DIR || path.join(REPO_ROOT, 'work'));
    this.logDir = path.resolve(env.LOG_DIR || path.join(this.workDir, 'logs'));
    this.cacheDir = path.resolve(env.CACHE_DIR || path.join(this.workDir, 'cache'));
    this.appLogDir = path.join(this.logDir, this.stack, this.app);

    const base = this.conf.CLONE_NAME || path.basename(this.conf.REPO).replace(/\.git$/, '');
    let max = isDir(path.join(this.workDir, base)) ? 1 : 0;
    for (const d of isDir(this.workDir) ? fs.readdirSync(this.workDir) : []) {
      const n = d.slice(base.length);
      if (d.startsWith(base) && /^[1-9][0-9]*$/.test(n) && isDir(path.join(this.workDir, d))) max = Math.max(max, Number(n));
    }
    const clone = n => path.join(this.workDir, n <= 1 ? base : `${base}${n}`);
    this.prevSrcDir = '';
    if (this.sourceMode === 'dir') {
      this.srcDir = path.resolve(this.workDir, this.sourceDir);
      if (!isDir(this.srcDir)) die(`没有这个目录：${this.srcDir}`);
    } else if (this.sourceMode === 'new') {
      this.srcDir = clone(max + 1);
      if (max > 0) this.prevSrcDir = clone(max);
    } else {
      this.srcDir = clone(max > 0 ? max : 1);
    }
    this.appDir = this.conf.SUBDIR ? path.join(this.srcDir, this.conf.SUBDIR) : this.srcDir;
    Object.assign(env, {
      WORK_DIR: this.workDir, LOG_DIR: this.logDir, CACHE_DIR: this.cacheDir, APP_LOG_DIR: this.appLogDir,
      SRC_DIR: this.srcDir, APP_DIR: this.appDir, APP_CONF_DIR: this.confDir,
    });
  }

  /** 这个项目特有的步骤：<项目>/prepare.mjs 里导出的几段（只读进来，这里不运行） */
  async loadPrepare() {
    const file = path.join(this.confDir, 'prepare.mjs');
    this.prepare = fs.existsSync(file) ? await import(pathToFileURL(file).href) : {};
    const bad = Object.keys(this.prepare).filter(k => !this.constructor.hooks.includes(k));
    if (bad.length) die(`${this.app}/prepare.mjs 里不认识的导出：${bad.join('、')}（能写的是 ${this.constructor.hooks.join('、')}）`);
  }

  /** 运行 prepare.mjs 的一段：一个函数，或者几个步骤（函数、kxbuildWorkaround(…)）排成的数组 */
  async hook(name, when) {
    const steps = this.prepare?.[name];
    if (!steps) return;
    say(`${this.app} 特有的步骤（${when}）`);
    for (const s of [steps].flat()) await this.step(s);
  }

  async step(s) {
    if (typeof s === 'function') return s(this);
    if (!s?.workaround) throw new Error(`${this.app}/prepare.mjs 里不认识的步骤：${s}`);
    if (!this.skipped(s.id)) return s.run(this);
    console.log(`跳过绕开 ${s.id} 的一步：${s.run.name}（--skip ${s.id}）`);
    if (s.undo) await s.undo(this);
  }

  skipped(id) { return this.skip.includes(id); }

  /**
   * 日志：appLogDir 里的下一个 <名字>N.log。N 接着这个目录（连同子目录）里同名日志最大的号往下数，不覆盖以前的。
   * 第一行写明是哪个克隆、哪个提交，命令的输出接在后面（exec 的 log）。
   */
  nextLog(name) {
    fs.mkdirSync(this.appLogDir, { recursive: true });
    const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)\\.log$`);
    let n = 0;
    for (const f of listFiles(this.appLogDir)) {
      const m = path.basename(f).match(re);
      if (m) n = Math.max(n, Number(m[1]));
    }
    const f = path.join(this.appLogDir, `${name}${n + 1}.log`);
    const d = new Date(), p = x => String(x).padStart(2, '0');
    const now = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    fs.writeFileSync(f, `# ${this.stack}/${this.app}  ${this.appDir}  ${this.commit7}  ${now}\n`);
    return f;
  }

  /** kxbuild 的版本不低于技术栈要求的 */
  checkKxbuildVersion(min) {
    const have = kxbuildVersion();
    if (!have) die('读不到 kxbuild 的版本（kxbuild version）。');
    if (compareVersions(have, min) < 0) die(`kxbuild 是 ${have}，要 ${min} 或更新的版本，请先更新 kxbuild。`);
  }

  /**
   * --fresh：换成一份干净的克隆。先从现在这份克隆取要的提交（本地，不用联网）克隆到旁边的 <目录>.fresh，
   * 再删掉旧的、把新的挪回原来的位置；中途失败旧的不动。现在这份里没有这个提交才从上游下载。
   * 克隆里还有日志（以前的版本把日志写在克隆里）就不删。
   */
  refreshClone() {
    if (this.sourceMode !== 'fresh' || !isDir(this.srcDir)) return;
    const logs = this.untrackedLogs(3);
    if (logs.length) die(`${this.srcDir} 里还有日志（${logs.map(f => `./${f}`).join(' ')} …），先挪走再 --fresh。`);
    const tmp = `${this.srcDir}.fresh`;
    say(`重新克隆：先克隆到 ${tmp}，再换掉 ${this.srcDir}`);
    fs.rmSync(tmp, { recursive: true, force: true });
    try {
      this.fetchSource(tmp, this.srcDir);
    } catch (e) {
      if (!(e instanceof Die)) throw e;
      console.error(`错误：${e.message}`);
      fs.rmSync(tmp, { recursive: true, force: true });
      die(`重新克隆失败，${this.srcDir} 没动`);
    }
    fs.rmSync(this.srcDir, { recursive: true, force: true });
    fs.renameSync(tmp, this.srcDir);
    console.log(`换好了：${this.srcDir}`);
  }

  /** 克隆里不归 git 管的 .log 文件，最多 n 个（不看 node_modules、Pods、.git） */
  untrackedLogs(n) {
    const tracked = new Set(exec('git', ['-C', this.srcDir, 'ls-files', '-z', '--', '*.log'], { capture: true, quiet: true, check: false }).out.split('\0'));
    const out = [];
    const walk = rel => {
      for (const e of fs.readdirSync(path.join(this.srcDir, rel), { withFileTypes: true })) {
        if (out.length >= n) return;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) { if (!['node_modules', 'Pods', '.git'].includes(e.name)) walk(r); }
        else if (e.isFile() && e.name.endsWith('.log') && !tracked.has(r)) out.push(r);
      }
    };
    walk('');
    return out;
  }

  /**
   * 把上游克隆到 srcDir 并停在 COMMIT。已经在这个提交上就什么都不做。
   * prevSrcDir（--new 时的前一份、--fresh 时被换掉的那份）里有这个提交，就从它取（本地，不用联网），remote 还是上游。
   * 子模块照样从网上取。
   */
  fetchSource(srcDir = this.srcDir, prevSrcDir = this.prevSrcDir) {
    const { COMMIT, REPO, SUBMODULES } = this.conf;
    const git = (...args) => exec('git', ['-C', srcDir, ...args]);
    if (isDir(path.join(srcDir, '.git'))) {
      const head = exec('git', ['-C', srcDir, 'rev-parse', 'HEAD'], { capture: true, quiet: true, check: false }).out.trim();
      if (head === COMMIT) {
        console.log(`已经有了：${srcDir}（${this.commit7}）`);
      } else if (!head || head === 'HEAD') {
        // 上次没取完
        git('fetch', '--depth', '1', 'origin', COMMIT);
        git('checkout', '-q', 'FETCH_HEAD');
      } else {
        die(`${srcDir} 停在 ${head.slice(0, 7)}，不是这个项目要的 ${this.commit7}。用 --new 克隆到新目录，或者 --fresh 删掉重新克隆。`);
      }
    } else {
      fs.mkdirSync(srcDir, { recursive: true });
      git('init', '-q');
      git('remote', 'add', 'origin', REPO);
      if (prevSrcDir && exec('git', ['-C', prevSrcDir, 'cat-file', '-e', `${COMMIT}^{commit}`], { quiet: true, check: false }).code === 0 &&
          exec('git', ['-C', srcDir, 'fetch', '-q', '--depth', '1', prevSrcDir, COMMIT], { quiet: true, check: false }).code === 0) {
        console.log(`从 ${prevSrcDir} 取了 ${this.commit7}`);
      } else {
        git('fetch', '--depth', '1', 'origin', COMMIT);
      }
      git('checkout', '-q', 'FETCH_HEAD');
      console.log(`克隆到 ${srcDir}`);
    }
    if (SUBMODULES) git('submodule', 'update', '--init', ...this.constructor.submoduleArgs, '--depth', '1', ...SUBMODULES.split(/\s+/).filter(Boolean));
  }

  /** 打 project.patch（改的是上游仓库里的文件）。打过之后在 .git 里留一个记号，下次跳过。 */
  applyPatch() {
    const patch = path.join(this.confDir, 'project.patch');
    if (!fs.existsSync(patch)) return;
    const mark = path.join(this.srcDir, '.git', `patched-${this.app}`);
    const sum = markOf(patch);
    const git = (args, o) => exec('git', ['-C', this.srcDir, 'apply', ...args, patch], { check: false, ...o }).code === 0;
    if (fs.existsSync(mark) && readMark(mark) === sum) {
      console.log(`补丁已经打过：${patch}`);
      return;
    }
    // 没有记号，但克隆里的改动就是这个补丁（手动打的，或者以前的脚本打的）：补上记号
    if (git(['-R', '--check'], { quiet: true })) {
      fs.writeFileSync(mark, sum + '\n');
      console.log(`补丁已经打过：${patch}`);
      return;
    }
    if (fs.existsSync(mark)) die(`补丁变了，而 ${this.srcDir} 里打的是旧的。用 --new 克隆到新目录，或者 --fresh 删掉重新克隆。`);
    if (!git(['--check'])) die(`补丁打不上：${patch}`);
    if (!git([])) die(`补丁打不上：${patch}`);
    fs.writeFileSync(mark, sum + '\n');
    console.log(`补丁打上了：${patch}`);
  }

  /** <项目>/workarounds/ 里的补丁：[{ id, file }]。文件名是问题的 id，第一行是「kxbuild-workaround: <问题>」 */
  workaroundPatches() {
    const dir = path.join(this.confDir, 'workarounds');
    return (isDir(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.patch')).sort() : []).map(f => {
      const file = path.join(dir, f), id = f.slice(0, -6);
      if (readText(file).split('\n')[0] !== `kxbuild-workaround: ${id}`) die(`${file} 的第一行要写 kxbuild-workaround: ${id}`);
      return { id, file };
    });
  }

  /**
   * 绕开 kxbuild 问题的补丁：<项目>/workarounds/<问题>.patch，改的是上游仓库里的文件，一个补丁只绕开一个问题，在 project.patch 之后打。
   * --skip <问题> 时不打，打过的撤掉。打上时把补丁存一份在 .git/workaround-<项目>-<问题> 当记号，补丁变了、要跳过时用这份退回去
   */
  applyWorkarounds() {
    const patches = this.workaroundPatches(), gitDir = path.join(this.srcDir, '.git'), prefix = `workaround-${this.app}-`;
    const git = (args, o) => exec('git', ['-C', this.srcDir, 'apply', ...args], { check: false, ...o }).code === 0;
    // 先退：以前打过、这次跳过，或者补丁变了、删了的
    for (const f of fs.readdirSync(gitDir).filter(f => f.startsWith(prefix)).sort()) {
      const mark = path.join(gitDir, f), id = f.slice(prefix.length), p = patches.find(x => x.id === id);
      if (!isFile(mark) || (p && !this.skipped(id) && fs.readFileSync(mark).equals(fs.readFileSync(p.file)))) continue;
      if (!git(['-R', mark])) die(`撤不掉以前打的绕开 ${id} 的补丁（克隆里这几个文件后来又改过？）。用 --new 或 --fresh 换一份克隆。`);
      fs.rmSync(mark);
      console.log(this.skipped(id) ? `撤掉了绕开 ${id} 的补丁（--skip ${id}）` : `绕开 ${id} 的补丁变了，退掉了旧的`);
    }
    for (const { id, file } of patches) {
      const mark = path.join(gitDir, `${prefix}${id}`);
      const applied = () => git(['-R', '--check', file], { quiet: true });
      if (this.skipped(id)) {
        // 没有记号却是打过的样子（以前写在 project.patch 里一起打的，或者手动打的）：也撤掉
        if (applied()) {
          if (!git(['-R', file])) die(`撤不掉绕开 ${id} 的补丁：${file}`);
          console.log(`撤掉了绕开 ${id} 的补丁（--skip ${id}）`);
        } else console.log(`跳过绕开 ${id} 的补丁（--skip ${id}）`);
        continue;
      }
      if (isFile(mark)) { console.log(`绕开 ${id} 的补丁已经打过`); continue; }
      if (!applied()) {
        if (!git(['--check', file]) || !git([file])) die(`补丁打不上：${file}`);
        console.log(`打上了绕开 ${id} 的补丁：${file}`);
      } else console.log(`绕开 ${id} 的补丁已经打过`);
      fs.copyFileSync(file, mark);
    }
  }

  /**
   * 额外补丁：<项目>/extras/<名字>.patch，给上游加的小功能（比如视频里演示改代码时做的），第一行是「# 一句说明」。
   * 默认不打；--extra <名字> 打这一个（可以写几次），--extras 全打。打上时把补丁存一份在 .git/extra-<项目>-<名字> 当记号；
   * 下次这份克隆没要它、或者补丁变了，就用这份退回去：不加选项编出来的就是原版
   */
  applyExtras() {
    const dir = path.join(this.confDir, 'extras'), gitDir = path.join(this.srcDir, '.git');
    const names = isDir(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.patch')).map(f => f.slice(0, -6)).sort() : [];
    const wanted = n => this.extraAll || this.extra.includes(n);
    const git = (args, o) => exec('git', ['-C', this.srcDir, 'apply', ...args], { check: false, ...o }).code === 0;
    for (const n of this.extra) if (!isFile(path.join(dir, `${n}.patch`))) die(`没有这个额外补丁：${n}（有：${names.join(' ')}）`);
    // 先退：以前打过、这次没要，或者补丁变了的
    const prefix = `extra-${this.app}-`;
    for (const f of fs.readdirSync(gitDir).filter(f => f.startsWith(prefix)).sort()) {
      const mark = path.join(gitDir, f), name = f.slice(prefix.length);
      if (!isFile(mark)) continue;
      const patch = path.join(dir, `${name}.patch`);
      if (wanted(name) && isFile(patch) && fs.readFileSync(mark).equals(fs.readFileSync(patch))) continue;
      if (!git(['-R', mark])) die(`退不掉以前打的额外补丁 ${name}（克隆里这几个文件后来又改过？）。用 --new 或 --fresh 换一份克隆。`);
      fs.rmSync(mark);
      console.log(`额外补丁退掉了：${name}`);
    }
    for (const name of names.filter(wanted)) {
      const f = path.join(dir, `${name}.patch`), mark = path.join(gitDir, `${prefix}${name}`);
      if (fs.existsSync(mark)) { console.log(`额外补丁已经打过：${name}`); continue; }
      if (git(['-R', '--check', f], { quiet: true })) {
        fs.copyFileSync(f, mark); console.log(`额外补丁已经打过：${name}`); continue;   // 克隆里已经是打过的样子（手动打的），补上记号
      }
      if (!git(['--check', f])) die(`额外补丁打不上：${f}`);
      if (!git([f])) die(`额外补丁打不上：${f}`);
      fs.copyFileSync(f, mark);
      const first = readText(f).split('\n')[0];
      console.log(`额外补丁打上了：${name}（${/^#/.test(first) ? first.replace(/^# */, '') : ''}）`);
    }
  }

  /**
   * 这个项目里绕开 kxbuild 问题的地方，一处一项：{ id, where, step, can: 'yes' | 'new' | 'no', note }
   *   prepare.mjs、技术栈 lib/common.mjs 里的 kxbuildWorkaround(…)：有撤回的函数就能在现在的克隆里跳过；
   *     没有的话，这一步改过的东西留在克隆里，要在新克隆里（--new、--fresh，或者还没克隆）才能跳过
   *   patches/ 里第一行只写着「kxbuild-workaround: <问题>」的补丁能跳过；后面还有说明的（只有其中一处是）跳不了
   *   workarounds/ 里的补丁都能跳过
   */
  workaroundSites() {
    const clean = !isDir(path.join(this.srcDir, '.git')) || this.sourceMode === 'new' || this.sourceMode === 'fresh';
    const out = [];
    const ws = [
      ...this.constructor.workarounds.map(w => ['lib/common.mjs', w]),
      ...workaroundsOf(this.prepare, this.constructor.hooks).map(w => [`${this.app}/prepare.mjs`, w]),
    ];
    for (const [where, w] of ws) {
      const site = { id: w.id, where, step: w.run.name };
      if (w.undo) out.push({ ...site, can: 'yes', note: '能跳过' });
      else if (clean) out.push({ ...site, can: 'yes', note: '能跳过（新克隆）' });
      else out.push({ ...site, can: 'new', note: '要新克隆：这一步改过的东西留在克隆里撤不掉' });
    }
    for (const { id, file } of this.workaroundPatches())
      out.push({ id, where: `${this.app}/workarounds/${path.basename(file)}`, step: '补丁', can: 'yes', note: '能跳过（打过的会撤掉）' });
    const pdir = path.join(this.confDir, 'patches');
    for (const f of isDir(pdir) ? fs.readdirSync(pdir).filter(f => f.endsWith('.patch')).sort() : []) {
      const rest = readText(path.join(pdir, f)).split('\n')[0].match(/^kxbuild-workaround: (.*)$/)?.[1];
      const id = rest?.match(/^[a-z0-9-]+/)?.[0];
      if (!id) continue;
      const where = `${this.app}/patches/${f}`;
      if (rest === id) out.push({ id, where, step: '补丁', can: 'yes', note: '能跳过（打过的会撤掉）' });
      else out.push({ id, where, step: '补丁', can: 'no', note: '跳不了：补丁里还有别的改动，照样打' });
    }
    return out;
  }

  /** --skips：列出这个项目能跳过哪些问题 */
  listSkips() {
    const sites = this.workaroundSites();
    if (!sites.length) { console.log(`${this.app} 没有绕开 kxbuild 问题的步骤。`); return; }
    console.log(`${this.app} 绕开了这些 kxbuild 问题（克隆：${this.srcDir}${this.sourceMode ? `，--${this.sourceMode}` : ''}）：`);
    // 按问题分组：先写这个问题能不能跳过，下面列每一处
    for (const id of [...new Set(sites.map(s => s.id))]) {
      const s = sites.filter(x => x.id === id), has = c => s.some(x => x.can === c);
      const v = has('new') ? '要新克隆（--new、--fresh）' : !has('yes') ? '跳不了' : has('no') ? '能跳过一部分' : '能跳过';
      console.log(`\n  ${id}：${v}`);
      for (const x of s) console.log(`      ${x.where}${x.step === '补丁' ? '' : `：${x.step}`}  ${x.note}`);
    }
    console.log('\n用 --skip <问题> 跳过，上次留下的改动会改回去。');
  }

  /** --skip 写的问题要在这个项目里有、能跳过；有一处跳不了的提醒一下。只写 --skip：跳过这个项目里所有能跳过的问题，一处都跳不了的照样做 */
  checkSkips() {
    if (!this.skip.length && !this.skipAll) return;
    const sites = this.workaroundSites();
    if (this.skipAll) {
      if (!sites.length) { console.log(`${this.app} 没有绕开 kxbuild 问题的步骤，--skip 不用跳什么。`); return; }
      const ids = [...new Set(sites.map(s => s.id))];
      for (const id of ids) if (!sites.some(s => s.id === id && s.can === 'yes')) console.log(`注意：${id} 一处都跳不了，照样做。`);
      this.skip = ids.filter(id => sites.some(s => s.id === id && s.can === 'yes'));
      if (!this.skip.length) return;
      console.log(`跳过所有能跳过的：${this.skip.join(' ')}`);
    }
    for (const id of this.skip) {
      const s = sites.filter(x => x.id === id);
      if (!s.length) die(`${this.app} 里没有绕开 ${id} 的步骤。用 --skips 看能跳过哪些。`);
      const nw = s.find(x => x.can === 'new');
      if (nw) die(`--skip ${id}：${nw.where}：${nw.step} 改过的东西留在 ${this.srcDir} 里撤不掉，加 --new 或 --fresh 在新克隆里跳过。`);
      if (!s.some(x => x.can === 'yes')) die(`--skip ${id}：绕开它的地方都跳不了（${s.map(x => x.where).join(' ')}）。`);
      for (const x of s.filter(x => x.can === 'no')) console.log(`注意：--skip ${id} 时 ${x.where} 跳不了，照样打。`);
    }
  }

  /** 用了 --skip 时，编译完说一句结果：跳过了绕开的步骤照样编得过，就是这个 kxbuild 编译时不再出这些问题 */
  skipResult(ok) {
    if (!this.skip.length) return;
    const s = this.skip.join(' '), v = kxbuildVersion();
    console.log(ok
      ? `跳过了绕开 ${s} 的步骤，照样编译成功：kxbuild ${v} 编译时不再出这些问题。`
      : `跳过了绕开 ${s} 的步骤，编译失败：kxbuild ${v} 可能还没修好其中的问题，也可能是别的原因，看上面的报错；一次只 --skip 一个能分清是哪个。`);
  }

  /** 编出来的 ipa */
  printIpas(dir) {
    for (const f of isDir(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.ipa')).sort() : []) console.log(`ipa：${path.join(dir, f)}`);
  }
}

/**
 * 各技术栈 build.mjs 的入口：解析参数，读本机设置和 app.conf，定下目录，读 prepare.mjs，再交给 flow 一步步做。
 *   BuildClass  这个技术栈的 Build；flow(b) 这个技术栈的步骤
 */
export function cli({ stackDir, usage, listApps, BuildClass, flow }, argv) {
  return runMain(async () => {
    const opts = parseArgs(argv, { stackDir, usage, listApps });
    if (!opts) return;
    loadLocalEnv();
    const confFile = path.join(stackDir, opts.app, 'app.conf');
    if (!fs.existsSync(confFile)) die(`没有这个项目：${opts.app}。用 node build.mjs --list 看有哪些。`);
    const b = new BuildClass({ stackDir, opts, conf: { SUBDIR: '', ...readConf(confFile) } });
    b.setupDirs();
    await b.loadPrepare();
    if (b.showSkips) { b.listSkips(); return; }
    await flow(b);
  });
}
