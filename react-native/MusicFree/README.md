# MusicFree

插件化的音乐播放器：音源、歌词、榜单都由插件提供，App 本身不带音源。

| | |
|---|---|
| 上游 | [maotoumao/MusicFree](https://github.com/maotoumao/MusicFree) |
| 提交 | `edc7835`（2026-12-07） |
| React Native | 0.88.1，用到 Expo 58.1.0 的模块 |
| Node | 22.22.1（`package.json` 的 `engines`） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `fun.upup.musicfree` |

```bash
./build.sh MusicFree --install
```

`ios/` 提交在仓库里，不用 prebuild。上游 README 写的是支持 Android 和鸿蒙，没提 iOS，但 `ios/` 一直跟着 Expo 的版本在改。iOS 上读写音频标签用的 TagLib 是 git 子模块，它里面还有一层子模块 `3rdparty/utfcpp`。

在线搜索、播放要先装插件（侧边栏 → 插件管理 → 右上角添加插件 → 从网络地址安装）；本地音乐可以直接放。不用账号。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `cpp/taglib-engine/third_party/taglib/taglib/toolkit/tstring.cpp:31:10: error: 'utf8.h' file not found with <angled> include; use "quotes" instead` | 子模块没有递归取，TagLib 里的 `3rdparty/utfcpp` 是空目录，见[源码不全](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#源码不全) | `git submodule update --init --recursive`（脚本取子模块时都带 `--recursive`） |

## 脚本做的步骤（doctor 和编译之外）

- 递归取子模块 `cpp/taglib-engine/third_party/taglib`。
- `npm ci`。
- `prepare.sh`，doctor 之后：在 `ios/.xcode.env.local`（doctor 写的本机设置，不进 git）里设 `HERMES_CLI_PATH`，指向 `node_modules/hermes-compiler/hermesc/linux64-bin/hermesc`。打包 JS 时用它把 JS 编成 Hermes 字节码，这样才编得过。

  <!-- kxbuild-workaround: hermesc-custom-bundle-script -->
  > **等 kxbuild 修复**：工程的打包脚本经过自己的 `ios/bundle-with-expo.sh` 再调 `react-native-xcode.sh` 时，用的还是 macOS 版的 hermesc，报 `hermesc/osx-bin/hermesc: 无法执行二进制文件：可执行文件格式错误`。修好后这一步会去掉。
- `pod install`（第一次约 7 分钟）。
- 编译时加 `-D CLANG_WARN_DOCUMENTATION_COMMENTS=NO`，关掉文档注释的检查，这样 `expo-modules-core` 才编得过（`lib/common.sh` 对每个项目都加）。

  <!-- kxbuild-workaround: wdocumentation-clang-crash -->
  > **等 kxbuild 修复**：编 `expo-modules-core` 时 clang 崩溃，报 `clang frontend command failed with exit code 139`。修好后这一步会去掉。
