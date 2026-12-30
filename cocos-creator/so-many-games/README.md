# so-many-games

好多游戏：一个场景一个的小游戏合集，大厅里选着玩，2048、五子棋、扫雷、跳一跳、贪吃蛇、打砖块、俄罗斯方块……竖屏，Cocos Creator 2.0 写的（2018 年「升级到2.0」以后就没再改过）。

| | |
|---|---|
| 上游 | [potato47/so-many-games](https://github.com/potato47/so-many-games) |
| 提交 | `caa8e60`（2018-10-03） |
| Cocos Creator | 2.0.2（2018-09-20，工程那时的版本） |
| Bundle ID | `org.cocos2d.so-many-games`（工程 `settings/builder.json` 里的 `packageName`） |
| 导出 | Windows 11 |
| 编译 | Ubuntu 24.04，kxbuild 1.0.2026122718 |
| 试过的手机 | iPhone X（iOS 16.7.11） |

`build.mjs` 还不支持 Cocos Creator，照下面一步一步做。

## 这个目录里有什么

| 文件 | 是什么 | 打在哪 |
|---|---|---|
| `project.patch` | `settings/builder.json` 的 `orientation` 改成只有竖屏：原来原生平台是横屏（`landscapeLeft`、`landscapeRight`），场景的设计分辨率都是 720×1280 竖的 | 克隆，导出之前 |
| `engine.patch` | 导出来的引擎里删掉 `document.h` 的一行（见下面的报错） | 导出的 `build/jsb-default`，编译之前 |

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `document.h:319:82: error: cannot assign to non-static data member 'length' with const-qualified type 'const SizeType' (aka 'const unsigned int')` | [引擎带的老版 rapidjson 给 const 成员赋值，新的 clang 报错](https://iosxqpa.github.io/blog/cocos-creator-games-without-mac/#老版-rapidjson-的-genericstringrefoperator-给-const-成员赋值新的-clang-报-cannot-assign-to-non-static-data-member-length) | 导出的 `build/jsb-default` 里删掉 `frameworks/cocos2d-x/external/sources/json/document.h` 第 319 行 `GenericStringRef& operator=(…)`（同 rapidjson 上游 2016 年的提交 3b2441b），kxbuild-samples 里是 `engine.patch` |

## 步骤

1. 克隆，打补丁：

   ```bash
   git clone https://github.com/potato47/so-many-games.git
   cd so-many-games && git checkout caa8e60
   git apply <本目录>/project.patch
   ```

2. 拷到 Windows，用 Creator 2.0.2 的命令行导出（第一次连导入资源 1 分半左右）：

   ```powershell
   & "<Creator 安装目录>\CocosCreator.exe" --path . --build "platform=ios;debug=false;template=default" | Out-Host
   ```

   最后是 `Built to "…\build\jsb-default" successfully`。整个 `build/jsb-default` 约 600 MB（引擎源码拷了进来）。

3. 把 `build/jsb-default` 拷回 Linux 的克隆里，打引擎的补丁，编译：

   ```bash
   git apply --directory=build/jsb-default <本目录>/engine.patch
   cd build/jsb-default/frameworks/runtime-src/proj.ios_mac
   kxbuild doctor so-many-games.xcodeproj
   kxbuild build so-many-games.xcodeproj -t so-many-games-mobile -c Release --install
   ```

   以后再在 Windows 上导出，不会覆盖 `frameworks/cocos2d-x` 里改过的 `document.h`；换一个新的 `build/` 目录要再打一次。

## 装上以后

竖屏。720×1280 等比缩放，上下各有一条黑边（工程自己的适配方式）。大厅上下翻着选游戏，2048、五子棋、扫雷、跳一跳、贪吃蛇、打砖块、俄罗斯方块都进得去、能操作。几个游戏的「返回」在不同的位置：2048、五子棋、扫雷、贪吃蛇在左下角「返回大厅」，俄罗斯方块在左上角。
