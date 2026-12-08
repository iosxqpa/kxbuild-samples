# Butterfly 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 依赖里的 Rust 代码指定了 Rust 版本，没装的话编译时报
  # Target build_hooks failed: Error: Building native assets failed.
  need_cmd rustup "请先安装 rustup（https://rustup.rs）。"
  rustup toolchain install 1.100.1 --profile minimal -t aarch64-apple-ios
}
