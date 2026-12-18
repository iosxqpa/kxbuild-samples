// RustDesk 特有的步骤，由 flutter/build.mjs 引入。很长：6 个 C/C++ 库、桥接代码、Rust 库都要在 doctor 之前备好。
// 交叉编译的几个脚本（files/ios-linux/、上游 .github/patches/ 里的）是 bash 写的，要有 bash。
//
// 环境变量：
//   VCPKG_ROOT            vcpkg 的目录。不设就克隆到 CACHE_DIR/vcpkg（官方 CI 用的那个提交）
//   RUSTDESK_BRIDGE_DIR   已经有桥接代码（6 个文件，按仓库里的相对路径放）的目录，设了就从这里拷；
//                         不设就用本仓库带的那一份 flutter/rustdesk/bridge/（只对 app.conf 里的那个提交有效）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { editFile, exec, isDir, isExecutable, needCmd, readIfExists, which } from '../../lib/common.mjs';
import { extractZip } from '../../lib/zip.mjs';

const VCPKG_COMMIT = '9e593bb18ea69cc5095e012465dcd675a822ed0d';   // 上游 .github/workflows/flutter-build.yml 的 VCPKG_COMMIT_ID
const RUST_VERSION = '1.75';                                        // 同一个文件的 RUST_VERSION
const BRIDGE_FILES = [
  'src/bridge_generated.rs',
  'src/bridge_generated.io.rs',
  'flutter/lib/generated_bridge.dart',
  'flutter/lib/generated_bridge.freezed.dart',
  'flutter/macos/Runner/bridge_generated.h',
  'flutter/ios/Runner/bridge_generated.h',
];
const CARGO_HOME = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
const PUB = process.env.PUB_CACHE || path.join(os.homedir(), '.pub-cache');

// 第 0 步：官方给 Flutter 3.44 准备的补丁脚本（DialogTheme、TabBarTheme 改名，升 extended_text、google_fonts）。
function flutter344Patches(b) {
  if (readIfExists(path.join(b.appDir, 'lib/common.dart')).includes('dialogTheme: DialogThemeData(')) {
    console.log('官方的 Flutter 3.44 补丁已经打过');
  } else {
    b.exec('bash', ['.github/patches/apply_flutter_3.44_source_patches.sh'], { cwd: b.srcDir, stdout: 'ignore' });
    console.log('官方的 Flutter 3.44 补丁打上了');
  }
}

// 第 1 步：用 vcpkg 把 aom、libjpeg-turbo、opus、libvpx、libyuv、ffmpeg 编成 iPhone 的。
function vcpkgLibs(b) {
  if (!process.env.VCPKG_ROOT) {
    const root = process.env.VCPKG_ROOT = path.join(b.cacheDir, 'vcpkg');
    if (!isExecutable(path.join(root, 'vcpkg'))) {
      // 要完整的历史：vcpkg 按 vcpkg.json 里的基线从 git 历史里取各个库的版本
      if (!isDir(path.join(root, '.git'))) b.exec('git', ['clone', 'https://github.com/microsoft/vcpkg', root]);
      b.exec('git', ['-C', root, 'checkout', '-q', VCPKG_COMMIT]);
      b.exec(path.join(root, 'bootstrap-vcpkg.sh'), ['-disableMetrics']);
    }
  }
  const root = process.env.VCPKG_ROOT, installed = path.join(root, 'installed/arm64-ios');
  b.exec('bash', [path.join(b.srcDir, 'ios-linux/setup.sh')]);
  if (['libavcodec.a', 'libyuv.a'].every(f => fs.existsSync(path.join(installed, 'lib', f)))) {
    console.log(`6 个库已经在 ${installed} 里`);
    return;
  }
  needCmd('nasm', 'sudo apt install nasm');
  needCmd('cmake', 'sudo apt install cmake');
  needCmd('ninja', 'sudo apt install ninja-build');
  const log = b.nextLog('vcpkg');
  console.log(`vcpkg install（输出在 ${log}）`);
  b.exec(path.join(root, 'vcpkg'), ['install', '--triplet', 'arm64-ios', `--overlay-triplets=${b.srcDir}/ios-linux/triplets`, `--x-install-root=${root}/installed`], {
    cwd: b.srcDir, log, env: { PATH: `${b.srcDir}/ios-linux/bin${path.delimiter}${process.env.PATH}` },
    fail: `vcpkg install 失败，看 ${log}；各个库自己的日志在 ${root}/buildtrees/<库>/`,
  });
}

