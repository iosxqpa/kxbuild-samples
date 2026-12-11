# lx-music-mobile 特有的步骤，由 build.sh 引入。
# Flipper 由 app.conf 里的 POD_ENV=NO_FLIPPER=1 去掉（Podfile 自带的开关）。

# pod install 时生成的 glog 配置里写了有 <syscall.h>，iPhone 的 SDK 里没有这个头文件，
# 去掉这一项才编得过。重新 pod install 会再生成，所以每次都检查。
glog_no_syscall_h() {
  local h="$APP_DIR/ios/Pods/glog/src/config.h"
  [ -f "$h" ] || die "找不到 $h"
  if grep -q '^#define HAVE_SYSCALL_H 1' "$h"; then
    sed -i 's|^#define HAVE_SYSCALL_H 1$|/* #undef HAVE_SYSCALL_H */|' "$h"
    echo "ios/Pods/glog/src/config.h：去掉了 HAVE_SYSCALL_H"
  else
    echo "ios/Pods/glog/src/config.h：已经改过"
  fi
}
# 这个文件是下载 glog 时生成的，pod install 不一定重新生成，所以要改回去
glog_no_syscall_h_undo() {
  local h="$APP_DIR/ios/Pods/glog/src/config.h"
  if [ -f "$h" ] && grep -q '^/\* #undef HAVE_SYSCALL_H \*/$' "$h"; then
    sed -i 's|^/\* #undef HAVE_SYSCALL_H \*/$|#define HAVE_SYSCALL_H 1|' "$h"
    echo "ios/Pods/glog/src/config.h：HAVE_SYSCALL_H 改回去了"
  fi
}

after_pod() {
  kxbuild-workaround xcrun-cc-ignores-arch glog_no_syscall_h
}
