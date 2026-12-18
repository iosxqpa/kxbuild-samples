# flutter_map

地图。

| | |
|---|---|
| 上游 | [fleaflet/flutter_map](https://github.com/fleaflet/flutter_map) 的 `example` |
| 提交 | `2461d1e` |
| Flutter | 3.47.2 |
| Bundle ID | `dev.fleaflet.fluttermap.flutterMapExample` |

```bash
node build.mjs flutter_map --install
```

一次编过。

## 地图是一片灰格子

和编译无关。地图图片从 `tile.openstreetmap.org` 下载；Dart 的网络库不读 iOS 系统设置里的代理，所以手机靠系统代理访问国外网站时，Safari 能打开这个网址，App 里却超时：

```
tile.openstreetmap.org: ERR SocketException: HTTP connection timed out after 0:00:08
```

这是 Flutter 一直以来的行为，Mac 上编出来的也一样。手机换成全局生效的方式上网（VPN，或者路由器上代理）后，地图正常显示。

## 脚本做的步骤（doctor 和编译之外）

没有。