// 第 2 步：Dart 和 Rust 之间的桥接代码（6 个文件）。
function bridgeCode(b) {
  if (BRIDGE_FILES.every(f => fs.existsSync(path.join(b.srcDir, f)))) { console.log('桥接代码已经有了'); return; }

  // 仓库里带了一份编过的那一次用的桥接代码（flutter/rustdesk/bridge/），没指定别的目录就用它
  let dir = process.env.RUSTDESK_BRIDGE_DIR;
  if (!dir && readIfExists(path.join(b.confDir, 'bridge/COMMIT')).replace(/\n+$/, '') === b.conf.COMMIT) dir = path.join(b.confDir, 'bridge');
  if (dir) {
    for (const f of BRIDGE_FILES) fs.copyFileSync(path.join(dir, f), path.join(b.srcDir, f));
    console.log(`桥接代码从 ${dir} 拷过来了`);
    return;
  }

  // 办法一：从官方 CI 下载同一个提交的产物。要装 gh 并登录；产物会过期。
  if (which('gh')) {
    const id = exec('gh', ['api', 'repos/rustdesk/rustdesk/actions/artifacts?name=bridge-artifact-flutter-3.44&per_page=100', '--paginate',
      '--jq', `.artifacts[] | select(.expired == false and .workflow_run.head_sha == "${b.conf.COMMIT}") | .id`],
    { capture: true, quiet: true, check: false }).out.split('\n')[0].trim();
    if (id) {
      const zip = path.join(b.srcDir, 'bridge-artifact.zip');
      b.exec('gh', ['api', `repos/rustdesk/rustdesk/actions/artifacts/${id}/zip`], { stdout: zip });
      extractZip(zip, b.srcDir);
      console.log(`桥接代码从官方 CI 下载了（产物 ${id}）`);
      return;
    }
    console.log('官方 CI 上已经没有这个提交的桥接代码产物（过期了），改成自己生成。');
  }

  // 办法二：照官方 .github/workflows/bridge.yml 自己生成。这条路没有验证过。
  // 官方是在 Flutter 3.44.9 上生成的，这里用的是编译用的 Flutter。还要系统里有 libclang-dev、llvm-dev。
  b.exec('cargo', [`+${RUST_VERSION}`, 'install', 'cargo-expand', '--version', '1.0.95', '--locked']);
  b.exec('cargo', [`+${RUST_VERSION}`, 'install', 'flutter_rust_bridge_codegen', '--version', '1.80.1', '--features', 'uuid', '--locked']);
  b.run('flutter', ['pub', 'get'], { cwd: b.appDir });
  b.run(path.join(CARGO_HOME, 'bin/flutter_rust_bridge_codegen'), [
    '--rust-input', './src/flutter_ffi.rs',
    '--dart-output', './flutter/lib/generated_bridge.dart',
    '--c-output', './flutter/macos/Runner/bridge_generated.h',
  ], { cwd: b.srcDir });
  fs.copyFileSync(path.join(b.srcDir, 'flutter/macos/Runner/bridge_generated.h'), path.join(b.srcDir, 'flutter/ios/Runner/bridge_generated.h'));
}

