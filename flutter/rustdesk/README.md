# rustdesk

远程桌面。Rust 库加 Flutter 界面，另外依赖 6 个 C/C++ 库。

| | |
|---|---|
| 上游 | [rustdesk/rustdesk](https://github.com/rustdesk/rustdesk) 的 `flutter` |
| 提交 | `e78e6ab`（1.5.3） |
| Flutter | 3.47.2（官方 iOS 用的是 3.24.5，kxbuild 没有这个版本的支持） |
| Bundle ID | `com.carriez.flutterHbb` |

```bash
node build.mjs rustdesk --install
```

要先装：

- rustup。
- `nasm`、`cmake`、`ninja-build`、`pkg-config`，以及 vcpkg 自己要的 `curl zip unzip tar`。
- vcpkg：不用自己装，脚本会把它克隆到 `work/vcpkg`（官方 CI 用的那个提交）；已经有的话用 `VCPKG_ROOT` 指过去。
- 桥接代码：见下面「桥接代码从哪来」。仓库里带了一份，换提交时这一步最可能卡住。

## 脚本做的步骤

1. 克隆时带上子模块 `libs/hbb_common`。
2. `project.patch`：ffmpeg 的配置加 `--target-os=darwin`；从工程里删掉 4 个写死的 `-framework`。
3. `files/ios-linux/` 放进上游仓库：面向 iPhone 的交叉编译环境（见下面）。
4. `prepare.mjs`，doctor 之前：
   - 跑官方给 Flutter 3.44 准备的补丁脚本 `.github/patches/apply_flutter_3.44_source_patches.sh`（`DialogTheme`、`TabBarTheme` 改名，升 `extended_text`、`google_fonts`）。
   - `ios-linux/setup.sh`，然后 `vcpkg install --triplet arm64-ios` 编 6 个库。
   - 准备桥接代码。
   - 装 Rust 1.75；系统里没有 OpenSSL 的开发文件就把 `libssl-dev` 的包下载下来解开用（不装进系统）；改 hwcodec 的 `build.rs`；`ios-linux/build_rust.sh` 编 Rust 库。
5. `kxbuild doctor`。
6. `prepare.mjs`，doctor 之后：`sqflite` 2.2.0 的一个头文件里 `fmdb` 改成大写。
7. `pod install`，去掉能力，`kxbuild build`。

## ios-linux/ 里有什么

| 文件 | 做什么 |
|---|---|
| `setup.sh` | 找到 kxbuild 的工具链和 iPhoneOS SDK，生成下面带路径的文件和链接 |
| `bin/clang`、`bin/clang++` | 给 kxbuild 的 clang 包一层：没写目标时补上 `-target arm64-apple-ios` 和 `-isysroot`。只会写 `-arch arm64` 的脚本也能用（kxbuild 的 clang 不认这个写法） |
| `bin/xcrun` | `--find clang` 返回上面的包装脚本，其余交给 kxbuild 的 `xcrun` |
| `bin/xcode-select` | 输出 kxbuild 的 `Developer` 目录。libsodium 的构建脚本用 `xcode-select -p` 找 SDK |
| `bin/ar`、`ranlib`、`lipo` 等 | 指向 kxbuild 工具的链接（`setup.sh` 建） |
| `toolchain.cmake`、`triplets/arm64-ios.cmake` | 给 vcpkg 的工具链文件和 triplet（`setup.sh` 生成） |
| `build_rust.sh` | 设好环境变量后运行和官方同一条命令：`cargo build --locked --features flutter,hwcodec --release --target aarch64-apple-ios --lib` |

## 桥接代码从哪来

Dart 和 Rust 之间的桥接代码（6 个文件：`src/bridge_generated.rs`、`src/bridge_generated.io.rs`、`flutter/lib/generated_bridge.dart`、`flutter/lib/generated_bridge.freezed.dart`、`flutter/macos/Runner/bridge_generated.h`、`flutter/ios/Runner/bridge_generated.h`）不在仓库里。

编过的那一次，是从官方 CI（GitHub Actions 的 `Build flutter-rust-bridge` 工作流）下载了同一个提交的产物 `bridge-artifact-flutter-3.44`。**这个产物只保留一天左右**（2026-12-02 查到的几个，过期时间都是创建后一天），`e78e6ab` 这个提交的已经没有了。

所以仓库里带了一份：`bridge/` 里是编过的那一次用的 6 个文件，就是当时从官方 CI 下载的产物，没有改过。它们是 RustDesk 的代码生成出来的，许可证和 RustDesk 一样是 AGPL-3.0（`bridge/LICENCE`）。它只对 `app.conf` 里的那个提交有效（`bridge/COMMIT` 记着），换了提交脚本就不用它。

脚本按这个顺序找：

1. 设了 `RUSTDESK_BRIDGE_DIR` 就从那个目录拷（6 个文件按上面的相对路径放）；没设、提交又对得上，就用仓库里带的 `bridge/`。
2. 装了 `gh` 并登录的话，去官方 CI 找这个提交还没过期的产物。
3. 都没有就照官方 `.github/workflows/bridge.yml` 自己生成：`cargo install cargo-expand --version 1.0.95`、`cargo install flutter_rust_bridge_codegen --version 1.80.1 --features uuid`，然后运行 `flutter_rust_bridge_codegen`。**这条路没有验证过**：官方是在 Flutter 3.44.9 上生成的，这里用的是 3.47.2；还要系统里有 `libclang-dev`、`llvm-dev`。

想编更新的提交时，改 `app.conf` 里的 `COMMIT`，趁官方 CI 的产物还在时运行（补丁可能要跟着改）。

## 遇到过的报错

### 6 个 C/C++ 库

| 报错 | 原因 | 怎么改 |
|---|---|---|
| ffmpeg：`<instantiation>:9:25: error: unexpected token in '.section' directive`；其余 5 个一次过 | ffmpeg 的配置脚本把目标系统当成了 Linux，见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | ffmpeg 的配置加 `--target-os=darwin` |

### Rust 库

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `failed to run custom build command for openssl-sys`，`Could not find openssl via pkg-config` | 要 OpenSSL 的开发文件，本机没装，见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | 装上 `libssl-dev` 就行。这里没装进系统，是把它的包下载下来解开，用环境变量指过去。包里和架构有关的两个头文件在另一个目录，要拷到一起，不然报 `fatal error: openssl/opensslconf.h: No such file or directory`。只按 x86_64 的电脑写了 |
| `failed to run custom build command for libsodium-sys`，`Os { code: 2, kind: NotFound }` | 它调 `xcode-select -p` 找 SDK，见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | 放一个同名的小脚本，输出 kxbuild 的目录 |
| `cpp/common/platform/linux/linux.cpp:10:10: fatal error: 'sys/prctl.h' file not found` | 硬件编解码库 hwcodec 给 iPhone 编时带上了 Linux 的源文件，见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | 改成判断目标系统（`hwcodec-build-rs.patch`，改的是 `~/.cargo/git/checkouts` 里那一份）；改完要 `cargo clean -p hwcodec` 才生效 |

### 编译

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `sqflite.framework/Headers/SqfliteImport.h:16:9: error: 'fmdb/FMDB.h' file not found` | 框架叫 `FMDB`，头文件里写的是小写 `fmdb`，见[目录名的大小写](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#目录名的大小写) | 依赖缓存里这一行改成大写 |
| `ld64.lld: error: framework not found for -framework image_picker_ios`（另有 `path_provider_foundation`、`url_launcher_ios`、`video_player_avfoundation`） | 工程里把链接参数写死了（按老 Flutter 全走 CocoaPods 写的）；新 Flutter 把这 4 个插件放进了插件包，不再是单独的 framework。Mac 上用新 Flutter 也会报 | 从工程里删掉这 4 个 `-framework` |

Linux 才有的问题这里最集中：ffmpeg 认错目标系统、OpenSSL、`xcode-select`、hwcodec 认错目标系统、头文件大小写。前四个见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编)，第五个见[目录名的大小写](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#目录名的大小写)。

## 去掉的能力

推送、读取 Wi-Fi 信息。首页、设置页正常；没有试远程连接。
