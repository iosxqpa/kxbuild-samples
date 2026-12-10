# React Native 的步骤。由 build.sh 引入，不单独运行。
# 用到的变量：REPO COMMIT SUBDIR SUBMODULES NODE PKG_MANAGER INSTALL_DIR INSTALL_ENV POD_ENV（app.conf），
# SRC_DIR APP_DIR APP_CONF_DIR APP_LOG_DIR（build.sh 算出来的）。

# shellcheck source=../../lib/common.sh
source "$(dirname "${BASH_SOURCE[0]}")/../../lib/common.sh"

SUBMODULE_ARGS=(--recursive)   # 子模块连同它们的子模块一起取

# 用项目要的 Node 版本运行一条命令。
# 设了 NODE_CMD_PREFIX 就把里面的 %s 换成版本号放在命令前面，
# 例如 NODE_CMD_PREFIX="mise exec node@%s --"；没设就直接运行。
run() {
  if [ -n "${NODE_CMD_PREFIX:-}" ]; then
    local prefix
    # shellcheck disable=SC2059
    printf -v prefix "$NODE_CMD_PREFIX" "$NODE"
    # shellcheck disable=SC2086
    $prefix "$@"
  else
    "$@"
  fi
}

check_tools() {
  need_cmd git "请先安装 git。"
  need_cmd patch "请先安装 patch。"
  need_cmd kxbuild "请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。"
  check_kxbuild_version
  need_cmd pod "CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。"
  need_cmd kxbuildfix "它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。"
}

# 编这几个项目用的是这个版本，更早的没有试过。
KXBUILD_MIN=1.0.2026120609

check_node() {
  local have
  have=$(run node --version 2>/dev/null) || true
  [ -n "$have" ] || die "运行不了 node。请先安装 Node $NODE；用 mise 的话设 NODE_CMD_PREFIX=\"mise exec node@%s --\"。"
  [ "$have" = "v$NODE" ] || die "这个项目要 Node $NODE，现在的是 ${have#v}。
换成 $NODE 再运行；用 mise 的话设 NODE_CMD_PREFIX=\"mise exec node@%s --\"，脚本会自己切。"
}

# 装 JS 依赖，按锁文件装，不升级。锁文件没变、node_modules 还在就跳过。
install_deps() {
  local sub="${INSTALL_DIR:-$SUBDIR}" dir lock mark sum log
  dir="$SRC_DIR${sub:+/$sub}"
  local -a cmd
  case "$PKG_MANAGER" in
    npm)  lock=package-lock.json; cmd=(npm ci) ;;
    yarn) lock=yarn.lock;         cmd=(corepack yarn install --frozen-lockfile) ;;
    pnpm) lock=pnpm-lock.yaml;    cmd=(corepack pnpm install --frozen-lockfile) ;;
    *) die "app.conf 里的 PKG_MANAGER 只能是 npm、yarn、pnpm：$PKG_MANAGER" ;;
  esac
  if [ ! -f "$dir/$lock" ]; then
    # 上游没有提交锁文件：依赖按 package.json 的范围解，每次可能解到不同的版本
    echo "上游没有提交 $lock，依赖按 package.json 解到当时最新的版本。"
    case "$PKG_MANAGER" in
      npm)  cmd=(npm install) ;;
      *)    cmd=("${cmd[@]:0:3}") ;;
    esac
    lock=package.json
  fi
  mark="$SRC_DIR/.git/installed-$(basename "$APP_CONF_DIR")"
  sum=$(cat "$dir/$lock" "$dir/package.json" | sha256sum)
  if [ -d "$dir/node_modules" ] && [ -f "$mark" ] && [ "$(cat "$mark")" = "$sum" ]; then
    echo "JS 依赖已经装过：$dir/node_modules"
    return 0
  fi
  log=$(next_log install)
  say "${cmd[*]}${INSTALL_ENV:+（$INSTALL_ENV）}（输出在 $log）"
  SECONDS=0
  # shellcheck disable=SC2086
  (cd "$dir" && run env COREPACK_ENABLE_DOWNLOAD_PROMPT=0 $INSTALL_ENV "${cmd[@]}" >> "$log" 2>&1) || {
    tail -20 "$log"; die "装 JS 依赖失败，看 $log"; }
  echo "$sum" > "$mark"
  echo "装好了，${SECONDS} 秒。"
}

