# Cocos Creator

没有 Mac，用 [kxapp](https://www.kxapp.com) 把 Cocos Creator 写的开源游戏编译成 iOS App。Creator 的编辑器只有 Windows、macOS 版，官方文档说发布到 iOS 的选项只在 macOS 上出现；Windows 版的构建面板里确实没有 iOS，但命令行照样能导出 iOS 的 Xcode 工程。所以在 Windows 上用 Creator 的命令行导出，把工程拷到 Linux 上交给 kxbuild。

`build.mjs` 还不支持 Cocos Creator（导出要在 Windows 的 Creator 里做），每个项目的 README 写了打哪些补丁、怎么导出、怎么编，照着一步一步做。

## 要先装什么

| 要装的 | 在哪 | 说明 |
|---|---|---|
| Cocos Creator | Windows | 用工程当时用的那个版本（2.x 的工程里不一定写着，看提交记录、README），见下面 |
| kxbuild | Linux | 装好后把它的 `bin` 目录加进 `PATH`，运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | Linux | 按 kxbuild 的方式放好 |
| git | Linux（或 Windows） | |

编过这个项目的环境：Windows 上 Cocos Creator 2.0.2，Linux 是 Ubuntu 24.04、kxbuild 1.0.2026122718，iPhone X（iOS 16.7.11）。

## 2.x：装老版本的编辑器

- 官方下载站还有 2.0.x 的 `CocosCreator_v2.0.x_<日期>_win.7z`（地址在 [Cocos 论坛的这一帖](https://forum.cocos.org/t/topic/126246)）。7z 里是 Advanced Installer 的安装程序：`<安装程序> /extract` 在当前目录解出 MSI 和 CAB，`msiexec /a <msi> /qn TARGETDIR=<目录>` 只解文件、不注册，也能用。
- 编辑器界面要登录 Cocos 开发者账号，命令行构建不用登录。
- 第一次启动会弹一个选语言的对话框（`%USERPROFILE%\.CocosCreator\settings.json` 的 `"language": "unknown"`）。在 SSH 里跑命令行时看不见这个框，一直卡在 `checking language setting...`：先把 `language` 改成 `zh` 或 `en`。

## 2.x：用命令行导出 iOS 工程（Windows）

```powershell
& "<Creator 安装目录>\CocosCreator.exe" --path <工程> --build "platform=ios;debug=false;template=default" | Out-Host
```

- 一定写 `template=default`：把引擎源码（cocos2d-x 的精简版 cocos2d-x-lite，`external/ios` 里带着 iOS 的预编译库）整个拷进 `build/jsb-default/frameworks/cocos2d-x`，目录拷到别的电脑上能直接编。不写时用 link 模板（`build/jsb-link`），引用编辑器安装目录里的引擎，拿走就断了。
- 引擎只在第一次导出时拷，以后再构建只更新 `res/`、`src/`、`main.js`、Info.plist 这些，`frameworks/cocos2d-x` 里改过的不会被覆盖。
- 在 PowerShell 里要接 `| Out-Host`：Creator 是窗口程序，不接管道时 PowerShell 不等它跑完。
- `debug=false` 时 JS 加密成 `.jsc`（另有一个 `js backups (useful for debugging)` 目录）；`debug=true` 编出来的游戏左下角有帧率统计。
- 原生平台的方向在工程的 `settings/builder.json` 的 `orientation`。只发过网页、小游戏的工程这里常常还是横屏，要按场景的设计分辨率改。

导出来的 Xcode 工程在 `build/jsb-default/frameworks/runtime-src/proj.ios_mac/<工程名>.xcodeproj`（target `<工程名>-mobile` 是 iPhone 的，`<工程名>-desktop` 是 Mac 的）。整个 `build/jsb-default` 拷到 Linux。

## 编译（Linux）

```bash
cd build/jsb-default/frameworks/runtime-src/proj.ios_mac
kxbuild doctor <工程名>.xcodeproj
kxbuild build <工程名>.xcodeproj -t <工程名>-mobile -c Release --install
```

<!-- projects:list-cocos-creator -->

## 1 个项目

| 项目 | 是什么 | 上游 | Cocos Creator | 特别的地方 |
|---|---|---|---|---|
| [so-many-games](so-many-games/) | 一个场景一个的小游戏合集 | [potato47/so-many-games](https://github.com/potato47/so-many-games) | 2.0.2 | 在 Windows 上用 Creator 2.0.2 的命令行导出 Xcode 工程；引擎里删一行 |

<!-- /projects:list-cocos-creator -->
