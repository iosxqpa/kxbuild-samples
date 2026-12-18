# samples-simple_shader

着色器演示。

| | |
|---|---|
| 上游 | [flutter/samples](https://github.com/flutter/samples) 的 `simple_shader` |
| 提交 | `a5bccd2` |
| Flutter | 3.50.0 |
| Bundle ID | `com.example.simpleShader` |

```bash
node build.mjs samples-simple_shader --install
```

没有带原生代码的插件。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| doctor 里：`The current Dart SDK version is 3.13.2. Because samples requires SDK version ^3.14.0-0, version solving failed.`；编译时：`could not find included file 'Generated.xcconfig' in search paths` | 项目要求 Dart 3.14，Flutter 3.47.2 不够，见[依赖解不出来](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖解不出来) | 换用 Flutter 3.50.0 |

这种情况下 `kxbuild doctor` 的退出码是 0，要看输出才知道依赖没装上；`build.mjs` 会检查。

## 脚本做的步骤（doctor 和编译之外）

没有。
