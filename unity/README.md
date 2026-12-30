# Unity

没有 Mac，用 [kxapp](https://www.kxapp.com) 把 Unity 写的开源游戏编译成 iOS App。Unity 打 iOS 包分两步：Unity 编辑器把游戏导出成 Xcode 工程（Windows、macOS 版都能做），再用 Xcode 编译、签名（官方说只能在 Mac 上）。第一步在 Windows 上做，导出的 Xcode 工程拷到 Linux 上交给 kxbuild。

`build.mjs` 还不支持 Unity（导出要在 Windows 的 Unity 里做），每个项目的 README 写了打哪些补丁、怎么导出、怎么编，照着一步一步做。

## 要先装什么

| 要装的 | 在哪 | 说明 |
|---|---|---|
| Unity 编辑器和 iOS Build Support | Windows | 用工程写的那个大版本（`ProjectSettings/ProjectVersion.txt`），见下面 |
| Unity 的许可证 | Windows | 个人版也要用 Unity 账号激活一次（Unity Hub 里登录），命令行、编辑器都认 |
| kxbuild | Linux | 装好后把它的 `bin` 目录加进 `PATH`，运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | Linux | 按 kxbuild 的方式放好 |
| git、git-lfs | Linux（或 Windows） | Unity 的工程常用 Git LFS 存图片、模型，克隆后要 `git lfs pull` |

编过这个项目的环境：Windows 上 Unity 2021.3.45f2c1（国内下载站给的中国版构建，版本号多一个 `c1`），Linux 是 Ubuntu 24.04、kxbuild 1.0.2026122718，iPhone X（iOS 16.7.11）。

## 装 Unity

- 编辑器、iOS 模块可以不经 Unity Hub 装：`UnitySetup64-<版本>.exe /S /D=<目录>` 装编辑器，`UnitySetup-iOS-Support-for-Editor-<版本>.exe /S /D=<同一个目录>` 装 iOS 模块。Hub 只用来登录、激活许可证。
- 用同一个大版本里新一点的（工程写的 2021.3.6f1，用 2021.3.45f2）没问题：打开时 Unity 自动把几个包升到这个版本配的，`ProjectSettings` 重新存一遍。

## 导出 Xcode 工程（Windows）

- 编辑器里：File ▸ Build Settings 选 iOS（Switch Platform），Build And Run 是灰的，Build 能点，选一个空文件夹就导出 Xcode 工程。
- 命令行：Unity 的命令行没有直接导出 iOS 的参数，要在工程里放一个编辑器脚本，用 `BuildPipeline.BuildPlayer(… BuildTarget.iOS …)`，再 `Unity.exe -batchmode -nographics -projectPath <工程> -buildTarget iOS -executeMethod <类>.<方法> -logFile <日志>`。各项目的 `project.patch` 里带着这个脚本。
- iOS 的 Bundle ID 一定要有，没有时导出到最后报 `Exception: iOS Bundle ID has not been set up.`。编辑器里在 Player Settings 的 iOS 那一栏：2021.3 要先勾 Override Default Bundle Identifier 才能填，不勾时灰着显示公司名加产品名拼出来的那个。
- 用 Addressables 的工程，Addressables 1.19 默认不随 Build 一起编资源包，要先编（编辑器里 Window ▸ Asset Management ▸ Addressables ▸ Groups ▸ Build ▸ New Build ▸ Default Build Script，命令行脚本里 `AddressableAssetSettings.BuildPlayerContent()`）。
- Windows 上的 Unity 不给 iOS 编 Burst：导出日志里有一句 `Burst Cross Compilation to iOS/tvOS for standalone player, is only supported on OSX Editor at this time, burst is disabled for this build.`。EndlessRunnerSampleGame 照样导出、能玩；用了 Burst 作业的工程会怎样没试。

导出来的是 `Unity-iPhone.xcodeproj`（target `Unity-iPhone` 是 App，`UnityFramework` 是游戏本身）：C# 被 IL2CPP 转成 `Classes/Native/` 下的 C++，引擎是编好的静态库 `Libraries/libiPhone-lib.a`。整个目录拷到 Linux。

## 编译（Linux）

```bash
kxbuild doctor <导出目录>/Unity-iPhone.xcodeproj
kxbuild build <导出目录>/Unity-iPhone.xcodeproj -t Unity-iPhone -c Release --install
```

导出时选的 Run in Xcode as（Debug、Release）不影响，kxbuild 按 `-c` 编。导出目录里有 `.metal` 文件（自己写的 Metal 着色器）、有 `Podfile`（Firebase 这类插件）的工程这里还没编过。

<!-- projects:list-unity -->

## 1 个项目

| 项目 | 是什么 | 上游 | Unity | 特别的地方 |
|---|---|---|---|---|
| [EndlessRunnerSampleGame](EndlessRunnerSampleGame/) | 跑酷游戏 Trash Dash（Unity 官方示例） | [Unity-Technologies/EndlessRunnerSampleGame](https://github.com/Unity-Technologies/EndlessRunnerSampleGame) | 2021.3.45f2c1 | 在 Windows 上用 Unity 导出 Xcode 工程，拷回 Linux 编 |

<!-- /projects:list-unity -->
