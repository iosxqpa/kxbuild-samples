# Kotlin Multiplatform

没有 Mac，在 Linux 上用 [kxbuild](https://www.kxbuild.net) 把 Kotlin Multiplatform / Compose Multiplatform 写的开源项目各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
node build.mjs animeko --install
```

每个项目在 `kotlin-multiplatform/<项目>/` 里放的是：编的是上游哪个提交、用哪个 JDK、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`kotlin-multiplatform/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`（`kxbuild`、`pod`、`xcrun` 都在里面），运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的方式放好 |
| [kxbuildfix](https://github.com/iosxqpa/kxbuildfix) | 修复命令，克隆后 `go build -o kxbuildfix .`，把所在目录加进 `PATH`。这里只用它去掉工程里的能力 |
| JDK | 每个项目要的版本见下表和它的 `app.conf`（`JDK=`），见「JDK」 |
| Node | 运行脚本用，18 或更新的版本，哪个版本都行 |
| git | |

编过这几个项目的环境：Ubuntu 24.04，kxbuild 1.0.2026121512。脚本要求 kxbuild 是 1.0.2026121619 或更新的版本。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译 Release，ipa 在 iOS 工程目录的 build/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止
```

- 上游按提交号取，只取那一个提交。克隆、日志、下载的东西放在哪，怎么换一份干净的克隆，怎么跳过「等 kxbuild 修复」的步骤，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 每一步的输出分开放：`doctorN.log`、`gradleN.log`、`podN.log`、`buildN.log`。
- Xcode 的脚本阶段里会调 Gradle 编 Kotlin，这一段的输出要等 Gradle 结束才一次写进 `buildN.log`，中间几十分钟日志不动是正常的。

### JDK

Kotlin Multiplatform 的工程常用 Gradle 工具链指定 JDK（`gradle.properties` 里的 `jvm.toolchain.*`），本机没有就报 `Cannot find a Java installation on your machine`。脚本不管 JDK 是怎么装的：`app.conf` 写了 `JDK=` 时，设了 `JDK_HOME_CMD`（环境变量，或者写进仓库根目录的 `local.env`）就用它找到那个 JDK（`%s` 换成版本），没设就用现有的 `JAVA_HOME`。例如用 [mise](https://mise.jdx.dev)：

```bash
mise install java@jetbrains-25.0.5.1-b635.117
export JDK_HOME_CMD="mise where java@%s"
```

在 VS Code 里用 kxbuild 插件编时，插件起的 Gradle 拿到的是 VS Code 的环境，`JAVA_HOME` 可能是别的版本。在 `~/.gradle/gradle.properties` 写上 `org.gradle.java.installations.paths=<JDK 目录>`，Gradle 的工具链就能自己找到它。

## 每个项目都做的步骤

`lib/common.mjs`（克隆、打 `project.patch` 在仓库根目录的 `lib/common.mjs`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交，打 `project.patch`。
2. `kxbuild doctor <iOS 工程>`：认出 Kotlin Multiplatform 工程，下载 Kotlin/Native 的 iOS 运行时，在这台电脑上打开 iOS 真机目标（日志里有 `iOS device target enabled`），在 `gradle.properties` 里加一行 `kotlin.native.binary.enableDebugTransparentStepping=false`。
3. 有 `Podfile` 的：`pod install`。
4. `kxbuildfix appcaps rm-cap --all`：去掉工程里声明的能力。
5. `kxbuild build <工程>.xcworkspace -c Release`（没有 Podfile 的编 `.xcodeproj`；加 `--install` 就装到手机）。

项目特有的步骤在 `kotlin-multiplatform/<项目>/prepare.mjs` 里，分四段：`beforeDoctor`、`afterDoctor`、`beforePod`、`afterPod`，各是一个函数，或者几个步骤排成的数组。要给 `kxbuild build` 另加构建设置（`-D 名字=值`）的，在编译之前的某一段里调 `b.addBuildSetting('名字=值')`。

<!-- projects:list-kotlin-multiplatform -->

## 7 个项目

| 项目 | 是什么 | 上游 | Kotlin | Compose | 特别的地方 |
|---|---|---|---|---|---|
| [animeko](animeko/) | 追番 App：找番、看番、弹幕，同步 Bangumi 收藏 | [open-ani/animeko](https://github.com/open-ani/animeko) | 2.5.0 | 1.13.0 | 共享模块用 Kotlin 的 CocoaPods 插件接进 Xcode；onnxruntime 的 Pod 自己打包 |
| [tasks](tasks/) | 待办清单 Tasks.org：清单、标签、重复任务、提醒，Astrid 的接班 | [tasks/tasks](https://github.com/tasks/tasks) | 2.4.10 | 1.12.2 | Run Script 接入；libical（C）用 CMake 交叉编译，cinterop 调它 |
| [vico](vico/) | 图表库 Vico 的示例 App：折线图、柱状图、组合图 | [patrykandpatrick/vico](https://github.com/patrykandpatrick/vico) | 2.4.21 | 1.12.2 | Vico 图表库的示例 App；一次编过 |
| [haze](haze/) | 背景模糊（毛玻璃）库 Haze 的示例 App | [chrisbanes/haze](https://github.com/chrisbanes/haze) | 2.4.21 | 1.13.0 | Haze 背景模糊库的示例 App；一次编过 |
| [miuix](miuix/) | 小米 HyperOS 风格的 Compose 组件库，示例 App 把各个组件摆出来 | [compose-miuix-ui/miuix](https://github.com/compose-miuix-ui/miuix) | 2.5.0 | 1.13.0 | miuix 组件库的示例 App；一次编过 |
| [liquid-glass](liquid-glass/) | 液态玻璃效果库 Backdrop 的示例 App：液态玻璃的按钮、开关、滑块、底部标签栏 | [Kyant0/AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) | 2.5.0 | 1.13.0 | 液态玻璃库 Backdrop 的示例 App；gradlew 加可执行权限，去掉一个多余的脚本阶段 |
| [twine](twine/) | RSS 阅读器 Twine：RSS、Atom、JSON 订阅，Material 3 动态配色，阅读视图、播客 | [msasikanth/twine](https://github.com/msasikanth/twine) | 2.4.21 | 1.13.0 | RSS 阅读器；去掉 App Group，数据库放 App 自己的目录；最低版本改成 iOS 16；Release 没有 Bugsnag 的 key 时不启动它 |

<!-- /projects:list-kotlin-multiplatform -->

每个项目的报错原文、改了哪些文件、怎么改的在它自己的 README 里。

## 已知的限制

- 只编 iPhone 真机（arm64）的 Release 版，没有模拟器。
- 钉死在表里的提交上。上游往前走了之后补丁不一定还打得上，要编新的提交就改 `app.conf` 里的 `COMMIT`，再看补丁。
- 用 Kotlin 的 CocoaPods 插件接进 Xcode 的工程（animeko），要在工程的 Gradle 脚本里放开插件只在 macOS 上跑的任务，见 animeko 的 README。
- 只在 Ubuntu 上试过，Windows 的 WSL 上没有试过。
