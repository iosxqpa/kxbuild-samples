# tamagui-kitchen-sink

跨端样式和组件库 [Tamagui](https://tamagui.dev) 的组件大全（kitchen sink）：Tamagui 自己在 iOS 上跑测试用的 App，按类列出各个组件的示例，带导航、深浅色切换和测试用例。

| | |
|---|---|
| 上游 | [tamagui/tamagui](https://github.com/tamagui/tamagui) 的 `code/kitchen-sink` |
| 提交 | `1d5e750`（2026-11-15） |
| React Native | 0.88.0，Expo 58.0.14 |
| Node | 24.22.3（仓库的 `.node-version`） |
| 包管理器 | bun 1.4.4（`package.json` 的 `packageManager`，用 `npx bun@1.4.4` 运行），在仓库根目录装 |
| Bundle ID | `com.tamagui.tamaguikitchensink` |

```bash
node build.mjs tamagui-kitchen-sink --install
```

仓库是 bun workspace，依赖都装在仓库根目录的 `node_modules`。`tamagui`、`@tamagui/*` 这些包在仓库里是源码，根目录的 postinstall 会跑 `bun run build:js` 把它们编出来。没有 `ios/`，doctor 跑 `expo prebuild` 生成。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `Failed to set up chrome v148.0.7778.97! Set "PUPPETEER_SKIP_DOWNLOAD" env variable to skip download.` | 仓库依赖 puppeteer（网页测试用），它装的时候要下载 Chrome，下载地址连不上就失败 | 装依赖时设 `PUPPETEER_SKIP_DOWNLOAD=1`，不下载 Chrome（编 iOS 用不到） |

## 改了什么

- `project.patch`：
  - `code/kitchen-sink/app.json` 里最低 iOS 从 17.0 降到 16.4（Expo 58 的默认值），iOS 16 的手机也能装。
  - 新建 `code/kitchen-sink/react-native.config.js`，iOS 上不链接 `one`：它是网页版用的框架（`one dev`），App 里没有用到，它的 Pod 要 iOS 17。
- `workarounds/expo-macros-scanner-no-linux.patch`：仓库根目录 `package.json` 的 `overrides` 加一行 `"expo-modules-macros": "0.21.0"`，`bun.lock` 跟着更新。锁文件里的 `expo-modules-macros` 是 0.20.0，它只带 macOS 版的可执行文件，0.21.0 起才有 Linux 版。

<!-- kxbuild-workaround: expo-macros-scanner-no-linux -->
> **等 kxbuild 修复**：不改的话，编译时扫描 Expo 模块跑的是 macOS 的 `ExpoModulesMacros`，报 `Scanning for @ExpoModule classes didn't complete`。修好后这一步会去掉。

## 脚本做的步骤（doctor 和编译之外）

- 在仓库根目录 `npx bun@1.4.4 install --frozen-lockfile`，带上 `PUPPETEER_SKIP_DOWNLOAD=1`。
- `prepare.mjs`，doctor 之后：把 `ios/Podfile.properties.json` 的 `EXPO_USE_PRECOMPILED_MODULES` 改成 `"true"`，用 Expo 预编译的模块（上游的 `app.json` 设了 `usePrecompiledModules: false`，要从源码编）。

<!-- kxbuild-workaround: swift-crash-expo-modules-core-async-function -->
> **等 kxbuild 修复**：从源码编的话，编 expo-modules-core 时 Swift 编译器崩溃（`compile command failed due to signal 11`）。修好后这一步会去掉。

- `pod install`。
- `prepare.mjs`，`pod install` 之后：在 `code/kitchen-sink/node_modules/` 建软链 `react-native`，指向仓库根目录的那份。

<!-- kxbuild-workaround: expo-jsi-rn-root-hoisted -->
> **等 kxbuild 修复**：不建的话，编 ExpoModulesJSI 时报 `typedef redefinition with different types ('Runtime' vs 'facebook::jsi::IRuntime')`。修好后这一步会去掉。

- 编译时加 `-D SWIFT_ENABLE_EXPLICIT_MODULES=NO`（`prepare.mjs`，`pod install` 之后加上），关掉 Swift 的显式模块构建。

<!-- kxbuild-workaround: swift-cxx-init-primary-exception -->
> **等 kxbuild 修复**：不加的话编得过，但 Nitro 打开了 C++ 互通的 Swift 代码引用了 iOS 18 才有的 `___cxa_init_primary_exception`，装到 iOS 16 的手机上一启动就退。修好后这一步会去掉。

重新装依赖会冲掉这个软链，再运行一次脚本就会重新建。

## 装上以后

不用账号。首页上面是测试用例的入口，下面按类列出组件（Stacks、Animations、Themes、Dialog、Sheet、Select、Switch、Tabs……），右上角切深浅色。Dialog 的示例能切「Adapt to Sheet」：同一个对话框改从底部的弹层里出来。
