# heroui-native-example

[HeroUI](https://heroui.com)（原来叫 NextUI）的 React Native 组件库 HeroUI Native 的示例 App：组件、主题、几个完整的示例页面。

| | |
|---|---|
| 上游 | [heroui-inc/heroui-native](https://github.com/heroui-inc/heroui-native) 的 `example` |
| 提交 | `13a4530`（2026-12-09） |
| React Native | 0.88.0，Expo 58.0.14 |
| Node | 20.19.0（仓库的 `.nvmrc`） |
| 包管理器 | yarn 3.6.1（`package.json` 的 `packageManager`，用 corepack 运行），在仓库根目录装 |
| Bundle ID | `com.herouinativeoss.app` |

```bash
node build.mjs heroui-native-example --install
```

仓库是 yarn workspace（`example`），在仓库根目录装依赖。没有 `ios/`，doctor 跑 `expo prebuild` 生成。


## 改了什么

- `workarounds/expo-macros-scanner-no-linux.patch`：仓库根目录 `package.json` 加 `"resolutions": {"expo-modules-macros": "0.21.0"}`，`yarn.lock` 跟着更新。锁文件里的 `expo-modules-macros` 是 0.20.0，它只带 macOS 版的可执行文件，0.21.0 起才有 Linux 版。

- `project.patch`：`example/babel.config.js` 里 module-resolver 的别名写成相对路径（`path.join('..', pkg.source)`、`'../src'`），不用 `__dirname` 拼绝对路径。上游的写法会把这份克隆的绝对路径写进转换后的代码，同一台电脑上有几份克隆时，Metro 的缓存会把别的克隆的路径带进来，打包时报 `Unable to resolve module <另一份克隆>/src/index.tsx`。

<!-- kxbuild-workaround: expo-macros-scanner-no-linux -->
> **等 kxbuild 修复**：不改的话，`expo-haptics` 里的 Swift 宏展不开，报 `external macro implementation type 'ExpoModulesMacros.ExpoModuleMacro' could not be found`。修好后这一步会去掉。

## 脚本做的步骤（doctor 和编译之外）

- 在仓库根目录 `corepack yarn install --frozen-lockfile`。
- `pod install`。

## 装上以后

不用账号。第一次打开会问能不能用无线数据。
