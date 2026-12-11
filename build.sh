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

# 找到项目在哪个技术栈：参数是 <技术栈>/<项目> 或 <项目>、而且有这个项目的目录，才算项目名
find_app() {
  local s
  if [[ "$1" == */* ]]; then
    [ -x "$ROOT/${1%%/*}/build.sh" ] && [ -f "$ROOT/$1/app.conf" ] && { stack="${1%%/*}" name="${1#*/}"; return 0; }
    return 1
  fi
  for s in $(stacks); do
    [ -f "$ROOT/$s/$1/app.conf" ] && { stack="$s" name="$1"; return 0; }
  done
  return 1
}

# 这里只认项目名，别的参数（连同它们的值）原样交给技术栈的 build.sh，由它来解析
stack="" name="" rest=()
for arg in "$@"; do
  if [ -z "$name" ] && [[ "$arg" != -* ]] && find_app "$arg"; then continue; fi
  rest+=("$arg")
done

if [ -z "$name" ]; then
  for arg in "$@"; do
    case "$arg" in
      --list) for s in $(stacks); do printf '\n[%s]\n' "$s"; "$ROOT/$s/build.sh" --list; done; exit 0 ;;
      -h|--help) usage; exit 0 ;;
      -*) ;;
      *) die "没有这个项目：$arg。用 ./build.sh --list 看有哪些。" ;;
    esac
  done
  usage; exit 1
fi

exec "$ROOT/$stack/build.sh" "$name" "${rest[@]}"
