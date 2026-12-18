// ReadAny 特有的步骤，由 react-native/build.mjs 引入。
// react-native-static-server、react-native-screens 的改动在 patches/ 里；装依赖时的环境变量在 app.conf 的 INSTALL_ENV 里。
//
// 环境变量：
//   ONNXRUNTIME_NUPKG   已经下载好的 microsoft.ml.onnxruntime.1.24.3.nupkg，设了就不再下载
import fs from 'node:fs';
import path from 'node:path';
import { die, readIfExists } from '../../lib/common.mjs';
import { onnxruntimeCZip } from '../../lib/onnxruntime.mjs';

const ONNXRUNTIME_VERSION = '1.24.3';   // 和 JS 包 onnxruntime-react-native 的版本一致
const ONNXRUNTIME_NUPKG_SHA256 = 'e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb';

export function beforeDoctor(b) {
  // 阅读器页面 assets/reader/reader.html。上游的 preprebuild、preios 都先跑这一步。
  b.run('node', ['scripts/build-reader.js'], { cwd: b.appDir, fail: '生成阅读器页面失败' });
}

// onnxruntime-react-native 依赖的 onnxruntime-c 这个 Pod 只能从 download.onnxruntime.ai 下载，这个地址取不到。
// 改用微软发在 NuGet 上的 Microsoft.ML.OnnxRuntime 包做出来（lib/onnxruntime.mjs），再写一份只把下载地址换成这个 zip 的 podspec。
// 放在 CACHE_DIR/onnxruntime-c-<版本>/，几个工程、几份克隆可以共用。podspec 里写的是 zip 的绝对路径，CACHE_DIR 换了地方就重新做。
async function onnxruntimeCPod(b) {
  const dir = path.join(b.cacheDir, `onnxruntime-c-${ONNXRUNTIME_VERSION}`);
  const zip = path.join(dir, `pod-archive-onnxruntime-c-${ONNXRUNTIME_VERSION}.zip`);
  const spec = path.join(dir, 'onnxruntime-c.podspec.json');
  if (fs.existsSync(zip) && readIfExists(spec).includes(`"file://${zip}"`)) {
    console.log(`onnxruntime-c 已经有了：${dir}`);
    return spec;
  }
  await onnxruntimeCZip({ version: ONNXRUNTIME_VERSION, sha256: ONNXRUNTIME_NUPKG_SHA256, dir, zip });
  const podspec = {
    name: 'onnxruntime-c',
    version: ONNXRUNTIME_VERSION,
    authors: { 'ONNX Runtime': 'onnxruntime@microsoft.com' },
    license: { type: 'MIT', file: 'LICENSE' },
    homepage: 'https://github.com/microsoft/onnxruntime',
    source: { http: `file://${zip}` },
    summary: 'ONNX Runtime C/C++ Pod',
    platforms: { ios: '15.1', osx: '14.0' },
    vendored_frameworks: 'onnxruntime.xcframework',
    static_framework: true,
    weak_frameworks: ['CoreML'],
    source_files: 'Headers/*.h',
    preserve_paths: ['LICENSE'],
    description: 'A pod for the ONNX Runtime C/C++ library.',
    libraries: 'c++',
    pod_target_xcconfig: { OTHER_CPLUSPLUSFLAGS: '-fvisibility=hidden -fvisibility-inlines-hidden' },
  };
  fs.writeFileSync(spec, JSON.stringify(podspec, null, 2) + '\n');
  console.log(`onnxruntime-c 做好了：${spec}`);
  return spec;
}

export async function afterDoctor(b) {
  const spec = await onnxruntimeCPod(b);
  // prebuild 生成的 ios/Podfile 里，onnxruntime-react-native 那一段后面加一行，用上面那份 podspec。
  const podfile = path.join(b.appDir, 'ios/Podfile'), line = `  pod 'onnxruntime-c', :podspec => '${spec}'`;
  const text = fs.readFileSync(podfile, 'utf8');
  if (text.includes(line.trim())) {
    console.log('ios/Podfile 里已经有 onnxruntime-c');
  } else if (text.includes("pod 'onnxruntime-c'")) {
    // 以前的 podspec 放在别处（CACHE_DIR 换了地方）
    fs.writeFileSync(podfile, text.replace(/^ {2}pod 'onnxruntime-c', :podspec => .*$/gm, () => line));
    console.log(`ios/Podfile：onnxruntime-c 的 podspec 换成 ${spec}`);
  } else {
    if (!text.includes('@generated end onnxruntime-react-native')) die('ios/Podfile 里找不到 onnxruntime-react-native 那一段');
    fs.writeFileSync(podfile, text.split('\n').flatMap(l => (l.includes('@generated end onnxruntime-react-native') ? [l, line] : [l])).join('\n'));
    console.log(`ios/Podfile：加了 pod 'onnxruntime-c', :podspec => '${spec}'`);
  }
}
