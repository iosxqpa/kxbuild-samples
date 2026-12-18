# react-native-reusables-showcase

[React Native Reusables](https://reactnativereusables.com)（shadcn/ui 的 React Native 版）的组件展示 App。**编不过**：升到 Expo 58 以后，链接时找不到 Clerk 的 iOS SDK（ClerkKit）的符号，见下面「卡在哪」。

| | |
|---|---|
| 上游 | [founded-labs/react-native-reusables](https://github.com/founded-labs/react-native-reusables) 的 `apps/showcase` |
| 提交 | `7df9e76`（2026-11-17） |
| React Native | 0.88.2，Expo 58.1.4（上游是 0.85.3、Expo 56，见「改了什么」） |
| Node | 22.20.0（仓库的 `.nvmrc` 写的是 20.11，Expo 58 要 22.13 以上） |
| 包管理器 | pnpm 9.1.4（`package.json` 的 `packageManager`，用 corepack 运行），在仓库根目录装 |
| Bundle ID | `com.reactnativereusables.app` |

```bash
node build.mjs react-native-reusables-showcase
```

仓库是 pnpm workspace，`.npmrc` 里 `node-linker=hoisted`，依赖都装在仓库根目录。示例引用 `packages/registry` 里的组件，registry 依赖 `@clerk/expo`（登录区块用）。没有 `ios/`，doctor 跑 `expo prebuild` 生成。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/JavaScriptRuntime.swift:219:35: error: a C function pointer can only be formed from a reference to a 'func' or a literal closure` | Expo 56 的原生代码跟不上 Swift 6.4（Xcode 27），Expo 57、58 才修好 | 示例从 Expo 56 升到 Expo 58（`apps/showcase` 里 `npx expo install --fix`，`packages/registry` 里同名的依赖跟着改），更新 `pnpm-lock.yaml` |
| `[Expo] @clerk/expo was not linked: requires iOS 17.0 but app targets 16.4` | 示例里的登录区块用的 `@clerk/expo` 要 iOS 17，prebuild 出来的工程最低是 16.4 | doctor 之后把最低 iOS 改成 17.0（`ios/Podfile.properties.json` 的 `ios.deploymentTarget` 和工程文件的 `IPHONEOS_DEPLOYMENT_TARGET`） |

## 改了什么

- `project.patch`：示例从 Expo 56 升到 Expo 58。`apps/showcase` 的 `expo` 改成 `~58.1.4` 后运行 `npx expo install --fix`，`packages/registry` 里同名的依赖改成一样的版本，`pnpm-lock.yaml` 重新解。代码没改。

## 脚本做的步骤（doctor 和编译之外）

- 在仓库根目录 `corepack pnpm install --frozen-lockfile`。
- `prepare.mjs`，doctor 之后：最低 iOS 改成 17.0（`ios/Podfile.properties.json` 的 `ios.deploymentTarget`，工程文件的 `IPHONEOS_DEPLOYMENT_TARGET`）。
- `pod install`。
- `prepare.mjs`，`pod install` 之后：在 `apps/showcase/node_modules/` 建软链 `react-native`，指向仓库根目录的那份。

<!-- kxbuild-workaround: expo-jsi-rn-root-hoisted -->
> **等 kxbuild 修复**：不建的话，编 ExpoModulesJSI 时报 `typedef redefinition with different types ('Runtime' vs 'facebook::jsi::IRuntime')`。修好后这一步会去掉。

## 卡在哪

`@clerk/expo` 的 podspec 用 `spm_dependency` 引 Swift Package [clerk-ios](https://github.com/clerk/clerk-ios) 的 `ClerkKit`、`ClerkKitUI`。`ClerkExpo` 编过了，链接 App 时：

```
ld64.lld: error: undefined symbol: $s8ClerkKit0A0CMa
```

一共 20 个 ClerkKit 的符号找不到。没有继续查。Clerk 只是登录区块用的；要试的话，可以在 `apps/showcase/package.json` 里用 Expo 的 `autolinking.ios.exclude` 不链接 `@clerk/expo`，看登录以外的页面能不能用。
