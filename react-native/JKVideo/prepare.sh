# JKVideo 特有的步骤，由 build.sh 引入。
# 三个依赖的改动在 patches/ 里（react-native-static-server、expo-router、react-native-screens），package.json 的改动在 project.patch 里。

after_doctor() {
  # 打包 JS 那一步被 Sentry 的脚本包了一层，要上传 source map。没有 Sentry 的账号和 token，用它自己的开关关掉上传。
  set_xcode_env SENTRY_DISABLE_AUTO_UPLOAD true

  # prebuild 生成的工程里用 /bin/sh 运行 Sentry 的两个脚本，脚本是 bash 写的，改成 /bin/bash。
  local pbx
  pbx=$(find "$APP_DIR/ios" -maxdepth 2 -name project.pbxproj -path '*.xcodeproj/*' | head -1)
  [ -n "$pbx" ] || die "找不到 ios/*.xcodeproj/project.pbxproj"
  if grep -q '/bin/sh `' "$pbx"; then
    sed -i 's|/bin/sh `|/bin/bash `|g' "$pbx"
    echo "${pbx#"$APP_DIR"/}：Sentry 的两个脚本改用 /bin/bash 运行"
  else
    echo "${pbx#"$APP_DIR"/}：已经改过"
  fi
}
