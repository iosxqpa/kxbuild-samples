# Godot

没有 Mac，在 Linux 上用 [kxapp](https://www.kxapp.com) 把 Godot 写的开源游戏各自编译成 iOS App。在仓库根目录一个项目一条命令：

```bash
node build.mjs platformer --install
```

Godot 打 iOS 包分两步：Godot 把游戏导出成一个 Xcode 工程（引擎是编好的静态库，游戏的场景、脚本、资源打成一个 `.pck`），再用 Xcode 编译、签名。第一步 Linux 版的 Godot 就能做，用命令行（headless，不开编辑器），不在 Mac 上时它只写出 Xcode 工程、不出 ipa；第二步交给 kxbuild。

每个项目在 `godot/<项目>/` 里放的是：编的是上游哪个提交、用哪个版本的 Godot 导出、iOS 导出预设、为了编过要打的补丁，以及遇到过的报错和改法。`godot/build.mjs` 把上游克隆下来，照着做一遍；根目录的 `build.mjs` 只是按项目名转给它。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| kxbuild | 装好后把它的 `bin` 目录加进 `PATH`，运行一次 `kxbuild doctor` |
| 签名用的证书和描述文件 | 按 kxbuild 的方式放好；证书的 Team ID 写进 `local.env` 的 `IOS_TEAM_ID`（见下面） |
| Godot | 每个项目要的版本见下表，Linux 版的编辑器（`Godot_v<版本>-stable_linux.x86_64`）。导出用工程写的那个版本：新版本打开老工程大多照样能导，但查得更严的地方会出事（Super-Mario-Bros.-Remastered 用 4.8 导出的一启动就崩，用它写的 4.6.1 没事）。几个版本并存时用 `GODOT_CMD_PREFIX` 切，见下面 |
| iOS 导出模板 | 每个 Godot 版本一份，见下面 |
| git | |

编过这些项目的环境：Ubuntu 24.04，kxbuild 1.0.2026122823、1.0.2026122914，iPhone X（iOS 16.7.11）。

### 导出模板

Godot 导出时要用对应版本的导出模板：`ios.zip`，放在 `~/.local/share/godot/export_templates/<版本>.stable/`（比如 `4.8.stable/`）。官方的模板包 `Godot_v<版本>-stable_export_templates.tpz`（Godot 官网的下载页，1 GB 多）是全平台的，其实是个 zip；只编 iOS 时只解出里面的 `templates/ios.zip` 和 `templates/version.txt` 放进这个目录就够了。

### local.env

```ini
IOS_TEAM_ID=<签名证书的 Team ID>
GODOT_CMD_PREFIX=mise exec godot@%s-stable --
```

- `IOS_TEAM_ID`：Godot 导出 iOS 时一定要填 App Store Team ID，没填时报 `未指定 App Store 团队 ID。`（中文系统上的说法），导出失败。这个值因人而异，不写在预设和补丁里，脚本导出前把它填进工程的 iOS 预设。
- `GODOT_CMD_PREFIX`：怎么切到项目要的 Godot 版本，`%s` 换成 `app.conf` 里的 `GODOT`。上面是用 [mise](https://mise.jdx.dev) 装了几个版本时的写法（`mise install godot@4.8-stable`）。不设就用 `PATH` 上的 `godot`，脚本会核对它的版本。

## 怎么用

```bash
node build.mjs --list                    # 列出项目
node build.mjs <项目>                    # 编译 Release，ipa 在导出目录（一般是 build/ios）的 build/ 里
node build.mjs <项目> --install          # 编完装到连着的 iPhone
node build.mjs <项目> --patch-only       # 只克隆、打补丁
node build.mjs <项目> --prepare-only     # 做到编译之前为止（导出、doctor 都做）
node build.mjs <项目> --extra <名字>     # 打上额外补丁（有的项目带着，见它的 README）
```

- 上游按提交号取，只取那一个提交；一个仓库里有好多个工程的（比如 godot-demo-projects），只检出 `SUBDIR` 那个目录：Godot 的工程只能用自己目录里的文件。克隆、日志放在哪，怎么换一份干净的克隆，见[仓库的 README](../README.md#克隆日志下载的东西放在哪)。
- 可以重复运行：导入资源、导出每次都做。
- 每一步的输出分开放：`exportN.log`（导入资源和导出）、`doctorN.log`、`buildN.log`。

## 每个项目都做的步骤

`lib/common.mjs`（克隆、打 `project.patch` 在仓库根目录的 `lib/common.mjs`）里，一个方法一步，顺序在 `build.mjs` 里：

1. 克隆上游到指定提交，打 `project.patch`。
2. 核对 Godot 的版本、iOS 导出模板在不在、设没设 `IOS_TEAM_ID`。
3. 写 iOS 导出预设：项目目录里有 `export_presets.cfg` 的（上游没有这个文件，Godot 默认的 `.gitignore` 也忽略它）复制进工程；上游自己有的，iOS 预设由 `project.patch` 加。再把预设里的 App Store Team ID 填成 `IOS_TEAM_ID`。Xcode 工程叫什么、导出到哪，看预设的 `export_path`（`build/ios/<名字>.ipa` 导出的就是 `build/ios/<名字>.xcodeproj`）。
4. `godot --headless --path . --import`：导入资源，生成 `.godot/`。导出目录在工程里面，所以先在它上一级放一个空的 `.gdignore`，不然下一次导入会把导出的东西当成资源扫一遍。
5. `godot --headless --path . --export-release iOS build/ios/<名字>.ipa`：出 Xcode 工程。最后有一句警告 `.ipa can only be built on macOS. Leaving Xcode project without building the package.`（中文系统上是「.ipa 只能在 macOS 上构建。正在离开 Xcode 项目，未构建包。」），退出码是 0。
6. `kxbuild doctor build/ios/<名字>.xcodeproj`。
7. `kxbuild build build/ios/<名字>.xcodeproj -c Release`（加 `--install` 就装到手机）。

项目特有的步骤在 `godot/<项目>/prepare.mjs` 里，分五段：`beforeClone`（一开始，克隆之前）、`beforeExport`（导出之前）、`afterExport`（导出之后）、`afterDoctor`（doctor 之后）、`afterBuild`（编译之后），各是一个函数，或者几个步骤排成的数组。

## 导出前工程里要有的

上游的工程大多只给电脑版导出过，导出 iOS 时还缺这几样，前几样缺了导出会失败（Godot 4.8 上验证过）。各项目缺的在 `project.patch` 里补上：

| 缺什么 | 报错 | 补上 |
|---|---|---|
| iOS 导出预设 | 没有 `export_presets.cfg`，或者里面没有 iOS 的 | 一个 `platform="iOS"` 的预设，填 Bundle ID（工程里没有 Bundle ID，自己起一个） |
| ETC2/ASTC 纹理压缩 | `导出 iOS 时需要使用 ETC2/ASTC 纹理压缩` | `project.godot` 的 `[rendering]` 加 `textures/vram_compression/import_etc2_astc=true` |
| 图标 | `Invalid icon (icons/settings_58x58): ''` | `project.godot` 的 `[application]` 加 `config/icon="res://icon.svg"`（或 png） |
| 不是 Godot 资源的文件（`.txt`、工程自己格式的音乐） | 导出不报错，但这些文件没打包进去：游戏里 `FileAccess.open(…)` 拿到 null，Debug 包报错，Release 包一启动就崩 | iOS 预设的 `include_filter` 照工程给电脑版写的预设抄（比如 `*.bgm, *.mp3, *.txt, *.fnt`） |
| 预设的 filter 字段（手写 `export_presets.cfg` 时） | `Couldn't find the given section "preset.0" and key "include_filter"` | 预设里写上 `include_filter=""`、`exclude_filter=""` |

## 在手机上

- 不设方向时是横屏。启动先是 Godot 的启动画面，几秒后进游戏。
- 游戏里的 `user://` 在手机上是 App 沙盒的 `Documents`。要给游戏放文件（存档、游戏要读的数据文件）：`kxdevice file put --app <Bundle ID> <本地文件> /Documents/<文件名>`。
- 只绑了键盘、手柄、鼠标的游戏，手机上点屏幕 Godot 默认当成鼠标左键，靠鼠标点的操作能用，靠键盘、手柄的就用不了，要自己加触屏按键。

<!-- projects:list-godot -->

## 3 个项目

| 项目 | 是什么 | 上游 | Godot | 特别的地方 |
|---|---|---|---|---|
| [platformer](platformer/) | 3D 平台跳跃示例（Godot 官方） | [godotengine/godot-demo-projects](https://github.com/godotengine/godot-demo-projects) 的 `3d/platformer` | 4.8 | Godot 官方示例；只加了 iOS 导出预设，带虚拟摇杆 |
| [godot-open-rpg](godot-open-rpg/) | 回合制 RPG 示例 | [gdquest-demos/godot-open-rpg](https://github.com/gdquest-demos/godot-open-rpg) | 4.8 | 只加了 iOS 导出预设；战斗里选目标只认键盘、手柄 |
| [Super-Mario-Bros.-Remastered-Public](Super-Mario-Bros.-Remastered-Public/) | 超级马里奥兄弟的重制 | [JHDev2006/Super-Mario-Bros.-Remastered-Public](https://github.com/JHDev2006/Super-Mario-Bros.-Remastered-Public) | 4.6.1 | 要原版游戏的 ROM；上游只绑了键盘、手柄，额外补丁 touch-controls 加触屏按键 |

<!-- /projects:list-godot -->
