# 各技术栈共用的步骤。由 <技术栈>/lib/common.sh 引入，不单独运行。
# 用到的变量：REPO COMMIT SUBMODULES（app.conf）；STACK APP APP_CONF_DIR REPO_ROOT（build.sh 设的）；
# 技术栈自己的 SUBMODULE_ARGS（取子模块时多加的参数）。

say() { printf '\n==> %s\n' "$*"; }
die() { printf '错误：%s\n' "$*" >&2; exit 1; }

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "找不到命令 $1。$2"
}

kxbuild_version() { kxbuild version 2>&1 | grep -oE 'kxbuild Version=[^ ]+' | cut -d= -f2; }

# kxbuild 的版本不低于技术栈要求的 KXBUILD_MIN
check_kxbuild_version() {
  local have
  have=$(kxbuild_version)
  [ -n "$have" ] || die "读不到 kxbuild 的版本（kxbuild version）。"
  [ "$(printf '%s\n%s\n' "$KXBUILD_MIN" "$have" | sort -V | head -1)" = "$KXBUILD_MIN" ] ||
    die "kxbuild 是 $have，要 $KXBUILD_MIN 或更新的版本，请先更新 kxbuild。"
}

# 各技术栈 build.sh 共用的参数。设好 APP STOP_AFTER BUILD_ARGS SOURCE_MODE SOURCE_DIR SKIP SKIP_ALL LIST_SKIPS。
# 要先定义 usage、list_apps 两个函数。
parse_args() {
  APP="" STOP_AFTER="" BUILD_ARGS=() SOURCE_MODE="" SOURCE_DIR="" SKIP=() SKIP_ALL="" LIST_SKIPS="" EXTRA=() EXTRA_ALL=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --list) list_apps; exit 0 ;;
      --skips) LIST_SKIPS=1 ;;
      -h|--help) usage; exit 0 ;;
      --install) BUILD_ARGS+=(--install) ;;
      --patch-only) STOP_AFTER=patch ;;
      --prepare-only) STOP_AFTER=prepare ;;
      --fresh|--new)
        [ -z "$SOURCE_MODE" ] || die "--fresh、--new、--dir 只能用一个"
        SOURCE_MODE=${1#--} ;;
      --skip)
        # 只写 --skip（后面没有、是别的参数或者项目名）：跳过所有能跳过的
        if [ $# -lt 2 ] || [[ $2 == -* ]] || [ -f "$ROOT/$2/app.conf" ]; then SKIP_ALL=1
        else set -- "$1=$2" "${@:3}"; continue; fi ;;
      --dir)
        [ $# -ge 2 ] || die "$1 后面要跟一个值"
        set -- "$1=$2" "${@:3}"; continue ;;
      --dir=*)
        [ -z "$SOURCE_MODE" ] || die "--fresh、--new、--dir 只能用一个"
        SOURCE_MODE=dir SOURCE_DIR=${1#--dir=} ;;
      --skip=*) SKIP+=("${1#--skip=}") ;;
      --extras) EXTRA_ALL=1 ;;
      --extra)
        [ $# -ge 2 ] || die "$1 后面要跟额外补丁的名字"
        set -- "$1=$2" "${@:3}"; continue ;;
      --extra=*) EXTRA+=("${1#--extra=}") ;;
      -*) die "不认识的参数：$1" ;;
      *) [ -z "$APP" ] || die "一次只编一个项目"; APP="$1" ;;
    esac
    shift
  done
  [ -n "$APP" ] || { usage; exit 1; }
}

# 仓库根目录下有 local.env（不进 git）就先读它：放本机的设置，比如 WORK_DIR、LOG_DIR、CACHE_DIR、NODE_CMD_PREFIX。
load_local_env() {
  if [ -f "$REPO_ROOT/local.env" ]; then
    # shellcheck disable=SC1091
    source "$REPO_ROOT/local.env"
  fi
}

