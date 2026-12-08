# 通用步骤。由 build.sh 引入，不单独运行。
# 用到的变量：REPO COMMIT SUBDIR FLUTTER SUBMODULES（app.conf），SRC_DIR APP_DIR APP_CONF_DIR（build.sh 算出来的）。

say() { printf '\n==> %s\n' "$*"; }
die() { printf '错误：%s\n' "$*" >&2; exit 1; }

# 用项目要的 Flutter 版本运行一条命令。
# 设了 FLUTTER_CMD_PREFIX 就把里面的 %s 换成版本号放在命令前面，
# 例如 FLUTTER_CMD_PREFIX="mise exec flutter@%s --"；没设就直接运行。
run() {
  if [ -n "${FLUTTER_CMD_PREFIX:-}" ]; then
    local prefix
    # shellcheck disable=SC2059
    printf -v prefix "$FLUTTER_CMD_PREFIX" "$FLUTTER"
    # shellcheck disable=SC2086
    $prefix "$@"
  else
    "$@"
  fi
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "找不到命令 $1。$2"
}

check_tools() {
  need_cmd git "请先安装 git。"
  need_cmd kxbuild "请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。"
  check_kxbuild_version
  need_cmd kxbuildfix "它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。"
}

# 1.0.2026120416 起 kxbuild doctor 自己把插件包接进工程、在 Flutter 3.50.x 上也能改好 Flutter 工具，
# 之前的版本要另外跑 kxbuildfix flutter spm-link、spm-enable（已废弃），所以要求这个版本以上。
KXBUILD_MIN=1.0.2026120416
check_kxbuild_version() {
  local have
  have=$(kxbuild version 2>&1 | grep -oE 'kxbuild Version=[^ ]+' | cut -d= -f2)
  [ -n "$have" ] || die "读不到 kxbuild 的版本（kxbuild version）。"
  [ "$(printf '%s\n%s\n' "$KXBUILD_MIN" "$have" | sort -V | head -1)" = "$KXBUILD_MIN" ] ||
    die "kxbuild 是 $have，要 $KXBUILD_MIN 或更新的版本，请先更新 kxbuild。"
}

check_flutter() {
  local have
  local out
  out=$(run flutter --version 2>&1) || true
  # 第一行前面可能有别的提示（等另一个 flutter 命令、欢迎语），所以找以 Flutter 开头的那一行
  have=$(awk '$1=="Flutter" && $2 ~ /^[0-9]/ {print $2; exit}' <<<"$out")
  [ -n "$have" ] || die "$(head -5 <<<"$out")
运行不了 flutter。请先安装 Flutter $FLUTTER；用 mise 的话设 FLUTTER_CMD_PREFIX=\"mise exec flutter@%s --\"。"
  [ "$have" = "$FLUTTER" ] || die "这个项目要 Flutter $FLUTTER，现在的是 $have。
换成 $FLUTTER 再运行；用 mise 的话设 FLUTTER_CMD_PREFIX=\"mise exec flutter@%s --\"，脚本会自己切。"
}

# 把上游克隆到 SRC_DIR 并停在 COMMIT。已经在这个提交上就什么都不做。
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
    git -C "$SRC_DIR" submodule update --init --depth 1 $SUBMODULES
  fi
}

# 打 project.patch。打过之后在 .git 里留一个记号，下次跳过。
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

# 把 flutter/<项目>/files/ 里的文件按同样的相对路径放进上游仓库（上游没带、但编译要用的文件）。
# app.conf 的 KEEP_FILES 里列出的文件只在上游目录里还没有时才放：那是给你换成自己内容的文件（比如登录参数），
# 放进去之后改了，再运行不会被盖掉。
copy_files() {
  [ -d "$APP_CONF_DIR/files" ] || return 0
  local f
  echo "放进去的文件："
  while IFS= read -r f; do
    if [ -e "$SRC_DIR/$f" ] && [[ " ${KEEP_FILES:-} " == *" $f "* ]]; then
      echo "  $f（已经有了，不覆盖）"
      continue
    fi
    mkdir -p "$(dirname "$SRC_DIR/$f")"
    cp -a "$APP_CONF_DIR/files/$f" "$SRC_DIR/$f"
    echo "  $f"
  done < <(cd "$APP_CONF_DIR/files" && find . -type f -o -type l | sed 's|^\./||' | sort)
}

# kxbuild doctor <工程>：装依赖、生成 Flutter 的文件。依赖没解出来时它的退出码也是 0，所以要看输出。
doctor() {
  say "kxbuild doctor"
  run kxbuild doctor "$APP_DIR" > "$APP_DIR/doctor.log" 2>&1 || { tail -20 "$APP_DIR/doctor.log"; die "kxbuild doctor 失败，看 $APP_DIR/doctor.log"; }
  if grep -q -E "version solving failed|pub get failed" "$APP_DIR/doctor.log"; then
    grep -E "version solving failed|Because |because |requires " "$APP_DIR/doctor.log" | cut -c1-300 | head -10
    die "依赖没装上，看 $APP_DIR/doctor.log"
  fi
  [ -f "$APP_DIR/ios/Flutter/Generated.xcconfig" ] || die "doctor 之后没有 ios/Flutter/Generated.xcconfig，看 $APP_DIR/doctor.log"
}

