#!/usr/bin/env bash
# 在 Linux 上用 kxbuild 自带的 clang 和 iPhoneOS SDK 把 liblibrustdesk.a 交叉编译到 iPhone 真机。
# 代替 flutter/ios_arm64.sh（官方在 Mac 上跑）。先运行过 setup.sh。
# 用法：VCPKG_ROOT=<vcpkg 目录> bash ios-linux/build_rust.sh [cargo 的额外参数]
# 环境变量：FEATURES（默认 flutter,hwcodec）、RUST（默认 1.75）、DEPLOY（默认 15.0）。
# 输出接在 CARGO_LOG 后面，不设就写到仓库根的下一个 cargoN.log。
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; ROOT="$(dirname "$HERE")"
: "${VCPKG_ROOT:?先设 VCPKG_ROOT（vcpkg 的目录）}"
[ -e "$HERE/toolchain-bin" ] || { echo "先运行 ios-linux/setup.sh" >&2; exit 1; }
TARGET=aarch64-apple-ios
DEPLOY=${DEPLOY:-15.0}
FEATURES=${FEATURES:-flutter,hwcodec}
RUST=${RUST:-1.75}
unset RUSTUP_TOOLCHAIN
TC="$(readlink -f "$HERE/toolchain-bin")"
SDK="$(readlink -f "$HERE/iPhoneOS.sdk")"
export PATH="$HERE/bin:$(dirname "$(readlink -f "$HERE/kx-xcrun")"):$HOME/.cargo/bin:$PATH"
export VCPKG_ROOT
export IPHONEOS_DEPLOYMENT_TARGET="$DEPLOY"
export SDKROOT="$SDK"
export CC_aarch64_apple_ios="$TC/clang"
export CXX_aarch64_apple_ios="$TC/clang++"
export AR_aarch64_apple_ios="$TC/llvm-ar"
export RANLIB_aarch64_apple_ios="$TC/llvm-ranlib"
export CFLAGS_aarch64_apple_ios="-isysroot $SDK -target arm64-apple-ios${DEPLOY}"
export CXXFLAGS_aarch64_apple_ios="$CFLAGS_aarch64_apple_ios -stdlib=libc++"
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_apple_ios="-isysroot $SDK --target=arm64-apple-ios${DEPLOY}"
export LIBCLANG_PATH="$(dirname "$TC")/lib"
export CARGO_TARGET_AARCH64_APPLE_IOS_LINKER="$HERE/bin/clang"
# hbb_common 也是 build-dependency，要给本机（Linux）编一份，它的 native-tls 在 Linux 上用 OpenSSL。
# 系统里装了 libssl-dev 就不用管；没装（也不想用 sudo 装）时，prepare.sh 会把 libssl-dev 的包
# 下载下来解到 host-openssl/root，这里用环境变量指过去，静态链接。
if [ -d "$HERE/host-openssl/root" ]; then
  export X86_64_UNKNOWN_LINUX_GNU_OPENSSL_LIB_DIR="$HERE/host-openssl/root/usr/lib/x86_64-linux-gnu"
  export X86_64_UNKNOWN_LINUX_GNU_OPENSSL_INCLUDE_DIR="$HERE/host-openssl/root/usr/include"
  export X86_64_UNKNOWN_LINUX_GNU_OPENSSL_STATIC=1
fi
cd "$ROOT"
if [ -z "${CARGO_LOG:-}" ]; then
  n=$(( $(ls "$ROOT"/cargo*.log 2>/dev/null | sed 's/.*cargo\([0-9]*\)\.log/\1/' | sort -n | tail -1) + 1 ))
  CARGO_LOG="$ROOT/cargo$n.log"
fi
LOG="$CARGO_LOG"
SECONDS=0
echo "+ cargo +$RUST ${CARGO_CMD:-build} --locked --features $FEATURES --release --target $TARGET --lib $*" >> "$LOG"
cargo "+$RUST" ${CARGO_CMD:-build} --locked --features "$FEATURES" --release --target $TARGET --lib "$@" >> "$LOG" 2>&1
rc=$?
echo "$LOG exit=$rc ${SECONDS}s"
[ $rc -eq 0 ] && ls -la "target/$TARGET/release/liblibrustdesk.a"
exit $rc