# 定下各个目录：
#   WORK_DIR      上游克隆到哪里，默认是仓库根目录下的 work/
#   LOG_DIR       日志放哪里，默认是 WORK_DIR/logs/；每个项目一个子目录 <技术栈>/<项目>/，不在克隆里面，删掉克隆也还在
#   CACHE_DIR     下载、做出来的东西（几个项目、几份克隆共用）放哪里，默认是 WORK_DIR/cache/
#   SRC_DIR       上游仓库的克隆：WORK_DIR/<仓库名>（app.conf 写了 CLONE_NAME 就用它，两个项目的仓库同名时用），--new 一次多一个 <仓库名>2、<仓库名>3……，
#                 不加参数时用编号最大的那个，--dir 指定别的
#   APP_DIR       里面的工程（SRC_DIR/SUBDIR）
#   APP_LOG_DIR   这个项目的日志目录
setup_dirs() {
  WORK_DIR="${WORK_DIR:-$REPO_ROOT/work}"
  LOG_DIR="${LOG_DIR:-$WORK_DIR/logs}"
  CACHE_DIR="${CACHE_DIR:-$WORK_DIR/cache}"
  APP_LOG_DIR="$LOG_DIR/$STACK/$APP"

  local base n max=0 d
  base=${CLONE_NAME:-$(basename "$REPO" .git)}
  [ -d "$WORK_DIR/$base" ] && max=1
  for d in "$WORK_DIR/$base"[0-9]*; do
    [ -d "$d" ] || continue
    n=${d##*/"$base"}
    [[ $n =~ ^[1-9][0-9]*$ ]] && (( n > max )) && max=$n
  done
  clone_name() { if [ "$1" -le 1 ]; then echo "$base"; else echo "$base$1"; fi; }

  PREV_SRC_DIR=""
  case "$SOURCE_MODE" in
    dir)
      case "$SOURCE_DIR" in /*) SRC_DIR="$SOURCE_DIR" ;; *) SRC_DIR="$WORK_DIR/$SOURCE_DIR" ;; esac
      [ -d "$SRC_DIR" ] || die "没有这个目录：$SRC_DIR" ;;
    new)
      SRC_DIR="$WORK_DIR/$(clone_name $(( max + 1 )))"
      [ "$max" -gt 0 ] && PREV_SRC_DIR="$WORK_DIR/$(clone_name "$max")" ;;
    *)
      SRC_DIR="$WORK_DIR/$(clone_name $(( max > 0 ? max : 1 )))" ;;
  esac
  APP_DIR="$SRC_DIR${SUBDIR:+/$SUBDIR}"
  export WORK_DIR LOG_DIR CACHE_DIR APP_LOG_DIR SRC_DIR APP_DIR
}

# --fresh：换成一份干净的克隆。先从现在这份克隆取要的提交（本地，不用联网）克隆到旁边的 <目录>.fresh，
# 再删掉旧的、把新的挪回原来的位置；中途失败旧的不动。现在这份里没有这个提交才从上游下载。
# 克隆里还有日志（以前的版本把日志写在克隆里）就不删。
refresh_clone() {
  [ "$SOURCE_MODE" = fresh ] && [ -d "$SRC_DIR" ] || return 0
  local logs tmp="$SRC_DIR.fresh"
  logs=$(cd "$SRC_DIR" && find . \( -name node_modules -o -name Pods -o -name .git \) -prune -o -name '*.log' -type f -print |
    while read -r f; do git ls-files --error-unmatch "$f" >/dev/null 2>&1 || echo "$f"; done | head -3)
  [ -z "$logs" ] || die "$SRC_DIR 里还有日志（$(echo "$logs" | tr '\n' ' ')…），先挪走再 --fresh。"
  say "重新克隆：先克隆到 $tmp，再换掉 $SRC_DIR"
  rm -rf "$tmp"
  ( PREV_SRC_DIR="$SRC_DIR" SRC_DIR="$tmp"; fetch_source ) || { rm -rf "$tmp"; die "重新克隆失败，$SRC_DIR 没动"; }
  rm -rf "$SRC_DIR"
  mv "$tmp" "$SRC_DIR"
  echo "换好了：$SRC_DIR"
}

# 日志：APP_LOG_DIR 里的下一个 <名字>N.log。N 接着这个目录（连同子目录）里同名日志最大的号往下数，不覆盖以前的。
# 第一行写明是哪个克隆、哪个提交，后面的输出要用 >> 接在后面。
next_log() {
  local n f
  mkdir -p "$APP_LOG_DIR"
  n=$(find "$APP_LOG_DIR" -name "$1[0-9]*.log" | sed -n "s|.*/$1\([0-9]*\)\.log$|\1|p" | sort -n | tail -1)
  f="$APP_LOG_DIR/$1$(( ${n:-0} + 1 )).log"
  printf '# %s/%s  %s  %s  %s\n' "$STACK" "$APP" "$APP_DIR" "${COMMIT:0:7}" "$(date '+%F %T')" > "$f"
  echo "$f"
}

