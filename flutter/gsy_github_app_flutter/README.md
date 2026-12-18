# gsy_github_app_flutter

GitHub 客户端。

| | |
|---|---|
| 上游 | [CarGuo/gsy_github_app_flutter](https://github.com/CarGuo/gsy_github_app_flutter) |
| 提交 | `f5e6565` |
| Flutter | 3.47.2 |
| Bundle ID | `com.shuyu.GSYGithubAppBundle` |

```bash
node build.mjs gsy_github_app_flutter --install
```

工程里已经引用了插件包。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `lib/common/net/address.dart:2:8: Error: Error when reading 'lib/common/config/ignoreConfig.dart': No such file or directory` | 这个文件放作者自己申请的 GitHub 登录参数，不进仓库，README 里写了要自己建，见[源码不全](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#源码不全) | 照 README 建一个，参数填占位的 |

## 改了什么

- `files/`：`lib/common/config/ignoreConfig.dart`：放 GitHub 登录参数（`CLIENT_ID`、`CLIENT_SECRET`）的文件，上游不带，README 里写了要自己建。这里放的是占位的值，能编过、能打开登录页，但登录不了。`app.conf` 的 `KEEP_FILES` 里列了它：`work/` 里已经有这个文件就不再放，自己改过的不会被盖掉。

## 想真的登录

登录参数是编进 App 里的，换了要重新编。

1. 在 GitHub 的 [Settings → Developer settings → OAuth Apps](https://github.com/settings/applications/new) 新建一个 OAuth App。Homepage URL 随便填；要用登录页的授权登录（跳 GitHub 网页），Authorization callback URL 填 `gsygithubapp://authed`。
2. 把它的 Client ID 和新生成的 Client secret 交给脚本，两种办法选一种：
   - 设环境变量再编（也可以写进仓库根目录的 `local.env`），脚本会据此重写 `work/gsy_github_app_flutter/lib/common/config/ignoreConfig.dart`：
     ```bash
     GSY_CLIENT_ID=<Client ID> GSY_CLIENT_SECRET=<Client secret> node build.mjs gsy_github_app_flutter --install
     ```
   - 或者直接改 `work/gsy_github_app_flutter/lib/common/config/ignoreConfig.dart` 里的两个值，再 `node build.mjs gsy_github_app_flutter --install`。

这个文件在 `work/` 里，不在本仓库的提交里；上游的 `.gitignore` 也忽略了它。

登录页上的另一种是令牌登录：填一个 GitHub 个人访问令牌（Personal access token）。

## 脚本做的步骤（doctor 和编译之外）

- 设了 `GSY_CLIENT_ID`、`GSY_CLIENT_SECRET` 时，用它们重写 `lib/common/config/ignoreConfig.dart`（`prepare.mjs`）。
- `pod install`（`rive_native` 只支持 CocoaPods）。
