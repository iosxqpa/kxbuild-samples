# Saber 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 依赖里的 Rust 代码（super_native_extensions 等）指定了 Rust 版本，没装的话编译时报
  # toolchain '1.97.1-x86_64-unknown-linux-gnu' is not installed
  need_cmd rustup "请先安装 rustup（https://rustup.rs）。"
  rustup toolchain install 1.97.1 --profile minimal -t aarch64-apple-ios
}