// 第 3 步：Rust 库 liblibrustdesk.a。
function rustLib(b) {
  const lib = path.join(b.srcDir, 'target/aarch64-apple-ios/release/liblibrustdesk.a');
  if (fs.existsSync(lib)) { console.log(`已经有了：${lib}`); return; }
  needCmd('rustup', '请先安装 rustup（https://rustup.rs）。');
  b.exec('rustup', ['toolchain', 'install', RUST_VERSION, '--profile', 'minimal', '-c', 'rustfmt', '-t', 'aarch64-apple-ios']);

  // 有一部分代码要先给编译用的电脑编一份，它要 OpenSSL 的开发文件。系统里没装就下载 libssl-dev 的包解开用，不装进系统。
  // 没有的话报：failed to run custom build command for openssl-sys / Could not find openssl via pkg-config
  const ossl = path.join(b.srcDir, 'ios-linux/host-openssl');
  if (exec('pkg-config', ['--exists', 'openssl'], { quiet: true, check: false }).code !== 0 && !isDir(path.join(ossl, 'root'))) {
    needCmd('apt-get', '系统里没有 OpenSSL 的开发文件，请自己装上（Debian、Ubuntu 是 libssl-dev）。');
    const debDir = path.join(ossl, 'deb');
    fs.mkdirSync(debDir, { recursive: true });
    b.exec('apt-get', ['download', 'libssl-dev'], { cwd: debDir });
    for (const deb of fs.readdirSync(debDir).filter(f => /^libssl-dev_.*\.deb$/.test(f))) b.exec('dpkg-deb', ['-x', path.join(debDir, deb), path.join(ossl, 'root')]);
    // 和架构有关的两个头文件（opensslconf.h、configuration.h）在包里放在另一个目录，拷到一起，
    // 不然报 fatal error: openssl/opensslconf.h: No such file or directory
    const arch = path.join(ossl, 'root/usr/include/x86_64-linux-gnu/openssl');
    for (const h of fs.readdirSync(arch).filter(f => f.endsWith('.h'))) fs.copyFileSync(path.join(arch, h), path.join(ossl, 'root/usr/include/openssl', h));
  }

  // 硬件编解码库 hwcodec 的 build.rs 用 #[cfg(target_os = "linux")] 判断「是不是 Linux」，判断的是编译用的电脑，
  // 于是给 iPhone 编时带上了 Linux 的源文件，报 'sys/prctl.h' file not found。改成判断目标系统。
  b.exec('cargo', [`+${RUST_VERSION}`, 'fetch', '--locked', '--target', 'aarch64-apple-ios'], { cwd: b.srcDir });
  const checkouts = path.join(CARGO_HOME, 'git/checkouts');
  const fixed = 'if target_os == "linux" {';
  for (const d of isDir(checkouts) ? fs.readdirSync(checkouts).filter(d => d.startsWith('hwcodec-')).sort() : []) {
    const hw = path.join(checkouts, d, 'ec38eba');
    if (!isDir(hw)) continue;
    if (!readIfExists(path.join(hw, 'build.rs')).includes(fixed)) {
      b.patchDep(hw, path.join(b.confDir, 'hwcodec-build-rs.patch'), 'build.rs', fixed);
      b.exec('cargo', [`+${RUST_VERSION}`, 'clean', '-p', 'hwcodec', '--release', '--target', 'aarch64-apple-ios'], { cwd: b.srcDir, quiet: true, check: false });
    } else {
      console.log('hwcodec 的 build.rs 已经改过');
    }
  }

  // 和官方同一条命令：cargo build --locked --features flutter,hwcodec --release --target aarch64-apple-ios --lib
  const log = b.nextLog('cargo');
  console.log(`编 Rust 库（输出在 ${log}）`);
  b.exec('bash', [path.join(b.srcDir, 'ios-linux/build_rust.sh')], { env: { CARGO_LOG: log, RUST: RUST_VERSION }, fail: `Rust 库没编过，看 ${log}` });
}

export const beforeDoctor = [flutter344Patches, vcpkgLibs, bridgeCode, rustLib];

export function afterDoctor() {
  // sqflite 2.2.0 的头文件里写的是小写的 fmdb/FMDB.h，框架叫 FMDB。Mac 不分大小写，Linux 分：
  // SqfliteImport.h:16:9: error: 'fmdb/FMDB.h' file not found
  const h = path.join(PUB, 'hosted/pub.dev/sqflite-2.2.0/ios/Classes/SqfliteImport.h');
  if (fs.existsSync(h)) editFile(h, s => s.replaceAll('#import <fmdb/FMDB.h>', '#import <FMDB/FMDB.h>'));
}
