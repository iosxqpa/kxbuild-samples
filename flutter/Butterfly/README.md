# Butterfly

白板画板。

| | |
|---|---|
| 上游 | [LinwoodDev/Butterfly](https://github.com/LinwoodDev/Butterfly) 的 `app` |
| 提交 | `5eec2b5` |
| Flutter | 3.50.1 |
| Bundle ID | `dev.linwood.butterfly` |

```bash
node build.mjs Butterfly --install
```

要先装：rustup。

项目指定 Flutter 3.50.1 这一个版本。带 Rust 代码。

当时 3.50.1 和 3.50.0 一样要 `kxbuildfix flutter spm-enable`（kxbuild 1.0.2026120416 起 `kxbuild doctor` 自己会做，这个命令已废弃），见[Flutter 3.50 的插件包是空的](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#flutter-350-的插件包是空的)。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `Target build_hooks failed: Error: Building native assets failed.`，往上翻是 `RustBuilder: Ensuring 1.100.1 is installed` | 依赖里的 Rust 代码指定了 Rust 版本，本机没装 | `rustup toolchain install 1.100.1 --profile minimal -t aarch64-apple-ios` |

## 脚本做的步骤（doctor 和编译之外）

- `prepare.mjs`：`rustup toolchain install 1.100.1 --profile minimal -t aarch64-apple-ios`。
- `pod install`。
