# Bangumi

番组计划（bgm.tv）的第三方客户端。

| | |
|---|---|
| 上游 | [czy0729/Bangumi](https://github.com/czy0729/Bangumi) |
| 提交 | `3f4ab4a`（2026-12-06） |
| React Native | 0.88.1，Expo 58.0.23 |
| Node | 22.20.0（仓库的 `.nvmrc`） |
| 包管理器 | yarn 1.22.22（`package.json` 的 `packageManager`，用 corepack 运行） |
| Bundle ID | `tv.bangumi.czy0729` |

```bash
node build.mjs Bangumi --install
```

`ios/` 提交在仓库里（`Bangumi.xcworkspace`、`Podfile.lock`），不用 prebuild。上游没有提交 `yarn.lock`（写在 `.gitignore` 里），JS 依赖每次按 `package.json` 解到当时最新的版本，过一段时间可能解到不一样的。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `Provisioning profile "dev" doesn't include the Push Notifications capability.`、`... doesn't include the aps-environment entitlement.` | 工程声明了推送，描述文件里没有，见[能力要去掉](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#能力要去掉) | `kxbuildfix appcaps rm-cap`（脚本对每个项目都做） |

## 脚本做的步骤（doctor 和编译之外）

- `corepack yarn install`。
- `pod install`。
- `kxbuildfix appcaps rm-cap --all`。

## 去掉的能力

推送。不登录时「发现」、排行榜能看；在 App 里打开网页登录后，「进度」页的在看列表也正常。推送通知没有试。

封面图要看网络：同一台手机换了网络环境以后封面才出来，和编译无关。
