# RustDesk 特有的步骤，由 build.sh 引入。很长：6 个 C/C++ 库、桥接代码、Rust 库都要在 doctor 之前备好。
#
# 环境变量：
#   VCPKG_ROOT            vcpkg 的目录。不设就克隆到 work/vcpkg（官方 CI 用的那个提交）
#   RUSTDESK_BRIDGE_DIR   已经有桥接代码（6 个文件，按仓库里的相对路径放）的目录，设了就从这里拷；
#                         不设就用本仓库带的那一份 apps/rustdesk/bridge/（只对 app.conf 里的那个提交有效）

VCPKG_COMMIT=9e593bb18ea69cc5095e012465dcd675a822ed0d   # 上游 .github/workflows/flutter-build.yml 的 VCPKG_COMMIT_ID
RUST_VERSION=1.75                                        # 同一个文件的 RUST_VERSION
BRIDGE_FILES=(
  src/bridge_generated.rs
  src/bridge_generated.io.rs
  flutter/lib/generated_bridge.dart
  flutter/lib/generated_bridge.freezed.dart
  flutter/macos/Runner/bridge_generated.h
  flutter/ios/Runner/bridge_generated.h
)

next_log() {  # next_log <前缀>：仓库根的下一个 <前缀>N.log
  local n
  n=$(find "$SRC_DIR" -maxdepth 1 -name "$1[0-9]*.log" | sed "s/.*$1\([0-9]*\)\.log/\1/" | sort -n | tail -1)
  echo "$SRC_DIR/$1$(( ${n:-0} + 1 )).log"
}

# 第 0 步：官方给 Flutter 3.44 准备的补丁脚本（DialogTheme、TabBarTheme 改名，升 extended_text、google_fonts）。
flutter_344_patches() {
  if grep -q 'dialogTheme: DialogThemeData(' "$APP_DIR/lib/common.dart"; then
    echo "官方的 Flutter 3.44 补丁已经打过"
  else
    (cd "$SRC_DIR" && bash .github/patches/apply_flutter_3.44_source_patches.sh > /dev/null)
    echo "官方的 Flutter 3.44 补丁打上了"
  fi
}

# 第 1 步：用 vcpkg 把 aom、libjpeg-turbo、opus、libvpx、libyuv、ffmpeg 编成 iPhone 的。
vcpkg_libs() {
  if [ -z "${VCPKG_ROOT:-}" ]; then
    export VCPKG_ROOT="$WORK_DIR/vcpkg"
    if [ ! -x "$VCPKG_ROOT/vcpkg" ]; then
      # 要完整的历史：vcpkg 按 vcpkg.json 里的基线从 git 历史里取各个库的版本
      [ -d "$VCPKG_ROOT/.git" ] || git clone https://github.com/microsoft/vcpkg "$VCPKG_ROOT"
      git -C "$VCPKG_ROOT" checkout -q "$VCPKG_COMMIT"
      "$VCPKG_ROOT/bootstrap-vcpkg.sh" -disableMetrics
    fi
  fi
  export VCPKG_ROOT
  bash "$SRC_DIR/ios-linux/setup.sh"
  if [ -f "$VCPKG_ROOT/installed/arm64-ios/lib/libavcodec.a" ] && [ -f "$VCPKG_ROOT/installed/arm64-ios/lib/libyuv.a" ]; then
    echo "6 个库已经在 $VCPKG_ROOT/installed/arm64-ios 里"
    return 0
  fi
  need_cmd nasm "sudo apt install nasm"
  need_cmd cmake "sudo apt install cmake"
  need_cmd ninja "sudo apt install ninja-build"
  local log; log=$(next_log vcpkg)
  echo "vcpkg install（输出在 $log）"
  (cd "$SRC_DIR" && PATH="$SRC_DIR/ios-linux/bin:$PATH" "$VCPKG_ROOT/vcpkg" install \
      --triplet arm64-ios --overlay-triplets="$SRC_DIR/ios-linux/triplets" \
      --x-install-root="$VCPKG_ROOT/installed" > "$log" 2>&1) ||
    die "vcpkg install 失败，看 $log；各个库自己的日志在 $VCPKG_ROOT/buildtrees/<库>/"
}

