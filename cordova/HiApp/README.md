# HiApp

演示用的社交 App：时间线、看大图、写帖子、联系人和聊天，设置里能切中英文。界面是 Framework7 4 + Vue 2 写的网页，用 Cordova 套成原生 App。上游 2019-09-27 以后就没再提交过，这里照它当年写的版本原样编，一个不升级。

| | |
|---|---|
| 上游 | [BelinChung/HiApp](https://github.com/BelinChung/HiApp) |
| 提交 | `f7c2013`（2019-09-27） |
| cordova-ios | 5.0.1（`package.json` 锁着），用的是 UIWebView |
| cordova | 9.0.0（README 要求 `^9.0.0`） |
| Node | 12.22.12（cordova 9、Vue CLI 3 那一代） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `com.hiliaox.hiapp` |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs HiApp --install
```

`platforms/ios` 不在仓库里，脚本用 `cordova platform add ios@5.0.1` 生成，7 个插件（camera、file、file-transfer、geolocation、inappbrowser、network-information、statusbar）跟着装进工程。插件都不带 CocoaPods 依赖：cordova-ios 5 总会放一个 Podfile，里面没有 `pod` 就不跑 `pod install`。工程写的最低 iOS 是 10.0，kxbuild 按 SDK 支持的最低 15.0 编。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `MainViewController.xib: error: this document uses the Interface Builder 3 format (before Xcode 5), which is not supported` | kxapp 的 ibtool 不编 Interface Builder 3 格式（Xcode 5 以前）的 xib，cordova-ios 5 模板里的这个 xib 就是 | `MainViewController.xib` 换成内容一样的新格式 |
| `CDVFileTransfer.h:22:9: fatal error: 'CDVFile.h' file not found` | kxapp 1.0.2026122823 以前，header map 里没有路径带子目录的头文件，插件之间 `#import "CDVFile.h"` 找不到；这个版本修好了，脚本不再加这个参数 | 编的时候加 `-D 'HEADER_SEARCH_PATHS=$(inherited) $(SRCROOT)/HiApp/Plugins/**'` |
| iPhone X 上 App 按 320×480 显示、上下黑边：`option --launch-image LaunchImage is accepted but ignored by cartool` | kxapp 的 actool 不编 LaunchImage（启动图），没有 launch storyboard 的老工程按 3.5 寸屏显示 | config.xml 加一张 launch storyboard 用的 splash（`Default@2x~universal~anyany.png`），改用 `CDVLaunchScreen` |

## 假数据和图片打包进 App

上游的数据是作者另一个仓库 [BelinChung/api-mock](https://github.com/BelinChung/api-mock)（MIT）里的 JSON，App 从 raw.githubusercontent.com 现取；头像、帖子配图从 loremflickr.com 现取。这边 raw.githubusercontent.com 时好时坏，loremflickr.com 返回 401，首页一直转圈、图片是空的。所以编译前：

- 按 api-mock 的提交 `2ebd9e9` 取下 JSON，放进 `src/mock/`；`project.patch` 给 axios 换一个直接从这些 JSON 返回的 adapter（webpack 把它们打进网页代码），不发请求。不能放进 `www/` 让 App 用 `file://` 读：axios 0.19 收到状态码 0 的回应不算成功，页面照样转圈。
- 头像、帖子配图换成 [Framework7 的占位图](https://cdn.framework7.io/placeholder/)（帖子配图同尺寸、同编号），下载一次，和 api-mock 里自己的头像 `assets/avatar_hi.png` 一起放进 `public/mock/`，Vue CLI 原样放进 `www/`。

## 脚本做的步骤（doctor 和编译之外）

- `npm ci`（约 5 分钟）。
- 假数据和图片放进 `src/mock/`、`public/mock/`（见上）。
- `npm run build`：Vue CLI 3 把网页构建到 `www/`。
- `cordova platform add ios@5.0.1`、`cordova prepare ios`。

<!-- kxbuild-workaround: actool-launchimage-ignored -->
> **等 kxbuild 修复**：不改的话 App 在 iPhone X 上按 320×480 显示、上下黑边，编译日志里是 `option --launch-image LaunchImage is accepted but ignored by cartool`：kxbuild 不编 cordova-ios 5 默认用的那一套启动图（`LaunchImage.launchimage`）。修好后这一步会去掉。

- config.xml 里加一张 launch storyboard 用的 splash（`res/screen/ios/Default@2x~universal~anyany.png`，用 cordova-ios 模板里 iPhone X 那张启动图铺成 2732 见方），`cordova prepare ios` 把 Info.plist 的 `UILaunchStoryboardName` 设成 `CDVLaunchScreen`。

<!-- kxbuild-workaround: ibtool-ib3-xib-unsupported -->
> **等 kxbuild 修复**：不改的话报 `MainViewController.xib: error: this document uses the Interface Builder 3 format (before Xcode 5), which is not supported`：kxbuild 的 ibtool 不编 Xcode 5 以前的 xib 格式。修好后这一步会去掉。

- `cordova prepare ios` 之后把 cordova-ios 5 模板的 `MainViewController.xib` 换成内容一样的新格式（`MainViewController.xib`）。

## 装上以后

首页时间线、看大图、写帖子（演示用，Send 以后不会真的发出去）、联系人和聊天（对方的回复是随机挑的）、设置里切中英文都能用。帖子详情页的评论一半概率是空的，是上游自己写的随机。iOS 16.7 上 UIWebView 照样能跑；cordova-ios 6.0.0（2020-06）把 WKWebView 收进了 cordova-ios、删掉了 UIWebView 的代码，这里照原样不升级。
