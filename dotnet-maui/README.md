# .NET MAUI

没有 Mac，在 Linux 上用 [kxbuild](https://www.kxbuild.net) 把 .NET MAUI 写的开源项目各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
node build.mjs dotnet-podcasts --install
```

每个项目在 `dotnet-maui/<项目>/` 里放的是：编的是上游哪个提交、用哪个 .NET SDK、为了编过要打的补丁，以及遇到过的报错和改法。`dotnet-maui/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`，运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的方式放好 |
| .NET SDK | 每个项目要的版本见它的 `app.conf`（`DOTNET_SDK=`），见「.NET SDK」。`maui-ios` workload 脚本会装 |
| Node | 运行脚本用，18 或更新的版本，哪个版本都行 |
| git | |

编过这几个项目的环境：Ubuntu 24.04，kxbuild 1.0.2026122403（HackerNews 是 1.0.2026122413），.NET SDK 11.0.101，iPhone X（iOS 16.7.11）。脚本要求 kxbuild 是 1.0.2026122303 或更新的版本。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译 Release，ipa 在 App 工程的 bin/Release/<TargetFramework>/ios-arm64/publish/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志、下载的东西放在哪，怎么换一份干净的克隆，怎么跳过「等 kxbuild 修复」的步骤，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 每一步的输出分开放：`doctorN.log`、`workloadN.log`、`buildN.log`。

### .NET SDK

脚本不管 .NET SDK 是怎么装的：`app.conf` 写了 `DOTNET_SDK=` 时，设了 `DOTNET_ROOT_CMD`（环境变量，或者写进仓库根目录的 `local.env`）就用它找到那个 SDK 的目录（`%s` 换成版本），设成 `DOTNET_ROOT`、放到 `PATH` 最前面；没设就用 `PATH` 上的 `dotnet`。例如用 [mise](https://mise.jdx.dev)：

```bash
mise install dotnet@11.0.101
export DOTNET_ROOT_CMD="mise where dotnet@%s"
```

## 每个项目都做的步骤

`lib/common.mjs`（克隆、打 `project.patch` 在仓库根目录的 `lib/common.mjs`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交，打 `project.patch`。
2. `kxbuild doctor <App>.csproj`：认出 .NET for iOS / .NET MAUI 工程。在 Linux 上它还会让 iOS 的 workload 能装上：.NET SDK 自带的清单里，iOS 要的 Mono 运行时只写了 Windows 和 macOS，不先 doctor 的话 `dotnet workload install maui-ios` 报「此平台不受支持」。
3. 没装 `app.conf` 里的 `WORKLOAD`（默认 `maui-ios`）就 `dotnet workload install`，装完再 `kxbuild doctor` 一次，把 kxbuild 的编译、签名接进 workload。
4. `kxbuild build <App>.csproj -c Release`（加 `--install` 就装到手机）。

项目特有的步骤在 `dotnet-maui/<项目>/prepare.mjs` 里，分两段：`beforeDoctor`、`afterDoctor`，各是一个函数，或者几个步骤排成的数组。要给 `kxbuild build` 另加构建设置（`-D 名字=值`，就是 MSBuild 属性）的，在编译之前的某一段里调 `b.addBuildSetting('名字=值')`。

<!-- kxbuild-workaround: ios-sdk-older-than-dotnet-workload -->
> **等 kxbuild 修复**：kxbuild 的 iOS SDK（现在最新是 27.2）比 .NET 11 默认的 iOS workload（27.3）旧，工程只写 `net11.0-ios` 时，Release 的托管注册器报 `MT4162: The type '…' is not available in iOS 27.2 (it was introduced in iOS 27.3)`。脚本先看 kxbuild 的 iOS SDK 是哪个版本：
>
> - 27.2（.NET 11 有这个版本的 iOS workload）：编译时带上 `lib/ios-platform-version.props`（`-D CustomAfterMicrosoftCommonProps=…  -D KxIosPlatformVersion=27.2`），让 `net11.0-ios` 用 27.2 的 workload，等于写成 `net11.0-ios27.2`，工程文件不改。直接在命令行设 `TargetPlatformVersion` 不行：它也会传给只给 `net11.0` 的库工程，报 `MSB4184`。
> - 27.1（.NET 11 没有这个版本的）：加 `-D Registrar=dynamic`，改用动态注册器（运行时再注册，编译时不生成注册代码）。换成 `partial-static` 也能编过，但 App 一打开就崩。
>
> kxbuild 的 iOS SDK 换成更新的版本：把 [ios-sdk](https://github.com/iosnative557/ios-sdk) 的 `iPhoneOS.platform.zip`、`toolchain.zip` 放进 kxbuild 的 `sharedcomponents` 目录再跑 doctor；27.2 要 Swift 6.4.2，doctor 会说。修好后这一步会去掉。

<!-- projects:list-dotnet-maui -->

## 3 个项目

| 项目 | 是什么 | 上游 | MAUI | 特别的地方 |
|---|---|---|---|---|
| [dotnet-podcasts](dotnet-podcasts/) | 微软 .NET Conf 的示例播客 App，数据来自同一仓库里的服务端（仓库已归档） | [microsoft/dotnet-podcasts](https://github.com/microsoft/dotnet-podcasts) 的 `src/Mobile` | 11.0.0 | 服务端换成一个 Node 写的小服务端（server.mjs），App 连它 |
| [MarvelousMAUI](MarvelousMAUI/) | 世界八大奇迹的图文展示 App，动画多（照 Flutter 的 Wonderous 做的 MAUI 版） | [RadekVyM/MarvelousMAUI](https://github.com/RadekVyM/MarvelousMAUI) 的 `src/Marvelous.Maui` | 10.0.30 | 原来是 .NET 10，升到 .NET 11 才在 Linux 上编得了（.NET 10 的 iOS AOT 编译器只有 Mac 版） |
| [HackerNews](HackerNews/) | Hacker News 热门帖子，用 Azure AI 给标题做情感分析 | [TheCodeTraveler/HackerNews](https://github.com/TheCodeTraveler/HackerNews) 的 `src/HackerNews` | 10.0.101 | 原来是 .NET 10，升到 .NET 11 才在 Linux 上编得了；最低 iOS 从 17.0 降到 16.0 |

<!-- /projects:list-dotnet-maui -->

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- 只在 Ubuntu 上试过，Windows 的 WSL 上没有试过。
