# Cordova

没有 Mac，在 Linux 上用 [kxapp](https://www.kxapp.com) 把 Cordova（含 Ionic 的 Cordova 工程）写的开源项目各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
node build.mjs HiApp --install
```

Cordova 的 App 是一个网页套在原生壳里：先把网页构建到 `www/`，`cordova platform add ios` 生成 `platforms/ios`（一个普通的 Xcode 工程，一般不进仓库），`cordova prepare ios` 把 `www/` 和插件放进 iOS 工程，再像普通的 Xcode 工程一样编。前几步只要 Node，Linux 上照常能跑；`cordova build ios` 要调 Xcode，这一步交给 kxbuild。

每个项目在 `cordova/<项目>/` 里放的是：编的是上游哪个提交、用哪个版本的 cordova、cordova-ios、Node 和包管理器、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`cordova/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`（`kxbuild`、`pod`、`xcrun` 都在里面），运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的方式放好 |
| [kxbuildfix](https://github.com/iosxqpa/kxbuildfix) | 修复命令，克隆后 `go build -o kxbuildfix .`，把所在目录加进 `PATH`。这里只用它去掉工程里的能力 |
| Node | 每个项目要的版本见下表，怎么装都行，切版本的办法和 React Native 的一样，见 [React Native 的「Node 版本」](../react-native/README.md#node-版本)。脚本本身用哪个版本的 Node 运行都行（18 或更新的） |
| git | |

cordova 命令不用全局装：脚本按 `app.conf` 的 `CORDOVA` 用 `npx -p cordova@<版本>` 临时取，在项目要的 Node 下运行。

编过这个项目的环境：Ubuntu 24.04，kxbuild 1.0.2026123014，iPhone X（iOS 16.7.11）。kxbuild 要 1.0.2026122823 或更新的版本：以前的版本编 HiApp 要多加一个头文件搜索路径，见 [HiApp 的 README](HiApp/README.md)。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译 Release，ipa 在 platforms/ios/build/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志放在哪，怎么换一份干净的克隆，怎么跳过「等 kxbuild 修复」的步骤，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 可以重复运行：锁文件没变就不再装 JS 依赖；`platforms/ios` 已经有了就不再 platform add（换 cordova-ios 的版本要新克隆）；构建网页、`cordova prepare ios` 每次都做。
- 每一步的输出分开放：`installN.log`（装 JS 依赖）、`webN.log`（构建网页）、`platformN.log`（platform add）、`prepareN.log`（prepare）、`doctorN.log`、`podN.log`、`buildN.log`。

## 每个项目都做的步骤

`lib/common.mjs`（装依赖、构建网页、pod install、doctor、编译继承 Capacitor 的 `capacitor/lib/common.mjs`，只是 iOS 工程在 `platforms/ios`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交，打 `project.patch`。
2. 装 JS 依赖，按锁文件装（npm 是 `npm ci`）。
3. 构建网页：`npm run build`（别的包管理器用 corepack 运行）。
4. `cordova platform add ios@<CORDOVA_IOS>`：生成 `platforms/ios`，`config.xml`、`package.json` 里记着的插件跟着装进工程。
5. `cordova prepare ios`：把 `www/` 复制进 `platforms/ios/www`，按 `config.xml` 写 Info.plist、图标、启动图。
6. `platforms/ios/Podfile` 里有 `pod` 才跑 `pod install`：cordova-ios 5 总会放一个 Podfile，插件不带 Pod 时是空的，Cordova 自己这时也不装。
7. `kxbuild doctor platforms/ios/<App>.xcworkspace`。
8. `kxbuildfix appcaps rm-cap --all`：去掉工程里声明的能力（编这些项目用的是不带能力的通配符描述文件）。
9. `kxbuild build platforms/ios/<App>.xcworkspace -c Release`（加 `--install` 就装到手机）。

项目特有的步骤在 `cordova/<项目>/prepare.mjs` 里，分三段：`beforeWeb`（装完依赖、构建网页之前）、`afterPrepare`（`cordova prepare ios` 之后）、`afterDoctor`（doctor 之后），各是一个函数，或者几个步骤排成的数组。

<!-- projects:list-cordova -->

## 1 个项目

| 项目 | 是什么 | 上游 | cordova | cordova-ios | Node | 特别的地方 |
|---|---|---|---|---|---|---|
| [HiApp](HiApp/) | 一个演示用的社交 App（Framework7 + Vue） | [BelinChung/HiApp](https://github.com/BelinChung/HiApp) | 9.0.0 | 5.0.1 | 12.22.12 | 照当年的版本原样编；假数据和图片打包进 App |

<!-- /projects:list-cordova -->

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- 只在 Ubuntu 上试过，Windows 的 WSL 上没有试过。

## 加一个项目

新建 `cordova/<项目>/app.conf`，一行一个「名字=值」：

```ini
REPO=https://github.com/<用户>/<仓库>
COMMIT=<完整的提交号>
SUBDIR=<工程（有 config.xml、package.json 的那一层）在仓库里的目录，在根目录就留空>
CORDOVA=<cordova 命令行的版本，如 9.0.0>
CORDOVA_IOS=<cordova-ios 的版本，照 package.json 里写的>
NODE=<Node 版本，写完整的，如 12.22.12>
PKG_MANAGER=<npm、yarn、pnpm 或 bun>
BUNDLE_ID=<Bundle ID，只是记一下>
INSTALL_DIR=<在哪个目录装 JS 依赖，相对于仓库根目录；不写就是 SUBDIR>
INSTALL_ENV=<装 JS 依赖时加的环境变量，没有就不写>
```

`BUNDLE_ID` 只用来列表和记录，脚本不拿它做检查。补丁的做法和 React Native 的一样，见 [React Native 的「加一个项目」](../react-native/README.md#加一个项目)。
