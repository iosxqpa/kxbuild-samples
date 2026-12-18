# Best-Flutter-UI-Templates

一组界面模板。

| | |
|---|---|
| 上游 | [mitesh77/Best-Flutter-UI-Templates](https://github.com/mitesh77/Best-Flutter-UI-Templates) 的 `best_flutter_ui_templates` |
| 提交 | `c85450c` |
| Flutter | 3.47.2 |
| Bundle ID | `com.example.bestFlutterUiTemplates` |

```bash
node build.mjs Best-Flutter-UI-Templates --install
```

没有带原生代码的插件，不用接插件包。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `font_awesome_flutter-10.12.0/lib/src/icon_data.dart:6:30: Error: The class 'IconData' can't be extended outside of its library because it's a final class.` | 项目一年没更新，旧版图标库编不过，见[依赖里的代码编不过](https://iosxqpa.github.io/blog/flutter-apps-without-mac/#依赖里的代码编不过) | `font_awesome_flutter` 升到 11.0 |
| `lib/hotel_booking/hotel_home_screen.dart:403:38: Error: The argument type 'FaIconData' can't be assigned to the parameter type 'IconData?'.` | 升级后图标的类型变了 | 三处 `Icon(FontAwesomeIcons.xxx)` 换成 `FaIcon(...)` |

日志最后一行是 `PhaseScriptExecution failed`，见[日志里找真正的报错](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#日志里找真正的报错)。

## 改了什么

- `project.patch`：`font_awesome_flutter` 从 `^10.12.0` 升到 `^11.0.0`；三处 `Icon(FontAwesomeIcons.xxx)` 换成 `FaIcon(...)`。
