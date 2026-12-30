# kxbuild-samples

没有 Mac，在 Linux（或 Windows 的 WSL）上用 [kxapp](https://www.kxapp.com) 把开源项目编译成 iOS App、装到 iPhone 上的记录。一个项目一条命令：

```bash
node build.mjs flutter-tetris --install
```

这个仓库不 fork 上游。每个项目一个目录，放的是：编的是上游哪个提交、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`build.mjs` 把上游克隆下来，照着做一遍。

脚本用 Node 写，只用 Node 自带的模块，不用 `npm install`；要 Node 18 或更新的版本。脚本自己只调用 git 和 kxbuild 带的工具（`kxbuild`、`pod`）、[kxbuildfix](https://github.com/iosxqpa/kxbuildfix)，不用 bash、sed、patch、curl、unzip 这些；各项目还要装的（Flutter、JDK、rustup 等，AppFlowy、rustdesk 还要 bash）见各技术栈目录里的 README。

这个仓库原来叫 `flutter-ios-without-mac`，只放 Flutter 项目；旧地址会自动跳到这里。以前的命令 `./build.sh <项目>` 也照样能用（有 sh 的系统上），它只是转给 `node build.mjs`。

## 技术栈

<!-- projects:stacks -->

| 目录 | 是什么 | 怎么编、要先装什么 |
|---|---|---|
| [cordova/](cordova/) | 1 个 Cordova 开源项目 | [cordova/README.md](cordova/README.md) |
| [flutter/](flutter/) | 26 个 Flutter 开源项目 | [flutter/README.md](flutter/README.md) |
| [react-native/](react-native/) | 10 个 React Native / Expo 开源项目（其中 1 个能编过、打不开，1 个编不过） | [react-native/README.md](react-native/README.md) |
| [uni-app/](uni-app/) | 1 个 uni-app 开源项目 | [uni-app/README.md](uni-app/README.md) |
| [godot/](godot/) | 3 个 Godot 开源项目 | [godot/README.md](godot/README.md) |
| [capacitor/](capacitor/) | 1 个 Capacitor 开源项目 | [capacitor/README.md](capacitor/README.md) |
| [dotnet-maui/](dotnet-maui/) | 3 个 .NET MAUI 开源项目 | [dotnet-maui/README.md](dotnet-maui/README.md) |
| [kotlin-multiplatform/](kotlin-multiplatform/) | 7 个 Kotlin Multiplatform / Compose Multiplatform 开源项目 | [kotlin-multiplatform/README.md](kotlin-multiplatform/README.md) |
| [cocos-creator/](cocos-creator/) | 1 个 Cocos Creator 开源项目 | [cocos-creator/README.md](cocos-creator/README.md) |
| [unity/](unity/) | 1 个 Unity 开源项目 | [unity/README.md](unity/README.md) |

<!-- /projects:stacks -->

## 怎么用

```bash
node build.mjs --list                          # 列出所有项目
node build.mjs flutter/flutter-tetris          # 技术栈/项目
node build.mjs react-native/MusicFree          # React Native 的也一样
node build.mjs flutter-tetris --install        # 不写技术栈也行；--install 编完装到连着的 iPhone
```

其余参数、环境变量见各技术栈目录里的 README，或者 `node flutter/build.mjs --help`（换成别的技术栈也一样）。Linux 上也可以直接 `./build.mjs …`。脚本只在 Linux 上用过，Windows 上直接用 Node 运行还没有试过。

### 克隆、日志、下载的东西放在哪

| 是什么 | 默认在 | 换地方 |
|---|---|---|
| 上游的克隆 | `work/<上游仓库名>/` | `WORK_DIR` |
| 每一步的完整输出 | `work/logs/<技术栈>/<项目>/`：`buildN.log`、`doctorN.log`、`podN.log` …，N 每次加一，不覆盖以前的；第一行写着是哪份克隆、哪个提交 | `LOG_DIR` |
| 下载、做出来给几个项目共用的东西（比如 ReadAny 的 onnxruntime） | `work/cache/` | `CACHE_DIR` |

日志不放在克隆里面，删掉克隆、重新克隆都还在。这几个变量（还有各技术栈的 `NODE_CMD_PREFIX`、`FLUTTER_CMD_PREFIX`、`JDK_HOME_CMD` 等）也可以写在仓库根目录的 `local.env` 里（不进 git），脚本运行时先读它；命令行上已经设了的环境变量优先。`local.env` 一行一个「名字=值」，`#` 开头的是注释，值里可以有空格，不用加引号：

```ini
WORK_DIR=/data/kxbuild/work
LOG_DIR=/data/kxbuild/logs
NODE_CMD_PREFIX=mise exec node@%s --
```

可以重复运行：克隆过的不再克隆，补丁打过的不再打，其余每一步都是做过就跳过。要换一份干净的克隆：

```bash
node build.mjs <项目> --new      # 克隆到新目录 <上游仓库名>2、<上游仓库名>3 …，旧的留着对照；之后不加参数就用最新的这份
node build.mjs <项目> --fresh    # 换掉现在这份：先克隆到旁边的 <目录>.fresh，再删掉旧的、把新的挪回来（克隆里还有以前留下的日志就不换）
node build.mjs <项目> --dir <目录>   # 用 work/ 下指定的那一份
```

`--new`、`--fresh` 时旧的那份里有要的提交，就直接从它取，不用重新下载（子模块还是从网上取）。

### 等 kxbuild 修复的步骤

有几步是为了绕开 kxbuild 自己的问题（bug，或者还不支持的，比如还没有的 iOS SDK 版本），README 里标着「等 kxbuild 修复」或「等 kxapp 支持」，项目的 `prepare.mjs` 里写成 `kxbuildWorkaround('<问题>', <函数>, <撤回的函数>)`，默认都做。kxbuild 更新后想看修没修好，加 `--skip <问题>` 跳过那一步（可以写几次），上次留下的改动也会改回去：

```bash
node build.mjs <项目> --skips              # 看这个项目绕开了哪些问题、能不能跳过
node build.mjs <项目> --skip <问题>
node build.mjs <项目> --skip               # 不写问题：跳过所有能跳过的
```

`--skips` 按问题列出每一处，以及在现在这份克隆里能不能跳过：

- 能跳过：每次运行都会重新做的步骤、写了改回去的步骤，还有整个都是为了绕开它的补丁（打过的会撤掉）。
- 要新克隆：这一步改过的东西留在克隆里、没写怎么改回去，要加 `--new` 或 `--fresh`，在新克隆里跳过。
- 跳不了：补丁里只有一处是为了绕开它，别的改动还要，所以照样打。

只写 `--skip`（后面不跟问题）就跳过这个项目里所有能跳过的问题，一处都跳不了的照样做，会提示一句。`--skip` 写了这个项目里没有的问题、要新克隆却没加 `--new`、`--fresh`，或者一处都跳不了，脚本会直接停下来说明。

加这样的步骤时：写成 `prepare.mjs` 里的一个函数，再写一个撤回的函数把它改过的东西改回去（比如往 `.xcode.env.local` 里加的一行），放进它那一段的步骤里：

```js
import { kxbuildWorkaround } from '../../lib/common.mjs';

function linkReactNative(b) { … }     // 绕开问题的那一步，b 是这次编译（b.appDir、b.srcDir、b.run(…) 等）
function unlinkReactNative(b) { … }   // 把它改过的东西改回去

export const afterPod = [
  kxbuildWorkaround('<问题>', linkReactNative, unlinkReactNative),
];
```

一段（`beforeDoctor`、`afterDoctor` 等）可以是一个函数，也可以是几个步骤排成的数组，普通的函数和 `kxbuildWorkaround(…)` 混着放，按顺序做。改的是每次运行都会重新生成的文件，撤回的函数写成空的 `() => {}`。改的是下载依赖时生成、又被缓存起来的文件（比如 `pod install` 时配置 glog 生成的 `config.h`，CocoaPods 缓存的是配置好的那份），撤回的函数改不回 kxbuild 修好后会生成的样子，要清掉这份缓存、在新克隆里跳过才测得准。不写撤回的函数的只能在新克隆里跳过。

用补丁绕开的：改上游仓库里的文件的，单独存成项目目录里的 `workarounds/<问题>.patch`，一个问题一个，第一行写 `kxbuild-workaround: <问题>`，在 `project.patch` 之后打，不和别的改动混在 `project.patch` 里。改 `node_modules` 里依赖的（`patches/<包名>.patch`），整个补丁都是为了绕开一个问题的，第一行也写 `kxbuild-workaround: <问题>`。这两种 `--skip` 时都不打，打过的撤掉。

报错的原因写在博客 [iosxqpa.github.io](https://iosxqpa.github.io/) 的文章里，各项目的 README 只写报错原文和改法，原因链过去。

### 额外补丁

有的项目带着几个额外补丁，放在项目目录的 `extras/` 里，是在上游之外加的小功能。比如 NipaPlay-Reload 的 `same-name-danmaku`：用「输入链接」播放视频时，链接旁边有同名的 `.json` 弹幕就一起加载。默认不打，编出来就是上游原版。要的时候加上：

```bash
node build.mjs NipaPlay-Reload --extra same-name-danmaku   # 打上这一个，可以写几次
node build.mjs NipaPlay-Reload --extras                    # 这个项目的额外补丁全打上
```

同一份克隆下次不加这个选项，打过的会自动退回去；补丁改过了，也会先退掉旧的再打新的。

## 许可证

本仓库自己写的脚本和文档用 MIT 许可证（`LICENSE`）。各项目目录里的补丁和从上游带来的文件是上游代码的改动，各自沿用上游项目的许可证。
