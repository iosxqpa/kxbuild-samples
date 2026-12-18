# flutter_pokedex

宝可梦图鉴。

| | |
|---|---|
| 上游 | [hungps/flutter_pokedex](https://github.com/hungps/flutter_pokedex) |
| 提交 | `7e2b6d4` |
| Flutter | 3.47.2 |
| Bundle ID | `com.hungps.flutterpokedex` |

```bash
node build.mjs flutter_pokedex --install
```

项目自己写的 Flutter 版本是 3.29.3，kxbuild 没有这个版本的支持，用的是 3.47.2。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| doctor 里：`because pokedex depends on both hive_generator ^2.0.1 and source_gen 2.0.0, version solving failed.` | 项目半年多没更新，几个生成代码用的开发依赖解不出来，见[依赖解不出来](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖解不出来) | 从 `pubspec.yaml` 去掉 7 个只在生成代码时用的开发依赖和一条版本覆盖。生成好的代码（21 个文件）仓库里已经有，不用重新生成 |
| `The sandbox is not in sync with the Podfile.lock. Run 'pod install' or update your CocoaPods installation.` | [CocoaPods](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#cocoapods) | `cd ios && pod install` |
| `lib/presenter/themes/themes.dart:57:22: Error: The argument type 'TabBarTheme' can't be assigned to the parameter type 'TabBarThemeData?'.` | [Flutter 里改了名的类](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#flutter-里改了名的类) | `TabBarTheme(` 改成 `TabBarThemeData(` |

## 改了什么

- `project.patch`：`pubspec.yaml` 去掉 7 个只在生成代码时用的开发依赖和一条版本覆盖；`TabBarTheme(` 改成 `TabBarThemeData(`。

## 脚本做的步骤（doctor 和编译之外）

- `pod install`。