# 把上游克隆到 SRC_DIR 并停在 COMMIT。已经在这个提交上就什么都不做。
# PREV_SRC_DIR（--new 时的前一份、--fresh 时被换掉的那份）里有这个提交，就从它取（本地，不用联网），remote 还是上游。
# 子模块照样从网上取。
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
      die "$SRC_DIR 停在 ${head:0:7}，不是这个项目要的 ${COMMIT:0:7}。用 --new 克隆到新目录，或者 --fresh 删掉重新克隆。"
    fi
  else
    mkdir -p "$SRC_DIR"
    git -C "$SRC_DIR" init -q
    git -C "$SRC_DIR" remote add origin "$REPO"
    if [ -n "$PREV_SRC_DIR" ] && git -C "$PREV_SRC_DIR" cat-file -e "$COMMIT^{commit}" 2>/dev/null &&
       git -C "$SRC_DIR" fetch -q --depth 1 "$PREV_SRC_DIR" "$COMMIT" 2>/dev/null; then
      echo "从 $PREV_SRC_DIR 取了 ${COMMIT:0:7}"
    else
      git -C "$SRC_DIR" fetch --depth 1 origin "$COMMIT"
    fi
    git -C "$SRC_DIR" checkout -q FETCH_HEAD
    echo "克隆到 $SRC_DIR"
  fi
  if [ -n "${SUBMODULES:-}" ]; then
    # shellcheck disable=SC2086
    git -C "$SRC_DIR" submodule update --init "${SUBMODULE_ARGS[@]}" --depth 1 $SUBMODULES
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
  # 没有记号，但克隆里的改动就是这个补丁（手动打的，或者以前的脚本打的）：补上记号
  if git -C "$SRC_DIR" apply -R --check "$patch" 2>/dev/null; then
    echo "$sum" > "$mark"
    echo "补丁已经打过：$patch"
    return 0
  fi
  [ ! -f "$mark" ] || die "补丁变了，而 $SRC_DIR 里打的是旧的。用 --new 克隆到新目录，或者 --fresh 删掉重新克隆。"
  git -C "$SRC_DIR" apply --check "$patch" || die "补丁打不上：$patch"
  git -C "$SRC_DIR" apply "$patch"
  echo "$sum" > "$mark"
  echo "补丁打上了：$patch"
}

