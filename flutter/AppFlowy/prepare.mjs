// AppFlowy 特有的步骤，由 flutter/build.mjs 引入。Rust 核心要十几分钟，生成代码要另一个版本的 Flutter。
// Rust 核心、多语言文件、生成代码都是 bash 脚本（files/ 里放进去的、上游自己的），要有 bash。
//
// 环境变量：
//   FLUTTER_3_27_4_ROOT   Flutter 3.27.4 的 SDK 目录，只用来生成代码。设了 FLUTTER_CMD_PREFIX 就不用设
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyEntry, copyTree, die, isExecutable, listFiles, needCmd } from '../../lib/common.mjs';

const CODEGEN_FLUTTER = '3.27.4';
const PUB = process.env.PUB_CACHE || path.join(os.homedir(), '.pub-cache');
const BACKEND = 'packages/appflowy_backend';

// 第一步：单独编 Rust 核心。官方的 cargo make appflowy-ios 里用 cargo lipo，要 Mac；这里直接 cargo build。
function rustCore(b) {
  const lib = path.join(b.appDir, BACKEND, 'ios/libdart_ffi.a');
  if (fs.existsSync(lib)) { console.log(`已经有了：${lib}`); return; }
  needCmd('rustup', '请先安装 rustup（https://rustup.rs）。');
  // 版本是上游 frontend/rust-toolchain.toml 指定的；只编 iPhone 真机这一个架构
  b.exec('rustup', ['toolchain', 'install', '1.85', '--profile', 'minimal', '-c', 'clippy', '-c', 'rustfmt', '-t', 'aarch64-apple-ios']);
  // 各个 crate 的 build.rs 要用 protoc-gen-dart 生成 Dart 的 protobuf 代码（版本同上游 scripts/makefile/protobuf.toml）
  if (!isExecutable(path.join(PUB, 'bin/protoc-gen-dart'))) b.run('dart', ['pub', 'global', 'activate', 'protoc_plugin', '21.1.2']);
  const log = b.nextLog('cargo');
  console.log(`编 Rust 核心（输出在 ${log}）`);
  b.run('bash', [path.join(b.srcDir, 'frontend/build_rust_ios_linux.sh')], { env: { CARGO_LOG: log }, fail: `Rust 核心没编过，看 ${log}` });
}

// 生成的 *.g.dart、*.freezed.dart（lib/generated/、.dart_tool/、appflowy_backend 里的不算），相对于 app
const generated = app => ['lib', 'packages'].flatMap(top => listFiles(path.join(app, top)).map(f => `${top}/${f}`))
  .filter(f => /\.(g|freezed)\.dart$/.test(f) && !f.startsWith('lib/generated/') && !f.includes('/.dart_tool/') && !f.startsWith(`${BACKEND}/`));

// 第三步：生成代码（*.g.dart、*.freezed.dart），仓库里不带。
// 项目用的代码生成器读不了新版 Dart，用编译的 Flutter 生成会报
//   E freezed on lib/colorscheme/colorscheme.dart: Exception: Missing implementation of visitDotShorthandPropertyAccess
// 所以另开一份没改过的源码，用 Flutter 3.27.4 在里面生成，再把生成的文件拷回来。
function generateCode(b) {
  // 多语言文件和图标：编译用的 Flutter 就能生成
  const l10n = b.nextLog('gen_l10n'), svg = b.nextLog('gen_svg');
  const msg = `多语言文件或图标没生成出来，看 ${l10n}、${svg}`, frontend = path.join(b.srcDir, 'frontend');
  b.run('bash', ['scripts/code_generation/language_files/generate_language_files.sh'], { cwd: frontend, log: l10n, fail: msg });
  b.run('bash', ['scripts/code_generation/flowy_icons/generate_flowy_icons.sh'], { cwd: frontend, log: svg, fail: msg });
  if (!['locale_keys', 'flowy_svgs'].every(n => fs.existsSync(path.join(b.appDir, `lib/generated/${n}.g.dart`)))) die(msg);

  if (fs.existsSync(path.join(b.appDir, '.codegen-done'))) { console.log('生成的代码已经有了'); return; }
  const cg = `${b.srcDir}-codegen`, app = path.join(cg, 'frontend/appflowy_flutter');
  if (!fs.existsSync(cg)) b.exec('git', ['-C', b.srcDir, 'worktree', 'add', '--detach', cg, b.conf.COMMIT]);
  // Rust 那一步生成的 Dart 代码（protobuf、事件）也要在，生成器要读它们
  for (const d of ['protobuf', 'dispatch']) copyTree(path.join(b.appDir, BACKEND, 'lib', d), path.join(app, BACKEND, 'lib', d));
  const log = b.nextLog('gen_freezed');
  console.log(`用 Flutter ${CODEGEN_FLUTTER} 生成代码（几分钟，输出在 ${log}）`);
  b.runFlutter(CODEGEN_FLUTTER, 'FLUTTER_3_27_4_ROOT', 'bash', ['scripts/code_generation/generate.sh'], {
    cwd: path.join(cg, 'frontend'), log, fail: `生成代码失败，看 ${log}`,
  });
  const files = generated(app);
  if (files.length <= 100) die(`只生成了 ${files.length} 个文件，不对，看 ${log}`);
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(b.appDir, f)), { recursive: true });
    copyEntry(path.join(app, f), path.join(b.appDir, f));
  }
  fs.writeFileSync(path.join(b.appDir, '.codegen-done'), '');
  console.log(`生成了 ${files.length} 个文件，拷回 ${b.appDir}`);
}

// 两个依赖各缺一个新 Flutter 要求的成员，升级也解决不了，直接改缓存里的源码。
function patchDeps(b) {
  // Error: The non-abstract class 'DeltaTextInputService' is missing implementations for these members: TextInputClient.onFocusReceived
  b.patchDep(path.join(PUB, 'git/appflowy-editor-470c4e77c71b63f693ce0923a927afcd667d6f3b'), path.join(b.confDir, 'appflowy-editor.patch'),
    'lib/src/editor/editor_component/service/ime/delta_input_service.dart', 'onFocusReceived');
  // Error: The non-abstract class 'CachedNetworkImage' is missing implementations for these members: NetworkImage.webHtmlElementStrategy
  b.patchDep(path.join(PUB, 'hosted/pub.dev/cross_cache-0.0.6'), path.join(b.confDir, 'cross_cache.patch'),
    'lib/src/cached_network_image.dart', 'webHtmlElementStrategy');
}

export const beforeDoctor = rustCore;
export const afterDoctor = [patchDeps, generateCode];
