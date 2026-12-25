# Capacitor

没有 Mac，在 Linux 上用 [kxbuild](https://www.kxbuild.net) 把 Capacitor（含 Ionic）写的开源项目各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
node build.mjs ionic-conference-app --install
```

Capacitor 的 App 是一个网页（Ionic、Angular、React、Vue……）套在原生壳里：先把网页构建出来，`npx cap sync ios` 把网页和插件同步进 iOS 工程，再像普通的 Xcode 工程一样编。前两步只要 Node，Linux 上照常能跑；第三步交给 kxbuild。

每个项目在 `capacitor/<项目>/` 里放的是：编的是上游哪个提交、用哪个版本的 Node 和包管理器、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`capacitor/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`（`kxbuild`、`pod`、`xcrun` 都在里面），运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的方式放好 |
| [kxbuildfix](https://github.com/iosxqpa/kxbuildfix) | 修复命令，克隆后 `go build -o kxbuildfix .`，把所在目录加进 `PATH`。这里只用它去掉工程里的能力 |
| Node | 每个项目要的版本见下表，怎么装都行，切版本的办法和 React Native 的一样，见 [React Native 的「Node 版本」](../react-native/README.md#node-版本)。脚本本身用哪个版本的 Node 运行都行（18 或更新的） |
| git | |

编过这个项目的环境：Ubuntu 24.04，kxbuild 1.0.2026122509，iPhone X（iOS 16.7.11）。脚本要求 kxbuild 是 1.0.2026122509 或更新的版本。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译 Release，ipa 在 iOS 工程（一般是 ios/App）的 build/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志放在哪，怎么换一份干净的克隆，怎么跳过「等 kxbuild 修复」的步骤，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 可以重复运行：锁文件没变就不再装 JS 依赖；构建网页、`cap sync` 每次都做。
- 每一步的输出分开放：`installN.log`（装 JS 依赖）、`webN.log`（构建网页）、`syncN.log`（`cap sync`）、`doctorN.log`、`podN.log`、`buildN.log`。

## 每个项目都做的步骤

`lib/common.mjs`（装依赖、打补丁、切 Node 版本继承 React Native 的 `react-native/lib/common.mjs`，克隆、打 `project.patch` 在仓库根目录的 `lib/common.mjs`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交（有子模块的连子模块的子模块一起取），打 `project.patch`。
2. 装 JS 依赖，按锁文件装，和 React Native 的一样（npm 是 `npm ci`）。
3. 给 `node_modules` 里的依赖打补丁：`patches/<包名>.patch`，写法和 React Native 的一样。
4. 构建网页：`npm run build`（别的包管理器用 corepack 运行），输出到 `capacitor.config` 的 `webDir`。
5. `npx cap sync ios`：把网页复制进 iOS 工程，按装了的插件更新依赖。Capacitor 8 起新工程用 Swift Package（`ios/App/CapApp-SPM/Package.swift`），kxbuild 编的时候解析；老工程用 CocoaPods，iOS 工程里的 `Podfile` 有依赖时才 `pod install`。
6. `kxbuild doctor <工程>`：有 `.xcworkspace` 用它，没有用 `.xcodeproj`。
7. `kxbuildfix appcaps rm-cap --all`：去掉工程里声明的能力（编这些项目用的是不带能力的通配符描述文件）。
8. `kxbuild build <工程> -c Release`（加 `--install` 就装到手机）。

iOS 工程不在 `ios/App` 的，`app.conf` 里写 `IOS_DIR=`。项目特有的步骤在 `capacitor/<项目>/prepare.mjs` 里，分三段：`beforeWeb`（装完依赖、构建网页之前）、`afterSync`（`cap sync` 之后）、`afterDoctor`（doctor 之后），各是一个函数，或者几个步骤排成的数组。

<!-- projects:list-capacitor -->

## 1 个项目

| 项目 | 是什么 | 上游 | Capacitor | Node | 特别的地方 |
|---|---|---|---|---|---|
| [ionic-conference-app](ionic-conference-app/) | Ionic 官方的会议 App 示例：日程、讲者、地图（Angular） | [ionic-team/ionic-conference-app](https://github.com/ionic-team/ionic-conference-app) | 9.2.0 | 26.11.1 |  |

<!-- /projects:list-capacitor -->

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- 只在 Ubuntu 上试过，Windows 的 WSL 上没有试过。

## 加一个项目

新建 `capacitor/<项目>/app.conf`，一行一个「名字=值」：

```ini
REPO=https://github.com/<用户>/<仓库>
COMMIT=<完整的提交号>
SUBDIR=<工程（有 package.json、capacitor.config.*、ios/ 的那一层）在仓库里的目录，在根目录就留空>
CAPACITOR=<@capacitor/ios 的版本>
NODE=<Node 版本，写完整的，如 22.20.0>
PKG_MANAGER=<npm、yarn、pnpm 或 bun>
IOS_DIR=<iOS 工程的目录，相对 SUBDIR；不写就是 ios/App>
BUNDLE_ID=<Bundle ID，只是记一下>
INSTALL_DIR=<在哪个目录装 JS 依赖，相对于仓库根目录；不写就是 SUBDIR。monorepo 在根目录装就写 .>
INSTALL_ENV=<装 JS 依赖时加的环境变量，没有就不写>
```

`CAPACITOR`、`BUNDLE_ID` 只用来列表和记录，脚本不拿它们做检查。补丁的做法和 React Native 的一样，见 [React Native 的「加一个项目」](../react-native/README.md#加一个项目)。
