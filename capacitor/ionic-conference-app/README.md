# ionic-conference-app

Ionic 官方的会议 App 示例：日程、讲者、地图、关于。界面是 Ionic + Angular 写的网页，用 Capacitor 套成原生 App。

| | |
|---|---|
| 上游 | [ionic-team/ionic-conference-app](https://github.com/ionic-team/ionic-conference-app) |
| 提交 | `61b2531`（2026-12-22） |
| Capacitor | 9.2.0，iOS 的依赖用 Swift Package；Ionic 9.1.1，Angular 22.3.4 |
| Node | 26.11.1（仓库的 `.nvmrc` 写的是 26） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `io.ionic.conference.angular` |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs ionic-conference-app --install
```

`ios/` 提交在仓库里，不用 `npx cap add ios`。Capacitor 8 起新工程的 iOS 依赖默认用 Swift Package，这个项目也是：插件写在 `ios/App/CapApp-SPM/Package.swift` 里，由 `npx cap sync ios` 按装了的插件更新，kxbuild 编的时候解析，不用 CocoaPods。上游的提交一个没改，一次就编过。


## 脚本做的步骤（doctor 和编译之外）

- `npm ci`。
- `npm run build`：Angular 把网页构建到 `www/`（`capacitor.config.ts` 的 `webDir`）。
- `npx cap sync ios`：把 `www/` 复制进 `ios/App/App/public`，更新 `CapApp-SPM/Package.swift`。
- 没有 Podfile，不跑 `pod install`。

## 装上以后

日程、讲者这些数据是 App 里带的 JSON（`src/assets/data/data.json`），不要服务端。登录页是演示用的，填什么用户名都能进，只记在手机上。第一次打开是引导页，点 Skip 进日程。
