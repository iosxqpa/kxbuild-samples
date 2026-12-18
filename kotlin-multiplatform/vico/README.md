# vico

Vico 是 Compose Multiplatform 的图表库，这里编的是仓库里的示例 App（Vico）：柱状、折线、组合、饼图、环形图，几张真实数据的图，一直到金价 K 线，进来都带动画。

| | |
|---|---|
| 上游 | [patrykandpatrick/vico](https://github.com/patrykandpatrick/vico) |
| 提交 | `ac1937c`（2026-11-28，master） |
| Kotlin | 2.4.21，Compose Multiplatform 1.12.2 |
| JDK | 21 |
| Bundle ID | `com.patrykandpatrick.vico.sample` |

```bash
node build.mjs vico --install
```

iOS 工程是 `sample/ios/ios.xcodeproj`，脚本阶段调 Gradle 的 `embedAndSignAppleFrameworkForXcode` 把共用的 Kotlin 编成 framework，kxbuild 直接支持这种接法。整个 iOS 工程只有两个 Swift 文件（`SampleApp.swift`、`ComposeView.swift`，各 10 行），界面都在共用的 Kotlin 里。

不用改，一次编过。

## 装上以后

首页是图表列表，点进一张后底部箭头一页页往后翻（iPhone XR，iOS 18.7.12）。
