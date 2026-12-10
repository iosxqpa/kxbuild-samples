# React Native

没有 Mac，在 Linux 上用 [kxbuild](https://www.kxbuild.net) 把 React Native / Expo 写的开源项目各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
./build.sh MusicFree --install
```

每个项目在 `react-native/<项目>/` 里放的是：编的是上游哪个提交、用哪个版本的 Node 和包管理器、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`react-native/build.sh` 把上游克隆下来，照着做一遍；根目录的 `build.sh` 只是按项目名转给它。

报错的原因写在博客的两篇文章里：[React Native 特有的报错](https://iosxqpa.github.io/blog/react-native-apps-without-mac/)、[和技术栈无关的报错](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/)，这里只链过去。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`（`kxbuild`、`pod`、`xcrun` 都在里面），运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的说明放好。见下面「签名和能力」 |
| [kxbuildfix](https://github.com/iosxqpa/kxbuildfix) | 修复命令，克隆后 `go build -o kxbuildfix .`，把所在目录加进 `PATH`。这里只用它去掉工程里的能力 |
| Node | 每个项目要的版本见下表，怎么装都行，见「Node 版本」。yarn、pnpm 用 Node 自带的 corepack 运行，不用另外装 |
| git、bash、patch | |
| cmake、ninja | ReadAny、JKVideo 要（`sudo apt install cmake ninja-build`） |
| curl、unzip、zip | ReadAny 要 |

编过这几个项目的环境：Ubuntu 24.04，kxbuild 1.0.2026120609，iPhone X（iOS 16.7）。后来用这里的脚本从头再编一遍时是 kxbuild 1.0.2026120810。脚本要求 kxbuild 是 1.0.2026120609 或更新的版本。

## 怎么用

```bash
./build.sh --list                    # 列出项目
./build.sh <项目>                    # 编译，ipa 在工程的 ios/build/ 里
./build.sh <项目> --install          # 编完装到连着的 iPhone
./build.sh <项目> --patch-only       # 只克隆、打补丁
./build.sh <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志放在哪，怎么换一份干净的克隆，怎么跳过「等 kxbuild 修复」的步骤，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 可以重复运行：锁文件没变就不再装 JS 依赖。
- 每一步的输出分开放：`installN.log`（装 JS 依赖）、`doctorN.log`、`podN.log`、`buildN.log`。
- 编译失败时，日志最后一行常常只是 `PhaseScriptExecution failed`，见[日志里找真正的报错](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#日志里找真正的报错)。

### Node 版本

脚本不管 Node 是怎么装的，只检查 `node --version` 是不是项目要的版本，不是就停下并提示。版本取仓库里写的（`.nvmrc`、`package.json` 的 `engines`）；仓库没写的，取它 GitHub Actions 里用的大版本。

装了多个版本、想让脚本自己切的话，设 `NODE_CMD_PREFIX`，里面的 `%s` 会换成版本号，放在每条命令前面（装依赖、doctor、`pod install`、编译都在它下面运行）。例如用 [mise](https://mise.jdx.dev)：

```bash
export NODE_CMD_PREFIX="mise exec node@%s --"
./build.sh JKVideo --install     # 自己切到 20.20.2
```

doctor 会把当时的 `node` 路径写进 `ios/.xcode.env.local`，编译时打包 JS 用的就是它，所以 doctor 和编译要用同一个 Node。

## 每个项目都做的步骤

`lib/common.sh`（克隆、打 `project.patch` 在仓库根目录的 `lib/common.sh`）里，一个函数一步：

1. 克隆上游到指定提交（有子模块的连子模块的子模块一起取），打 `project.patch`。
2. 装 JS 依赖，按锁文件装：npm 是 `npm ci`，yarn 是 `corepack yarn install --frozen-lockfile`，pnpm 是 `corepack pnpm install --frozen-lockfile`。上游没提交锁文件的就不带 `--frozen-lockfile`。
3. 给 `node_modules` 里的依赖打补丁：`patches/<包名>.patch`，包名里的 `/` 写成 `+`，和 patch-package 的写法一样。重新装依赖会冲掉，所以每次运行都检查一遍。
4. `kxbuild doctor <工程>`：认出是 React Native 还是 Expo 工程，改好工程里的几处；没有 `ios/` 的 Expo 工程由它跑 `expo prebuild` 生成。
5. `pod install`。
6. `kxbuildfix appcaps rm-cap --all`：去掉工程里声明的能力，见「签名和能力」。
7. `kxbuild build ios/<工程>.xcworkspace -c Release -D CLANG_WARN_DOCUMENTATION_COMMENTS=NO`（加 `--install` 就装到手机）。后面的 `-D` 关掉文档注释的检查（只是警告），MusicFree 要这样才编得过，对别的项目没有影响，所以都加。编译时还设了 `CI=1`，打包 JS 时 Metro 就不监视文件：开着 VS Code 之类的编辑器时 inotify 的额度可能被占满，Metro 一监视就报 `ENOSPC: System limit for number of file watchers reached`。

   <!-- kxbuild-workaround: wdocumentation-clang-crash -->
   > **等 kxbuild 修复**：`-D CLANG_WARN_DOCUMENTATION_COMMENTS=NO` 这一项：不加的话编 MusicFree 的 `expo-modules-core` 时 clang 崩溃，报 `clang frontend command failed with exit code 139`。修好后这一项会去掉。

项目特有的步骤在 `react-native/<项目>/prepare.sh` 里，分三段：`before_doctor`（第 3 步之后、doctor 之前）、`after_doctor`（doctor 之后）、`after_pod`（`pod install` 之后）。

<!-- projects:list-react-native -->

## 5 个项目

| 项目 | 是什么 | 上游 | React Native | Expo | Node | 特别的地方 |
|---|---|---|---|---|---|---|
| [Bangumi](Bangumi/) | 番组计划客户端 | [czy0729/Bangumi](https://github.com/czy0729/Bangumi) | 0.88.1 | 58.0.23 | 22.20.0 | 去掉 1 项能力；上游没有锁 JS 依赖 |
| [MusicFree](MusicFree/) | 插件化音乐播放器 | [maotoumao/MusicFree](https://github.com/maotoumao/MusicFree) | 0.88.1 | 58.1.0 | 22.22.1 | 子模块里还有子模块 |
| [ReadAny](ReadAny/) | 电子书阅读器 | [codedogQBY/ReadAny](https://github.com/codedogQBY/ReadAny) 的 `packages/app-expo` | 0.81.5 | 54.0.33 | 22.23.2 | pnpm monorepo；改一个依赖；自己做 onnxruntime 的 Pod |
| [JKVideo](JKVideo/) | B 站第三方客户端 | [tiajinsha/JKVideo](https://github.com/tiajinsha/JKVideo) | 0.83.2 | 55.0.5 | 20.20.2 | 有补丁；改两个依赖；关掉 Sentry 上传 |
| [lx-music-mobile](lx-music-mobile/) | 洛雪音乐 | [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile) | 0.73.11 |  | 18.20.8 | **能编过，打不开** |

<!-- /projects:list-react-native -->

前 <!-- projects:count-react-native-runs -->4<!-- /projects:count-react-native-runs --> 个都编成、装上、能打开、点几下不闪退。lx-music-mobile 能编过、能装上，一打开就报错：它依赖的两个包只有 Android 的原生代码，见 [它的 README](lx-music-mobile/README.md)。

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

## 签名和能力

脚本不管签名的细节：证书和描述文件由你按 kxbuild 的方式准备，`kxbuild build` 自己去找。

编这些项目时用的是**不带能力的通配符描述文件**，工程里声明了能力就签不上，见[能力要去掉](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#能力要去掉)。所以脚本对每个项目都运行 `kxbuildfix appcaps rm-cap --all`。5 个里只有 Bangumi 声明了能力：

| 项目 | 去掉的能力 | 受影响的功能 |
|---|---|---|
| Bangumi | 推送 | 推送通知多半收不到（没有实测）；登录、浏览都正常 |

你的描述文件带着这些能力、想保留的话，把 `react-native/build.sh` 里 `remove_caps` 那一行去掉。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- Bangumi 的上游没有提交 `yarn.lock`，过一段时间 JS 依赖会解到更新的版本，可能冒出新的报错。
- `node_modules` 里的补丁和 ReadAny 的链接，重新装依赖后要再运行一次脚本。
- ReadAny 编的是开发变体（`ReadAny Dev`，带 `expo-dev-client`），因为没有设 `APP_VARIANT`。
- 只在 Ubuntu 上试过，Windows 的 WSL 上没有试过。

## 加一个项目

新建 `react-native/<项目>/app.conf`：

```bash
REPO=https://github.com/<用户>/<仓库>
COMMIT=<完整的提交号>
SUBDIR=<工程（有 package.json、ios/ 的那一层）在仓库里的目录，在根目录就留空>
RN=<React Native 版本>
EXPO=<Expo 版本，没用 Expo 就不写>
NODE=<Node 版本，写完整的，如 22.20.0>
PKG_MANAGER=<npm、yarn 或 pnpm>
BUNDLE_ID=<Bundle ID，只是记一下>
SUBMODULES=<要拉的子模块目录，没有就不写；会连它们的子模块一起取>
INSTALL_DIR=<在哪个目录装 JS 依赖，相对于仓库根目录；不写就是 SUBDIR。monorepo 在根目录装就写 .>
INSTALL_ENV=<装 JS 依赖时加的环境变量，如 npm_config_xxx=skip，没有就不写>
POD_ENV=<pod install 时加的环境变量，如 NO_FLIPPER=1，没有就不写>
```

`RN`、`EXPO`、`BUNDLE_ID` 只用来列表和记录，脚本不拿它们做检查。

要改上游仓库里的文件就在克隆出来的目录里改好，`git diff > react-native/<项目>/project.patch`（不要把 `project.pbxproj`、`Podfile.lock`、锁文件这些工具改的文件带进去）。要改 `node_modules` 里的依赖，在那个包的目录里做一份 `diff -u` 补丁（路径相对于包的目录，`a/`、`b/` 开头），放进 `react-native/<项目>/patches/<包名>.patch`。别的步骤写进 `prepare.sh`。
