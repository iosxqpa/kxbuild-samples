// Butterfly 特有的步骤，由 flutter/build.mjs 引入。
import { needCmd } from '../../lib/common.mjs';

export function beforeDoctor(b) {
  // 依赖里的 Rust 代码指定了 Rust 版本，没装的话编译时报
  // Target build_hooks failed: Error: Building native assets failed.
  needCmd('rustup', '请先安装 rustup（https://rustup.rs）。');
  b.exec('rustup', ['toolchain', 'install', '1.100.1', '--profile', 'minimal', '-t', 'aarch64-apple-ios']);
}
