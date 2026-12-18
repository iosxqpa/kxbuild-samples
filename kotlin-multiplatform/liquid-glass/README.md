# liquid-glass

AndroidLiquidGlass（库名 Backdrop）是 Compose Multiplatform 的液态玻璃效果库：模糊、折射、边上一圈高光。这里编的是仓库里的示例 App（Backdrop Catalog）：液态玻璃的按钮、开关、滑块、底部标签栏、对话框，仿系统的锁屏、控制中心、放大镜。库本身只给材质，示例里的按钮、开关是用它拼出来的。

| | |
|---|---|
| 上游 | [Kyant0/AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) |
| 提交 | `28df770`（2026-12-12，kmp） |
| Kotlin | 2.5.0，Compose Multiplatform 1.13.0 |
| JDK | 21（Gradle 守护进程要 JetBrains 的 JDK 21，`gradle/gradle-daemon-jvm.properties` 带着下载地址，Gradle 自己下） |
| Bundle ID | `com.kyant.backdrop.catalog.Catalog` |

```bash
node build.mjs liquid-glass --install
```

iOS 工程是 `iosApp/iosApp.xcodeproj`，脚本阶段调 `./gradlew :app:embedAndSignAppleFrameworkForXcode`，kxbuild 直接支持这种接法。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| fork/exec …/gradlew: permission denied | 上游仓库里的 `gradlew` 没有可执行权限（git 里是 100644），是上游仓库自己的问题 | `gradlew` 加上可执行权限 |
| ./gradlew: 没有那个文件或目录 | 上游工程里有两个脚本阶段都调 `embedAndSignAppleFrameworkForXcode`，第二个 `cd "$SRCROOT/../.."` 到了仓库外面，是上游仓库自己的问题 | Xcode 工程去掉第二个调 Gradle 的脚本阶段「Compile Kotlin Framework」，留下「Compile Kotlin」 |

## 脚本做的步骤（doctor 和编译之外）

- `gradlew` 加上可执行权限。

## project.patch 改了什么

- `iosApp/iosApp.xcodeproj/project.pbxproj`：从 target 的编译步骤里去掉第二个调 Gradle 的脚本阶段「Compile Kotlin Framework」（它先 `cd "$SRCROOT/../.."`，到了仓库外面），留下做同一件事的「Compile Kotlin」。

## 装上以后

首页是一张列表，分液态玻璃组件、仿系统界面、实验三组；控制中心、锁屏的玻璃时钟、底部标签栏，折射和高光都画出来了（iPhone XR，iOS 18.7.12）。
