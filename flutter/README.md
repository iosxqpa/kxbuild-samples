# Flutter

没有 Mac，在 Linux（或 Windows 的 WSL）上用 [kxbuild](https://www.kxbuild.net) 把 <!-- projects:count-flutter -->26<!-- /projects:count-flutter --> 个 Flutter 开源项目各自编译成 iOS App，装到 iPhone 上。在仓库根目录一个项目一条命令：

```bash
node build.mjs flutter-tetris --install
```

每个项目在 `flutter/<项目>/` 里放的是：编的是上游哪个提交、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`flutter/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

报错的原因写在博客的两篇文章里：[Flutter 特有的报错](https://iosxqpa.github.io/blog/flutter-apps-without-mac/)、[和技术栈无关的报错](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/)，这里只链过去。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`（`kxbuild`、`pod`、`xcrun` 都在里面），运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的说明放好。见下面「签名和能力」 |
| [kxbuildfix](https://github.com/iosxqpa/kxbuildfix) | 修复命令，克隆后 `go build -o kxbuildfix .`，把所在目录加进 `PATH` |
| Flutter | 每个项目要的版本见下表：3.47.2、3.50.0、3.50.1 三种。怎么装都行，见「Flutter 版本」 |
| Node | 运行脚本用，18 或更新的版本，哪个版本都行 |
| git | |
| rustup | 只有带 Rust 的项目要：saber、Butterfly、localsend、AppFlowy、rustdesk、NipaPlay-Reload |

AppFlowy、rustdesk、NipaPlay-Reload 还要别的，写在它们各自的 README 里。AppFlowy、rustdesk 的准备步骤要运行几个 bash 脚本（`files/` 里放进上游的，和上游自己的），这两个还要 bash。

编过前 24 个的环境：Ubuntu 24.04，kxbuild 1.0.2026120105 和 1.0.2026120116，iPhone X（iOS 16.7）。NipaPlay-Reload 是后来加的，用的是 kxbuild 1.0.2026120810。

脚本要求 kxbuild 1.0.2026120416 或更新的版本，旧的会直接报错退出：从这个版本起，`kxbuild doctor` 自己会把插件包接进工程、在 Flutter 3.50.x 上改好 Flutter 工具。编前 24 个时用的是之前的版本，要另外跑 `kxbuildfix flutter spm-link`、`spm-enable`，这两个命令现在已经废弃，脚本里也去掉了；各项目 README 里提到它们的地方是当时的记录。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译，ipa 在工程的 ios/build/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志放在哪，怎么换一份干净的克隆，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 每一步的输出分开放：`doctorN.log`、`podN.log`、`buildN.log`，有的项目还有生成代码、编 Rust 的日志。
- 编译失败时，日志最后一行常常只是 `PhaseScriptExecution failed`，见[日志里找真正的报错](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#日志里找真正的报错)。

### Flutter 版本

脚本不管 Flutter 是怎么装的，只检查 `flutter --version` 是不是项目要的版本，不是就停下并提示。

装了多个版本、想让脚本自己切的话，设 `FLUTTER_CMD_PREFIX`（环境变量，或者写进仓库根目录的 `local.env`），里面的 `%s` 会换成版本号，放在每条命令前面。例如用 [mise](https://mise.jdx.dev)：

```bash
export FLUTTER_CMD_PREFIX="mise exec flutter@%s --"
node build.mjs Rain --install      # 自己切到 3.50.0
```

每个版本的 Flutter 都要先被 kxbuild 改过才能用：新装一个版本后，先用它运行一次 `kxbuild doctor`（用 mise 时是 `mise exec flutter@<版本> -- kxbuild doctor`）。kxbuild 不支持的版本（比如很多老项目写的 3.24、3.27、3.29）编不了，所以有几个项目用的不是它自己写的版本，补丁里有一部分就是为了跟上新 Flutter。

## 每个项目都做的步骤

`lib/common.mjs`（克隆、打 `project.patch` 在仓库根目录的 `lib/common.mjs`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交，打 `project.patch`，把 `files/` 里的文件放进去。
2. `kxbuild doctor <工程>`：装依赖、生成 Flutter 的文件，把 Flutter 生成的插件包接进 iOS 工程；Flutter 3.50.x 上还会改好 Flutter 工具，不然插件包是空的。依赖没解出来时它的退出码也是 0，脚本会看输出，见[依赖解不出来](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖解不出来)。
3. `kxbuildfix flutter sdk-path`：让工程里记的 Flutter SDK 路径跟上当前的 flutter。
4. `kxbuildfix flutter sh-to-bash`：把插件里用 `sh` 运行 bash 脚本的地方改成用 `bash`（插件在 pub 缓存里的，改的是缓存里那一份），不改的话报 `cargokit/build_pod.sh: 40: Syntax error: "(" unexpected`，见[Ubuntu 上的 sh 不是 bash](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#ubuntu-上的-sh-不是-bash)。已经把这台电脑的 `sh` 链到 bash（`sudo ln -sf bash /usr/bin/sh`）的话，这一步什么都不会改。
5. `pod install`：有插件只支持 CocoaPods，或者工程里留着 CocoaPods 的检查步骤时才做；后一种不做的话报 `The sandbox is not in sync with the Podfile.lock`，见[CocoaPods](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#cocoapods)。
6. `kxbuildfix appcaps rm-cap --all`：去掉工程里声明的能力，见「签名和能力」。
7. `kxbuild build ios/Runner.xcworkspace -c Release`（加 `--install` 就装到手机）。

项目特有的步骤在 `flutter/<项目>/prepare.mjs` 里，分两段：`beforeDoctor`（第 2 步之前）和 `afterDoctor`（第 4 步之后），各是一个函数，或者几个步骤排成的数组。要给 `kxbuild build` 另加构建设置（`-D 名字=值`）的，在编译之前的某一段里调 `b.addBuildSetting('名字=值')`。

<!-- projects:list-flutter -->

## 26 个项目

| 项目 | 是什么 | 上游 | Flutter | 特别的地方 |
|---|---|---|---|---|
| [flutter-tetris](flutter-tetris/) | 俄罗斯方块 | [boyan01/flutter-tetris](https://github.com/boyan01/flutter-tetris) | 3.47.2 |  |
| [saber](saber/) | 手写笔记 | [saber-notes/saber](https://github.com/saber-notes/saber) | 3.50.0 | 带 Rust |
| [Best-Flutter-UI-Templates](Best-Flutter-UI-Templates/) | 一组界面模板 | [mitesh77/Best-Flutter-UI-Templates](https://github.com/mitesh77/Best-Flutter-UI-Templates) 的 `best_flutter_ui_templates` | 3.47.2 | 有补丁 |
| [flutter-gallery](flutter-gallery/) | Flutter 官方示例 | [kxbuild/flutter-gallery](https://github.com/kxbuild/flutter-gallery) | 3.47.2 |  |
| [fl_chart](fl_chart/) | 图表 | [imaNNeo/fl_chart](https://github.com/imaNNeo/fl_chart) 的 `example` | 3.47.2 |  |
| [flutter_map](flutter_map/) | 地图 | [fleaflet/flutter_map](https://github.com/fleaflet/flutter_map) 的 `example` | 3.47.2 |  |
| [localsend](localsend/) | 局域网互传文件 | [localsend/localsend](https://github.com/localsend/localsend) 的 `app` | 3.47.2 | 带 Rust、分享扩展；去掉 3 项能力 |
| [games-crossword](games-crossword/) | 填字游戏 | [flutter/games](https://github.com/flutter/games) 的 `samples/crossword` | 3.47.2 |  |
| [games-card](games-card/) | 纸牌小游戏 | [flutter/games](https://github.com/flutter/games) 的 `templates/card` | 3.47.2 |  |
| [samples-simple_shader](samples-simple_shader/) | 着色器演示 | [flutter/samples](https://github.com/flutter/samples) 的 `simple_shader` | 3.50.0 |  |
| [flutter_pokedex](flutter_pokedex/) | 宝可梦图鉴 | [hungps/flutter_pokedex](https://github.com/hungps/flutter_pokedex) | 3.47.2 | 有补丁 |
| [flutter-wonderous-app](flutter-wonderous-app/) | 世界奇观图鉴 | [gskinnerTeam/flutter-wonderous-app](https://github.com/gskinnerTeam/flutter-wonderous-app) | 3.47.2 | 带小组件扩展；去掉 2 项能力 |
| [Butterfly](Butterfly/) | 白板画板 | [LinwoodDev/Butterfly](https://github.com/LinwoodDev/Butterfly) 的 `app` | 3.50.1 | 带 Rust |
| [samples-material_3_demo](samples-material_3_demo/) | Material 3 演示 | [flutter/samples](https://github.com/flutter/samples) 的 `material_3_demo` | 3.50.0 |  |
| [anx-reader](anx-reader/) | 电子书阅读器 | [Anxcye/anx-reader](https://github.com/Anxcye/anx-reader) | 3.47.2 | 带分享扩展；去掉 1 项能力；要生成代码 |
| [Rain](Rain/) | 天气 | [darkmoonight/Rain](https://github.com/darkmoonight/Rain) | 3.50.0 |  |
| [gsy_flutter_demo](gsy_flutter_demo/) | 动画和着色器例子 | [CarGuo/gsy_flutter_demo](https://github.com/CarGuo/gsy_flutter_demo) | 3.47.2 |  |
| [flutter_deer](flutter_deer/) | 商家端界面 | [simplezhli/flutter_deer](https://github.com/simplezhli/flutter_deer) | 3.47.2 |  |
| [samples-compass_app](samples-compass_app/) | 旅行规划示例 | [flutter/samples](https://github.com/flutter/samples) 的 `compass_app/app` | 3.50.0 |  |
| [FlutterUnit](FlutterUnit/) | Flutter 组件图鉴 | [toly1994328/FlutterUnit](https://github.com/toly1994328/FlutterUnit) | 3.47.2 | 去掉 1 项能力 |
| [gsy_github_app_flutter](gsy_github_app_flutter/) | GitHub 客户端 | [CarGuo/gsy_github_app_flutter](https://github.com/CarGuo/gsy_github_app_flutter) | 3.47.2 | 补一个上游不带的配置文件 |
| [E-commerce-Complete-Flutter-UI](E-commerce-Complete-Flutter-UI/) | 电商界面 | [abuanwar072/E-commerce-Complete-Flutter-UI](https://github.com/abuanwar072/E-commerce-Complete-Flutter-UI) | 3.47.2 |  |
| [AppFlowy](AppFlowy/) | 笔记和知识库 | [AppFlowy-IO/AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) 的 `frontend/appflowy_flutter` | 3.47.2 | 有补丁；Rust 核心单独编；要 Flutter 3.27.4 生成代码；去掉 3 项能力 |
| [rustdesk](rustdesk/) | 远程桌面 | [rustdesk/rustdesk](https://github.com/rustdesk/rustdesk) 的 `flutter` | 3.47.2 | 有补丁；vcpkg、Rust 库单独编；桥接代码要另外准备；去掉 2 项能力 |
| [NipaPlay-Reload](NipaPlay-Reload/) | 视频播放器 | [AimesSoft/NipaPlay-Reload](https://github.com/AimesSoft/NipaPlay-Reload) | 3.47.2 | 带 Rust；有补丁：工程里用 CMake 编的 C++ 改用 kxbuild 的 clang |
| [Cashew](Cashew/) | 记账 | [jameskokoska/Cashew](https://github.com/jameskokoska/Cashew) 的 `budget` | 3.50.1 | 有补丁：升级一批依赖（带上 pubspec.lock）；给缓存里的 app_settings 打补丁；去掉 2 项能力 |

<!-- /projects:list-flutter -->

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

这个目录里还有一个不在表里的 [games-endless_runner](games-endless_runner/)（跑酷小游戏，同一个仓库的 `templates/endless_runner`）：能编过、能打开，但它是横屏的。

## 签名和能力

脚本不管签名的细节：证书和描述文件由你按 kxbuild 的方式准备，`kxbuild build` 自己去找。

编这些项目时用的是**不带能力的通配符描述文件**，工程里声明了能力就签不上（`Provisioning profile "dev" doesn't include the App Groups capability`），见[能力要去掉](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#能力要去掉)。所以脚本对每个项目都运行 `kxbuildfix appcaps rm-cap --all`，把工程里声明的能力全去掉。<!-- projects:count-flutter -->26<!-- /projects:count-flutter --> 个里有 7 个声明了能力：

| 项目 | 去掉的能力 | 受影响的功能 |
|---|---|---|
| localsend | 推送、组播、App Group | 从相册「分享到 LocalSend」不能用；自动发现设备、在 App 里选文件发送都正常（实测） |
| AppFlowy | 推送、Apple 登录、关联域名 | 登录多半受影响（没有试登录） |
| rustdesk | 推送、读取 Wi-Fi 信息 | 没有试远程连接 |
| anx-reader | App Group（主 App 和分享扩展） | 从别的 App「分享到」它多半不能用（没有实测） |
| flutter-wonderous-app | 推送、App Group（主 App 和小组件扩展） | 桌面小组件多半拿不到数据（没有实测） |
| FlutterUnit | Apple 登录 | 用 Apple 账号登录多半不能用（没有实测） |
| Cashew | 推送、关联域名 | 推送提醒、从链接打开多半不能用（没有实测）；记账、预算正常 |

去掉之后都能打开、能操作。

你的描述文件带着这些能力、想保留的话，把 `flutter/build.mjs` 里 `b.removeCaps()` 那一行去掉。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- 依赖缓存是共用的：`sh-to-bash` 和 AppFlowy、rustdesk、Cashew 的几处补丁改的是 `~/.pub-cache`、`~/.cargo` 里的源码，会影响同一台电脑上用到同一个依赖版本的其他工程。改动都很小（`sh` 换成 `bash`、补一个成员、改一个大小写、改一处判断、加一个 `@preconcurrency`），各项目的 README 里写了改的是哪一处。
- 上游没有锁依赖版本的项目，过一段时间依赖会解到更新的版本，可能冒出新的报错。
- rustdesk 的桥接代码要从官方 CI 下载，产物只保留一天左右；过期后自己生成的那条路没有验证过。见 [rustdesk/README.md](rustdesk/README.md)。
- AppFlowy、rustdesk 的准备步骤很长（Rust 十几分钟、vcpkg），而且 Windows 的 WSL 上没有试过；其余项目的步骤和系统关系不大。
- flutter_map 的地图图片来自国外的服务器，Flutter 的网络请求不走 iOS 系统设置里的代理，手机靠系统代理上网时地图是灰的。和编译无关，见它的 README。
- gsy_github_app_flutter 的登录参数是占位的，能打开但不能用授权登录；要登录就换成自己的参数，见 [它的 README](gsy_github_app_flutter/README.md)。

## 试过但没编成的

| 项目 | 卡在哪 |
|---|---|
| [harmonoid/harmonoid](https://github.com/harmonoid/harmonoid) | 10 个 git 子模块里 9 个要登录才能拉，其中有编译必需的 `taglib`。公开的源码不全，和有没有 Mac 无关 |
| [fluttercandies/wechat_flutter](https://github.com/fluttercandies/wechat_flutter) | 原生部分编过了，卡在 Dart 代码：项目 8 个月没更新，依赖一个接一个跟不上新 Flutter（`wechat_camera_picker-4.6.0/...: Error: Type 'VideoViewType' not found.`）。和有没有 Mac 无关 |
| [Chevey339/kelivo](https://github.com/Chevey339/kelivo) | Flutter 部分编完了，卡在工程里另一步要用 meson 把 iSH 编成 iPhone 的库（`error: missing meson llvm; install with: brew install meson ninja llvm lld`） |

kelivo 卡住的这一类见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编)。NipaPlay-Reload 原来也在这张表里，后来让它的 CMake 用 kxbuild 的 clang 就编过了；kelivo 没有回头再试。

## 加一个项目

新建 `flutter/<项目>/app.conf`，一行一个「名字=值」：

```ini
REPO=https://github.com/<用户>/<仓库>
COMMIT=<完整的提交号>
SUBDIR=<Flutter 工程在仓库里的目录，在根目录就留空>
FLUTTER=<Flutter 版本>
BUNDLE_ID=<Bundle ID，只是记一下>
SUBMODULES=<要拉的子模块目录，没有就不写>
KEEP_FILES=<files/ 里哪些文件已经有了就不覆盖（空格隔开），没有就不写>
CLONE_NAME=<克隆的目录名，和别的项目的仓库同名（比如别人的 fork）时才写，不写就是仓库名>
```

要改上游的源码就在克隆出来的目录里改好，`git diff > flutter/<项目>/project.patch`（不要把 `project.pbxproj`、`Podfile.lock`、`pubspec.lock` 这些工具改的文件带进去）；上游没有的文件放进 `files/`，每次运行都会放一遍，要留给使用者自己改的（比如登录参数）写进 `KEEP_FILES`；别的步骤写进 `prepare.mjs`，照别的项目的写（比如 [anx-reader/prepare.mjs](anx-reader/prepare.mjs)）。
