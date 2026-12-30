# godot-open-rpg

GDQuest 的 2D 回合制 RPG 示例（OpenRPG）：开场对话、在 Kenney 的 Tiny Town 地图上走、碰到怪进回合制战斗。对话用的是 Dialogic 插件。

| | |
|---|---|
| 上游 | [gdquest-demos/godot-open-rpg](https://github.com/gdquest-demos/godot-open-rpg) |
| 提交 | `d59f2f7`（2026-10-13） |
| Godot | 4.8（README 写着要 4.7.2 以上） |
| Bundle ID | `com.gdquest.openrpg`（工程里没有，自己起的） |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs godot-open-rpg --install
```

工程代码一处没改，ETC2/ASTC、图标都有，渲染器是 Compatibility（手机上的日志是 `OpenGL API OpenGL ES 3.0 Metal`）。只缺 iOS 导出预设：上游没有 `export_presets.cfg`（`.gitignore` 也忽略它），这里的 `export_presets.cfg` 是手写的一个 iOS 预设，脚本复制进工程、填上 `IOS_TEAM_ID`。

第一次导入资源时会报几行 `Failed loading resource: res://assets/gui/font/Kenney Pixel.ttf`、`Error loading custom project theme`：字体还没导好，主题先读了。导出那一步重新打开工程，就没有了。

## 装上以后

横屏。开场是黑底的对话（「Help me...」），点屏幕往下翻：Dialogic 的「下一句」绑了鼠标左键，Godot 默认把点屏幕当成鼠标左键。翻完进地图，点一块地面，角色走过去，镜头跟着。

地图上游荡的幽灵：点它那一格，角色走过去碰上就进战斗，指令菜单（Focus、Punch）点得了。选攻击目标时只认 `ui_accept`（回车、空格、手柄 A）和键盘方向键，点怪没反应，只用触屏打不完一场战斗，要接键盘或手柄。
