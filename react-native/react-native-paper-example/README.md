# react-native-paper-example

Material Design 组件库 [React Native Paper](https://callstack.github.io/react-native-paper/) 的示例 App：一页一个组件，能切深色和主题。

| | |
|---|---|
| 上游 | [callstack/react-native-paper](https://github.com/callstack/react-native-paper) 的 `example` |
| 提交 | `0fffd28`（2026-12-14） |
| React Native | 0.88.1，Expo 58.0.23 |
| Node | 24.13.0（仓库的 `.nvmrc`） |
| 包管理器 | yarn 4.9.1（`package.json` 的 `packageManager`，用 corepack 运行），在仓库根目录装 |
| Bundle ID | `com.callstack.reactnativepaperexample` |

```bash
node build.mjs react-native-paper-example --install
```

仓库是 yarn workspace（`example`、`docs`），在仓库根目录装依赖。没有 `ios/`，doctor 跑 `expo prebuild` 生成。上游的提交一个没改，一次就编过。


## 脚本做的步骤（doctor 和编译之外）

- 在仓库根目录 `corepack yarn install --frozen-lockfile`。
- `pod install`。

## 装上以后

不用账号。第一次打开会问能不能用无线数据。
