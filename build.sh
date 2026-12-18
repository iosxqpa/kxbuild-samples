#!/bin/sh
# 脚本改用 Node 写了，入口是 build.mjs（Windows 上用 node build.mjs）。这个文件只是让以前的 ./build.sh <项目> 照样能用
exec node "$(dirname "$0")/build.mjs" "$@"
