// dotnet-podcasts 特有的步骤，由 dotnet-maui/build.mjs 引入。
// App 的数据来自仓库里的服务端，地址写死在 src/Mobile/Config.cs 的 APIUrl（http://localhost:5003/，手机上的 localhost 是手机自己）。
// 仓库 README 里写的官方部署已经没有了；同目录的 server.mjs 是一个最小的服务端，手机连它要用这台电脑的局域网地址。
//
// 环境变量：
//   PODCASTS_API   App 连的服务端地址，例如 http://192.168.0.100:5003/；不设就是原来的地址
import path from 'node:path';
import { editFile } from '../../lib/common.mjs';

const ORIGINAL = 'public static string APIUrl = $"{Base}:5003/";';

export function beforeDoctor(b) {
  const api = process.env.PODCASTS_API?.replace(/\/*$/, '/');
  const line = api ? `public static string APIUrl = "${api}";` : ORIGINAL;
  editFile(path.join(b.appDir, 'Config.cs'), s => s.replace(/public static string APIUrl = [^\r\n]*;/, line));
  console.log(`Config.cs：${line}${api ? '' : '（没设 PODCASTS_API，用原来的地址）'}`);
}
