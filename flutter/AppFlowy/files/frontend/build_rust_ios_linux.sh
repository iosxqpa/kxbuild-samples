#!/usr/bin/env bash
# 在 Linux 上用 kxbuild 自带的 clang 和 iPhoneOS SDK 把 dart-ffi 交叉编译到 iPhone 真机。
# 代替 `cargo make --profile production-ios-arm64 appflowy-core-dev-ios`（它用 cargo lipo，要 Mac）。
# 要求 PATH 上有 kxbuild、cargo、dart（编译用的那个 Flutter 带的）、protoc-gen-dart。
# 用法：bash build_rust_ios_linux.sh [cargo 的额外参数]   输出接在 CARGO_LOG 后面，不设就写到本目录的下一个 cargoN.log
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET=aarch64-apple-ios
DEPLOY=${DEPLOY:-13.0}

unset RUSTUP_TOOLCHAIN   # 用 rust-toolchain.toml 里指定的版本
KX_BIN="$(dirname "$(readlink -f "$(command -v kxbuild)")")"
export PATH="$KX_BIN:${CARGO_HOME:-$HOME/.cargo}/bin:${PUB_CACHE:-$HOME/.pub-cache}/bin:$PATH"
for c in cargo dart protoc-gen-dart; do
  command -v "$c" >/dev/null || { echo "找不到 $c" >&2; exit 1; }
done

TC="$(dirname "$(dirname "$("$KX_BIN/xcrun" --find clang)")")"   # kxbuild 的工具链 .../usr
SDK="$("$KX_BIN/xcrun" --sdk iphoneos --show-sdk-path)"
# 下面这些让 Rust 里夹带的 C 代码（rocksdb、sqlite、zstd）找到 clang 和 iPhone 的 SDK。Mac 上是自动找到的。
export IPHONEOS_DEPLOYMENT_TARGET="$DEPLOY"
export SDKROOT="$SDK"
export CC_aarch64_apple_ios="$TC/bin/clang"
export CXX_aarch64_apple_ios="$TC/bin/clang++"
export AR_aarch64_apple_ios="$TC/bin/llvm-ar"
export RANLIB_aarch64_apple_ios="$TC/bin/llvm-ranlib"
export CFLAGS_aarch64_apple_ios="-isysroot $SDK -target arm64-apple-ios${DEPLOY}"
export CXXFLAGS_aarch64_apple_ios="$CFLAGS_aarch64_apple_ios -stdlib=libc++"
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_apple_ios="-isysroot $SDK --target=arm64-apple-ios${DEPLOY}"
export LIBCLANG_PATH="$TC/lib"
export CARGO_TARGET_AARCH64_APPLE_IOS_LINKER="$TC/bin/clang"

# cargo make 本来会设的：各个 crate 的 build.rs 靠它们把 Dart 的 protobuf 和事件代码生成到 Flutter 工程里
export CARGO_MAKE_WORKING_DIRECTORY="$HERE"
export FLUTTER_FLOWY_SDK_PATH="appflowy_flutter/packages/appflowy_backend"
export RUST_LOG=info

cd "$HERE/rust-lib" || exit 1
if [ -z "${CARGO_LOG:-}" ]; then
  n=$(( $(ls "$HERE"/cargo*.log 2>/dev/null | sed 's/.*cargo\([0-9]*\)\.log/\1/' | sort -n | tail -1) + 1 ))
  CARGO_LOG="$HERE/cargo$n.log"
fi
LOG="$CARGO_LOG"
SECONDS=0
cargo build --release --target "$TARGET" --features dart --package=dart-ffi "$@" >> "$LOG" 2>&1
rc=$?
echo "$LOG exit=$rc ${SECONDS}s"
if [ $rc -eq 0 ]; then
  dst="$HERE/appflowy_flutter/packages/appflowy_backend/ios"
  cp "target/$TARGET/release/libdart_ffi.a" "$dst/libdart_ffi.a"
  cp dart-ffi/binding.h "$dst/Classes/binding.h"
  ls -la "$dst/libdart_ffi.a"
fi
exit $rc