# doctor 之后、编译之前，每个项目都做的修复。每一步都可以重复运行。
fix_project() {
  say "kxbuildfix flutter sdk-path"
  run kxbuildfix flutter sdk-path "$APP_DIR" | tail -2

  # 没有带原生代码的插件时不会有 .flutter-plugins-dependencies，也就没有要改的
  if [ -f "$APP_DIR/.flutter-plugins-dependencies" ]; then
    say "kxbuildfix flutter sh-to-bash"
    run kxbuildfix flutter sh-to-bash "$APP_DIR" | tail -6
  fi
}

# 有 Podfile，并且有插件只支持 CocoaPods，或者工程里留着 CocoaPods 的检查步骤，就 pod install。
pod_install() {
  [ -f "$APP_DIR/ios/Podfile" ] || return 0
  if ! grep -q "No plugin needs CocoaPods" "$APP_DIR/doctor.log" ||
     grep -q "Check Pods Manifest.lock" "$APP_DIR/ios/Runner.xcodeproj/project.pbxproj"; then
    need_cmd pod "CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。"
    say "pod install"
    (cd "$APP_DIR/ios" && run pod install > ../pod.log 2>&1) || {
      grep -E "^\[!\]|error" "$APP_DIR/pod.log" | cut -c1-300 | head -10
      die "pod install 失败，看 $APP_DIR/pod.log"
    }
    grep -E "Pod installation complete" "$APP_DIR/pod.log" || true
  fi
}

# 去掉工程里声明的能力（通配符描述文件给不了）。放在 pod install 之后：
# 工程引用了 Pods 而 Pods 还没装时，kxbuild 会多输出一行警告，kxbuildfix 读不了。
remove_caps() {
  say "kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）"
  run kxbuildfix appcaps rm-cap "$APP_DIR" --all | tail -6
}

# kxbuild build，输出写到工程目录里的下一个 buildN.log。
build_app() {
  local n ws rc=0
  n=$(find "$APP_DIR" -maxdepth 1 -name 'build[0-9]*.log' | sed 's/.*build\([0-9]*\)\.log/\1/' | sort -n | tail -1)
  n=$(( ${n:-0} + 1 ))
  ws=ios/Runner.xcworkspace
  [ -d "$APP_DIR/$ws" ] || ws=ios/Runner.xcodeproj
  say "kxbuild build $ws -c Release $*（输出在 $APP_DIR/build$n.log）"
  SECONDS=0
  (cd "$APP_DIR" && run kxbuild build "$ws" -c Release "$@" > "build$n.log" 2>&1) || rc=$?
  if [ $rc -ne 0 ]; then
    grep -n -E "Error:|error:|fatal" "$APP_DIR/build$n.log" |
      grep -v -E "frontend_server|flutter --verbose assemble|gen_snapshot|impellerc" | cut -c1-300 | head -12
    die "编译失败（${SECONDS} 秒），完整输出在 $APP_DIR/build$n.log。日志最后一行常常只是 PhaseScriptExecution failed，真正的原因在前面，搜 Error: 或 error:"
  fi
  echo "编译成功，${SECONDS} 秒。"
  find "$APP_DIR/ios/build" -maxdepth 1 -name '*.ipa' 2>/dev/null | sed 's/^/ipa：/'
}

# 用另一个版本的 Flutter 运行一条命令（只用来生成代码，不参与编译，所以不用被 kxbuild 支持）。
# 设了 FLUTTER_CMD_PREFIX 就用它切；没设就要用 <变量名> 指出那个 SDK 的目录。
# 用法：run_flutter <版本> <指向 SDK 目录的变量名> <命令>...
run_flutter() {
  local ver="$1" var="$2"; shift 2
  if [ -n "${FLUTTER_CMD_PREFIX:-}" ]; then
    FLUTTER="$ver" run "$@"
  elif [ -n "${!var:-}" ]; then
    PATH="${!var}/bin:$PATH" "$@"
  else
    die "这一步要用 Flutter $ver。设 FLUTTER_CMD_PREFIX（如 \"mise exec flutter@%s --\"），或者设 $var=<Flutter $ver 的 SDK 目录>。"
  fi
}

# 给依赖缓存（~/.pub-cache、~/.cargo）里的源码打补丁。<文件> 里已经有 <记号> 就跳过。
# 用法：patch_dep <依赖的目录> <补丁文件> <目录里的文件> <记号>
patch_dep() {
  local dir="$1" patch="$2" file="$3" mark="$4"
  [ -f "$dir/$file" ] || die "找不到要改的依赖：$dir/$file（依赖的版本变了？）"
  if grep -q -F -- "$mark" "$dir/$file"; then
    echo "已经改过：$dir/$file"
  else
    patch -p1 -d "$dir" < "$patch" || die "补丁打不上：$patch → $dir"
  fi
}