# 第 2 步：Dart 和 Rust 之间的桥接代码（6 个文件）。
bridge_code() {
  local f missing=0
  for f in "${BRIDGE_FILES[@]}"; do [ -f "$SRC_DIR/$f" ] || missing=1; done
  if [ $missing = 0 ]; then echo "桥接代码已经有了"; return 0; fi

  # 仓库里带了一份编过的那一次用的桥接代码（apps/rustdesk/bridge/），没指定别的目录就用它
  if [ -z "${RUSTDESK_BRIDGE_DIR:-}" ] && [ "$(cat "$APP_CONF_DIR/bridge/COMMIT" 2>/dev/null)" = "$COMMIT" ]; then
    RUSTDESK_BRIDGE_DIR="$APP_CONF_DIR/bridge"
  fi
  if [ -n "${RUSTDESK_BRIDGE_DIR:-}" ]; then
    for f in "${BRIDGE_FILES[@]}"; do cp "$RUSTDESK_BRIDGE_DIR/$f" "$SRC_DIR/$f"; done
    echo "桥接代码从 $RUSTDESK_BRIDGE_DIR 拷过来了"
    return 0
  fi

  # 办法一：从官方 CI 下载同一个提交的产物。要装 gh 并登录；产物会过期。
  if command -v gh >/dev/null 2>&1; then
    local id
    id=$(gh api "repos/rustdesk/rustdesk/actions/artifacts?name=bridge-artifact-flutter-3.44&per_page=100" --paginate \
          --jq ".artifacts[] | select(.expired == false and .workflow_run.head_sha == \"$COMMIT\") | .id" 2>/dev/null | head -1) || true
    if [ -n "$id" ]; then
      gh api "repos/rustdesk/rustdesk/actions/artifacts/$id/zip" > "$SRC_DIR/bridge-artifact.zip"
      unzip -o -q "$SRC_DIR/bridge-artifact.zip" -d "$SRC_DIR"
      echo "桥接代码从官方 CI 下载了（产物 $id）"
      return 0
    fi
    echo "官方 CI 上已经没有这个提交的桥接代码产物（过期了），改成自己生成。"
  fi

  # 办法二：照官方 .github/workflows/bridge.yml 自己生成。这条路没有验证过。
  # 官方是在 Flutter 3.44.9 上生成的，这里用的是编译用的 Flutter。还要系统里有 libclang-dev、llvm-dev。
  cargo "+$RUST_VERSION" install cargo-expand --version 1.0.95 --locked
  cargo "+$RUST_VERSION" install flutter_rust_bridge_codegen --version 1.80.1 --features uuid --locked
  (cd "$APP_DIR" && run flutter pub get)
  (cd "$SRC_DIR" && run "${CARGO_HOME:-$HOME/.cargo}/bin/flutter_rust_bridge_codegen" \
      --rust-input ./src/flutter_ffi.rs \
      --dart-output ./flutter/lib/generated_bridge.dart \
      --c-output ./flutter/macos/Runner/bridge_generated.h)
  cp "$SRC_DIR/flutter/macos/Runner/bridge_generated.h" "$SRC_DIR/flutter/ios/Runner/bridge_generated.h"
}

# 第 3 步：Rust 库 liblibrustdesk.a。
rust_lib() {
  local lib="$SRC_DIR/target/aarch64-apple-ios/release/liblibrustdesk.a"
  if [ -f "$lib" ]; then echo "已经有了：$lib"; return 0; fi
  need_cmd rustup "请先安装 rustup（https://rustup.rs）。"
  rustup toolchain install "$RUST_VERSION" --profile minimal -c rustfmt -t aarch64-apple-ios

  # 有一部分代码要先给编译用的电脑编一份，它要 OpenSSL 的开发文件。系统里没装就下载 libssl-dev 的包解开用，不装进系统。
  # 没有的话报：failed to run custom build command for openssl-sys / Could not find openssl via pkg-config
  local ossl="$SRC_DIR/ios-linux/host-openssl"
  if ! pkg-config --exists openssl 2>/dev/null && [ ! -d "$ossl/root" ]; then
    need_cmd apt-get "系统里没有 OpenSSL 的开发文件，请自己装上（Debian、Ubuntu 是 libssl-dev）。"
    mkdir -p "$ossl/deb"
    (cd "$ossl/deb" && apt-get download libssl-dev)
    dpkg-deb -x "$ossl"/deb/libssl-dev_*.deb "$ossl/root"
    # 和架构有关的两个头文件（opensslconf.h、configuration.h）在包里放在另一个目录，拷到一起，
    # 不然报 fatal error: openssl/opensslconf.h: No such file or directory
    cp "$ossl"/root/usr/include/x86_64-linux-gnu/openssl/*.h "$ossl/root/usr/include/openssl/"
  fi

  # 硬件编解码库 hwcodec 的 build.rs 用 #[cfg(target_os = "linux")] 判断「是不是 Linux」，判断的是编译用的电脑，
  # 于是给 iPhone 编时带上了 Linux 的源文件，报 'sys/prctl.h' file not found。改成判断目标系统。
  (cd "$SRC_DIR" && cargo "+$RUST_VERSION" fetch --locked --target aarch64-apple-ios)
  local hw
  for hw in "${CARGO_HOME:-$HOME/.cargo}"/git/checkouts/hwcodec-*/ec38eba; do
    if ! grep -q -F 'if target_os == "linux" {' "$hw/build.rs"; then
      patch_dep "$hw" "$APP_CONF_DIR/hwcodec-build-rs.patch" build.rs 'if target_os == "linux" {'
      (cd "$SRC_DIR" && cargo "+$RUST_VERSION" clean -p hwcodec --release --target aarch64-apple-ios 2>/dev/null) || true
    else
      echo "hwcodec 的 build.rs 已经改过"
    fi
  done

  # 和官方同一条命令：cargo build --locked --features flutter,hwcodec --release --target aarch64-apple-ios --lib
  RUST="$RUST_VERSION" bash "$SRC_DIR/ios-linux/build_rust.sh" || die "Rust 库没编过，看 $SRC_DIR 里最新的 cargoN.log"
}

before_doctor() {
  flutter_344_patches
  vcpkg_libs
  bridge_code
  rust_lib
}

after_doctor() {
  # sqflite 2.2.0 的头文件里写的是小写的 fmdb/FMDB.h，框架叫 FMDB。Mac 不分大小写，Linux 分：
  # SqfliteImport.h:16:9: error: 'fmdb/FMDB.h' file not found
  local h
  for h in "${PUB_CACHE:-$HOME/.pub-cache}"/hosted/pub.dev/sqflite-2.2.0/ios/Classes/SqfliteImport.h; do
    [ -f "$h" ] || continue
    sed -i 's|#import <fmdb/FMDB.h>|#import <FMDB/FMDB.h>|' "$h"
  done
}
