# tasks

待办清单 Tasks.org：清单、标签、重复任务、提醒，Astrid 的接班。Kotlin / Compose Multiplatform 写的，官方只发安卓、电脑版，没有发 iOS 版。

| | |
|---|---|
| 上游 | [tasks/tasks](https://github.com/tasks/tasks) |
| 提交 | `0956162`（2026-12-14，main） |
| Kotlin | 2.4.10，Compose Multiplatform 1.12.2 |
| JDK | 25（`gradle/libs.versions.toml` 的 `jdk`，JVM 目标用；脚本用 JetBrains Runtime 25） |
| Bundle ID | `org.tasks` |

```bash
./build.sh tasks --install
```

iOS 工程是 `iosApp/iosApp.xcodeproj`，脚本阶段调 `./gradlew :composeApp:embedAndSignAppleFrameworkForXcode` 把共用的 Kotlin 编成 `ComposeApp` framework，kxbuild 直接支持这种接法。Firebase、PostHog 用 SwiftPM 接。`kmp` 模块用 cinterop 调 C 写的 libical，编 Kotlin 之前先用 CMake 把 libical 编成 iPhone 的静态库（Gradle 任务 `buildLibical`）。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| cc: error: unrecognized command-line option ‘-arch’ | 编 libical 的脚本只按 Mac 写：CMake 没指定编译器，Linux 上找到的是 gcc；还要编模拟器版，见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | `kmp/build-libical.sh` 不在 Mac 上时给 CMake 指定 kxbuild 工具链里的 `clang`（`-DCMAKE_C_COMPILER_TARGET=arm64-apple-ios16.0`）、`llvm-ar`、`llvm-ranlib`，SDK 用 `xcrun --sdk iphoneos --show-sdk-path`，只编真机那一份；`sysctl -n hw.ncpu` 取不到时用 `nproc` |
| Crashlytics/upload-symbols: 无法执行二进制文件：可执行文件格式错误 | 上传 dSYM 的 `upload-symbols` 是 macOS 程序；编的人也没有作者 Firebase 项目的权限，本来就传不上去 | Crashlytics 那个脚本阶段开头加 `[ "$(uname -s)" = Darwin ] || exit 0`，不在 Mac 上时不上传符号 |

## 脚本做的步骤（doctor 和编译之外）

- `iosApp/Configuration/Local.xcconfig`（`Config.xcconfig` 会 `#include?` 它，上游忽略这个文件）写 `OTHER_SWIFT_FLAGS = $(inherited) -D KXBUILD_NO_APP_INTENTS`，配合补丁里的编译条件。

## project.patch 改了什么

- `kmp/build-libical.sh`：不在 Mac 上时用工具链里的 clang（`-target arm64-apple-ios16.0`）、llvm-ar、llvm-ranlib，只编真机那一份（没有模拟器 SDK）。在 Mac 上照旧。
- Xcode 工程里 Crashlytics 上传符号的脚本阶段：不在 Mac 上时跳过。
- `AppIntents.swift`、`SpotlightIndex.swift`、`iOSApp.swift`：App Intents 和 Spotlight 索引的代码套上 `#if !KXBUILD_NO_APP_INTENTS`。

<!-- kxbuild-workaround: kxbuild-appintents-transient-entity -->
> **等 kxbuild 修复**：不关掉的话，`ExtractAppIntentsMetadata` 报 `Parameter 'locationTrigger' should have query type 'AppIntents._TransientAppEntityQuery<Tasks.LocationTriggerEntity>' but no record of the query can be found`。这些 App Intents 和 Spotlight 索引都只在 iOS 27 上用，iOS 27 以下的手机上没有差别。修好后这一步会去掉。

## 装上以后

第一次打开会弹「允许使用无线数据」，选「Continue without sync」不登录也能用。建任务、设截止日期和时间、勾掉、清单、过滤器（Today）都正常（iPhone XR，iOS 18.7.12）。
