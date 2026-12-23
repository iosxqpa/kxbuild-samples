# platform-uni-mall

微同商城：Gitee 上的开源微信小程序商城，后台、App 的接口服务（Spring Boot，Java 21）和手机端都在一个仓库里，手机端 `uni-mall/` 是 uni-app 写的 HBuilderX 工程。这里是没有 Mac、在 Windows 的 HBuilderX 里用 kxapp 的插件把 `uni-mall` 编成 iOS App 的做法。上游的登录全要真的微信，这里给服务端加了一个本机用的测试账号登录；服务端用仓库自带的 Docker 配置在本机起，数据是自带的示例数据。

| | |
|---|---|
| 上游 | [fuyang_lipengjun/platform](https://gitee.com/fuyang_lipengjun/platform) 的 `uni-mall/` |
| 提交 | `db63cca`（2026-10-22，master） |
| 手机端 | HBuilderX 工程，Vue 2 |
| Bundle ID | 用你自己 DCloud 应用的；这里编的是 `com.kxapp.demouniapp` |
| 编的环境 | Windows 11，HBuilderX 5.39，kxapp 1.0.2026122213 和它的 HBuilderX 插件，iOS 离线 SDK 5.39.0 |
| 服务端 | Linux 上的 Docker；打 jar 要 JDK 21、Maven |
| 试过的手机 | iPhone X（iOS 16.7.11） |

`build.mjs` 还不支持 uni-app（App 要在 Windows 的 HBuilderX 里编），照下面一步一步做。

## 这个目录里有什么

| 文件 | 是什么 | 打在哪 |
|---|---|---|
| `server.patch` | 本机测试登录（`AppDevLoginController`，`DEVLOGIN_ENABLED=true` 才有）、商品详情图集转成字符串、「新品首发」「人气推荐」的底图改成配置项 | 起服务端的克隆，`git apply` |
| `app.patch` | App 登录页的「测试账号登录」、`api.js` 加它的接口、「我的」页头像 | 编 App 的克隆，`git apply` |
| `manifest.patch` | `uni-mall/manifest.json` 编 iOS 要改的几处（见下面「App」） | 编 App 的克隆，`git apply` |
| `deploy/docker-compose.local.yml` | 本机起服务端要改的：MySQL 参数、日志、Redis、Druid、测试登录、图片 | 放到克隆的 `deploy/` |
| `deploy/local/make-images.py` | 画首页轮播图、新品底图、测试用户头像，输出到 `deploy/local/static/` | 同上 |
| `deploy/local/fix-images.sql` | 把示例数据里打不开（403）的图片地址换掉 | 服务端起好以后导入 |
| `deploy/local/seed-test-user.sql` | 测试用户的收货地址 | App 里用测试账号登录过一次以后导入 |

## 服务端（Linux 或 WSL，Docker）

```bash
git clone https://gitee.com/fuyang_lipengjun/platform.git && cd platform && git checkout db63cca
S=<本目录>
git apply $S/server.patch
cp -r $S/deploy/. deploy/
bash scripts/build-jars.sh                               # 要 JDK 21、Maven
python3 deploy/local/make-images.py                      # 要 Pillow
mkdir -p deploy/packages/platform-admin-ui-dist/local    # nginx 挂 /local 的挂载点（上层是只读挂载）
cp deploy/.env.example deploy/.env                       # 再把端口改成 NGINX_PORT=20013、MYSQL_PORT=20011、REDIS_PORT=20012
docker compose --env-file deploy/.env -f docker-compose.yml -f deploy/docker-compose.local.yml up -d
docker exec -i platform-mysql mysql -uroot -proot1234 platform < deploy/local/fix-images.sql
```

服务端的地址 `192.168.0.100:20013` 写在 `docker-compose.local.yml` 和 `fix-images.sql` 里，换成你那台机器的局域网 IP。后台的前端没有编（`platform-admin-ui-dist` 里只放了一个占位页）。

## App（Windows，HBuilderX + kxapp 的插件）

1. 克隆上游、切到 `db63cca`，打上 `app.patch` 和 `manifest.patch`：

   ```bash
   git apply <本目录>/app.patch <本目录>/manifest.patch
   ```

   `manifest.patch` 改了四处：`name` 换成 `uni-mall`，`idfa` 写成字符串，去掉广告（`sdkConfigs.ad`：要 uni-AD 账号，SDK 还要从 CocoaPods 拉），去掉关联域名（`applinks:demo.com`：开发描述文件没有这项能力时签不了名）。

   <!-- kxbuild-workaround: uniapp2xcode-non-ascii-product-name -->
   > **等 kxbuild 修复**：manifest 的 `name` 是中文时，导出的 Xcode 工程 `pod install` 解析不了，导不出来，所以先换成英文的 `uni-mall`，手机上显示的名字也是它。修好后这一步会去掉。

   <!-- kxbuild-workaround: uniapp2xcode-manifest-string-fields -->
   > **等 kxbuild 修复**：照 DCloud 文档写的布尔 `"idfa": false` 导出时解析不了，要写成字符串 `"false"`。修好后这一步会去掉。

2. `uni-mall/utils/util.js` 的 `domain` 改成服务端的地址 `http://<服务端 IP>:20013/`。
3. 在 HBuilderX 里打开 `uni-mall`，manifest 的 AppID 重新获取，换成你自己账号下的：HBuilderX 不给别人账号下的 AppID 编 App 资源（「您不是这个应用的项目成员」）。Bundle ID、AppKey 按 kxapp 的 uni-app 说明配好。
4. iOS 图标：manifest 里配了 `unpackage/res/icons/` 下的图标，但上游没把 `unpackage/` 收进仓库，文件都不在，不补编不过。这里编的时候是照 manifest 里的文件名放了一套别的工程的图标（所以手机桌面上是 uni-app 默认的图标）；HBuilderX manifest 的「App 图标配置」能从一张图生成一套，这个项目上没试过。
5. 手机连上电脑，菜单 Run → Run on iPhone (KXApp)：导出 Xcode 工程、编、签名、装进手机，再启动。
6. 之后只改了页面，用 Run → Push Pages to iPhone (KXApp)：只编页面、推到手机上再重启 App，不重新安装，登录和本地数据都还在。页面变了再点 Run on iPhone，它会先卸载再装，本地数据清掉。

## 装上以后

- 第一次打开先弹本地网络权限（服务端在局域网 IP 上），点允许之前发出去的请求都失败，首页是空的，重开一次 App。
- 「我的订单」、购物车这些要登录：弹「您还没有登录」时点确定，在授权页点「测试账号登录」。登录过一次以后导入 `seed-test-user.sql`，结算时才有收货地址。
- 浏览、加入购物车、下单都能走通，订单是「待付款」。付款要微信支付，到「去付款」为止。
