# uni-app

没有 Mac，在 Windows 的 HBuilderX 里用 [kxapp](https://www.kxapp.com) 的插件，把 uni-app 写的开源项目编成 iOS App、装进 iPhone。uni-app 的 App 是两层：页面由 HBuilderX 编，原生的壳是 DCloud 的 iOS 离线 SDK，要编成 iOS 的程序、签名；平时这一步要么交给 DCloud 的云打包，要么在 Mac 上用 Xcode 离线打包。kxapp 的插件在 Windows 上做离线打包：导出 Xcode 工程、编、签名、装进手机。

`build.mjs` 还不支持 uni-app：每个项目的 README 写了打哪些补丁、在 HBuilderX 里怎么编，照着一步一步做。

## 要先装什么

| 要装的 | 说明 |
|---|---|
| HBuilderX | Windows 版，和 iOS 离线 SDK 的版本要对上 |
| kxapp 和它的 HBuilderX 插件 | 装好后菜单 Run 里多出 Run on iPhone (KXApp)、Push Pages to iPhone (KXApp) |
| 签名用的证书和描述文件 | 按 kxapp 的方式放好 |
| git | 打补丁用 |

各项目还要的（比如起服务端要的 Docker、JDK）见它自己的 README。

<!-- projects:list-uni-app -->

## 1 个项目

| 项目 | 是什么 | 上游 | Vue | 特别的地方 |
|---|---|---|---|---|
| [platform-uni-mall](platform-uni-mall/) | 微同商城的 uni-app 端（Java 21 后端在同一个仓库） | [fuyang_lipengjun/platform](https://gitee.com/fuyang_lipengjun/platform) 的 `uni-mall` | 2 | Windows 上用 HBuilderX 和 kxapp 的插件编；服务端在本机 Docker 里，登录换成本机测试账号登录 |

<!-- /projects:list-uni-app -->
