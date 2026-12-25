// HackerNews 特有的步骤，由 dotnet-maui/build.mjs 引入。
import { die } from '../../lib/common.mjs';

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

export const beforeDoctor = [needSentimentEndpoint];
