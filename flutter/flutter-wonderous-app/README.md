# flutter-wonderous-app

世界奇观图鉴。

| | |
|---|---|
| 上游 | [gskinnerTeam/flutter-wonderous-app](https://github.com/gskinnerTeam/flutter-wonderous-app) |
| 提交 | `30ccc36` |
| Flutter | 3.47.2 |
| Bundle ID | `com.gskinner.flutter.wonders` |

```bash
node build.mjs flutter-wonderous-app --install
```

带一个桌面小组件扩展。工程里已经引用了插件包。一次编过。

## 脚本做的步骤（doctor 和编译之外）

- `pod install`（`google_maps_flutter_ios` 只支持 CocoaPods）。
- `kxbuildfix appcaps rm-cap --all`。

## 去掉的能力

去掉了主 App 的推送、App Group 和小组件扩展的 App Group。App Group 是主 App 和桌面小组件共享数据用的，去掉后小组件多半拿不到数据，没有实测。
