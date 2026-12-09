# JKVideo

B 站第三方客户端。

| | |
|---|---|
| 上游 | [tiajinsha/JKVideo](https://github.com/tiajinsha/JKVideo) |
| 提交 | `3592d03`（2026-05-12） |
| React Native | 0.83.2，Expo 55.0.5 |
| Node | 20.20.2（仓库没写版本；GitHub Actions 的发布流程用的是 Node 20） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `com.anonymous.jkvideo` |

```bash
./build.sh JKVideo --install
```

Expo 工程，没有 `ios/`，doctor 跑 `expo prebuild` 生成。`app.json` 里没写 iOS 的 Bundle ID，prebuild 用了 `com.anonymous.jkvideo` 并写回 `app.json`。工程带 Sentry。

不登录也能看；登录是 App 里显示二维码，用另一台设备上的哔哩哔哩 App 扫。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `CMake Error: Could not create named generator Xcode`，接着 `ReactNativeStaticServer` 的脚本阶段失败 | 和 [ReadAny](../ReadAny/) 一样，依赖 `@dr.pogodin/react-native-static-server` 用 CMake 的 Xcode 生成器编 lighttpd，见[CMake 没有 Xcode 生成器](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#cmake-没有-xcode-生成器) | 用 ReadAny 那份补丁（这里的版本是 0.26.0，ReadAny 是 0.26.2，补丁一样） |
| `node_modules/expo-av/ios/EXAV/EXAV.h:10:9: error: 'ExpoModulesCore/EXEventEmitter.h' file not found` | `expo-av` 16.0.8 是 Expo 54 那一代的包，Expo 55 里已经没有这个头文件；JS 代码里没用到它，见[依赖里的原生代码编不过](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#依赖里的原生代码编不过) | `package.json` 里让 iOS 不自动链接 `expo-av` |
| `node_modules/expo-router/ios/LinkPreview/LinkPreviewNativeActionView.swift:141:20: error: 'subtitle' is only available in iOS 16.0 or newer` | 用这次的 iOS 27.1 SDK 编，Swift 认为 `UIAction.subtitle` 要 iOS 16，而 `expo-router` 的最低版本是 15.1，见[依赖里的原生代码编不过](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#依赖里的原生代码编不过) | 那一行加上 `if #available(iOS 16.0, *)`，iOS 15 上菜单项不显示副标题 |
| `[[: not found`，接着 `error: sentry-cli - error: unrecognized subcommand 'xcode'`、`error: PhaseScriptExecution failed (in target 'JKVideo' from project 'JKVideo')` | 打包 JS 那一步被 Sentry 的脚本包了一层，要上传 source map；工程里用 `/bin/sh` 运行这个 bash 脚本，Linux 版的 `sentry-cli` 也没有 `xcode` 这个子命令，见[Sentry 上传 source map 的脚本](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#sentry-上传-source-map-的脚本) | `ios/.xcode.env.local` 里设 `SENTRY_DISABLE_AUTO_UPLOAD=true`（报错里给的开关）；Sentry 的两个脚本改用 `/bin/bash` 运行 |

## 改了什么

- `project.patch`：`package.json` 加 `"expo": {"autolinking": {"ios": {"exclude": ["expo-av"]}}}`。
- `patches/@dr.pogodin+react-native-static-server.patch`：同 ReadAny。
- `patches/expo-router.patch`：`ios/LinkPreview/LinkPreviewNativeActionView.swift` 里给 `subtitle` 加 iOS 16 的判断。
- `patches/react-native-screens.patch`：`ios/RNSScreenStackHeaderConfig.mm` 里两个 `static constexpr auto DEFAULT_TITLE_..._FONT_SIZE = @17/@34` 改成 `static NSNumber *const`，这里的版本是 4.23.0，这样才编得过（新版的 react-native-screens 自己也改成了 `NSNumber` 常量）。

  <!-- kxbuild-workaround: rnscreens-constexpr-patch-dropped -->
  > **等 kxbuild 修复**：不改的话报 `error: constexpr variable 'DEFAULT_TITLE_FONT_SIZE' must be initialized by a constant expression`。kxbuild 的 doctor 以前会做这个修改，新版不做了。修好后这一步会去掉。

## 脚本做的步骤（doctor 和编译之外）

- `npm ci`。
- 给 `node_modules` 里的 `react-native-static-server`、`expo-router`、`react-native-screens` 打补丁。
- `prepare.sh`，doctor 之后：`ios/.xcode.env.local` 里设 `SENTRY_DISABLE_AUTO_UPLOAD=true`；prebuild 生成的 `ios/JKVideo.xcodeproj/project.pbxproj` 里，Sentry 的两处 `/bin/sh` 改成 `/bin/bash`。
- `pod install`。

## 装上以后

不登录，首页「热门」的视频列表和封面都出来了，第一条自动播放。

`app/_layout.tsx` 里用 `.env` 里的 DSN 初始化了 Sentry，这个 `.env` 提交在仓库里，打包时编进 JS，所以 App 的错误会报到作者的 Sentry（看代码推断的，没有抓包看）。代码里 DSN 为空时传的是空字符串（`?? ''`），所以编之前把 `.env` 里的 `EXPO_PUBLIC_SENTRY_DSN` 清空应该就不报了，没有试过。
