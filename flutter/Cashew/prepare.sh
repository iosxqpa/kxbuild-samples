# Cashew 特有的步骤，由 build.sh 引入。

PUB="${PUB_CACHE:-$HOME/.pub-cache}"

after_doctor() {
  # app_settings 的插件类整个标了 @MainActor，新的 Swift 编译器报
  # conformance of 'AppSettingsPlugin' to protocol 'FlutterPlugin' crosses into main actor-isolated code
  # 照报错的提示给这条 conformance 加上 @preconcurrency
  patch_dep "$PUB/hosted/pub.dev/app_settings-6.1.1" "$APP_CONF_DIR/app_settings.patch" \
    ios/app_settings/Sources/app_settings/AppSettingsPlugin.swift "@preconcurrency FlutterPlugin"
}
