# HackerNews

一个 .NET MAUI 写的 Hacker News 热门帖子列表：用 `IAsyncEnumerable` 一条条取帖子，取到一条就插进列表；每条标题调 Azure 的 Text Analytics 做情感分析，前面加一个表情。App 在 `src/HackerNews`，单个工程。这里是没有 Mac、在 Linux 上把它升到 .NET 11、编成 iOS App 的做法。

| | |
|---|---|
| 上游 | [TheCodeTraveler/HackerNews](https://github.com/TheCodeTraveler/HackerNews) 的 `src/HackerNews` |
| 提交 | `a8ffe68`（2026-09-07） |
| .NET | 原来是 .NET 10，升到 .NET 11：.NET SDK 11.0.101，`maui-ios` workload；MAUI 的包还是工程里写的 10.0.101 |
| Bundle ID | `com.Minnick.HackerNews` |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs HackerNews --install
```

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `error: The AOT compiler '' does not exist.` | [kxapp 支持 .NET 11 及以后，.NET 10 的 iOS 真机包要的 AOT 编译器只有 Mac 版](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#net-10-的工程要升到-net-11) | `src/Directory.Build.props` 的 `NetVersion` 从 `net10.0` 换成 `net11.0`（App 的 `TargetFrameworks` 和 Debug 配置的条件都用它），包都没升 |
| `error: MT7199: The app's Info.plist does not contain a UIApplicationSceneManifest dictionary.` | [iOS 27 SDK 要求用 UIScene](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#ios-27-sdk-要-uiscene-清单) | `Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加一个 `SceneDelegate.cs` |

kxapp 支持的是 .NET 11 及以后：.NET 10 的 iOS App 跑在 Mono 上，编真机包要 Mono 的 AOT 编译器，它只有 Mac 版；.NET 11 换成 CoreCLR 和 ReadyToRun，预编译的 `crossgen2` 有 Linux、Windows 版，所以要升到 .NET 11。UIScene 清单用 Mac 编也一样要加。

## 改了什么

`project.patch`：

- `src/Directory.Build.props`：`NetVersion` 从 `net10.0` 换成 `net11.0`。App 的 `TargetFrameworks`（`$(NetVersion)-ios;…`）和 Debug 配置的条件都用它。NuGet 包一个都没升（Microsoft.Maui.Controls 10.0.101、CommunityToolkit.Maui 15.0.1、Azure.AI.TextAnalytics 5.3.0 等），编的时候只有上游自己在 `Constants/TextAnalysisConstants.cs` 里写的两条 `#warning`。
- `src/HackerNews/HackerNews.csproj`：给 iOS 的 `SupportedOSPlatformVersion` 从 17.0 改成 16.0，试的手机是 iOS 16；代码里没有用 iOS 17 才有的 API。手机是 iOS 17 及以上的，不改也行。
- `src/HackerNews/Platforms/iOS/Info.plist` 加 `UIApplicationSceneManifest`，加 `src/HackerNews/Platforms/iOS/SceneDelegate.cs`，照现在的 MAUI 模板。

## 脚本做的步骤（doctor 和编译之外）

<!-- kxbuild-workaround: dotnet-tfm-property-not-expanded -->
> **等 kxbuild 修复**：`TargetFrameworks` 写的是 `$(NetVersion)-ios;…`，kxbuild 的 doctor 和 build 不展开这个属性，报 `This .NET project does not target iOS`。`prepare.mjs` 在 doctor 之前把这一行里的 `$(NetVersion)` 换成 `src/Directory.Build.props` 里的值（`net11.0`）。修好后这一步会去掉。

<!-- kxbuild-workaround: ios-sdk-older-than-dotnet-workload -->
> **等 kxbuild 修复**：kxbuild 的 iOS SDK 比 .NET 11 默认的 iOS workload 旧：SDK 是 27.2 时让 iOS 的 TargetFramework 用 27.2 的 workload（不改工程），27.1 时加 `-D Registrar=dynamic`，见 [.NET MAUI 的 README](../README.md)。修好后这一步会去掉。

## 额外补丁

默认不打，加 `--extra <名字>` 才打（见仓库 README 的「额外补丁」）：

| 名字 | 加了什么 |
|---|---|
| `qwen-sentiment` | 标题的情感分析从 Azure 换成阿里云百炼的通义千问（`qwen-flash`）：每条标题问一句，只让它回 positive、negative、neutral 一个词，对应成原来的 😃 ☹️ 😐。编的时候要设一个环境变量：有自己的代理（替 App 加 key 的那种）就设 `SENTIMENT_BASE_URL`（如 `http://192.168.0.100:20017/v1/`），App 里不放 key；没有就设 `DASHSCOPE_API_KEY`（百炼的 API Key），会编进 App。两个都没设，脚本会停下来说明 |

```bash
DASHSCOPE_API_KEY=sk-… node build.mjs HackerNews --extra qwen-sentiment --install
```

## 装上以后

打开就是「Top Stories」，几秒内一条条列出帖子的标题、分数、作者、多久以前。标题前面的情感表情原版要 Azure Text Analytics：仓库里 `Constants/TextAnalysisConstants.cs` 写着的那个 Azure 资源已经没了（地址解析不到），原版编出来一个表情都没有（调用失败时 App 不提示、只是不显示）。打上额外补丁 `qwen-sentiment` 就换成通义千问。
