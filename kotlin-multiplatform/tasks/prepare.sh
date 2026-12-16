# tasks 特有的步骤，由 build.sh 引入。
# project.patch 改的是：kmp/build-libical.sh 不在 Mac 上时用工具链里的 clang（-target 指定 iPhone）、llvm-ar，只编真机那一份；
# Xcode 工程里 Crashlytics 上传符号的脚本阶段不在 Mac 上时跳过；App Intents 相关的三个 Swift 文件加编译条件 KXBUILD_NO_APP_INTENTS。

before_doctor() {
  kxbuild-workaround kxbuild-appintents-transient-entity no_app_intents
}

# 工程的 Config.xcconfig 会 #include? Local.xcconfig（上游忽略它，放本机的 TEAM_ID），在这里打开上面那个编译条件。
# 不打开时补丁里的 #if 不起作用，App Intents 照常编进去。
no_app_intents() {
  local f="$APP_DIR/$IOS_DIR/Configuration/Local.xcconfig"
  grep -q KXBUILD_NO_APP_INTENTS "$f" 2>/dev/null || echo 'OTHER_SWIFT_FLAGS = $(inherited) -D KXBUILD_NO_APP_INTENTS' >> "$f"
  echo "iosApp/Configuration/Local.xcconfig：-D KXBUILD_NO_APP_INTENTS"
}
no_app_intents_undo() {
  local f="$APP_DIR/$IOS_DIR/Configuration/Local.xcconfig"
  [ -f "$f" ] && sed -i '/KXBUILD_NO_APP_INTENTS/d' "$f"
  return 0
}
