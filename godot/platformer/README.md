# platformer

Godot 官方示例仓库 godot-demo-projects 里的 3D 平台跳跃（Platformer 3D）：一个机器人在方块搭的关卡里走、跳、捡金币。脚本里处理了触屏，手机上左下角是虚拟摇杆，右边是 JUMP、SHOOT 两个按钮。

| | |
|---|---|
| 上游 | [godotengine/godot-demo-projects](https://github.com/godotengine/godot-demo-projects) 的 `3d/platformer` |
| 提交 | `64e8cd6`（2026-12-11） |
| Godot | 4.8（工程写的是 4.7） |
| Bundle ID | `org.godotengine.platformer3d`（工程里没有，照 Godot 官方示例的样子起的） |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs platformer --install
```

整个示例仓库只稀疏检出 `3d/platformer`，下载几 MB。工程代码一处没改，ETC2/ASTC 纹理压缩、图标都已经有了，只缺 iOS 导出预设：上游没有 `export_presets.cfg`（`.gitignore` 也忽略它），这里的 `export_presets.cfg` 是手写的一个 iOS 预设，脚本复制进工程、填上 `IOS_TEAM_ID`。

用 4.8 打开 4.7 的工程时，Godot 把 `project.godot` 存成 4.8 的写法（`config/features` 写成 4.8，输入事件一个字段一行），不影响什么。

## 装上以后

横屏。先是 Godot 的启动画面，15 秒时已经在关卡里。日志里是 `Metal 3.0 - Forward Mobile`：工程选的渲染器是 Forward+，手机上用 Mobile 渲染器的默认值。按住摇杆往前推，机器人往前走；点 JUMP 跳。
