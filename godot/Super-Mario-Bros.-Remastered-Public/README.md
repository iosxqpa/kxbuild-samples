# Super-Mario-Bros.-Remastered-Public

超级马里奥兄弟的重制（SMB1R），用 Godot 写的，带关卡编辑器和资源包。游戏本身不带原版的图和音乐：第一次启动要验证一份原版的 SMB1 ROM，从里面取出资源。

| | |
|---|---|
| 上游 | [JHDev2006/Super-Mario-Bros.-Remastered-Public](https://github.com/JHDev2006/Super-Mario-Bros.-Remastered-Public) |
| 提交 | `7fe1ff7` |
| Godot | 4.6.1（README 写的版本） |
| Bundle ID | `com.jhdev2006.smb1r`（工程里没有，自己起的） |
| 试过的手机 | iPhone X（iOS 16.7.11） |

```bash
node build.mjs Super-Mario-Bros.-Remastered-Public --extra touch-controls --install
```

不加 `--extra touch-controls` 编出来的是原版，手机上只能看不能玩：上游只绑了键盘和手柄，没有一处处理触屏。

## project.patch

- `project.godot` 的 `[rendering]` 加 `textures/vram_compression/import_etc2_astc=true`：导出 iOS 要 ETC2/ASTC 纹理压缩，工程里没开。
- `export_presets.cfg`（上游有 Windows、Linux 两个预设）加一个 iOS 预设 `preset.2`，Bundle ID 填上，`include_filter` 照 Windows 预设写 `*.bgm, *.mp3, *.txt, *.fnt`。Team ID 留空，脚本导出前填 `IOS_TEAM_ID`。

用 4.8 导出不行：`res://Assets/Sprites/UI/Font.fnt` 导不进去（`Invalid BMFont page index`，文件里写着 `pages=1`，下面却有 3 个 page）；改成 `pages=3` 能导、能编，装上一启动就崩（`FontVariation::find_variation` 无限递归，栈溢出）。用它写的 4.6.1 两样都没有。

导出时有几百行工程自己的报错（`Signal 'block_bounced' is already connected`、`There is no animation with name ''` 这类），4.6.1、4.8 都有，不影响导出和运行。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| Release 包一启动就崩：`EXC_BAD_ACCESS` … `FileAccess::get_as_text()`（Debug 包不崩，标题左下角是红字 `OUTDATED!`） | `Global.gd` 用 `FileAccess.open("res://version.txt", …).get_as_text()` 读版本号，`include_filter` 空着时 `.txt` 没打包进去，打开得到的是 null：Debug 包里只报错、照样往下走，Release 包崩在这一句 | `export_presets.cfg`（仓库里有 Windows、Linux 两个预设）加一个 iOS 预设 `preset.2`：Team ID、Bundle ID `com.jhdev2006.smb1r`（工程里没有 Bundle ID），`include_filter` 和 Windows 预设一样写 `*.bgm, *.mp3, *.txt, *.fnt`（音乐、`version.txt` 这些不是 Godot 资源的文件要列出来才打包） |
## 额外补丁 touch-controls

让 AI（Claude Code）给游戏加的一层触屏按键：新加 `Scripts/Classes/Singletons/TouchControls.gd`，注册成 autoload。左下十字键，右下 A（跳）、B（跑），右上暂停；每个键按下的是和键盘同一个输入动作，所以游戏、菜单不用改就认。按键画在游戏画面的两个下角，判定区伸进两边的黑边。另外改了 5 个菜单脚本（`Disclaimer.gd`、`TitleScreenOptions.gd`、`StoryPause.gd`、`CampaignSelect.gd`、`CharacterSelect.gd`），标题、选作品、选角色、暂停菜单能直接点。

## 原版 ROM

第一次启动停在 `VERIFICATION REQUIRED!`：游戏要一份原版 SMB1 的 ROM（`.nes`）。`Scripts/UI/RomVerifier.gd` 去掉 16 字节的文件头，算后面 40960 字节的哈希，对得上才认。

脚本一开始先找 `CACHE_DIR/smb1r/baserom.nes`（`CACHE_DIR` 见[仓库的 README](../../README.md#克隆日志下载的东西放在哪)），没有才从 GitHub 下载 [Super Mario Bros. (Japan, USA).nes](https://github.com/vmartinv/nek/blob/master/roms/Super%20Mario%20Bros.%20(Japan,%20USA).nes)，再照游戏的办法核对哈希。下载不了、哈希对不上就停下，提示你自己下载一份放到那个位置，再运行一次，不往下编。

游戏读的是 `user://baserom.nes`，`user://` 在手机上就是 App 沙盒的 `Documents`。加 `--install` 时，脚本装完用 kxapp 带的 `kxdevice` 把 ROM 放进去，打开游戏就能玩。不加时自己放（游戏开着的话放完重新打开）：

```bash
kxdevice file put --app com.jhdev2006.smb1r <ROM 文件> /Documents/baserom.nes
```

认上以后沙盒里会生成 `resource_packs/BaseAssets`。之后覆盖安装（再编、再 `--install`），沙盒里的 ROM 还在。

## 装上以后

横屏，先是声明页（点屏幕跳过），再是标题画面，左下角是版本号。用触屏按键能从标题进 1-1 玩：按住 → 和 B 跑，点 A 跳，两三根手指同时按也认。

- 日志里每一帧一句 `DiscordManager.gd:28:_process(): Attempt to call function 'run_callbacks' in base 'null instance'`：工程开着 Discord 状态显示，Discord 的原生扩展没有 iOS 的库（`No GDExtension library found for current OS and architecture (ios.arm64)`）。不影响玩。
- GIF 的原生扩展（godotgif）也没有 iOS 的库，`ResourcePackLoader.gd` 里 `GifManager` 解析失败；资源包带 `icon.gif` 时才走到这一句。
