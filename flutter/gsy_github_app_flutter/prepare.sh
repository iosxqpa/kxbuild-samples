# gsy_github_app_flutter 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 登录参数编进 App 里。设了 GSY_CLIENT_ID、GSY_CLIENT_SECRET 就用它们重写 ignoreConfig.dart；
  # 没设就用已有的那个文件（第一次是 files/ 里的占位版本，自己改过的不会被盖掉）。
  local f="$SRC_DIR/lib/common/config/ignoreConfig.dart"
  if [ -n "${GSY_CLIENT_ID:-}" ] && [ -n "${GSY_CLIENT_SECRET:-}" ]; then
    cat > "$f" <<DART
class NetConfig {
  static const CLIENT_ID = "$GSY_CLIENT_ID";
  static const CLIENT_SECRET = "$GSY_CLIENT_SECRET";
}
DART
    echo "用 GSY_CLIENT_ID、GSY_CLIENT_SECRET 写了 $f"
  elif grep -q '"xxxx"' "$f"; then
    echo "登录参数是占位的：能打开、能编过，登录不了。要登录见 apps/gsy_github_app_flutter/README.md"
  else
    echo "用已有的登录参数：$f"
  fi
}
