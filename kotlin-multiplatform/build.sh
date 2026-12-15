#!/usr/bin/env bash
# 把一个 Kotlin Multiplatform（含 Compose Multiplatform）开源项目编译成 iOS App：拉上游指定提交 → 打补丁 → doctor → 准备 → 编译。
#
#   kotlin-multiplatform/build.sh --list                  列出项目
#   kotlin-multiplatform/build.sh <项目> [--install]      编译；--install 编完装到连着的 iPhone
#   kotlin-multiplatform/build.sh <项目> --patch-only     只克隆、打补丁
#   kotlin-multiplatform/build.sh <项目> --prepare-only   做到编译之前为止
#   （在仓库根目录也可以用 ./build.sh kotlin-multiplatform/<项目>，或者直接 ./build.sh <项目>）
#
# 用哪一份克隆（默认用已有的，没有就克隆）：
#   --new          克隆到新目录 <仓库名>2、<仓库名>3……，旧的留着对照；之后不加参数就用这个最新的
#   --fresh        换一份干净的克隆：从现在这份取提交克隆到旁边，再换掉它（不用重新下载）
#   --dir <目录>   用 WORK_DIR 下的这个目录
# --skips          列出这个项目绕开了哪些 kxbuild 问题，在现在的克隆里能不能跳过
# --skip [问题]    不做绕开这个 kxbuild 问题的那一步（看 kxbuild 修没修好），可以写几次；不写问题就跳过所有能跳过的
# --extra <名字>   打上这个项目的额外补丁（extras/<名字>.patch，给上游加的小功能），可以写几次；--extras 全打；不写就是原版
#
# 环境变量（也可以写在仓库根目录的 local.env 里）：
#   WORK_DIR         上游克隆到哪里，默认是仓库根目录下的 work/
#   LOG_DIR          日志放哪里，默认是 WORK_DIR/logs/，每个项目在 <技术栈>/<项目>/ 下
#   CACHE_DIR        下载的东西放哪里，默认是 WORK_DIR/cache/
#   JDK_HOME_CMD     怎么找到项目要的 JDK，%s 是 app.conf 里的 JDK，输出 JDK 的目录，
#                    例如 "mise where java@%s"；不设就用 JAVA_HOME
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # kotlin-multiplatform/
REPO_ROOT="$(dirname "$ROOT")"
# shellcheck source=lib/common.sh
source "$ROOT/lib/common.sh"

usage() { sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; }

list_apps() {
  local d
  printf '%-14s %-8s %-10s %-34s %s\n' 项目 Kotlin Compose JDK 上游
  for d in "$ROOT"/*/; do
    [ -f "$d/app.conf" ] || continue
    (
      SUBDIR="" COMPOSE="" JDK=""
      # shellcheck disable=SC1091
      source "$d/app.conf"
      printf '%-14s %-8s %-10s %-34s %s\n' "$(basename "$d")" "$KOTLIN" "${COMPOSE:--}" "${JDK:--}" "${REPO#https://github.com/}${SUBDIR:+ ($SUBDIR)}"
    )
  done
}

STACK=kotlin-multiplatform
parse_args "$@"
app=$APP
load_local_env

APP_CONF_DIR="$ROOT/$app"
[ -f "$APP_CONF_DIR/app.conf" ] || die "没有这个项目：$app。用 ./build.sh --list 看有哪些。"

SUBDIR="" SUBMODULES="" COMPOSE="" JDK="" CLONE_NAME="" IOS_DIR="" XCODEPROJ=""
# shellcheck disable=SC1091
source "$APP_CONF_DIR/app.conf"

setup_dirs   # WORK_DIR、LOG_DIR、CACHE_DIR、SRC_DIR（上游仓库）、APP_DIR（Gradle 根目录，settings.gradle.kts 所在的那一层）
export APP_CONF_DIR
STACK_DIR="$ROOT"

# 这个项目特有的步骤：prepare.sh 里可以定义 before_doctor、after_doctor、before_pod、after_pod 四个函数（只定义函数，这里不运行）。
if [ -f "$APP_CONF_DIR/prepare.sh" ]; then
  # shellcheck disable=SC1091
  source "$APP_CONF_DIR/prepare.sh"
fi
if [ -n "$LIST_SKIPS" ]; then list_skips; exit 0; fi

say "$app：$REPO @ ${COMMIT:0:7}，Kotlin $KOTLIN${COMPOSE:+，Compose Multiplatform $COMPOSE}${JDK:+，JDK $JDK}"
echo "克隆：$SRC_DIR"
echo "日志：$APP_LOG_DIR"
check_skips
need_cmd git "请先安装 git。"
refresh_clone
fetch_source
apply_patch
apply_extras
[ "$STOP_AFTER" = patch ] && exit 0

check_tools
setup_jdk

if declare -F before_doctor >/dev/null; then say "$app 特有的步骤（doctor 之前）"; before_doctor; fi
doctor
if declare -F after_doctor >/dev/null; then say "$app 特有的步骤（doctor 之后）"; after_doctor; fi
if [ -f "$APP_DIR/$IOS_DIR/Podfile" ]; then
  if declare -F before_pod >/dev/null; then say "$app 特有的步骤（pod install 之前）"; before_pod; fi
  pod_install
  if declare -F after_pod >/dev/null; then say "$app 特有的步骤（pod install 之后）"; after_pod; fi
fi
remove_caps
[ "$STOP_AFTER" = prepare ] && exit 0

build_app "${BUILD_ARGS[@]}"
