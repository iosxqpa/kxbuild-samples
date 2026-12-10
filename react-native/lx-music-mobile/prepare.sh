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

# glog 的 module map 改成把头文件当普通头文件（textual header），这样 RCT-Folly 才编得过。
# 这个文件也是 pod install 生成的。
glog_textual_header() {
  local mm="$APP_DIR/ios/Pods/Target Support Files/glog/glog.modulemap"
  [ -f "$mm" ] || die "找不到 $mm"
  if grep -q 'textual header' "$mm"; then
    echo "Pods/Target Support Files/glog/glog.modulemap：已经改过"
  else
    printf 'module glog {\n  textual header "glog-umbrella.h"\n  export *\n}\n' > "$mm"
    echo "Pods/Target Support Files/glog/glog.modulemap：头文件改成 textual header"
  fi
}
glog_textual_header_undo() { :; }   # Target Support Files 每次 pod install 都重新生成，刚生成的就是原样

# Yoga 用 -Werror 编，编译时多出来的一个没用上的参数会被当成错误。只给 Yoga 把这一类警告留作警告，
# 这样 Yoga 才编得过。改的是 pod install 生成的 xcconfig。
yoga_unused_argument_not_error() {
  local xc
  for xc in "$APP_DIR/ios/Pods/Target Support Files/Yoga/Yoga".{debug,release}.xcconfig; do
    [ -f "$xc" ] || die "找不到 $xc"
    if grep -q 'Wno-error=unused-command-line-argument' "$xc"; then
      echo "${xc#"$APP_DIR"/ios/}：已经改过"
    else
      echo 'OTHER_CFLAGS = $(inherited) -Wno-error=unused-command-line-argument' >> "$xc"
      echo "${xc#"$APP_DIR"/ios/}：加了 -Wno-error=unused-command-line-argument"
    fi
  done
}
yoga_unused_argument_not_error_undo() { :; }   # 同上，pod install 重新生成

after_pod() {
  kxbuild-workaround xcrun-cc-ignores-arch glog_no_syscall_h
  kxbuild-workaround cxx-module-map-file glog_textual_header
  kxbuild-workaround cxx-module-map-file yoga_unused_argument_not_error
}
