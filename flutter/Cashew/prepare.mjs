// Cashew 特有的步骤，由 flutter/build.mjs 引入。
import os from 'node:os';
import path from 'node:path';

const PUB = process.env.PUB_CACHE || path.join(os.homedir(), '.pub-cache');

export function afterDoctor(b) {
  // app_settings 的插件类整个标了 @MainActor，新的 Swift 编译器报
  // conformance of 'AppSettingsPlugin' to protocol 'FlutterPlugin' crosses into main actor-isolated code
  // 照报错的提示给这条 conformance 加上 @preconcurrency
  b.patchDep(path.join(PUB, 'hosted/pub.dev/app_settings-6.1.1'), path.join(b.confDir, 'app_settings.patch'),
    'ios/app_settings/Sources/app_settings/AppSettingsPlugin.swift', '@preconcurrency FlutterPlugin');
}
