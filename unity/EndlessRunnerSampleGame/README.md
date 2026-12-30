# EndlessRunnerSampleGame

Unity 官方做给手机的跑酷示例 Trash Dash：一只猫在街上跑，划屏换道、跳、下滑，躲障碍。竖屏，3D。

| | |
|---|---|
| 上游 | [Unity-Technologies/EndlessRunnerSampleGame](https://github.com/Unity-Technologies/EndlessRunnerSampleGame) |
| 提交 | `8a11421`（2022-08-08） |
| Unity | 2021.3.45f2c1（工程写的 2021.3.6f1，用同一个 LTS 里新的） |
| Bundle ID | `com.unity.trashdash`（工程里 Android 填的就是它，iOS 空着） |
| 导出 | Windows 11 |
| 编译 | Ubuntu 24.04，kxbuild 1.0.2026122718 |
| 试过的手机 | iPhone X（iOS 16.7.11） |

`build.mjs` 还不支持 Unity，照下面一步一步做。

## project.patch

- `ProjectSettings/ProjectSettings.asset`：iOS 的 Bundle ID 填成 `com.unity.trashdash`。不填导出到最后报 `Exception: iOS Bundle ID has not been set up.`（编辑器里改的话，是 Player Settings 的 iOS 那一栏，先勾 Override Default Bundle Identifier 再填）。
- 加一个编辑器脚本 `Assets/Editor/KxExport/ExportIOS.cs`，给命令行导出用：先编 Addressables 的资源包（`AddressableAssetSettings.BuildPlayerContent()`，工程的 `INSTRUCTIONS.txt` 也写着导出前要编；这个工程的 Addressables 1.19 不随 Build 一起编），再按 Build Settings 里勾着的场景导出 iOS，导到环境变量 `EXPORT_DIR`，没设就是工程里的 `Builds/iOS`。

工程代码一处没改。广告、内购、统计三个服务在工程里都关着（`UnityConnectSettings.asset` 的 `m_Enabled: 0`），这几个包没去掉，导出、编译、运行都没出问题。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `Exception: iOS Bundle ID has not been set up.` | 工程里的 `applicationIdentifier` 只有 Android 填了，iOS 空着 | `ProjectSettings.asset` 里 iOS 的 Bundle ID 填成 `com.unity.trashdash`（照 Android 那一栏；编辑器里是 Player Settings 的 iOS 那一栏先勾 Override Default Bundle Identifier 再填） |
## 步骤

1. 克隆，取 LFS 文件，打补丁（Linux 上做就行，Windows 上也一样）：

   ```bash
   git clone https://github.com/Unity-Technologies/EndlessRunnerSampleGame.git
   cd EndlessRunnerSampleGame && git checkout 8a11421
   git lfs pull
   git apply <本目录>/project.patch
   ```

   整个工程约 200 MB。检出后 `git status` 里会有一大片 `Assets/Textures`、`Assets/UI` 的图显示改过：这些图在仓库里是直接提交的，后来 `.gitattributes` 才把它们划给 LFS，git 按 LFS 的规则看就成了「改过」，其实没改。

2. 拷到 Windows，用 Unity 2021.3 导出（第一次打开工程、导入资源、切 iOS 要几分钟）：

   ```powershell
   & "<Unity 安装目录>\Editor\Unity.exe" -batchmode -nographics -projectPath <工程> -buildTarget iOS -executeMethod ExportIOS.Run -logFile export.log
   ```

   日志里最后是 `ExportIOS result: Succeeded`。也可以在编辑器里做：Addressables Groups 里 Build ▸ New Build ▸ Default Build Script，再 File ▸ Build Settings ▸ Build（Build And Run 是灰的）。

3. 把 `Builds/iOS`（约 750 MB）拷回 Linux，编译：

   ```bash
   kxbuild doctor Builds/iOS/Unity-iPhone.xcodeproj
   kxbuild build Builds/iOS/Unity-iPhone.xcodeproj -t Unity-iPhone -c Release --install
   ```

   导出的工程里没有 `Podfile`、没有 `.metal`。`Classes/Native/` 里是 IL2CPP 从 C# 转出来的 C/C++（C# 原文留在注释里），引擎是编好的 `Libraries/libiPhone-lib.a`。Debug 编 30 秒左右。

## 装上以后

竖屏。Made with Unity（个人版的启动画面）→ 开始画面 → 选角色 → 新手教程：换道、跳、下滑各要躲过 3 个障碍，每一步第一个障碍前游戏停住等你做对。手机屏比游戏设计的窄，最左、最右两道露一半。教程做没做完记在 App 沙盒的 `Documents/save.bin` 里。
