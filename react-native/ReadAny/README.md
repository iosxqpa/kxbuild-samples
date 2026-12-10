# ReadAny

本地优先的电子书阅读器，带 AI 对话和语义搜索（桌面端是 Tauri，移动端是这里编的 Expo 工程）。

| | |
|---|---|
| 上游 | [codedogQBY/ReadAny](https://github.com/codedogQBY/ReadAny) 的 `packages/app-expo` |
| 提交 | `0ae7b6b`（2026-12-01） |
| React Native | 0.81.5，Expo 54.0.33 |
| Node | 22.23.2（仓库没写版本；GitHub Actions 里编 Android 用的是 Node 22） |
| 包管理器 | pnpm 9.15.0（`packageManager`，用 corepack 运行），在仓库根目录装 |
| Bundle ID | `com.readany.app.dev` |

```bash
./build.sh ReadAny --install
```

仓库是 pnpm workspace，`.npmrc` 里 `node-linker=hoisted`，依赖都装在仓库根目录的 `node_modules`。没有 `ios/`，doctor 跑 `expo prebuild` 生成。没设 `APP_VARIANT`，生成的是开发变体：App 名「ReadAny Dev」，Bundle ID 带 `.dev`。

看书不用账号；AI 对话、语义搜索要在「设置 → AI」里填模型的 API Key，同步要填 WebDAV，都是可选的。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| 装依赖时：`node_modules/onnxruntime-node postinstall: Error: Failed to download the binaries: 404 Not Found.` | 桌面端用的 `onnxruntime-node` 的安装脚本在 Linux 上没找到 `nvcc`，就当成有 CUDA 12 去下 GPU 版，那个地址 404，见[装依赖时去下 GPU 版](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#装依赖时去下-gpu-版) | 装依赖时设 `npm_config_onnxruntime_node_install_cuda=skip`（报错里提示的开关），写在 `app.conf` 的 `INSTALL_ENV` |
| `pod install`：`[!] Error installing onnxruntime-c`，`curl: (60) SSL: no alternative certificate subject name matches target host name 'download.onnxruntime.ai'` | `onnxruntime-c` 这个 Pod 只能从 `download.onnxruntime.ai` 下载，这个地址取不到，见[下载地址失效](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#下载地址失效) | 改用 NuGet 上微软的 `Microsoft.ML.OnnxRuntime` 1.24.3 里的 iOS 库自己打一个 Pod，见下面 |
| `CMake Error: Could not create named generator Xcode`，接着 `error: PhaseScriptExecution failed (in target 'ReactNativeStaticServer' from project 'Pods')` | 依赖 `@dr.pogodin/react-native-static-server`（给阅读器页面开本地 HTTP 服务）在编译时用 CMake 的 Xcode 生成器编 lighttpd，Linux 上的 CMake 没有它，见[CMake 没有 Xcode 生成器](https://iosxqpa.github.io/blog/react-native-apps-without-mac/#cmake-没有-xcode-生成器) | 改这个依赖的三个文件，只在 Linux 上生效：用 Ninja 和一份按这次编译的 SDK 写的 CMake 工具链文件编（`patches/@dr.pogodin+react-native-static-server.patch`） |

## 改了什么

- `patches/@dr.pogodin+react-native-static-server.patch`，改的是 `node_modules` 里的这个依赖，只在 Linux 上生效：
  - `ReactNativeStaticServer.podspec`：编译时按这次编译的 `SDKROOT`、部署版本和 `xcrun -find clang` 写一份 CMake 工具链文件，用 Ninja 编。
  - `CMakeLists.txt`：PCRE2 的子构建也用 Ninja。
  - `lighttpd1.4/src/CMakeLists.txt`：编 lemon（编译过程中在本机运行的代码生成工具）时不去找 macOS 的 SDK，用 `-fuse-ld=bfd` 链接，这样才编得过。

    <!-- kxbuild-workaround: script-phase-ld-macho -->
    > **等 kxbuild 修复**：只是 `-fuse-ld=bfd` 这一处：不加的话编 lemon 报 `ld64.lld: error: unknown argument '-plugin'`（本机的 `cc` 调到了 PATH 上 kxbuild 工具链里的 `ld`）。修好后这一步会去掉。
- `patches/react-native-screens.patch`：`ios/RNSScreenStackHeaderConfig.mm` 里两个 `static constexpr auto DEFAULT_TITLE_..._FONT_SIZE = @17/@34` 改成 `static NSNumber *const`，这里的版本是 4.16.0，这样才编得过（新版的 react-native-screens 自己也改成了 `NSNumber` 常量）。

  <!-- kxbuild-workaround: rnscreens-constexpr-patch-dropped -->
  > **等 kxbuild 修复**：不改的话报 `error: constexpr variable 'DEFAULT_TITLE_FONT_SIZE' must be initialized by a constant expression`。kxbuild 的 doctor 以前会做这个修改，新版不做了。修好后这一步会去掉。
- 仓库里提交的文件一个没改。

## onnxruntime-c 从哪来

`prepare.sh` 的 `onnxruntime_c_pod` 自己做出来，放在 `CACHE_DIR/onnxruntime-c-1.24.3/`（默认是 `work/cache/`）：

1. 从 NuGet 下载 [Microsoft.ML.OnnxRuntime 1.24.3](https://www.nuget.org/packages/Microsoft.ML.OnnxRuntime/1.24.3)（约 120 MB，核对 sha256）。已经下载过的话用 `ONNXRUNTIME_NUPKG=<文件>` 指过去。
2. 取出里面的 `runtimes/ios/native/onnxruntime.xcframework.zip` 和 `LICENSE`，按 CocoaPods 上 `onnxruntime-c` 1.24.3 的 podspec 要的样子（`onnxruntime.xcframework`、`Headers/*.h`、`LICENSE`）打成 zip。
3. 写一份 podspec，内容照 CocoaPods 上那一份，只把下载地址换成这个 zip。
4. 在 prebuild 生成的 `ios/Podfile` 里 `onnxruntime-react-native` 那一段后面加一行 `pod 'onnxruntime-c', :podspec => '<这份 podspec>'`。

版本取 1.24.3，和 JS 包 `onnxruntime-react-native` 一致（不指定的话 CocoaPods 会取最新的 1.30.0）。

## 脚本做的步骤（doctor 和编译之外）

- 在仓库根目录 `corepack pnpm install --frozen-lockfile`，带上 `npm_config_onnxruntime_node_install_cuda=skip`。
- 给 `node_modules` 里的 `react-native-static-server`、`react-native-screens` 打补丁。
- `prepare.sh`，doctor 之前：
  - `node scripts/build-reader.js` 生成阅读器页面（上游的 `preprebuild` 也先跑它；生成的和仓库里提交的一样）。
  - 在 `packages/app-expo/node_modules` 里建 `react-native`、`expo`、`react-native-screens` 三个链接，指向仓库根目录 `node_modules` 里的同名包，doctor 才会生成 `ios/`。

    <!-- kxbuild-workaround: expo-monorepo-hoisted-node-modules -->
    > **等 kxbuild 修复**：依赖装在 monorepo 根目录时，doctor 只在 `packages/app-expo/node_modules` 里找 `expo`、`react-native`，找不到就认不出是 Expo 工程，不 prebuild，也不报错。修好后这一步会去掉。
- `prepare.sh`，doctor 之后：做 `onnxruntime-c` 的 Pod，`ios/Podfile` 里加那一行。
- `pod install`。

重新装依赖会冲掉 `node_modules` 里的改动和链接，再运行一次脚本就会重新做。
