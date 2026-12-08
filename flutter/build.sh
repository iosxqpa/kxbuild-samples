#!/usr/bin/env bash
# 把一个 Flutter 开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → 准备 → 编译。
#
#   flutter/build.sh --list                  列出项目
#   flutter/build.sh <项目> [--install]      编译；--install 编完装到连着的 iPhone
#   flutter/build.sh <项目> --patch-only     只克隆、打补丁、放文件
#   flutter/build.sh <项目> --prepare-only   做到编译之前为止
#   （在仓库根目录也可以用 ./build.sh flutter/<项目>，或者直接 ./build.sh <项目>）
#
# 环境变量：
#   WORK_DIR            上游克隆到哪里，默认是仓库根目录下的 work/
#   FLUTTER_CMD_PREFIX  怎么切到项目要的 Flutter 版本，%s 是版本号，
#                       例如 "mise exec flutter@%s --"；不设就用 PATH 上的 flutter
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # flutter/
REPO_ROOT="$(dirname "$ROOT")"
# shellcheck source=lib/common.sh
source "$ROOT/lib/common.sh"

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; }

list_apps() {
  local d
  printf '%-34s %-8s %s\n' 项目 Flutter 上游
  for d in "$ROOT"/*/; do
    [ -f "$d/app.conf" ] || continue
    (
      SUBDIR=""
      # shellcheck disable=SC1091
      source "$d/app.conf"
      printf '%-34s %-8s %s\n' "$(basename "$d")" "$FLUTTER" "${REPO#https://github.com/}${SUBDIR:+ ($SUBDIR)}"
    )
  done
}

app="" stop_after="" build_args=()
for arg in "$@"; do
  case "$arg" in
    --list) list_apps; exit 0 ;;
    -h|--help) usage; exit 0 ;;
    --install) build_args+=(--install) ;;
    --patch-only) stop_after=patch ;;
    --prepare-only) stop_after=prepare ;;
    -*) die "不认识的参数：$arg" ;;
    *) [ -z "$app" ] || die "一次只编一个项目"; app="$arg" ;;
  esac
done
[ -n "$app" ] || { usage; exit 1; }

APP_CONF_DIR="$ROOT/$app"
[ -f "$APP_CONF_DIR/app.conf" ] || die "没有这个项目：$app。用 ./build.sh --list 看有哪些。"

SUBDIR="" SUBMODULES="" KEEP_FILES=""
# shellcheck disable=SC1091
source "$APP_CONF_DIR/app.conf"

WORK_DIR="${WORK_DIR:-$REPO_ROOT/work}"
SRC_DIR="$WORK_DIR/$(basename "$REPO" .git)"   # 上游仓库
APP_DIR="$SRC_DIR${SUBDIR:+/$SUBDIR}"          # 里面的 Flutter 工程
export SRC_DIR APP_DIR APP_CONF_DIR FLUTTER

say "$app：$REPO @ ${COMMIT:0:7}，Flutter $FLUTTER"
need_cmd git "请先安装 git。"
fetch_source
apply_patch
copy_files
[ "$stop_after" = patch ] && exit 0

check_tools
check_flutter

# 这个项目特有的步骤：prepare.sh 里可以定义 before_doctor、after_doctor 两个函数。
if [ -f "$APP_CONF_DIR/prepare.sh" ]; then
  # shellcheck disable=SC1091
  source "$APP_CONF_DIR/prepare.sh"
fi
if declare -F before_doctor >/dev/null; then say "$app 特有的步骤（doctor 之前）"; before_doctor; fi

doctor
fix_project
if declare -F after_doctor >/dev/null; then say "$app 特有的步骤（doctor 之后）"; after_doctor; fi
pod_install
remove_caps
[ "$stop_after" = prepare ] && exit 0

build_app "${build_args[@]}"