# 给 node_modules 里的依赖打补丁：<项目>/patches/<包名>.patch，包名里的 / 写成 +（和 patch-package 一样），
# 路径相对于那个包的目录。从工程目录往上找 node_modules/<包名>（monorepo 的依赖可能装在仓库根目录）。
# 重新装依赖会冲掉这些改动，所以每次运行都检查一遍，已经打过的跳过。
# 第一行只写着「kxbuild-workaround: <问题>」的补丁整个是绕开那个问题的，--skip <问题> 时不打（打过的撤掉）；
# 后面还有说明的（只有其中一处是）照样打。
patch_node_modules() {
  local p pkg d id
  [ -d "$APP_CONF_DIR/patches" ] || return 0
  say "给 node_modules 里的依赖打补丁"
  for p in "$APP_CONF_DIR"/patches/*.patch; do
    pkg=$(basename "$p" .patch); pkg=${pkg//+//}
    id=$(sed -n '1s/^kxbuild-workaround: \([a-z0-9-]*\)$/\1/p' "$p")
    d="$APP_DIR"
    while [ "$d" != / ] && [ ! -f "$d/node_modules/$pkg/package.json" ]; do d=$(dirname "$d"); done
    [ -f "$d/node_modules/$pkg/package.json" ] || die "找不到依赖 $pkg（装依赖没成功？）"
    d="$d/node_modules/$pkg"
    if [ -n "$id" ] && skipped "$id"; then
      if patch -p1 -R -s -f --dry-run -d "$d" < "$p" > /dev/null 2>&1; then
        patch -p1 -R -s -f -d "$d" < "$p"
        echo "  $pkg：撤掉了绕开 $id 的补丁（--skip $id）"
      else
        echo "  $pkg：跳过绕开 $id 的补丁（--skip $id）"
      fi
      continue
    fi
    if patch -p1 -R -s -f --dry-run -d "$d" < "$p" > /dev/null 2>&1; then
      echo "  $pkg：已经打过"
    else
      patch -p1 -s -f -d "$d" < "$p" || die "补丁打不上：$p → $d（依赖的版本变了？）"
      echo "  $pkg：打上了"
    fi
  done
}

# kxbuild doctor <工程>：识别 React Native / Expo 工程，改好工程里的几处；
# 没有 ios/ 的 Expo 工程由它跑 expo prebuild 生成。
doctor() {
  local log; log=$(next_log doctor)
  say "kxbuild doctor（输出在 $log）"
  run kxbuild doctor -v "$APP_DIR" >> "$log" 2>&1 || { tail -20 "$log"; die "kxbuild doctor 失败，看 $log"; }
  [ -f "$APP_DIR/ios/Podfile" ] || die "doctor 之后没有 ios/Podfile，看 $log"
  grep -E "Detected (React Native|Expo)|prebuild" "$log" | cut -c1-200 | head -5 || true
}

# pod install。POD_ENV 里的环境变量（比如 NO_FLIPPER=1）加在前面。
pod_install() {
  local log; log=$(next_log pod)
  say "pod install${POD_ENV:+（$POD_ENV）}（输出在 $log）"
  SECONDS=0
  # shellcheck disable=SC2086
  (cd "$APP_DIR/ios" && run env $POD_ENV pod install >> "$log" 2>&1) || {
    grep -E "^\[!\]|error" "$log" | cut -c1-300 | head -10 || true
    die "pod install 失败，看 $log"
  }
  grep -E "Pod installation complete" "$log" || true
  echo "${SECONDS} 秒。"
}

# pod install 之后才有的 .xcworkspace
workspace() {
  local ws
  ws=$(find "$APP_DIR/ios" -maxdepth 1 -name '*.xcworkspace' | head -1)
  [ -n "$ws" ] || die "ios/ 里没有 .xcworkspace（pod install 没成功？）"
  echo "ios/$(basename "$ws")"
}

# 去掉工程里声明的能力（通配符描述文件给不了）。
remove_caps() {
  say "kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）"
  run kxbuildfix appcaps rm-cap "$APP_DIR/$(workspace)" --all | tail -6
}

# 关掉文档注释的检查（-Wdocumentation，只是警告）：MusicFree 的 expo-modules-core 要这样才编得过，
# 对别的项目没有影响，所以每个项目都加。
BUILD_SETTINGS=()
no_documentation_warnings() { BUILD_SETTINGS+=(-D CLANG_WARN_DOCUMENTATION_COMMENTS=NO); }
no_documentation_warnings_undo() { :; }   # 只加在这一次的编译参数里，没有留下什么

# kxbuild build，输出写到下一个 buildN.log。
build_app() {
  local log ws rc=0
  log=$(next_log build)
  ws=$(workspace)
  say "kxbuild build（输出在 $log）"
  kxbuild-workaround wdocumentation-clang-crash no_documentation_warnings
  echo "kxbuild build $ws -c Release${BUILD_SETTINGS[*]:+ ${BUILD_SETTINGS[*]}}${*:+ $*}"
  SECONDS=0
  # CI=1：打包 JS 时 Metro 不监视文件（编 Release 用不到）。开着 VS Code 之类的编辑器时 inotify 的额度可能被占满，
  # Metro 一监视就报 ENOSPC: System limit for number of file watchers reached。
  (cd "$APP_DIR" && run env CI=1 kxbuild build "$ws" -c Release "${BUILD_SETTINGS[@]}" "$@" >> "$log" 2>&1) || rc=$?
  if [ $rc -ne 0 ]; then
    grep -n -E "error:|Error:|fatal" "$log" | cut -c1-300 | head -12 || true
    skip_result fail
    die "编译失败（${SECONDS} 秒），完整输出在 $log。日志最后一行常常只是 PhaseScriptExecution failed，真正的原因在前面，搜 error: 或 Error:"
  fi
  echo "编译成功，${SECONDS} 秒。"
  find "$APP_DIR/ios/build" -maxdepth 1 -name '*.ipa' 2>/dev/null | sed 's/^/ipa：/'
  skip_result ok
}

# 往 ios/.xcode.env.local（doctor 写的本机设置，不进 git）里设一个变量，已经有同名的就换掉。
# 用法：set_xcode_env <变量名> <值>
set_xcode_env() {
  local f="$APP_DIR/ios/.xcode.env.local"
  touch "$f"
  sed -i "/^export $1=/d" "$f"
  printf 'export %s="%s"\n' "$1" "$2" >> "$f"
  echo "ios/.xcode.env.local：export $1=\"$2\""
}

# 从 ios/.xcode.env.local 里去掉一个变量。用法：unset_xcode_env <变量名>
unset_xcode_env() {
  local f="$APP_DIR/ios/.xcode.env.local"
  if [ -f "$f" ] && grep -q "^export $1=" "$f"; then
    sed -i "/^export $1=/d" "$f"
    echo "ios/.xcode.env.local：去掉了 $1"
  fi
}
