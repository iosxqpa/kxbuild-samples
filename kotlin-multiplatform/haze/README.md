# haze

Haze 是 Compose 的背景模糊（毛玻璃）库，新版也做了玻璃效果。这里编的是仓库里的示例 App（Haze Samples）：模糊的列表、对话框、底部弹出、信用卡，玻璃的按钮、开关、形变。

| | |
|---|---|
| 上游 | [chrisbanes/haze](https://github.com/chrisbanes/haze) |
| 提交 | `1459467`（2026-12-15，main） |
| Kotlin | 2.4.21，Compose Multiplatform 1.13.0 |
| JDK | 21 |
| Bundle ID | `me.chrisbanes.haze.samples` |

```bash
node build.mjs haze --install
```

iOS 工程是 `sample/ios/Sample.xcodeproj`，脚本阶段调 Gradle 的 `embedAndSignAppleFrameworkForXcode`，kxbuild 直接支持这种接法。仓库里用到 Firebase 的只有安卓的示例，iOS 不用。

不用改，一次编过。

## 装上以后

第一次打开会弹「允许使用无线数据」，选 WLAN Only。首页分 Blur、Glass 两组（iPhone XR，iOS 18.7.12）。
