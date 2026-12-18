# AppFlowy

笔记和知识库。Rust 写的核心加 Flutter 写的界面，是这一批里最大的一个。

| | |
|---|---|
| 上游 | [AppFlowy-IO/AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) 的 `frontend/appflowy_flutter` |
| 提交 | `8fcee27` |
| Flutter | 3.47.2（项目写的是 3.27，kxbuild 没有这个版本的支持）；另要 3.27.4，只用来生成代码 |
| Bundle ID | `com.appflowy.appflowy.flutter` |

```bash
node build.mjs AppFlowy --install
```

要先装：

- rustup。
- Flutter 3.27.4（不用被 kxbuild 支持，它不参与编译）。设了 `FLUTTER_CMD_PREFIX` 就自动切过去；没设的话用 `FLUTTER_3_27_4_ROOT=<SDK 目录>` 指出来。
- rsync。

第一次运行很慢：Rust 核心在一台 8 核的电脑上编了 12 分 46 秒，生成代码 3 分钟，`kxbuild build` 本身约 2 分钟。

## 脚本做的步骤

1. `project.patch`：见下面「改了什么」。
2. `files/frontend/build_rust_ios_linux.sh` 放进上游的 `frontend/`。
3. `prepare.mjs`，doctor 之前：装 Rust 1.85 和 `protoc_plugin` 21.1.2，运行 `build_rust_ios_linux.sh` 编 Rust 核心。
4. `kxbuild doctor`，`kxbuildfix flutter sh-to-bash`。
5. `prepare.mjs`，doctor 之后：给缓存里的两个依赖打补丁；生成多语言文件和图标；另开一份没改过的源码（克隆目录旁边的 `<克隆目录>-codegen`，比如 `work/AppFlowy-codegen`），用 Flutter 3.27.4 生成 `*.g.dart`、`*.freezed.dart`（153 个文件），拷回来。
6. `pod install`，去掉能力，`kxbuild build`。

## 改了什么

`project.patch`：

- `pubspec.yaml`：`leak_tracker` 升到 `^11.0.1`，`intl` 升到 `^0.20.3`（并加一条覆盖），`extended_text_field` 升到 `^17.0.0`，`flutter_sticky_header` 升到 `^0.8.0`；删掉三处写死的 `analyzer: 6.11.0`（主工程和 `flowy_infra`、`flowy_infra_ui` 两个包）；删掉只在测试时用的 `bloc_test`。
- `pubspec.lock`：带上了。上游的 `pubspec.lock` 在仓库里，只改 `pubspec.yaml` 的话 `flutter_math_fork`、`value_layout_builder`、`google_fonts`、`cross_cache` 还会停在旧版本上，这几个旧版本在新 Flutter 上编不过。
- `lib/flutter/af_dropdown_menu.dart`：两处 `InputDecorationTheme` 换成 `InputDecorationThemeData`。

改在依赖缓存（`~/.pub-cache`）里的：

- `appflowy-editor.patch`：给 `DeltaTextInputService` 补上 `onFocusReceived`。
- `cross_cache.patch`：给 `cross_cache` 0.0.6 的 `CachedNetworkImage` 补上 `webHtmlElementStrategy`。

缓存是所有工程共用的，这两处是只加一个成员的改动。要还原就删掉缓存里那两个目录，重新 `flutter pub get`。

## 遇到过的报错

### 第一步：单独编 Rust 核心

官方的做法是 `cargo make appflowy-ios`，里面用 `cargo lipo`，要 Mac（见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编)）。改成直接编：

```bash
cargo build --release --target aarch64-apple-ios --features dart --package=dart-ffi
```

- 装 Rust 1.85（项目指定）；只编 iPhone 真机这一个架构，因为没有模拟器的 SDK。
- 要设几个环境变量，让 Rust 里夹带的 C 代码（rocksdb、sqlite、zstd）找到 kxbuild 带的 clang 和 iPhone 的 SDK。
- 出来一个 87 MB 的 `libdart_ffi.a`，拷到 `packages/appflowy_backend/ios/`。

### 第二步：装依赖

都是项目跟不上新 Flutter，见[依赖解不出来](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖解不出来)。

| 报错 | 怎么改 |
|---|---|
| `because appflowy depends on both leak_tracker ^10.0.0 and flutter_test from sdk, version solving failed.` | `leak_tracker` 升到 `^11.0.1` |
| `Because no versions of _macros from sdk match 0.3.3 and appflowy depends on analyzer 6.11.0, version solving failed.` | 删掉三处写死的 `analyzer: 6.11.0` |
| `because appflowy depends on both easy_localization ^3.0.2 and intl ^0.19.0, version solving failed.` | `intl` 升到 `^0.20.3` |
| `because appflowy depends on both flutter_test from sdk and freezed ^2.4.7, version solving failed.` | 删掉只在测试时用的 `bloc_test` |

### 第三步：生成代码

生成的代码（153 个文件）不在仓库里。用 Flutter 3.47.2 生成时报：

```
E freezed on lib/colorscheme/colorscheme.dart: Exception: Missing implementation of visitDotShorthandPropertyAccess
```

项目用的代码生成器读不了新版 Dart。办法是另装一个 Flutter 3.27.4，只用它在一份没改过的源码里生成代码，再把生成的文件拷回来。见[生成的代码不在仓库里](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#生成的代码不在仓库里)。

### 第四步：编译

见[依赖里的代码编不过](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖里的代码编不过)、[Flutter 里改了名的类](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#flutter-里改了名的类)。

| 报错 | 怎么改 |
|---|---|
| `extended_text_field-16.0.2/.../editable_text.dart:4894:31: Error: Type 'ExtendSelectionByPageIntent' not found.` | 升到 17.0.0 |
| `appflowy-editor-.../delta_input_service.dart:7:7: Error: The non-abstract class 'DeltaTextInputService' is missing implementations for these members: TextInputClient.onFocusReceived` | 在依赖里给这个类补上这个成员 |
| `flutter_math_fork-0.7.3/...: Error: The method 'rebuildIfNecessary' isn't defined`、`value_layout_builder-0.4.0/...`、`google_fonts-6.2.1/...: Error: Constant evaluation error` | 三个依赖各升一个小版本 |
| `lib/flutter/af_dropdown_menu.dart:1062:28: Error: The return type ... is 'InputDecorationTheme', which does not match the return type, 'InputDecorationThemeData?'` | 两处换成新名字 |
| `cross_cache-0.0.4/lib/src/cached_network_image.dart:15:7: Error: The non-abstract class 'CachedNetworkImage' is missing implementations for these members: NetworkImage.webHtmlElementStrategy` | 升级后还报，在依赖里补上这个成员 |

整个过程里 Linux 才有的只有两件：Rust 核心不能用官方的 `cargo lipo`、要自己设环境变量；以及 `sh-to-bash`；当时还要接插件包（`spm-link`），kxbuild 1.0.2026120416 起 doctor 自己会做。其余都是老项目跟不上新 Flutter。

## 去掉的能力

推送、Apple 登录、关联域名。欢迎页、设置页正常；没有试登录，去掉 Apple 登录和关联域名之后，登录多半受影响。
