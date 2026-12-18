# samples-compass_app

旅行规划示例。

| | |
|---|---|
| 上游 | [flutter/samples](https://github.com/flutter/samples) 的 `compass_app/app` |
| 提交 | `a5bccd2` |
| Flutter | 3.50.0 |
| Bundle ID | `com.example.compassApp` |

```bash
node build.mjs samples-compass_app --install
```

这个仓库要求 Dart 3.14，所以用 Flutter 3.50.0。一次编过。

原来的图片地址已失效：示例数据（`assets/destinations.json`、`assets/activities.json`）里目的地和活动的图片放在 `storage.googleapis.com/tripedia-images/` 下，现在都返回 403。脚本把它们换成了 [picsum](https://picsum.photos) 的随机风景图（`https://picsum.photos/seed/<原来的文件名>/800/600`，同一个名字每次是同一张），图和地名不对应。

## 脚本做的步骤（doctor 和编译之外）

- 示例数据里失效的图片地址换成 picsum 的（`prepare.mjs`）。
