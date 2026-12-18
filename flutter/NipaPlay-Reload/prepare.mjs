// NipaPlay-Reload 特有的步骤，由 flutter/build.mjs 引入。
import { needCmd } from '../../lib/common.mjs';

export function beforeDoctor(b) {
  // rust/rust-toolchain.toml 指定了 Rust 1.93.0
  needCmd('rustup', '请先安装 rustup（https://rustup.rs）。');
  b.exec('rustup', ['toolchain', 'install', '1.93.0', '--profile', 'minimal', '-t', 'aarch64-apple-ios']);
  // cpp_native/scripts/build_ios.sh 用 CMake 编 C++
  needCmd('cmake', '请先安装 cmake。');
}

export function afterDoctor() {
  // pod install 时 media_kit_video 用 make 下载播放内核，make 默认用 sh 跑，里面是 bash 的写法。
  // 设在这个进程的环境变量里，接下来的 pod install 能看到。
  process.env.MAKEFLAGS = 'SHELL=/bin/bash';
}
