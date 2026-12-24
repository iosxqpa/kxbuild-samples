// HackerNews 特有的步骤，由 dotnet-maui/build.mjs 引入。
import path from 'node:path';
import fs from 'node:fs';
import { die, editFile, kxbuildWorkaround } from '../../lib/common.mjs';

// 工程的 TargetFrameworks 写的是 $(NetVersion)-ios;…，NetVersion 定义在 src/Directory.Build.props（补丁改成了 net11.0）。
// kxbuild doctor、kxbuild build 不展开它，报 This .NET project does not target iOS，换成字面的版本。
const TFMS = /<TargetFrameworks>([^<]*)<\/TargetFrameworks>/;

function netVersion(b) {
  const props = fs.readFileSync(path.join(b.appDir, '..', 'Directory.Build.props'), 'utf8');
  const v = props.match(/<NetVersion>([^<]+)<\/NetVersion>/)?.[1];
  if (!v) throw new Error('src/Directory.Build.props 里没有 NetVersion');
  return v;
}

function expandNetVersion(b) {
  const v = netVersion(b);
  const f = path.join(b.appDir, b.conf.CSPROJ);
  editFile(f, s => s.replace(TFMS, (m, tfms) => `<TargetFrameworks>${tfms.replaceAll('$(NetVersion)', v)}</TargetFrameworks>`));
  console.log(`${b.conf.CSPROJ}：TargetFrameworks 里的 $(NetVersion) 换成 ${v}`);
}

function restoreNetVersion(b) {
  const v = netVersion(b);
  const f = path.join(b.appDir, b.conf.CSPROJ);
  editFile(f, s => s.replace(TFMS, (m, tfms) => `<TargetFrameworks>${tfms.replaceAll(`${v}-`, '$(NetVersion)-')}</TargetFrameworks>`));
}

// 额外补丁 qwen-sentiment 让标题的情感分析调百炼（DashScope）的通义千问。接口地址和 key 在编译时从环境变量读进程序集：
//   SENTIMENT_BASE_URL  自己的代理（它替 App 加上 key），例如 http://192.168.0.100:20017/v1/；App 里就不放 key
//   DASHSCOPE_API_KEY   没有代理时直连百炼用的 key，会编进 App
// 两个都没设的话照样编得过，只是每条标题前面都没有表情，所以先停下来说清楚。
function needSentimentEndpoint(b) {
  if (!(b.extraAll || b.extra.includes('qwen-sentiment'))) return;
  const url = process.env.SENTIMENT_BASE_URL, key = process.env.DASHSCOPE_API_KEY;
  if (!url && !key) die('打了额外补丁 qwen-sentiment，要先设环境变量 SENTIMENT_BASE_URL（自己的代理）或 DASHSCOPE_API_KEY（百炼的 API Key），编译时写进 App');
  console.log(`qwen-sentiment：${url ? `接口地址 ${url}` : '直连百炼'}${key ? '，带 DASHSCOPE_API_KEY 里的 key' : '，App 里不放 key'}`);
}

export const beforeDoctor = [
  needSentimentEndpoint,
  kxbuildWorkaround('dotnet-tfm-property-not-expanded', expandNetVersion, restoreNetVersion),
];
