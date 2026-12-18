# miuix

miuix 是 Compose Multiplatform 的组件库，风格接近小米 HyperOS（不是小米官方的）。这里编的是仓库里的示例 App（Miuix）：按钮、开关、复选框、标签页、进度条、对话框、底部弹出、下拉刷新，还有图标、颜色、字体几页。

| | |
|---|---|
| 上游 | [compose-miuix-ui/miuix](https://github.com/compose-miuix-ui/miuix) |
| 提交 | `25f832f`（2026-12-15，main） |
| Kotlin | 2.5.0，Compose Multiplatform 1.13.0 |
| JDK | 21（`build-logic` 里的 `JDK_VERSION`） |
| Bundle ID | `top.yukonga.miuix.kmp` |
| 最低 iOS | 17（工程用 Xcode 推荐的版本） |

```bash
node build.mjs miuix --install
```

iOS 工程是 `example/ios/iosApp.xcodeproj`，脚本阶段调 Gradle 的 `embedAndSignAppleFrameworkForXcode`，kxbuild 直接支持这种接法。

不用改，一次编过。

## 装上以后

首页是组件页，底部五个标签（Home、Icon、Color、TextStyle、Settings）；图标页拖字重滑块，满屏图标跟着变粗变细（iPhone XR，iOS 18.7.12）。