# 额外补丁：<项目>/extras/<名字>.patch，给上游加的小功能（比如视频里演示改代码时做的），第一行是「# 一句说明」。
# 默认不打；--extra <名字> 打这一个（可以写几次），--extras 全打。打上时把补丁存一份在 .git/extra-<项目>-<名字> 当记号；
# 下次这份克隆没要它、或者补丁变了，就用这份退回去：不加选项编出来的就是原版
wanted_extra() {
  [ -n "$EXTRA_ALL" ] && return 0
  local n; for n in "${EXTRA[@]}"; do [ "$n" = "$1" ] && return 0; done
  return 1
}
apply_extras() {
  local dir="$APP_CONF_DIR/extras" app f name mark n
  app=$(basename "$APP_CONF_DIR")
  for n in "${EXTRA[@]}"; do
    [ -f "$dir/$n.patch" ] || die "没有这个额外补丁：$n（有：$(ls "$dir" 2>/dev/null | sed 's/\.patch$//' | tr '\n' ' ')）"
  done
  # 先退：以前打过、这次没要，或者补丁变了的
  for mark in "$SRC_DIR/.git/extra-$app-"*; do
    [ -f "$mark" ] || continue
    name=${mark##*/extra-"$app"-}
    if wanted_extra "$name" && cmp -s "$mark" "$dir/$name.patch"; then continue; fi
    git -C "$SRC_DIR" apply -R "$mark" || die "退不掉以前打的额外补丁 $name（克隆里这几个文件后来又改过？）。用 --new 或 --fresh 换一份克隆。"
    rm "$mark"
    echo "额外补丁退掉了：$name"
  done
  [ -d "$dir" ] || return 0
  for f in "$dir"/*.patch; do
    [ -f "$f" ] || continue
    name=$(basename "$f" .patch)
    wanted_extra "$name" || continue
    mark="$SRC_DIR/.git/extra-$app-$name"
    if [ -f "$mark" ]; then echo "额外补丁已经打过：$name"; continue; fi
    if git -C "$SRC_DIR" apply -R --check "$f" 2>/dev/null; then
      cp "$f" "$mark"; echo "额外补丁已经打过：$name"; continue   # 克隆里已经是打过的样子（手动打的），补上记号
    fi
    git -C "$SRC_DIR" apply --check "$f" || die "额外补丁打不上：$f"
    git -C "$SRC_DIR" apply "$f"
    cp "$f" "$mark"
    echo "额外补丁打上了：$name（$(sed -n '1s/^# *//p' "$f")）"
  done
}

# 绕开 kxbuild 问题的一步：kxbuild-workaround <问题> <命令>...
# 默认都做；--skip <问题> 跳过，用来看 kxbuild 修没修好这个问题。<问题> 是博客、记录里这个问题的名字。
# 跳过时有 <命令>_undo 这个函数就运行它，把以前运行留下的改动改回去（每次都会重新生成的文件不用）。
kxbuild-workaround() {
  local id="$1"; shift
  if skipped "$id"; then
    echo "跳过绕开 $id 的一步：$*（--skip $id）"
    if declare -F "$1_undo" >/dev/null; then "$1_undo" "${@:2}"; fi
  else
    "$@"
  fi
}
skipped() {
  local s
  for s in "${SKIP[@]}"; do [ "$s" = "$1" ] && return 0; done
  return 1
}

# 这个项目里绕开 kxbuild 问题的地方，一处一行：<问题>\t<在哪>\t<哪一步>\t<能不能跳过：yes、new、no>\t<说明>
#   脚本里的 kxbuild-workaround <问题> <函数>：有 <函数>_undo 就能在现在的克隆里跳过；没有的话，这一步改过的东西留在克隆里，
#     要在新克隆里（--new、--fresh，或者还没克隆）才能跳过
#   patches/ 里第一行只写着「kxbuild-workaround: <问题>」的补丁能跳过；后面还有说明的（只有其中一处是）跳不了
# 要在 build.sh 引入 prepare.sh 之后调用（要知道有哪些 _undo）。
workaround_sites() {
  local f id fn rest clean=""
  [ ! -d "$SRC_DIR/.git" ] || [ "$SOURCE_MODE" = new ] || [ "$SOURCE_MODE" = fresh ] || clean=no
  for f in "$STACK_DIR/lib/common.sh" "$APP_CONF_DIR/prepare.sh"; do
    [ -f "$f" ] || continue
    while read -r id fn; do
      if declare -F "${fn}_undo" >/dev/null; then
        printf '%s\t%s\t%s\tyes\t能跳过\n' "$id" "${f#"$STACK_DIR"/}" "$fn"
      elif [ -z "$clean" ]; then
        printf '%s\t%s\t%s\tyes\t能跳过（新克隆）\n' "$id" "${f#"$STACK_DIR"/}" "$fn"
      else
        printf '%s\t%s\t%s\tnew\t要新克隆：这一步改过的东西留在克隆里撤不掉\n' "$id" "${f#"$STACK_DIR"/}" "$fn"
      fi
    done < <(sed -n -E 's/^[[:space:]]*kxbuild-workaround ([a-z0-9-]+) ([A-Za-z_][A-Za-z0-9_]*).*/\1 \2/p' "$f")
  done
  for f in "$APP_CONF_DIR"/patches/*.patch; do
    [ -f "$f" ] || continue
    rest=$(sed -n '1s/^kxbuild-workaround: //p' "$f")
    [ -n "$rest" ] || continue
    id=$(grep -oE '^[a-z0-9-]+' <<<"$rest")
    if [ "$rest" = "$id" ]; then
      printf '%s\t%s\t补丁\tyes\t能跳过（打过的会撤掉）\n' "$id" "${f#"$STACK_DIR"/}"
    else
      printf '%s\t%s\t补丁\tno\t跳不了：补丁里还有别的改动，照样打\n' "$id" "${f#"$STACK_DIR"/}"
    fi
  done
}

# 用了 --skip 时，编译完说一句结果：跳过了绕开的步骤照样编得过，就是这个 kxbuild 编译时不再出这些问题。
# 用法：skip_result ok|fail
skip_result() {
  [ ${#SKIP[@]} -gt 0 ] || return 0
  if [ "$1" = ok ]; then
    echo "跳过了绕开 ${SKIP[*]} 的步骤，照样编译成功：kxbuild $(kxbuild_version) 编译时不再出这些问题。"
  else
    echo "跳过了绕开 ${SKIP[*]} 的步骤，编译失败：kxbuild $(kxbuild_version) 可能还没修好其中的问题，也可能是别的原因，看上面的报错；一次只 --skip 一个能分清是哪个。"
  fi
}

# --skips：列出这个项目能跳过哪些问题
list_skips() {
  local sites
  sites=$(workaround_sites)
  if [ -z "$sites" ]; then echo "$APP 没有绕开 kxbuild 问题的步骤。"; return 0; fi
  echo "$APP 绕开了这些 kxbuild 问题（克隆：$SRC_DIR${SOURCE_MODE:+，--$SOURCE_MODE}）："
  # 按问题分组：先写这个问题能不能跳过，下面列每一处
  awk -F'\t' '
    !($1 in n) { order[++k] = $1 }
    { n[$1]++; c[$1, $4]++; line[$1, n[$1]] = sprintf("      %s%s  %s", $2, ($3 == "补丁" ? "" : "：" $3), $5) }
    END {
      for (i = 1; i <= k; i++) {
        id = order[i]
        if (c[id, "new"]) v = "要新克隆（--new、--fresh）"
        else if (!c[id, "yes"]) v = "跳不了"
        else if (c[id, "no"]) v = "能跳过一部分"
        else v = "能跳过"
        printf "\n  %s：%s\n", id, v
        for (j = 1; j <= n[id]; j++) print line[id, j]
      }
    }' <<<"$sites"
  echo
  echo "用 --skip <问题> 跳过，上次留下的改动会改回去。"
}

# --skip 写的问题要在这个项目里有、能跳过；有一处跳不了的提醒一下。
# 只写 --skip：跳过这个项目里所有能跳过的问题，一处都跳不了的照样做
check_skips() {
  local id sites s
  [ ${#SKIP[@]} -gt 0 ] || [ -n "$SKIP_ALL" ] || return 0
  sites=$(workaround_sites)
  if [ -n "$SKIP_ALL" ]; then
    [ -n "$sites" ] || { echo "$APP 没有绕开 kxbuild 问题的步骤，--skip 不用跳什么。"; return 0; }
    awk -F'\t' '!($1 in y) { order[++k] = $1; y[$1] = 0 } $4 == "yes" { y[$1] = 1 }
      END { for (i = 1; i <= k; i++) if (!y[order[i]]) print "注意：" order[i] " 一处都跳不了，照样做。" }' <<<"$sites"
    mapfile -t SKIP < <(awk -F'\t' '$4 == "yes" && !seen[$1]++ { print $1 }' <<<"$sites")
    [ ${#SKIP[@]} -gt 0 ] || return 0
    echo "跳过所有能跳过的：${SKIP[*]}"
  fi
  for id in "${SKIP[@]}"; do
    s=$(awk -F'\t' -v id="$id" '$1 == id' <<<"$sites")
    [ -n "$s" ] || die "$APP 里没有绕开 $id 的步骤。用 --skips 看能跳过哪些。"
    if awk -F'\t' '$4 == "new"' <<<"$s" | grep -q .; then
      die "--skip $id：$(awk -F'\t' '$4 == "new" { print $2 "：" $3; exit }' <<<"$s") 改过的东西留在 $SRC_DIR 里撤不掉，加 --new 或 --fresh 在新克隆里跳过。"
    fi
    awk -F'\t' '$4 == "yes"' <<<"$s" | grep -q . || die "--skip $id：绕开它的地方都跳不了（$(cut -f2 <<<"$s" | tr '\n' ' ')）。"
    awk -F'\t' '$4 == "no" { print "注意：--skip " $1 " 时 " $2 " 跳不了，照样打。" }' <<<"$s"
  done
}
