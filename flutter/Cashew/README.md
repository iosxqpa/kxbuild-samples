# Cashew

记账 App：按类别记收支，设预算，看图表。用了 Firebase（登录、云同步）。

| | |
|---|---|
| 上游 | [jameskokoska/Cashew](https://github.com/jameskokoska/Cashew) 的 `budget` |
| 提交 | `9cfbe50` |
| Flutter | 3.50.1 |
| Bundle ID | `com.budget.tracker-app` |

```bash
node build.mjs Cashew --install
```

Firebase 走 Swift Package，第一次编要下载它的预编译包，解压后约 900 MB（在 DerivedData 里），留够磁盘空间。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `Because budget depends on both intl ^0.18.1 and easy_localization ^3.0.7, version solving failed.`（doctor 里 `flutter pub get` 的输出） | 新 Flutter 的 `flutter_localizations` 要 `intl ^0.20.3`，见[依赖解不出来](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖解不出来) | `intl` 升到 `^0.20.2`（`project.patch`） |
| `clang: error: unsupported option '-G' for target 'arm64-apple-ios15.0'`，`CompileC failed (in target 'BoringSSL-GRPC' from project 'Pods')` | 旧版 Firebase 用 CocoaPods 装时要从源码编 gRPC。`BoringSSL-GRPC` 的 podspec 把 Xcode 的设置名 `GCC_WARN_INHIBIT_ALL_WARNINGS` 当成编译参数加给了每个文件，新的 clang 当成 `-G` 选项不认；Mac 上 Xcode 16 起也一样 | Podfile 的 `post_install` 里去掉 `BoringSSL-GRPC` 每个文件上的 `-GCC_WARN_INHIBIT_ALL_WARNINGS`（`project.patch`） |
| `gRPC-Core/src/core/lib/promise/detail/basic_seq.h:103:38: error: a template argument list is expected after a name prefixed by the template keyword [-Wmissing-template-arg-list-after-template-kw]` | 旧版 gRPC 的 C++ 写法，新的 clang（LLVM 19 起，Mac 上是 Xcode 16.3 起）默认当成错误 | Podfile 的 `post_install` 里给 `gRPC-` 开头的 Pod 加 `-Wno-missing-template-arg-list-after-template-kw`（`project.patch`） |
| `win32-5.0.6/lib/src/guid.dart:32:9: Error: Type 'UnmodifiableUint8ListView' not found.`、`material_symbols_icons-4.2768.0/lib/src/icon_data.dart:7:32: Error: The class 'IconData' can't be extended outside of its library because it's a final class.`、`carousel_slider-4.2.1/lib/carousel_slider.dart:9:1: Error: 'CarouselController' is imported from both ...`、`value_layout_builder-0.3.1` 缺成员、`device_preview-1.1.0` 的 `subtitle2`、`backgroundColor`、`flutter_sticky_header-0.6.5` 的 `hashValues`、`home_widget-0.5.0/lib/src/home_widget.dart:176:11: Error: No named parameter with the name 'size'.` | [依赖里的代码编不过](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖里的代码编不过)：这几个依赖的旧版用了 Flutter 3.50 里已经改掉的东西 | 升 `carousel_slider` `^5.1.2`、`flutter_sticky_header` `^0.8.0`、`material_symbols_icons` `^4.2960.0`、`device_preview` `^1.3.1`、`home_widget` `^0.7.0`，再 `flutter pub upgrade`（约束内全升），`pubspec.lock` 带进 `project.patch` |
| `ERROR target 'app_settings' has invalid header directory 'include'` | [目录名的大小写](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#目录名的大小写)：`app_settings` 5.2.0 的 Swift 包目录写成了小写的 `sources/`，Linux 的文件系统区分大小写，找不到 `Sources/`；Mac 上不区分，能编。6.1.1 里是 `Sources/` | `app_settings` 升到 `^6.1.1`（`project.patch`） |
| `AppSettingsPlugin.swift:6:43: error: conformance of 'AppSettingsPlugin' to protocol 'FlutterPlugin' crosses into main actor-isolated code and can cause data races` | `app_settings` 6.1.1 把整个插件类标成 `@MainActor`，它的 Swift 包按 Swift 6 语言模式编，这样写是错误（走 CocoaPods 时按 Swift 5 编，只是警告） | `prepare.mjs` 在 doctor 之后给 pub 缓存里的 `app_settings` 6.1.1 打 `app_settings.patch`：这条 conformance 前加 `@preconcurrency` |

BoringSSL-GRPC、gRPC-Core 那两条是升级依赖之前遇到的。升级以后 Firebase 不再用 CocoaPods 装，这两个 Pod 已经不编了；Podfile 里的改动留着，不影响。

## 脚本做的步骤（doctor 和编译之外）

- `project.patch`：`pubspec.yaml` 里 7 个依赖的版本，`pubspec.lock`（照 `flutter pub upgrade` 的结果），`ios/Podfile` 的 `post_install`。
- `prepare.mjs`，doctor 之后：给依赖缓存（`~/.pub-cache`）里的 `app_settings` 6.1.1 打 `app_settings.patch`，打过的跳过。缓存是所有工程共用的，这是只加一个 `@preconcurrency` 的改动；要还原就删掉缓存里的 `app_settings-6.1.1`，重新 `flutter pub get`。
- `pod install`。
- `kxbuildfix appcaps rm-cap --all`。

## 去掉的能力

推送（`aps-environment`）、关联域名（`applinks:cashewapp.web.app`）。记账、预算这些本地功能不受影响；没有试推送提醒和从链接打开。

## 装上以后

首页、预算页、编辑预算都能用（iPhone XR，iOS 18.7.12）。没有试登录和云同步。

## 额外补丁

默认不打，加 `--extra <名字>` 才打（见仓库 README 的「额外补丁」）：

| 名字 | 加了什么 |
|---|---|
| `budget-carry-over` | 预算结转：编辑预算页多一个开关「Carry over leftover」，打开后上个周期没花完的加到这个周期的预算里，超支的从里面扣掉；每个预算单独开关，只往前算一个周期，自定义周期的预算不支持。预算卡片上写出结转了多少（「carried over from last period」） |
