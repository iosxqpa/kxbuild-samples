# saber

手写笔记。

| | |
|---|---|
| 上游 | [saber-notes/saber](https://github.com/saber-notes/saber) |
| 提交 | `0c22757` |
| Flutter | 3.50.0 |
| Bundle ID | `com.adilhanney.saber` |

```bash
node build.mjs saber --install
```

要先装：rustup。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `toolchain '1.97.1-x86_64-unknown-linux-gnu' is not installed` | 依赖里的 Rust 代码指定了 Rust 版本，本机没装 | `rustup toolchain install 1.97.1 --profile minimal -t aarch64-apple-ios` |
| `module 'sentry_flutter' not found` | `sentry_flutter` 10.6 只支持 Swift Package 这一种装法，见[Flutter 3.50 的插件包是空的](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#flutter-350-的插件包是空的) | 当时用 `kxbuildfix flutter spm-enable` 改 Flutter 工具的一处判断，重新 doctor，再 `spm-link`、`pod install`。kxbuild 1.0.2026120416 起 doctor 自己会做，这两个命令已废弃，只要 `pod install` |

编译时依赖里别的 Rust 代码还会用到其他版本的 Rust（如 1.100.0），那些是构建工具自己用 rustup 装的，第一次编会多等一会儿。

## 脚本做的步骤（doctor 和编译之外）

- `prepare.mjs`：`rustup toolchain install 1.97.1 --profile minimal -t aarch64-apple-ios`。
- `pod install`。
