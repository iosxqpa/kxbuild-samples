# MusicFree 特有的步骤，由 build.sh 引入。

# 打包 JS 时用 node_modules 里 Linux 版的 hermesc 把 JS 编成字节码，这样才编得过。
hermesc_linux() {
  local hermesc="$APP_DIR/node_modules/hermes-compiler/hermesc/linux64-bin/hermesc"
  [ -x "$hermesc" ] || die "找不到 $hermesc（hermes-compiler 的版本变了？）"
  set_xcode_env HERMES_CLI_PATH "$hermesc"
}
hermesc_linux_undo() { unset_xcode_env HERMES_CLI_PATH; }

after_doctor() {
  kxbuild-workaround hermesc-custom-bundle-script hermesc_linux
}
