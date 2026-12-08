# NipaPlay-Reload 特有的步骤，由 build.sh 引入。

before_doctor() {
  # rust/rust-toolchain.toml 指定了 Rust 1.93.0
  need_cmd rustup "请先安装 rustup（https://rustup.rs）。"
  rustup toolchain install 1.93.0 --profile minimal -t aarch64-apple-ios
  # cpp_native/scripts/build_ios.sh 用 CMake 编 C++
  need_cmd cmake "请先安装 cmake。"
}

after_doctor() {
  # pod install 时 media_kit_video 用 make 下载播放内核，make 默认用 sh 跑，里面是 bash 的写法。
  # pod_install 在同一个 shell 里运行，这里 export 的变量它能看到。
  export MAKEFLAGS=SHELL=/bin/bash
}
