# lx-music-mobile

洛雪音乐的手机版。**能编过、能装上，但打不开**：一启动就弹错误框。原因在工程本身，见下面「为什么打不开」。

| | |
|---|---|
| 上游 | [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile) |
| 提交 | `c7ea485`（2026-11-29） |
| React Native | 0.73.11（老架构） |
| Node | 18.20.8（仓库的 `.nvmrc` 写的是 `v18`） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `org.reactjs.native.example.LxMusicMobile` |

```bash
./build.sh lx-music-mobile
```

仓库里有 `ios/`，但还是 React Native 模板原样的工程：Bundle ID 是模板的 `org.reactjs.native.example.*`，App 名 `LxMusicMobile`，没有 `Podfile.lock`。上游 README 写着「目前没有计划支持 iOS」。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `ios/Pods/Flipper/xplat/Flipper/CertificateUtils.h:11:10: error: 'openssl/pem.h' file not found`（Flipper、Flipper-Folly、FlipperKit 一共 19 个 `CompileC failed`） | Flipper 是 Debug 时用的调试工具，Release 也编了它的 Pod，找不到 OpenSSL 的头文件，没有往下查 | 用 Podfile 自带的开关去掉 Flipper：`NO_FLIPPER=1 pod install`（`app.conf` 的 `POD_ENV`） |

## 脚本做的步骤（doctor 和编译之外）

- `npm ci`。
- `NO_FLIPPER=1 pod install`。
- `prepare.sh`，`pod install` 之后，改三处 `pod install` 生成的文件（每次 `pod install` 之后都要改），这样才编得过：
  - `ios/Pods/glog/src/config.h` 里的 `#define HAVE_SYSCALL_H 1` 改成 `/* #undef HAVE_SYSCALL_H */`（iPhone 的 SDK 里没有 `<syscall.h>`）。

    <!-- kxbuild-workaround: xcrun-cc-ignores-arch -->
    > **等 kxbuild 修复**：不改的话报 `ios/Pods/glog/src/raw_logging.cc:54:10: error: 'syscall.h' file not found`：`pod install` 时 glog 的配置脚本用 `xcrun` 给的 `cc` 检查头文件，它带着 `-arch arm64 -isysroot <iOS SDK>` 测到的还是本机 Linux 的头文件。修好后这一步会去掉。
  - `ios/Pods/Target Support Files/glog/glog.modulemap` 改成把头文件当普通头文件：`module glog { textual header "glog-umbrella.h" export * }`。
  - Yoga 的两个 xcconfig 加 `OTHER_CFLAGS = $(inherited) -Wno-error=unused-command-line-argument`（Yoga 用 `-Werror` 编）。

    <!-- kxbuild-workaround: cxx-module-map-file -->
    > **等 kxbuild 修复**：上面两项（glog 的 module map、Yoga）：不改的话 RCT-Folly 报 `import of module 'glog.glog.log_severity' appears within namespace 'google'`，Yoga 报 `argument unused during compilation: '-fmodules-cache-path=...'`。原因是编 C++ 文件时也带上了依赖的 `-fmodule-map-file` 和 `-fmodules-cache-path`。修好后这一步会去掉。

## 为什么打不开

装上打开，弹出 App 自己的错误框：

```
Fatal: Error The package 'react-native-file-system' doesn't seem to be linked.
```

点关闭后没有界面。

它依赖的 `react-native-file-system` 和 `react-native-local-media-metadata`（`package.json` 里锁在作者 GitHub 上的提交 `fcb0e6f`、`1b5be31`）只有 Android 的原生代码，没有 `ios/` 目录，两个仓库的历史里也从来没有过。podspec 里写的是 `s.source_files = "ios/**/*.{h,m,mm}"`，所以这两个 Pod 一个源文件也没有，编出来是空的，编译时也不报错。JS 里 `src/utils/fs.ts` 从 `react-native-file-system` 导入，找不到 `NativeModules.FileSystemModule` 就抛上面这个错。

要在 iOS 上跑，得给这两个包写 iOS 的原生实现（读写文件、目录、读本地音频的标签和封面），不是改配置能解决的。这里没有做，只留着能编过的步骤。
