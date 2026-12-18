// animeko 特有的步骤，由 kotlin-multiplatform/build.mjs 引入。
// project.patch 改的是 app/shared/application/build.gradle.kts 和 build-logic：去掉「只在 macOS 上才加 CocoaPods」的判断，
// 让 Kotlin 的 CocoaPods 插件只在 macOS 上运行的几个任务照常运行，补上 Sentry 插件只在 macOS 上加的 Pod，
// 链接前写一个空的 SwiftPM 链接参数文件，把本机的 spec 仓库排在 CocoaPods 主仓库前面。
//
// 环境变量：
//   ONNXRUNTIME_NUPKG   已经下载好的 microsoft.ml.onnxruntime.1.22.0.nupkg，设了就不再下载
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exec, isDir, readIfExists, setLine } from '../../lib/common.mjs';
import { onnxruntimeCZip } from '../../lib/onnxruntime.mjs';
import { ZipWriter } from '../../lib/zip.mjs';

export function beforeDoctor(b) {
  // 上游默认不编 iOS，要在 local.properties 里打开（docs/contributing/setup.md 的「构建 iOS」）
  // Gradle 自己（daemon）要跑在 Java 25 上（build-logic 编出来的插件要 25）：不靠 JAVA_HOME（VS Code 里会被换成 shell 里的），
  // 让 Gradle 从已知的 JDK 里挑一个 25。JDK 的位置写在 ~/.gradle/gradle.properties 的 org.gradle.java.installations.paths
  // 上游这个文件里的设置都注释掉了，在末尾加一行
  const djvm = path.join(b.appDir, 'gradle/gradle-daemon-jvm.properties');
  const text = readIfExists(djvm);
  if (!/^toolchainVersion=25$/m.test(text)) fs.writeFileSync(djvm, `${text}${text && !text.endsWith('\n') ? '\n' : ''}toolchainVersion=25\n`);
  console.log('gradle/gradle-daemon-jvm.properties：toolchainVersion=25');
  setLocalProperty(b, 'ani.enable.ios', 'true');
  setLocalProperty(b, 'ani.build.framework', 'true');
  // 下面 onnxruntimeSpecRepo 做的 spec 仓库，project.patch 里让 Kotlin 生成的 Podfile 先查它
  setLocalProperty(b, 'ani.ios.podSpecRepo', `file://${specRepo(b)}`);
}

// 往 local.properties 里设一项，已经有就换掉
function setLocalProperty(b, key, value) {
  setLine(path.join(b.appDir, 'local.properties'), `${key}=`, `${key}=${value}`);
  console.log(`local.properties：${key}=${value}`);
}

// App 用 onnxruntime 在手机上识别片源网站的图片验证码（设置里「自动识别验证码」，默认打开）。
// 它要的两个 Pod onnxruntime-objc、onnxruntime-c 只能从 download.onnxruntime.ai 下载，这个地址取不到。
// onnxruntime-c 改用微软发在 NuGet 上的 Microsoft.ML.OnnxRuntime 包里的 onnxruntime.xcframework（lib/onnxruntime.mjs），
// onnxruntime-objc 是源码，取 GitHub 上同一版本的 objectivec/；都按 CocoaPods 上同一版本的 podspec 要的样子打成 zip，
// podspec（pods/ 里，只把下载地址换成这个 zip）放在 CACHE_DIR/<Pod>-<版本>/：App 的 Podfile 里用 :podspec 指定它们；
// Kotlin 的 CocoaPods 插件自己生成的 Podfile 改不了 pod 的写法，再把这两份 podspec 放进一个本机的 spec 仓库（git），让它先查这里。
const ONNXRUNTIME_VERSION = '1.22.0';   // gradle/libs.versions.toml 的 onnxruntime
const ONNXRUNTIME_NUPKG_SHA256 = 'd571e63a2329baacb713f441e65ad75284de354db6e1ac435fe4bebbb417986a';

const specRepo = b => path.join(b.cacheDir, 'cocoapods-specs');
const podDir = (b, pod) => path.join(b.cacheDir, `${pod}-${ONNXRUNTIME_VERSION}`);
const podSpec = (b, pod) => path.join(podDir(b, pod), `${pod}.podspec.json`);
const podZip = (b, pod) => path.join(podDir(b, pod), `pod-archive-${pod}-${ONNXRUNTIME_VERSION}.zip`);

// 写 podspec：pods/<Pod>.podspec.json 里的 @ZIP@ 换成 zip 的绝对路径
function writeSpec(b, pod) {
  fs.writeFileSync(podSpec(b, pod), fs.readFileSync(path.join(b.confDir, 'pods', `${pod}.podspec.json`), 'utf8').replaceAll('@ZIP@', podZip(b, pod)));
}

