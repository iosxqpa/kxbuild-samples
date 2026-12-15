# lx-music-mobile-ios

洛雪音乐手机版的社区 iOS 移植：[mapxn/lx-music-mobile](https://github.com/mapxn/lx-music-mobile) 的 `ios-adaptation` 分支，跟到上游 v1.9.4。上游只做了 Android，直接编能装上但打不开（见 [lx-music-mobile](../lx-music-mobile/README.md)）；这个分支补上了只有 Android 的原生模块，编出来能打开。

| | |
|---|---|
| 上游 | [mapxn/lx-music-mobile](https://github.com/mapxn/lx-music-mobile)（`ios-adaptation` 分支） |
| 提交 | `a76b406`（2026-12-04） |
| React Native | 0.73.11（老架构） |
| Node | 18.20.8（仓库的 `.nvmrc` 写的是 `v18`） |
| 包管理器 | npm（`npm ci`） |
| Bundle ID | `cn.toside.music.mobile` |

```bash
./build.sh lx-music-mobile-ios
```

和 lx-music-mobile 的仓库名一样，克隆放在 `lx-music-mobile-ios` 目录（`app.conf` 的 `CLONE_NAME`），两个不会撞在一起。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `build_xcframework.sh: 行 75: libtool: 未找到命令`，`[!] Invalid Podfile file: Failed to build LXLibFLAC xcframework.` | Podfile 在 pod install 时编 libFLAC，脚本按 Mac 写：Xcode 的 libtool、模拟器 SDK、`xcodebuild -create-xcframework` | `ios/Vendor/LXLibFLAC/build_xcframework.sh`：`libtool` 改用 `xcrun libtool`；没有模拟器 SDK 时只编真机，自己写 XCFramework 的 `Info.plist` |
| `LXEqualizerAudioMix.swift:520:13: error: cannot convert value of type 'Unmanaged<MTAudioProcessingTap>?' to expected argument type 'MTAudioProcessingTap?'` | 新的 iOS SDK 改了这个函数的出参在 Swift 里的类型，这个分支按旧 SDK 写 | `patches/ios/LXEqualizerAudioMix.swift`：`MTAudioProcessingTapCreate` 的出参按编译器版本写两种 |

## 改了什么

`project.patch` 改两个文件：

- `ios/Vendor/LXLibFLAC/build_xcframework.sh`：这个分支自带 libFLAC 的源码，`pod install` 时先编成 XCFramework。脚本按 Mac 写，改成没有模拟器 SDK 时只编真机、自己写 XCFramework 的 `Info.plist`，`libtool` 改用 `xcrun libtool`。有模拟器 SDK 时（Mac 上）照旧。

  <!-- kxbuild-workaround: toolchain-no-simulator-sdk -->
  > **等 kxbuild 修复**：kxbuild 只带真机 SDK，原脚本编模拟器版那一步做不了。修好后这一步会去掉。

  <!-- kxbuild-workaround: toolchain-no-create-xcframework -->
  > **等 kxbuild 修复**：没有 `xcodebuild -create-xcframework`，XCFramework 要自己写 `Info.plist`。修好后这一步会去掉。

  <!-- kxbuild-workaround: apple-libtool-not-on-path -->
  > **等 kxbuild 修复**：PATH 上没有苹果的 `libtool`，原脚本报 `libtool: 未找到命令`。修好后这一步会去掉。

- `patches/ios/LXEqualizerAudioMix.swift`：给 `react-native-track-player` 加的均衡器，`npm ci` 后由仓库的 `dependencies-patch.js` 拷进 `node_modules`。按编译器版本分开写 `MTAudioProcessingTapCreate` 的出参，新旧 Xcode 都能编。

## 脚本做的步骤（doctor 和编译之外）

- `npm ci`。
- `NO_FLIPPER=1 pod install`。

## 装上以后

打开进到搜索页，先弹一个 App 自己的「谨防被骗提示」。App 本身不带音源，在线放歌要在设置里导入「自定义源」。
