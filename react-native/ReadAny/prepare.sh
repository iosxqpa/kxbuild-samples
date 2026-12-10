# ReadAny 特有的步骤，由 build.sh 引入。
# react-native-static-server、react-native-screens 的改动在 patches/ 里；装依赖时的环境变量在 app.conf 的 INSTALL_ENV 里。
#
# 环境变量：
#   ONNXRUNTIME_NUPKG   已经下载好的 microsoft.ml.onnxruntime.1.24.3.nupkg，设了就不再下载

ONNXRUNTIME_VERSION=1.24.3   # 和 JS 包 onnxruntime-react-native 的版本一致
ONNXRUNTIME_NUPKG_URL=https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$ONNXRUNTIME_VERSION/microsoft.ml.onnxruntime.$ONNXRUNTIME_VERSION.nupkg
ONNXRUNTIME_NUPKG_SHA256=e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb

# 依赖装在仓库根目录的 node_modules（pnpm workspace，node-linker=hoisted）。
# 在 packages/app-expo/node_modules 里建三个链接指向根目录的同名包，doctor 才会生成 ios/。
HOISTED_LINKS=(react-native expo react-native-screens)
link_hoisted_packages() {
  local p
  mkdir -p "$APP_DIR/node_modules"
  for p in "${HOISTED_LINKS[@]}"; do
    [ -d "$SRC_DIR/node_modules/$p" ] || die "根目录的 node_modules 里没有 $p"
    if [ -e "$APP_DIR/node_modules/$p" ]; then
      echo "packages/app-expo/node_modules/$p 已经有了"
    else
      ln -s "../../../node_modules/$p" "$APP_DIR/node_modules/$p"
      echo "packages/app-expo/node_modules/$p → node_modules/$p"
    fi
  done
}
link_hoisted_packages_undo() {
  local p
  for p in "${HOISTED_LINKS[@]}"; do
    if [ -L "$APP_DIR/node_modules/$p" ]; then
      rm "$APP_DIR/node_modules/$p"
      echo "去掉了链接 packages/app-expo/node_modules/$p"
    fi
  done
}

before_doctor() {
  # 阅读器页面 assets/reader/reader.html。上游的 preprebuild、preios 都先跑这一步。
  (cd "$APP_DIR" && run node scripts/build-reader.js) || die "生成阅读器页面失败"
  kxbuild-workaround expo-monorepo-hoisted-node-modules link_hoisted_packages
}

