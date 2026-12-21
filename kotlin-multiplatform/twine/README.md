# twine

Twine 是 Kotlin / Compose Multiplatform 写的 RSS 阅读器：RSS、Atom、JSON 订阅，Material 3 动态配色，阅读视图，播客。

| | |
|---|---|
| 上游 | [msasikanth/twine](https://github.com/msasikanth/twine) |
| 提交 | `90a9bd6`（2026-12-18，main） |
| Kotlin | 2.4.21，Compose Multiplatform 1.13.0 |
| JDK | 21（各模块 `jvmToolchain(21)`） |
| Bundle ID | `dev.sasikanth.rss.reader` |

```bash
node build.mjs twine --install
```

iOS 工程是 `iosApp/iosApp.xcodeproj`，App 和小组件扩展的脚本阶段都调 `./gradlew :shared:embedAndSignAppleFrameworkForXcode`（`shared` 是静态 framework），kxbuild 直接支持这种接法。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| 打开就崩，崩溃报告里是 `Kotlin_ObjCExport_trapOnUndeclaredException`（依赖注入初始化 `InjectApplicationComponent.initializers`） | Kotlin 代码 `requireNotNull` 了 App Group 的共享容器，去掉能力以后它是 null | `core/data` 的 iOS `DriverFactory`：拿不到 App Group 的共享容器时，数据库放 App 自己的 Application Support 目录（小组件读不到） |
| `DeviceOSVersionTooLow`：Have 16.7.11; need 17.0 | 手机是 iOS 16 | App target 的最低版本 17.0 改成 16.0（Swift 代码不用改；小组件扩展还是 18.5，不挡安装） |
| Release 包一打开就崩：`No Bugsnag API key has been provided` | `#if !DEBUG` 里直接 `Bugsnag.start()`，Info.plist 的 `$(BUGSNAG_API_KEY)` 是空的 | `iosApp/AppDelegate.swift`：Release 下读不到 Bugsnag 的 API key 就不启动 Bugsnag（key 只在上游 CI 里设） |

## project.patch 改了什么

- `core/data/src/iosMain/kotlin/dev/sasikanth/rss/reader/data/database/DriverFactory.kt`：原来 `requireNotNull` 了 App Group 的共享容器，去掉 App Groups 以后它是 null。改成拿不到时数据库放 App 自己的目录；小组件就读不到这个数据库了。
- `iosApp/iosApp.xcodeproj/project.pbxproj`：App target 的最低版本 17.0 改成 16.0，iOS 16 的手机也能装；Swift 代码不用改。小组件扩展的最低版本还是 18.5，不挡 App 安装。
- `iosApp/iosApp/AppDelegate.swift`：Release 下启动崩溃上报 Bugsnag，API key 只在上游的 CI 里设，自己编时是空的，一打开就崩。改成读不到 key 就不启动 Bugsnag。

## 装上以后

GET STARTED → On Device → 选几个订阅源，首页是订阅源的文章列表（iPhone X，iOS 16.7.11，Debug 和 Release 都试过）。

## 额外补丁

默认不打，加 `--extra <名字>` 才打（见仓库 README 的「额外补丁」）：

| 名字 | 加了什么 |
|---|---|
| `mark-all-read-at-bottom` | 文章列表滑到最后多一个「Mark all N as read」按钮（有未读时才有），一点全部标为已读，不用再伸手去点右上角。它是列表的最后一项，不占底栏。改的是 `shared` 的 `commonMain`（`PostList.kt`、`HomeScreen.kt`），安卓、桌面版也有 |
