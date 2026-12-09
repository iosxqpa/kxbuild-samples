# 通用步骤。由 build.sh 引入，不单独运行。
# 用到的变量：REPO COMMIT SUBDIR SUBMODULES NODE PKG_MANAGER INSTALL_DIR INSTALL_ENV POD_ENV（app.conf），
# SRC_DIR APP_DIR APP_CONF_DIR（build.sh 算出来的）。

say() { printf '\n==> %s\n' "$*"; }
die() { printf '错误：%s\n' "$*" >&2; exit 1; }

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

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "找不到命令 $1。$2"
}

# 工程目录里的下一个 <名字>N.log，N 从 1 起，每次加一，不覆盖上一次的。
next_log() {
  local n
  n=$(find "$APP_DIR" -maxdepth 1 -name "$1[0-9]*.log" | sed "s/.*$1\([0-9]*\)\.log/\1/" | sort -n | tail -1)
  echo "$APP_DIR/$1$(( ${n:-0} + 1 )).log"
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
check_kxbuild_version() {
  local have
  have=$(kxbuild version 2>&1 | grep -oE 'kxbuild Version=[^ ]+' | cut -d= -f2)
  [ -n "$have" ] || die "读不到 kxbuild 的版本（kxbuild version）。"
  [ "$(printf '%s\n%s\n' "$KXBUILD_MIN" "$have" | sort -V | head -1)" = "$KXBUILD_MIN" ] ||
    die "kxbuild 是 $have，要 $KXBUILD_MIN 或更新的版本，请先更新 kxbuild。"
}

check_node() {
  local have
  have=$(run node --version 2>/dev/null) || true
  [ -n "$have" ] || die "运行不了 node。请先安装 Node $NODE；用 mise 的话设 NODE_CMD_PREFIX=\"mise exec node@%s --\"。"
  [ "$have" = "v$NODE" ] || die "这个项目要 Node $NODE，现在的是 ${have#v}。
换成 $NODE 再运行；用 mise 的话设 NODE_CMD_PREFIX=\"mise exec node@%s --\"，脚本会自己切。"
}

# 把上游克隆到 SRC_DIR 并停在 COMMIT。已经在这个提交上就什么都不做。子模块连同它们的子模块一起取。
fetch_source() {
  if [ -d "$SRC_DIR/.git" ]; then
    local head
    head=$(git -C "$SRC_DIR" rev-parse HEAD 2>/dev/null || true)
    if [ "$head" = "$COMMIT" ]; then
      echo "已经有了：$SRC_DIR（${COMMIT:0:7}）"
    elif [ -z "$head" ] || [ "$head" = HEAD ]; then
      # 上次没取完
      git -C "$SRC_DIR" fetch --depth 1 origin "$COMMIT"
      git -C "$SRC_DIR" checkout -q FETCH_HEAD
    else
      die "$SRC_DIR 停在 ${head:0:7}，不是这个项目要的 ${COMMIT:0:7}。删掉这个目录再运行。"
    fi
  else
    mkdir -p "$SRC_DIR"
    git -C "$SRC_DIR" init -q
    git -C "$SRC_DIR" remote add origin "$REPO"
    git -C "$SRC_DIR" fetch --depth 1 origin "$COMMIT"
    git -C "$SRC_DIR" checkout -q FETCH_HEAD
  fi
  if [ -n "${SUBMODULES:-}" ]; then
    # shellcheck disable=SC2086
    git -C "$SRC_DIR" submodule update --init --recursive --depth 1 $SUBMODULES
  fi
}

# 打 project.patch（改的是上游仓库里的文件）。打过之后在 .git 里留一个记号，下次跳过。
apply_patch() {
  local patch="$APP_CONF_DIR/project.patch" mark sum
  [ -f "$patch" ] || return 0
  mark="$SRC_DIR/.git/patched-$(basename "$APP_CONF_DIR")"
  sum=$(sha256sum < "$patch")
  if [ -f "$mark" ] && [ "$(cat "$mark")" = "$sum" ]; then
    echo "补丁已经打过：$patch"
    return 0
  fi
  [ ! -f "$mark" ] || die "补丁变了，而 $SRC_DIR 里打的是旧的。删掉这个目录再运行。"
  git -C "$SRC_DIR" apply --check "$patch" || die "补丁打不上：$patch"
  git -C "$SRC_DIR" apply "$patch"
  echo "$sum" > "$mark"
  echo "补丁打上了：$patch"
}

# 装 JS 依赖，按锁文件装，不升级。锁文件没变、node_modules 还在就跳过。
install_deps() {
  local dir="$SRC_DIR/${INSTALL_DIR:-$SUBDIR}" lock mark sum log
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
  (cd "$dir" && run env COREPACK_ENABLE_DOWNLOAD_PROMPT=0 $INSTALL_ENV "${cmd[@]}" > "$log" 2>&1) || {
    tail -20 "$log"; die "装 JS 依赖失败，看 $log"; }
  echo "$sum" > "$mark"
  echo "装好了，${SECONDS} 秒。"
}

# 给 node_modules 里的依赖打补丁：<项目>/patches/<包名>.patch，包名里的 / 写成 +（和 patch-package 一样），
# 路径相对于那个包的目录。从工程目录往上找 node_modules/<包名>（monorepo 的依赖可能装在仓库根目录）。
# 重新装依赖会冲掉这些改动，所以每次运行都检查一遍，已经打过的跳过。
patch_node_modules() {
  local p pkg d
  [ -d "$APP_CONF_DIR/patches" ] || return 0
  say "给 node_modules 里的依赖打补丁"
  for p in "$APP_CONF_DIR"/patches/*.patch; do
    pkg=$(basename "$p" .patch); pkg=${pkg//+//}
    d="$APP_DIR"
    while [ "$d" != / ] && [ ! -f "$d/node_modules/$pkg/package.json" ]; do d=$(dirname "$d"); done
    [ -f "$d/node_modules/$pkg/package.json" ] || die "找不到依赖 $pkg（装依赖没成功？）"
    d="$d/node_modules/$pkg"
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
  run kxbuild doctor -v "$APP_DIR" > "$log" 2>&1 || { tail -20 "$log"; die "kxbuild doctor 失败，看 $log"; }
  [ -f "$APP_DIR/ios/Podfile" ] || die "doctor 之后没有 ios/Podfile，看 $log"
  grep -E "Detected (React Native|Expo)|prebuild" "$log" | cut -c1-200 | head -5 || true
}

# pod install。POD_ENV 里的环境变量（比如 NO_FLIPPER=1）加在前面。
pod_install() {
  local log; log=$(next_log pod)
  say "pod install${POD_ENV:+（$POD_ENV）}（输出在 $log）"
  SECONDS=0
  # shellcheck disable=SC2086
  (cd "$APP_DIR/ios" && run env $POD_ENV pod install > "$log" 2>&1) || {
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

# kxbuild build，输出写到工程目录里的下一个 buildN.log。
# 关掉文档注释的检查（-Wdocumentation，只是警告）：MusicFree 的 expo-modules-core 要这样才编得过，
# 对别的项目没有影响，所以每个项目都加。
# kxbuild-workaround: wdocumentation-clang-crash
BUILD_SETTINGS=(-D CLANG_WARN_DOCUMENTATION_COMMENTS=NO)
build_app() {
  local log ws rc=0
  log=$(next_log build)
  ws=$(workspace)
  say "kxbuild build $ws -c Release ${BUILD_SETTINGS[*]}${*:+ $*}（输出在 $log）"
  SECONDS=0
  # CI=1：打包 JS 时 Metro 不监视文件（编 Release 用不到）。开着 VS Code 之类的编辑器时 inotify 的额度可能被占满，
  # Metro 一监视就报 ENOSPC: System limit for number of file watchers reached。
  (cd "$APP_DIR" && run env CI=1 kxbuild build "$ws" -c Release "${BUILD_SETTINGS[@]}" "$@" > "$log" 2>&1) || rc=$?
  if [ $rc -ne 0 ]; then
    grep -n -E "error:|Error:|fatal" "$log" | cut -c1-300 | head -12 || true
    die "编译失败（${SECONDS} 秒），完整输出在 $log。日志最后一行常常只是 PhaseScriptExecution failed，真正的原因在前面，搜 error: 或 Error:"
  fi
  echo "编译成功，${SECONDS} 秒。"
  find "$APP_DIR/ios/build" -maxdepth 1 -name '*.ipa' 2>/dev/null | sed 's/^/ipa：/'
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
