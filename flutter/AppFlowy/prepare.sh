# AppFlowy 特有的步骤，由 build.sh 引入。Rust 核心要十几分钟，生成代码要另一个版本的 Flutter。
#
# 环境变量：
#   FLUTTER_3_27_4_ROOT   Flutter 3.27.4 的 SDK 目录，只用来生成代码。设了 FLUTTER_CMD_PREFIX 就不用设

CODEGEN_FLUTTER=3.27.4
PUB="${PUB_CACHE:-$HOME/.pub-cache}"
BACKEND=packages/appflowy_backend

# 第一步：单独编 Rust 核心。官方的 cargo make appflowy-ios 里用 cargo lipo，要 Mac；这里直接 cargo build。
rust_core() {
  if [ -f "$APP_DIR/$BACKEND/ios/libdart_ffi.a" ]; then
    echo "已经有了：$APP_DIR/$BACKEND/ios/libdart_ffi.a"
    return 0
  fi
  need_cmd rustup "请先安装 rustup（https://rustup.rs）。"
  # 版本是上游 frontend/rust-toolchain.toml 指定的；只编 iPhone 真机这一个架构
  rustup toolchain install 1.85 --profile minimal -c clippy -c rustfmt -t aarch64-apple-ios
  # 各个 crate 的 build.rs 要用 protoc-gen-dart 生成 Dart 的 protobuf 代码（版本同上游 scripts/makefile/protobuf.toml）
  [ -x "$PUB/bin/protoc-gen-dart" ] || run dart pub global activate protoc_plugin 21.1.2
  run bash "$SRC_DIR/frontend/build_rust_ios_linux.sh" || die "Rust 核心没编过，看 $SRC_DIR/frontend 里最新的 cargoN.log"
}

# 第三步：生成代码（*.g.dart、*.freezed.dart），仓库里不带。
# 项目用的代码生成器读不了新版 Dart，用编译的 Flutter 生成会报
#   E freezed on lib/colorscheme/colorscheme.dart: Exception: Missing implementation of visitDotShorthandPropertyAccess
# 所以另开一份没改过的源码，用 Flutter 3.27.4 在里面生成，再把生成的文件拷回来。
generate_code() {
  # 多语言文件和图标：编译用的 Flutter 就能生成
  (cd "$SRC_DIR/frontend" &&
    run bash scripts/code_generation/language_files/generate_language_files.sh > gen_l10n.log 2>&1 &&
    run bash scripts/code_generation/flowy_icons/generate_flowy_icons.sh > gen_svg.log 2>&1) ||
    die "多语言文件或图标没生成出来，看 $SRC_DIR/frontend/gen_l10n.log、gen_svg.log"
  [ -f "$APP_DIR/lib/generated/locale_keys.g.dart" ] && [ -f "$APP_DIR/lib/generated/flowy_svgs.g.dart" ] ||
    die "多语言文件或图标没生成出来，看 $SRC_DIR/frontend/gen_l10n.log、gen_svg.log"

  if [ -f "$APP_DIR/.codegen-done" ]; then
    echo "生成的代码已经有了"
    return 0
  fi
  need_cmd rsync "sudo apt install rsync"
  local cg="$WORK_DIR/AppFlowy-codegen" app
  app="$cg/frontend/appflowy_flutter"
  [ -d "$cg" ] || git -C "$SRC_DIR" worktree add --detach "$cg" "$COMMIT"
  # Rust 那一步生成的 Dart 代码（protobuf、事件）也要在，生成器要读它们
  rsync -a "$APP_DIR/$BACKEND/lib/protobuf" "$APP_DIR/$BACKEND/lib/dispatch" "$app/$BACKEND/lib/"
  echo "用 Flutter $CODEGEN_FLUTTER 生成代码（几分钟，输出在 $cg/frontend/gen_freezed.log）"
  (cd "$cg/frontend" && run_flutter "$CODEGEN_FLUTTER" FLUTTER_3_27_4_ROOT \
      bash scripts/code_generation/generate.sh > gen_freezed.log 2>&1) || die "生成代码失败，看 $cg/frontend/gen_freezed.log"
  local n
  n=$(cd "$app" && find lib packages \( -name '*.g.dart' -o -name '*.freezed.dart' \) -not -path 'lib/generated/*' \
        -not -path '*/.dart_tool/*' -not -path "$BACKEND/*" | wc -l)
  [ "$n" -gt 100 ] || die "只生成了 $n 个文件，不对，看 $cg/frontend/gen_freezed.log"
  (cd "$app" && find lib packages \( -name '*.g.dart' -o -name '*.freezed.dart' \) -not -path 'lib/generated/*' \
        -not -path '*/.dart_tool/*' -not -path "$BACKEND/*" -print0 | rsync -a --from0 --files-from=- . "$APP_DIR/")
  touch "$APP_DIR/.codegen-done"
  echo "生成了 $n 个文件，拷回 $APP_DIR"
}

# 两个依赖各缺一个新 Flutter 要求的成员，升级也解决不了，直接改缓存里的源码。
patch_deps() {
  # Error: The non-abstract class 'DeltaTextInputService' is missing implementations for these members: TextInputClient.onFocusReceived
  patch_dep "$PUB/git/appflowy-editor-470c4e77c71b63f693ce0923a927afcd667d6f3b" "$APP_CONF_DIR/appflowy-editor.patch" \
    lib/src/editor/editor_component/service/ime/delta_input_service.dart "onFocusReceived"
  # Error: The non-abstract class 'CachedNetworkImage' is missing implementations for these members: NetworkImage.webHtmlElementStrategy
  patch_dep "$PUB/hosted/pub.dev/cross_cache-0.0.6" "$APP_CONF_DIR/cross_cache.patch" \
    lib/src/cached_network_image.dart "webHtmlElementStrategy"
}

before_doctor() {
  rust_core
}

after_doctor() {
  patch_deps
  generate_code
}
