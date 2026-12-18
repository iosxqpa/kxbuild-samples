# FlutterUnit

Flutter 组件图鉴。

| | |
|---|---|
| 上游 | [toly1994328/FlutterUnit](https://github.com/toly1994328/FlutterUnit) |
| 提交 | `ec1effa` |
| Flutter | 3.47.2 |
| Bundle ID | `com.toly1994.unit` |

```bash
node build.mjs FlutterUnit --install
```

一次编过。

## 脚本做的步骤（doctor 和编译之外）

- `pod install`（3 个插件只支持 CocoaPods）。
- `kxbuildfix appcaps rm-cap --all`。

## 去掉的能力

去掉了 Apple 登录。用 Apple 账号登录多半不能用，没有实测；不登录时各个页面正常。
