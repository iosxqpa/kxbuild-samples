# animeko

追番 App：找番、看番、弹幕，同步 Bangumi 收藏。整个用 Kotlin / Compose Multiplatform 写。

| | |
|---|---|
| 上游 | [open-ani/animeko](https://github.com/open-ani/animeko) |
| 提交 | `240f7ae`（2026-12-13，main） |
| Kotlin | 2.5.0，Compose Multiplatform 1.13.0，Gradle 9.8.2 |
| JDK | JetBrains Runtime 25（`gradle.properties` 的 `jvm.toolchain.vendor=jetbrains`、`jvm.toolchain.version=25`） |
| Bundle ID | `org.animeko.animeko` |

```bash
./build.sh animeko --install
```

上游默认不编 iOS（`docs/contributing/setup.md`「构建 iOS（仅 macOS）」），脚本在 `local.properties` 里打开。iOS 工程是 `app/ios/Animeko.xcodeproj`，共享模块 `app/shared/application` 用 Kotlin 的 CocoaPods 插件做成 Pod，`pod install` 之后编 `Animeko.xcworkspace`。

Release 第一次要几十分钟：Kotlin/Native 把整个 App 链接成一个 framework 时很吃内存（这台电脑上到过 20 GB 另加 6 GB swap）。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| Cannot find a Java installation on your machine (...) matching: {languageVersion=25, vendor=vendor matching('jetbrains'), ...} | `gradle.properties` 用 Gradle 工具链指定 JetBrains 的 JDK 25，`build-logic` 没配自动下载 | 装 JetBrains Runtime 25，`JAVA_HOME` 和 `org.gradle.java.installations.paths` 指向它 |
| Task with name 'podspec' not found in project ':app:shared:application'. | Kotlin 的 CocoaPods 插件、工程自己的脚本、Sentry 的插件都只在 macOS 上做这几步 | 去掉构建脚本里只在 macOS 上加 CocoaPods 插件的判断；让 CocoaPods 插件只在 macOS 上运行的任务照常运行；链接前写一个空的 SwiftPM 链接参数文件；补上 Sentry 插件只在 macOS 上加的 Pod；运行时设 `RUBYOPT=-EUTF-8` |
| curl: (60) SSL: no alternative certificate subject name matches target host name 'download.onnxruntime.ai' | onnxruntime 的 Pod 只能从这个地址下载，地址失效了 | `onnxruntime-c` 用 NuGet 上 `Microsoft.ML.OnnxRuntime` 1.22.0 的 iOS 库、`onnxruntime-objc` 用 GitHub 上 v1.22.0 的 `objectivec/` 各打一个 Pod，App 的 Podfile 用 `:podspec` 指定，Kotlin 生成的 Podfile 先查一个本机的 spec 仓库 |
| app/ios/Frameworks/MediampFFmpegKit.xcframework: cannot read xcframework Info.plist |  | 编译前用 Gradle 跑 `:app:ios:syncMediampFfmpegAppleRuntimeForXcode`，把 FFmpeg 的 `MediampFFmpegKit.xcframework` 放进 `app/ios/Frameworks/`（上游打包前也是这样做的） |

## 脚本做的步骤（doctor 和编译之外）

- `local.properties` 写 `ani.enable.ios=true`、`ani.build.framework=true`，和 `ani.ios.podSpecRepo`（下面的本机 spec 仓库）。
- `gradle/gradle-daemon-jvm.properties` 末尾加 `toolchainVersion=25`：Gradle 自己也要跑在 JDK 25 上，上游这个文件里的设置全注释掉了。JDK 的位置写在 `~/.gradle/gradle.properties` 的 `org.gradle.java.installations.paths`，或者运行时设 `JAVA_HOME`。
- onnxruntime 的两个 Pod（`onnxruntime-c`、`onnxruntime-objc` 1.22.0）只能从 `download.onnxruntime.ai` 下载，这个地址失效了：`onnxruntime-c` 用 NuGet 上微软的 `Microsoft.ML.OnnxRuntime` 1.22.0 里的 iOS 库，`onnxruntime-objc` 用 GitHub 上 v1.22.0 的 `objectivec/`，各打一个 zip；podspec 照 CocoaPods 上的，只换下载地址（`pods/`）。App 的 Podfile 用 `:podspec` 指定，Kotlin 的 CocoaPods 插件生成的 Podfile 先查一个本机的 spec 仓库（git）。
- Gradle 跑 `podspec`、`generateDummyFramework`（`pod install` 要它在）、`patchInfoPlist`、`syncMediampFfmpegAppleRuntimeForXcode`（把 FFmpeg 的 `MediampFFmpegKit.xcframework` 放进 iOS 工程，上游打包前也这样做）。
- `pod install`。

## project.patch 改了什么

- 去掉构建脚本里「只在 macOS 上才加 CocoaPods 插件」的判断（`build-logic/src/main/kotlin/aniIos.kt`、`app/shared/application/build.gradle.kts`）。
- Sentry 的 Gradle 插件只在 macOS 上自动往 CocoaPods 插件里加 `pod("Sentry")`，照它的写法加上。
- 本机的 spec 仓库排在 CocoaPods 主仓库前面。

<!-- kxbuild-workaround: kxbuild-kmp-cocoapods-tasks -->
> **等 kxbuild 修复**：Kotlin 的 CocoaPods 插件里生成 Pod 绑定、链接 framework 的任务只在 macOS 上运行（`podGenIos`、`podInstallSyntheticIos`、`podSetupBuild…`、`podBuild…`、`cinterop…`、`linkPod…`），不放开的话 Kotlin 代码里 `cocoapods.onnxruntime_objc` 找不到。补丁把它们的 `onlyIf` 换成 `true`，链接前写一个空的 SwiftPM 链接参数文件；运行时设 `RUBYOPT=-EUTF-8`（插件设了 `LC_ALL=en_US.UTF-8`，没有这个 locale 时 CocoaPods 报 `Unicode Normalization not appropriate for ASCII-8BIT`）。修好后这一步会去掉。

## 额外补丁

- `collapse-recommendations`：播放页的「相关推荐」默认折叠，点标题才展开；设置的外观那一页里可以关掉（[open-ani/animeko#2717](https://github.com/open-ani/animeko/issues/2717)）。`./build.sh animeko --extra collapse-recommendations`。

## 装上以后

首页的热门、推荐，条目详情，搜索都正常。App 不自带片源，要在设置里导入数据源订阅才能播放；导入以后带字幕、弹幕播放正常。第一次打开会弹「允许使用无线数据」。
