# kxbuild-samples

没有 Mac，在 Linux（或 Windows 的 WSL）上用 [kxbuild](https://www.kxbuild.net) 把开源项目编译成 iOS App、装到 iPhone 上的记录。一个项目一条命令：

```bash
./build.sh flutter-tetris --install
```

这个仓库不 fork 上游。每个项目一个目录，放的是：编的是上游哪个提交、为了编过要打的补丁、这个项目特有的准备步骤，以及遇到过的报错和改法。`build.sh` 把上游克隆下来，照着做一遍。

这个仓库原来叫 `flutter-ios-without-mac`，只放 Flutter 项目；旧地址会自动跳到这里，旧的命令 `./build.sh <项目>` 也照样能用。

## 技术栈

<!-- projects:stacks -->

| 目录 | 是什么 | 怎么编、要先装什么 |
|---|---|---|
| [flutter/](flutter/) | 25 个 Flutter 开源项目 | [flutter/README.md](flutter/README.md) |
| [react-native/](react-native/) | 5 个 React Native / Expo 开源项目（其中 1 个能编过、打不开） | [react-native/README.md](react-native/README.md) |

<!-- /projects:stacks -->

## 怎么用

```bash
./build.sh --list                          # 列出所有项目
./build.sh flutter/flutter-tetris          # 技术栈/项目
./build.sh react-native/MusicFree          # React Native 的也一样
./build.sh flutter-tetris --install        # 不写技术栈也行；--install 编完装到连着的 iPhone
```

上游克隆到 `work/<上游仓库名>/`（用 `WORK_DIR` 换地方）。其余参数、环境变量见各技术栈目录里的 README。

报错的原因写在博客 [iosxqpa.github.io](https://iosxqpa.github.io/) 的文章里，各项目的 README 只写报错原文和改法，原因链过去。

## 许可证

本仓库自己写的脚本和文档用 MIT 许可证（`LICENSE`）。各项目目录里的补丁和从上游带来的文件是上游代码的改动，各自沿用上游项目的许可证。
