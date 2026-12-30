# dotnet-podcasts

.NET Podcasts：微软在 .NET Conf 2021、2022 上演示的参考 App，仓库已经归档。手机端 `src/Mobile` 是 .NET MAUI 写的（有几页是 Blazor Hybrid），节目来自同一个仓库里的服务端。这里是没有 Mac、在 Linux 上把它升到 .NET 11、编成 iOS App 的做法。README 里写的官方部署已经解析不到了，服务端换成这个目录里的 `server.mjs`。

| | |
|---|---|
| 上游 | [microsoft/dotnet-podcasts](https://github.com/microsoft/dotnet-podcasts) 的 `src/Mobile` |
| 提交 | `5ee8be2`（2024-05-02） |
| .NET | 原来是 .NET 7，升到 .NET 11：.NET SDK 11.0.101，`maui-ios` workload，MAUI 11.0.0 |
| Bundle ID | `com.Microsoft.NetConf2021.Maui` |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs dotnet-podcasts --patch-only                              # 先克隆、打补丁：服务端要读克隆里的节目源
node dotnet-maui/dotnet-podcasts/server.mjs                              # 起服务端，端口 5003，第一次启动先抓 RSS
PODCASTS_API=http://<这台电脑的局域网 IP>:5003/ node build.mjs dotnet-podcasts --install
```

手机要连得上这台电脑的 5003 端口。`PODCASTS_API` 不设，App 里还是原来的 `http://localhost:5003/`，在手机上连的是手机自己，首页是空的。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `error NETSDK1202: The workload 'net7.0-ios' is out of support and will not receive security updates in the future.` | [.NET 11 SDK 不再支持 net7.0-ios](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#net-11-不认-net70-的工程) | 三个工程的 `TargetFrameworks` 里 `net7.0` 换成 `net11.0` |
| `error: The SupportedOSPlatformVersion value '14.2' in the project file is lower than the minimum value '15.0'.` | [.NET 11 的 iOS 最低版本是 15.0](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#net-11-的-ios-最低版本是-150) | App 和 SharedMauiLib 给 iOS 的 `SupportedOSPlatformVersion` 从 14.2 改成 15.0 |
| `error: MT7199: The app's Info.plist does not contain a UIApplicationSceneManifest dictionary.` | [iOS 27 SDK 要求用 UIScene](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#ios-27-sdk-要-uiscene-清单) | `Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加一个 `SceneDelegate.cs` |
| `error: CS0103: The name 'podcastImage' does not exist in the current context` | [MAUI 11 的 XAML 源码生成器只给当前平台的分支生成名字](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#maui-11-只给当前平台生成-xname) | `Controls/Player.xaml.cs` 里只在桌面那一套界面里有的两个控件，用到的两行加上 `#if MACCATALYST || WINDOWS` |

这四处用 Mac 编也一样要改，都在 `project.patch` 里。

## 改了什么

`project.patch`：

- `src/Mobile/Microsoft.NetConf2021.Maui.csproj`、`src/Lib/SharedMauiLib/SharedMauiLib.csproj`、`src/Web/Components/Podcast.Components.csproj`：`TargetFrameworks` 里的 `net7.0` 换成 `net11.0`；App 和 SharedMauiLib 给 iOS 的 `SupportedOSPlatformVersion` 从 14.2 改成 15.0。
- `src/Mobile/Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加 `src/Mobile/Platforms/iOS/SceneDelegate.cs`，照现在的 MAUI 模板。
- `src/Mobile/Controls/Player.xaml.cs`：`podcastImage`、`duration` 只在桌面那一套界面里，用到它们的两行加上 `#if MACCATALYST || WINDOWS`。

NuGet 包没有升，`Microsoft.AspNetCore.Components.Web` 7.0 在 net11.0 上照样能用，编的时候多一条 NU1902（有已知漏洞）的警告。

## 脚本做的步骤（doctor 和编译之外）

- `prepare.mjs`，doctor 之前：设了 `PODCASTS_API` 就把 `src/Mobile/Config.cs` 的 `APIUrl` 换成它。

<!-- kxbuild-workaround: ios-sdk-older-than-dotnet-workload -->
> **等 kxapp 支持**：kxapp 的 iOS SDK 比 .NET 11 默认的 iOS workload 旧：SDK 是 27.2 时让 iOS 的 TargetFramework 用 27.2 的 workload（不改工程），27.1 时加 `-D Registrar=dynamic`，见 [.NET MAUI 的 README](../README.md)。kxapp 支持以后这一步会去掉。

## 服务端

`server.mjs` 代替仓库里那一套（SQL Server、Azurite、API、抓 RSS 的 worker），只用 Node 自带的模块：

- 只做 App 调的三个接口：`GET /categories`、`GET /shows?limit=&term=&categoryId=`、`GET /shows/<id>`，返回的字段和仓库里 `Podcast.API` 的一样。
- 节目源和分类读克隆里的 `Seed.cs`，启动时抓这些播客的 RSS，每个留最近 30 集，存在 `CACHE_DIR/dotnet-podcasts-server/shows.json`，一天内再启动直接用它；`--refresh` 重新抓。2026-12-24 抓的时候，22 个 RSS 抓到 16 个，别的连不上、404 或者没有单集。
- 图片、音频从这台电脑转一手，手机只要连得上这台电脑；`--direct` 不转，手机直接连播客网站。
- 「一起听」（Listen Together）用的 SignalR 服务没有做，那一页连不上。

## 装上以后

- 首页（What's new、Specially for you）、Categories 和分类里的节目、节目详情、单集列表、播放都能用。声音没有实际听；订阅、搜索没试。
- 手机第一次连局域网里的服务端时会弹「本地网络」权限：点允许之前发出去的请求失败，App 显示「Oops / Something went wrong」，再打开一次就好了。
