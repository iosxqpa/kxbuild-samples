# flutter-tetris

俄罗斯方块。

| | |
|---|---|
| 上游 | [boyan01/flutter-tetris](https://github.com/boyan01/flutter-tetris) |
| 提交 | `25354c4` |
| Flutter | 3.47.2 |
| Bundle ID | `com.example.flutterTetris` |

```bash
node build.mjs flutter-tetris --install
```

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `module 'audioplayers_darwin' not found` | [插件没有接进 iOS 工程](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#插件没有接进-ios-工程) | 把插件包加进工程 |
| `unable to resolve module dependency: 'Flutter'` | 同上 | 在工程的 scheme 里加一个编译前的动作，先准备 Flutter 框架 |

这两处改动当时用 `kxbuildfix flutter spm-link` 做（kxbuild 1.0.2026120416 起 `kxbuild doctor` 自己会做，这个命令已废弃）。

## 脚本做的步骤（doctor 和编译之外）

没有。
