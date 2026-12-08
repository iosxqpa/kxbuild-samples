#!/usr/bin/env bash
# 准备一套面向 iPhone 真机的交叉编译环境，用的是 kxbuild 自带的 clang 和 iPhoneOS SDK。可以重复运行。
# 生成：bin/ 里指向 kxbuild 工具的链接、toolchain.cmake、triplets/arm64-ios.cmake（都带本机的绝对路径，所以不放进仓库）。
# 用法：VCPKG_ROOT=<vcpkg 目录> bash ios-linux/setup.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${VCPKG_ROOT:?先设 VCPKG_ROOT（vcpkg 的目录）}"
DEPLOY=${DEPLOY:-15.0}

KX_BIN="$(dirname "$(readlink -f "$(command -v kxbuild)")")"
TC="$(dirname "$("$KX_BIN/xcrun" --find clang)")"                 # kxbuild 的工具链 .../usr/bin
SDK="$("$KX_BIN/xcrun" --sdk iphoneos --show-sdk-path)"           # iPhoneOS.sdk
DEVELOPER="${SDK%%/Platforms/*}"                                   # .../Developer

ln -sfn "$TC" "$HERE/toolchain-bin"
ln -sfn "$SDK" "$HERE/iPhoneOS.sdk"
ln -sfn "$DEVELOPER" "$HERE/Developer"
ln -sfn "$KX_BIN/xcrun" "$HERE/kx-xcrun"
ln -sfn "$TC/llvm-ar" "$HERE/bin/ar"
ln -sfn "$TC/llvm-ranlib" "$HERE/bin/ranlib"
ln -sfn "$TC/llvm-nm" "$HERE/bin/nm"
ln -sfn "$TC/llvm-strip" "$HERE/bin/strip"
ln -sfn "$TC/llvm-otool" "$HERE/bin/otool"
ln -sfn "$TC/llvm-install-name-tool" "$HERE/bin/install_name_tool"
ln -sfn "$TC/libtool" "$HERE/bin/libtool"
ln -sfn "$KX_BIN/lipo" "$HERE/bin/lipo"
chmod +x "$HERE/bin/clang" "$HERE/bin/clang++" "$HERE/bin/xcrun" "$HERE/bin/xcode-select"

cat > "$HERE/toolchain.cmake" <<CMAKE
# 由 setup.sh 生成。面向 iPhone 真机，用 kxbuild 自带的 clang（经 bin/ 里的包装脚本）和 iPhoneOS SDK
set(_KX_BIN "$HERE/bin")
set(_KX_TC "$TC")
set(CMAKE_OSX_SYSROOT "$SDK" CACHE PATH "")
set(CMAKE_OSX_DEPLOYMENT_TARGET "$DEPLOY" CACHE STRING "")
set(CMAKE_C_COMPILER "\${_KX_BIN}/clang")
set(CMAKE_CXX_COMPILER "\${_KX_BIN}/clang++")
set(CMAKE_ASM_COMPILER "\${_KX_BIN}/clang")
set(CMAKE_AR "\${_KX_TC}/llvm-ar" CACHE FILEPATH "")
set(CMAKE_RANLIB "\${_KX_TC}/llvm-ranlib" CACHE FILEPATH "")
set(CMAKE_NM "\${_KX_TC}/llvm-nm" CACHE FILEPATH "")
set(CMAKE_STRIP "\${_KX_TC}/llvm-strip" CACHE FILEPATH "")
set(CMAKE_INSTALL_NAME_TOOL "\${_KX_TC}/llvm-install-name-tool" CACHE FILEPATH "")
set(CMAKE_OTOOL "\${_KX_TC}/llvm-otool" CACHE FILEPATH "")
set(CMAKE_LIBTOOL "\${_KX_TC}/libtool" CACHE FILEPATH "")
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)
include("$VCPKG_ROOT/scripts/toolchains/ios.cmake")
CMAKE

mkdir -p "$HERE/triplets"
cat > "$HERE/triplets/arm64-ios.cmake" <<CMAKE
# 由 setup.sh 生成
set(VCPKG_TARGET_ARCHITECTURE arm64)
set(VCPKG_CRT_LINKAGE dynamic)
set(VCPKG_LIBRARY_LINKAGE static)
set(VCPKG_CMAKE_SYSTEM_NAME iOS)
set(VCPKG_BUILD_TYPE release)
set(VCPKG_OSX_DEPLOYMENT_TARGET $DEPLOY)
set(VCPKG_OSX_SYSROOT "$SDK")
set(VCPKG_CHAINLOAD_TOOLCHAIN_FILE "$HERE/toolchain.cmake")
CMAKE
echo "ios-linux 准备好了：工具链 $TC，SDK $SDK"
