#!/usr/bin/env bash
# 编译这个仓库里的一个项目：按技术栈交给那个目录里的 build.sh。
#
#   ./build.sh --list                     列出所有项目
#   ./build.sh <技术栈>/<项目> [参数...]   例如 ./build.sh flutter/flutter-tetris --install
#   ./build.sh <项目> [参数...]            不写技术栈也行，按项目名找
#
# 参数和环境变量见各技术栈的 build.sh（比如 flutter/build.sh）。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
die() { printf '错误：%s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; }

# 有自己 build.sh 的子目录就是一个技术栈
stacks() {
  local d
  for d in "$ROOT"/*/; do
    [ -x "$d/build.sh" ] && basename "$d"
  done
}

app="" rest=()
while [ $# -gt 0 ]; do
  case "$1" in
    --list)
      for s in $(stacks); do printf '\n[%s]\n' "$s"; "$ROOT/$s/build.sh" --list; done
      exit 0 ;;
    -h|--help) usage; exit 0 ;;
    --dir|--skip|--extra) [ $# -ge 2 ] || die "$1 后面要跟一个值"; rest+=("$1" "$2"); shift ;;   # 带一个值的参数
    -*) rest+=("$1") ;;
    *) [ -z "$app" ] || die "一次只编一个项目"; app="$1" ;;
  esac
  shift
done
[ -n "$app" ] || { usage; exit 1; }

if [[ "$app" == */* ]]; then
  stack="${app%%/*}" name="${app#*/}"
  [ -x "$ROOT/$stack/build.sh" ] || die "没有这个技术栈：$stack。有：$(stacks | tr '\n' ' ')"
else
  name="$app" stack=""
  for s in $(stacks); do
    [ -d "$ROOT/$s/$name" ] && { stack="$s"; break; }
  done
  [ -n "$stack" ] || die "没有这个项目：$name。用 ./build.sh --list 看有哪些。"
fi

exec "$ROOT/$stack/build.sh" "$name" "${rest[@]}"
