# NipaPlay-Reload

视频播放器。带 Rust，自带改过的 mpv 播放内核，还有一段用 CMake 编的 C++。

| | |
|---|---|
| 上游 | [AimesSoft/NipaPlay-Reload](https://github.com/AimesSoft/NipaPlay-Reload) |
| 提交 | `800fae0` |
| Flutter | 3.47.2 |
| Bundle ID | `com.aimessoft.nipaplay` |

```bash
node build.mjs NipaPlay-Reload --install
```

要先装：rustup、cmake。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `could not find package media_kit_libs_macos_video at "third_party/media-kit-upstream/..."` | 依赖在 git 子模块里，没拉 | `git submodule update --init --depth 1 third_party/media-kit-upstream` |
| `cargokit/build_pod.sh: 40: Syntax error: "(" unexpected`；`pod install` 时 `/bin/sh: 1: Syntax error: redirection unexpected`，接着编译时 `cannot find 'mpv_error_string' in scope` | [Ubuntu 上的 sh 不是 bash](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#ubuntu-上的-sh-不是-bash)。`pod install` 时 `media_kit_video` 用 `make` 下载播放内核，`make` 默认也用 `sh`，没下成 | `kxbuildfix flutter sh-to-bash`；`MAKEFLAGS=SHELL=/bin/bash pod install` |
| `packages/desktop_multi_window/lib/desktop_multi_window.dart:210:9: Error: No named parameter with the name 'preferredSize'.`，改完一处还有 `No named parameter with the name 'decorated'` 等 | 项目自带的多窗口包用的是 Flutter 预发布版（`3.47.0-0.3.pre`）的窗口接口，参数名和 3.47.2 不一样 | 5 处参数改成 3.47.2 的叫法（`project.patch`）。这段代码只在桌面上用，iPhone 上不会走到 |
| `c++: error: unrecognized command-line option '-arch'`，`CMake Error ... The C++ compiler "/usr/bin/c++" is not able to compile a simple test program.` | 见[构建脚本默认在 Mac 上给 iPhone 编](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#构建脚本默认在-mac-上给-iphone-编) | 改 `cpp_native/scripts/build_ios.sh`（`project.patch`），不在 Mac 上时给 CMake 指定 kxbuild 的 `clang`、`clang++`，加 `CMAKE_C_COMPILER_TARGET`/`CMAKE_CXX_COMPILER_TARGET=arm64-apple-ios15.0`，再指定 SDK、`llvm-ar`、`llvm-ranlib`；`sysctl -n hw.ncpu` 换成 `nproc` |

改完 `build_ios.sh` 后，日志里还会出现一段 `ld.gold` 的报错和 `linker command failed`，那是 CMake 在检查支不支持 LTO，检查不过就不用 LTO，接着编，不影响结果。

## 脚本做的步骤（doctor 和编译之外）

- 克隆时带上子模块 `third_party/media-kit-upstream`。
- `project.patch`：`desktop_multi_window` 里 5 处参数；`cpp_native/scripts/build_ios.sh` 改用 kxbuild 的 clang。
- `prepare.mjs`，doctor 之前：`rustup toolchain install 1.93.0 --profile minimal -t aarch64-apple-ios`（`rust/rust-toolchain.toml` 指定的版本）。
- `kxbuildfix flutter sh-to-bash`：改 `rust_builder/ios/rust_lib_nipaplay.podspec` 和 `rust_builder/cargokit/build_pod.sh`。
- `prepare.mjs`，doctor 之后：设环境变量 `MAKEFLAGS=SHELL=/bin/bash`，让接下来的 `pod install` 里的 `make` 用 bash。
- `pod install`。

工程里没有声明能力。

## 额外补丁

默认不打，加 `--extra <名字>` 才打（见仓库 README 的「额外补丁」）：

| 名字 | 加了什么 |
|---|---|
| `same-name-danmaku` | 用「输入链接」播放视频时，链接旁边有同名的 `.json` 弹幕（`a.mp4` → `a.json`）就一起加载，格式是 NipaPlay 自己的本地弹幕 `{"comments":[{"t":秒,"c":"文字","y":"scroll","r":"rgb(255,255,255)"}]}` |