async function onnxruntimeCPod(b) {
  const pod = 'onnxruntime-c';
  if (!fs.existsSync(podZip(b, pod))) {
    await onnxruntimeCZip({ version: ONNXRUNTIME_VERSION, sha256: ONNXRUNTIME_NUPKG_SHA256, dir: podDir(b, pod), zip: podZip(b, pod) });
  }
  writeSpec(b, pod);
  console.log(`${pod}：${podDir(b, pod)}`);
}

function onnxruntimeObjcPod(b) {
  const pod = 'onnxruntime-objc', dir = podDir(b, pod), src = path.join(dir, 'src');
  if (!fs.existsSync(podZip(b, pod))) {
    fs.mkdirSync(dir, { recursive: true });
    fs.rmSync(src, { recursive: true, force: true });
    b.exec('git', ['clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', '-b', `v${ONNXRUNTIME_VERSION}`, '-c', 'advice.detachedHead=false',
      'https://github.com/microsoft/onnxruntime.git', src], { fail: `取不到 microsoft/onnxruntime v${ONNXRUNTIME_VERSION}` });
    b.exec('git', ['-C', src, 'sparse-checkout', 'set', 'objectivec']);
    const w = new ZipWriter();
    w.addPath(path.join(src, 'LICENSE'));
    w.addPath(path.join(src, 'objectivec'));
    w.write(podZip(b, pod));
    fs.rmSync(src, { recursive: true, force: true });
  }
  writeSpec(b, pod);
  console.log(`${pod}：${dir}`);
}

// 本机的 spec 仓库：Specs/<Pod>/<版本>/<Pod>.podspec.json，提交一次。CocoaPods 第一次用时克隆到 ~/.cocoapods/repos/ 下，
// podspec 变了就提交，并更新那份克隆
function onnxruntimeSpecRepo(b) {
  const repo = specRepo(b), git = (args, o) => exec('git', ['-C', repo, ...args], o);
  fs.mkdirSync(repo, { recursive: true });
  if (!isDir(path.join(repo, '.git'))) git(['init', '-q']);
  for (const pod of ['onnxruntime-c', 'onnxruntime-objc']) {
    const d = path.join(repo, 'Specs', pod, ONNXRUNTIME_VERSION);
    fs.mkdirSync(d, { recursive: true });
    fs.copyFileSync(podSpec(b, pod), path.join(d, path.basename(podSpec(b, pod))));
  }
  git(['add', '-A']);
  const changed = git(['diff', '--cached', '--quiet'], { quiet: true, check: false }).code !== 0;
  const hasHead = git(['rev-parse', '-q', '--verify', 'HEAD'], { stdout: 'ignore', quiet: true, check: false }).code === 0;
  if (changed || !hasHead) {
    git(['-c', 'user.name=kxbuild-samples', '-c', 'user.email=kxbuild-samples@localhost', 'commit', '-qm', `onnxruntime ${ONNXRUNTIME_VERSION}`]);
    const repos = path.join(os.homedir(), '.cocoapods/repos');
    const clone = (isDir(repos) ? fs.readdirSync(repos).sort() : []).map(d => path.join(repos, d))
      .find(d => readIfExists(path.join(d, '.git/config')).includes(repo));
    if (clone) exec('git', ['-C', clone, 'pull', '-q']);
  }
  console.log(`spec 仓库：${repo}`);
}

export async function beforePod(b) {
  await onnxruntimeCPod(b);
  onnxruntimeObjcPod(b);
  onnxruntimeSpecRepo(b);
  // Podfile 里指定用这两份 podspec（已经有了就换成现在的路径）：加在 pod 'Sentry' 那一行后面
  const podfile = path.join(b.appDir, b.iosDir, 'Podfile');
  let lines = fs.readFileSync(podfile, 'utf8').split('\n');
  for (const pod of ['onnxruntime-objc', 'onnxruntime-c']) {
    lines = lines.filter(l => !l.startsWith(`  pod '${pod}', :podspec => `))
      .flatMap(l => (l.startsWith("  pod 'Sentry'") ? [l, `  pod '${pod}', :podspec => '${podSpec(b, pod)}'`] : [l]));
  }
  fs.writeFileSync(podfile, lines.join('\n'));
  console.log(`Podfile：onnxruntime-c、onnxruntime-objc 用 ${b.cacheDir} 里的 podspec`);

  // 上游的 :app:ios:podInstall 在 pod install 之前做的几步：生成共享模块的 podspec 和一个空的 framework（pod install 要它在），
  // 往 Info.plist 写版本号；再把 FFmpeg 的 MediampFFmpegKit.xcframework 放进 iOS 工程（上游打包前的 syncMediampFfmpegAppleRuntimeForXcode）
  b.gradle(':app:shared:application:podspec', ':app:shared:application:generateDummyFramework', ':app:ios:patchInfoPlist',
    ':app:ios:syncMediampFfmpegAppleRuntimeForXcode');
}
