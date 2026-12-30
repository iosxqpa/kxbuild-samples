# MarvelousMAUI

Marvelous .NET MAUI：照 Flutter 的 Wonderous（gskinner 做的世界八大奇迹图鉴，在这个仓库里是 `flutter/flutter-wonderous-app`）一页页重写的 .NET MAUI 版。App 在 `src/Marvelous.Maui`，引用 `src/Marvelous.Core`、`src/Marvelous.Data` 两个库。这里是没有 Mac、在 Linux 上把它升到 .NET 11、编成 iOS App 的做法。

| | |
|---|---|
| 上游 | [RadekVyM/MarvelousMAUI](https://github.com/RadekVyM/MarvelousMAUI) 的 `src/Marvelous.Maui` |
| 提交 | `596038d`（2026-02-20） |
| .NET | 原来是 .NET 10，升到 .NET 11：.NET SDK 11.0.101，`maui-ios` workload；MAUI 的包还是工程里写的 10.0.30 |
| Bundle ID | `com.radekvym.marvelous.maui` |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs MarvelousMAUI --install
```

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `error: The AOT compiler '' does not exist.` | [kxapp 支持 .NET 11 及以后，.NET 10 的 iOS 真机包要的 AOT 编译器只有 Mac 版](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#net-10-的工程要升到-net-11) | 三个工程的 `net10.0` 换成 `net11.0`（App 的 `TargetFrameworks`、iOS 图标和 Debug 配置的条件，两个库的 `TargetFramework`），包都没升 |
| `error: MT7199: The app's Info.plist does not contain a UIApplicationSceneManifest dictionary.` | [iOS 27 SDK 要求用 UIScene](https://iosxqpa.github.io/blog/dotnet-maui-apps-without-mac/#ios-27-sdk-要-uiscene-清单) | `Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加一个 `SceneDelegate.cs` |

kxapp 支持的是 .NET 11 及以后：.NET 10 的 iOS App 跑在 Mono 上，编真机包要 Mono 的 AOT 编译器，它只有 Mac 版；.NET 11 换成 CoreCLR 和 ReadyToRun，预编译的 `crossgen2` 有 Linux、Windows 版，所以要升到 .NET 11。UIScene 清单用 Mac 编也一样要加。

## 改了什么

`project.patch`：

- `src/Marvelous.Maui/Marvelous.Maui.csproj`：`TargetFrameworks` 和几处按平台的条件（iOS 图标、Debug 配置）里的 `net10.0` 换成 `net11.0`；`src/Marvelous.Core`、`src/Marvelous.Data` 的 `TargetFramework` 也换成 `net11.0`。NuGet 包一个都没升（Microsoft.Maui.Controls 10.0.30、CommunityToolkit.Maui 14.0.0、SimpleToolkit），编的时候只有 XAML 绑定的 XC0022、XC0025 警告。
- `src/Marvelous.Maui/Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加 `src/Marvelous.Maui/Platforms/iOS/SceneDelegate.cs`，照现在的 MAUI 模板。

## 脚本做的步骤（doctor 和编译之外）

<!-- kxbuild-workaround: ios-sdk-older-than-dotnet-workload -->
> **等 kxapp 支持**：kxapp 的 iOS SDK 比 .NET 11 默认的 iOS workload 旧：SDK 是 27.2 时让 iOS 的 TargetFramework 用 27.2 的 workload（不改工程），27.1 时加 `-D Registrar=dynamic`，见 [.NET MAUI 的 README](../README.md)。kxapp 支持以后这一步会去掉。

## 装上以后

首页是八大奇迹的插画，按字母排（第一页是奇琴伊察），每次打开 1 秒后弹一张「关于」卡片（App 自己的设计）。Release 包 259 MB，大多是图片（jpg、png 解压后 243 MB）。
