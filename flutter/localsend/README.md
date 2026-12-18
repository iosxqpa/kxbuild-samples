# localsend

局域网互传文件。

| | |
|---|---|
| 上游 | [localsend/localsend](https://github.com/localsend/localsend) 的 `app` |
| 提交 | `44f48f1` |
| Flutter | 3.47.2 |
| Bundle ID | `org.localsend.localsendApp` |

```bash
node build.mjs localsend --install
```

要先装：rustup。

带 Rust 代码，带一个分享扩展。

## 遇到过的报错

| 报错 | 原因 | 怎么改 |
|---|---|---|
| `cargokit/build_pod.sh: 40: Syntax error: "(" unexpected` | [Ubuntu 上的 sh 不是 bash](https://iosxqpa.github.io/blog/ios-build-without-mac-errors/#ubuntu-上的-sh-不是-bash) | 两处 `sh` 改成 `bash`：`rust_builder/ios/*.podspec` 和 `cargokit/build_pod.sh`。也可以不改项目，`sudo ln -sf bash /usr/bin/sh` |

## 脚本做的步骤（doctor 和编译之外）

- `kxbuildfix flutter sh-to-bash`：把 `packages/localsend_isolates/rust_builder` 里两处 `sh` 改成 `bash`。
- `pod install`。
- `kxbuildfix appcaps rm-cap --all`：去掉主 App 和分享扩展的能力。

## 去掉的能力

去掉了三项能力，实测：

| 去掉的能力 | 它管什么 | 结果 |
|---|---|---|
| 组播 | 自动发现附近设备 | 能发现电脑上的 LocalSend，能发文字。源码里另有一条不靠组播的路：1 秒内没发现设备就按 IP 逐个探测 |
| 推送 | 声明了，代码里没找到在用 | 没影响 |
| App Group | 分享扩展把文件交给主 App | 从相册「分享到 LocalSend」不能用了；在 App 里直接选文件发送正常 |
