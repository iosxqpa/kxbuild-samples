// onnxruntime-c 这个 Pod 只能从 download.onnxruntime.ai 下载，这个地址取不到。改用微软发在 NuGet 上的
// Microsoft.ML.OnnxRuntime 包，它里面有 iOS 的 onnxruntime.xcframework（runtimes/ios/native/onnxruntime.xcframework.zip），
// 按 CocoaPods 上同一版本的 podspec 要的样子（LICENSE、Headers/、onnxruntime.xcframework）打成 zip。
// react-native/ReadAny、kotlin-multiplatform/animeko 的 prepare.mjs 用它。
import fs from 'node:fs';
import path from 'node:path';
import { die, download, sha256File } from './common.mjs';
import { readZip, ZipWriter } from './zip.mjs';

/**
 * 做 onnxruntime-c 的 zip：下载 NuGet 包（放在 dir 里；设了环境变量 ONNXRUNTIME_NUPKG 就用那个文件，不下载），
 * 核对 sha256，取出 xcframework 和 LICENSE，Headers/ 从 ios-arm64 的 framework 里拷一份，写成 zip。
 */
export async function onnxruntimeCZip({ version, sha256, dir, zip }) {
  fs.mkdirSync(dir, { recursive: true });
  const nupkg = process.env.ONNXRUNTIME_NUPKG || path.join(dir, `microsoft.ml.onnxruntime.${version}.nupkg`);
  if (!fs.existsSync(nupkg)) {
    const url = `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${version}/microsoft.ml.onnxruntime.${version}.nupkg`;
    console.log(`下载 ${url}（约 120 MB）`);
    await download(url, nupkg);
  }
  if (sha256File(nupkg) !== sha256) die(`${nupkg} 的 sha256 不对，删掉它再运行。`);
  const outer = readZip(nupkg);
  const inner = readZip(outer.read('runtimes/ios/native/onnxruntime.xcframework.zip'));
  const w = new ZipWriter();
  w.addFile('LICENSE', outer.read('LICENSE'));
  const H = 'onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers/';
  w.addDir('Headers');
  for (const e of inner.entries) if (e.name.startsWith(H) && e.name !== H) w.addRaw({ ...e, name: `Headers/${e.name.slice(H.length)}` });
  for (const e of inner.entries) w.addRaw(e);
  w.write(zip);
}