# onnxruntime-react-native 依赖的 onnxruntime-c 这个 Pod 只能从 download.onnxruntime.ai 下载，这个地址取不到。
# 改用微软发在 NuGet 上的 Microsoft.ML.OnnxRuntime 包，它里面有 iOS 的 onnxruntime.xcframework，
# 按 CocoaPods 上同一版本的 podspec 要的样子（onnxruntime.xcframework、Headers/、LICENSE）打成 zip，
# 再写一份只把下载地址换成这个 zip 的 podspec。放在 CACHE_DIR/onnxruntime-c-<版本>/，几个工程、几份克隆可以共用。
# podspec 里写的是 zip 的绝对路径，CACHE_DIR 换了地方就重新做。
ONNXRUNTIME_DIR="$CACHE_DIR/onnxruntime-c-$ONNXRUNTIME_VERSION"
onnxruntime_c_pod() {
  local dir="$ONNXRUNTIME_DIR"
  local zip="$dir/pod-archive-onnxruntime-c-$ONNXRUNTIME_VERSION.zip"
  local spec="$dir/onnxruntime-c.podspec.json"
  if [ -f "$zip" ] && [ -f "$spec" ] && grep -qF "\"file://$zip\"" "$spec"; then
    echo "onnxruntime-c 已经有了：$dir"
    return 0
  fi
  need_cmd curl "请先安装 curl。"
  need_cmd unzip "请先安装 unzip。"
  need_cmd zip "请先安装 zip。"
  mkdir -p "$dir"

  local nupkg="${ONNXRUNTIME_NUPKG:-$dir/microsoft.ml.onnxruntime.$ONNXRUNTIME_VERSION.nupkg}"
  if [ ! -f "$nupkg" ]; then
    echo "下载 $ONNXRUNTIME_NUPKG_URL（约 120 MB）"
    curl -fsSL --retry 3 -o "$nupkg.part" "$ONNXRUNTIME_NUPKG_URL" || die "下载失败：$ONNXRUNTIME_NUPKG_URL"
    mv "$nupkg.part" "$nupkg"
  fi
  [ "$(sha256sum < "$nupkg" | cut -d' ' -f1)" = "$ONNXRUNTIME_NUPKG_SHA256" ] ||
    die "$nupkg 的 sha256 不对，删掉它再运行。"

  rm -rf "$dir/nupkg" "$dir/pod" "$zip"
  unzip -q "$nupkg" runtimes/ios/native/onnxruntime.xcframework.zip LICENSE -d "$dir/nupkg"
  mkdir -p "$dir/pod"
  unzip -q "$dir/nupkg/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$dir/pod"
  cp "$dir/nupkg/LICENSE" "$dir/pod/LICENSE"
  cp -r "$dir/pod/onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers" "$dir/pod/Headers"
  (cd "$dir/pod" && zip -qry "$zip" LICENSE Headers onnxruntime.xcframework)
  rm -rf "$dir/nupkg"

  cat > "$spec" <<JSON
{
  "name": "onnxruntime-c",
  "version": "$ONNXRUNTIME_VERSION",
  "authors": {
    "ONNX Runtime": "onnxruntime@microsoft.com"
  },
  "license": {
    "type": "MIT",
    "file": "LICENSE"
  },
  "homepage": "https://github.com/microsoft/onnxruntime",
  "source": {
    "http": "file://$zip"
  },
  "summary": "ONNX Runtime C/C++ Pod",
  "platforms": {
    "ios": "15.1",
    "osx": "14.0"
  },
  "vendored_frameworks": "onnxruntime.xcframework",
  "static_framework": true,
  "weak_frameworks": [
    "CoreML"
  ],
  "source_files": "Headers/*.h",
  "preserve_paths": [
    "LICENSE"
  ],
  "description": "A pod for the ONNX Runtime C/C++ library.",
  "libraries": "c++",
  "pod_target_xcconfig": {
    "OTHER_CPLUSPLUSFLAGS": "-fvisibility=hidden -fvisibility-inlines-hidden"
  }
}
JSON
  echo "onnxruntime-c 做好了：$spec"
}

after_doctor() {
  onnxruntime_c_pod
  # prebuild 生成的 ios/Podfile 里，onnxruntime-react-native 那一段后面加一行，用上面那份 podspec。
  local podfile="$APP_DIR/ios/Podfile"
  local spec="$ONNXRUNTIME_DIR/onnxruntime-c.podspec.json"
  if grep -qF "pod 'onnxruntime-c', :podspec => '$spec'" "$podfile"; then
    echo "ios/Podfile 里已经有 onnxruntime-c"
  elif grep -q "pod 'onnxruntime-c'" "$podfile"; then
    # 以前的 podspec 放在别处（CACHE_DIR 换了地方）
    sed -i "s|^  pod 'onnxruntime-c', :podspec => .*|  pod 'onnxruntime-c', :podspec => '$spec'|" "$podfile"
    echo "ios/Podfile：onnxruntime-c 的 podspec 换成 $spec"
  else
    grep -q '@generated end onnxruntime-react-native' "$podfile" || die "ios/Podfile 里找不到 onnxruntime-react-native 那一段"
    sed -i "/@generated end onnxruntime-react-native/a\\  pod 'onnxruntime-c', :podspec => '$spec'" "$podfile"
    echo "ios/Podfile：加了 pod 'onnxruntime-c', :podspec => '$spec'"
  fi
}
