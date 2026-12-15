# animeko 特有的步骤，由 build.sh 引入。
# project.patch 改的是 app/shared/application/build.gradle.kts 和 build-logic：去掉「只在 macOS 上才加 CocoaPods」的判断，
# 让 Kotlin 的 CocoaPods 插件只在 macOS 上运行的几个任务照常运行，补上 Sentry 插件只在 macOS 上加的 Pod，
# 链接前写一个空的 SwiftPM 链接参数文件，把本机的 spec 仓库排在 CocoaPods 主仓库前面。
#
# 环境变量：
#   ONNXRUNTIME_NUPKG   已经下载好的 microsoft.ml.onnxruntime.1.22.0.nupkg，设了就不再下载

before_doctor() {
  # 上游默认不编 iOS，要在 local.properties 里打开（docs/contributing/setup.md 的「构建 iOS」）
  # Gradle 自己（daemon）要跑在 Java 25 上（build-logic 编出来的插件要 25）：不靠 JAVA_HOME（VS Code 里会被换成 shell 里的），
  # 让 Gradle 从已知的 JDK 里挑一个 25。JDK 的位置写在 ~/.gradle/gradle.properties 的 org.gradle.java.installations.paths
  # 上游这个文件里的设置都注释掉了，在末尾加一行
  local djvm="$APP_DIR/gradle/gradle-daemon-jvm.properties"
  grep -q '^toolchainVersion=25$' "$djvm" || echo 'toolchainVersion=25' >> "$djvm"
  echo "gradle/gradle-daemon-jvm.properties：toolchainVersion=25"
  set_local_property ani.enable.ios true
  set_local_property ani.build.framework true
  # 下面 onnxruntime_spec_repo 做的 spec 仓库，project.patch 里让 Kotlin 生成的 Podfile 先查它
  set_local_property ani.ios.podSpecRepo "file://$ONNXRUNTIME_SPEC_REPO"
}

# 往 local.properties 里设一项，已经有就换掉。用法：set_local_property <键> <值>
set_local_property() {
  local f="$APP_DIR/local.properties"
  touch "$f"
  sed -i "/^$1=/d" "$f"
  echo "$1=$2" >> "$f"
  echo "local.properties：$1=$2"
}

# App 用 onnxruntime 在手机上识别片源网站的图片验证码（设置里「自动识别验证码」，默认打开）。
# 它要的两个 Pod onnxruntime-objc、onnxruntime-c 只能从 download.onnxruntime.ai 下载，这个地址取不到。
# onnxruntime-c 改用微软发在 NuGet 上的 Microsoft.ML.OnnxRuntime 包里的 onnxruntime.xcframework，
# onnxruntime-objc 是源码，取 GitHub 上同一版本的 objectivec/；都按 CocoaPods 上同一版本的 podspec 要的样子打成 zip，
# podspec（pods/ 里，只把下载地址换成这个 zip）放在 CACHE_DIR/<Pod>-<版本>/：App 的 Podfile 里用 :podspec 指定它们；
# Kotlin 的 CocoaPods 插件自己生成的 Podfile 改不了 pod 的写法，再把这两份 podspec 放进一个本机的 spec 仓库（git），让它先查这里。
ONNXRUNTIME_VERSION=1.22.0   # gradle/libs.versions.toml 的 onnxruntime
ONNXRUNTIME_NUPKG_URL=https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$ONNXRUNTIME_VERSION/microsoft.ml.onnxruntime.$ONNXRUNTIME_VERSION.nupkg
ONNXRUNTIME_NUPKG_SHA256=d571e63a2329baacb713f441e65ad75284de354db6e1ac435fe4bebbb417986a
ONNXRUNTIME_SPEC_REPO="$CACHE_DIR/cocoapods-specs"

onnxruntime_spec() { echo "$CACHE_DIR/$1-$ONNXRUNTIME_VERSION/$1.podspec.json"; }
onnxruntime_zip() { echo "$CACHE_DIR/$1-$ONNXRUNTIME_VERSION/pod-archive-$1-$ONNXRUNTIME_VERSION.zip"; }

# 写 podspec：pods/<Pod>.podspec.json 里的 @ZIP@ 换成 zip 的绝对路径
onnxruntime_write_spec() {
  sed "s|@ZIP@|$(onnxruntime_zip "$1")|" "$APP_CONF_DIR/pods/$1.podspec.json" > "$(onnxruntime_spec "$1")"
}

onnxruntime_c_pod() {
  local dir="$CACHE_DIR/onnxruntime-c-$ONNXRUNTIME_VERSION" zip
  zip=$(onnxruntime_zip onnxruntime-c)
  if [ ! -f "$zip" ]; then
    need_cmd curl "请先安装 curl。"; need_cmd unzip "请先安装 unzip。"; need_cmd zip "请先安装 zip。"
    mkdir -p "$dir"
    local nupkg="${ONNXRUNTIME_NUPKG:-$dir/microsoft.ml.onnxruntime.$ONNXRUNTIME_VERSION.nupkg}"
    if [ ! -f "$nupkg" ]; then
      echo "下载 $ONNXRUNTIME_NUPKG_URL（约 120 MB）"
      curl -fsSL --retry 3 -o "$nupkg.part" "$ONNXRUNTIME_NUPKG_URL" || die "下载失败：$ONNXRUNTIME_NUPKG_URL"
      mv "$nupkg.part" "$nupkg"
    fi
    [ "$(sha256sum < "$nupkg" | cut -d' ' -f1)" = "$ONNXRUNTIME_NUPKG_SHA256" ] || die "$nupkg 的 sha256 不对，删掉它再运行。"
    rm -rf "$dir/nupkg" "$dir/pod"
    unzip -q "$nupkg" runtimes/ios/native/onnxruntime.xcframework.zip LICENSE -d "$dir/nupkg"
    mkdir -p "$dir/pod"
    unzip -q "$dir/nupkg/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$dir/pod"
    cp "$dir/nupkg/LICENSE" "$dir/pod/LICENSE"
    cp -r "$dir/pod/onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers" "$dir/pod/Headers"
    (cd "$dir/pod" && zip -qry "$zip.part" LICENSE Headers onnxruntime.xcframework) && mv "$zip.part" "$zip"
    rm -rf "$dir/nupkg" "$dir/pod"
  fi
  onnxruntime_write_spec onnxruntime-c
  echo "onnxruntime-c：$dir"
}

onnxruntime_objc_pod() {
  local dir="$CACHE_DIR/onnxruntime-objc-$ONNXRUNTIME_VERSION" zip
  zip=$(onnxruntime_zip onnxruntime-objc)
  if [ ! -f "$zip" ]; then
    need_cmd zip "请先安装 zip。"
    mkdir -p "$dir"
    rm -rf "$dir/src"
    git clone -q --depth 1 --filter=blob:none --sparse -b "v$ONNXRUNTIME_VERSION" -c advice.detachedHead=false \
      https://github.com/microsoft/onnxruntime.git "$dir/src" || die "取不到 microsoft/onnxruntime v$ONNXRUNTIME_VERSION"
    git -C "$dir/src" sparse-checkout set objectivec
    (cd "$dir/src" && zip -qry "$zip.part" LICENSE objectivec) && mv "$zip.part" "$zip"
    rm -rf "$dir/src"
  fi
  onnxruntime_write_spec onnxruntime-objc
  echo "onnxruntime-objc：$dir"
}

# 本机的 spec 仓库：Specs/<Pod>/<版本>/<Pod>.podspec.json，提交一次。CocoaPods 第一次用时克隆到 ~/.cocoapods/repos/ 下，
# podspec 变了就提交，并更新那份克隆
onnxruntime_spec_repo() {
  local repo="$ONNXRUNTIME_SPEC_REPO" p d
  mkdir -p "$repo"
  [ -d "$repo/.git" ] || git -C "$repo" init -q
  for p in onnxruntime-c onnxruntime-objc; do
    d="$repo/Specs/$p/$ONNXRUNTIME_VERSION"
    mkdir -p "$d"
    cp "$(onnxruntime_spec "$p")" "$d/"
  done
  git -C "$repo" add -A
  if ! git -C "$repo" diff --cached --quiet 2>/dev/null || ! git -C "$repo" rev-parse -q --verify HEAD >/dev/null; then
    git -C "$repo" -c user.name=kxbuild-samples -c user.email=kxbuild-samples@localhost commit -qm "onnxruntime $ONNXRUNTIME_VERSION"
    local clone
    clone=$(grep -l -s "$repo" "$HOME"/.cocoapods/repos/*/.git/config | head -1)
    [ -z "$clone" ] || git -C "$(dirname "$(dirname "$clone")")" pull -q
  fi
  echo "spec 仓库：$repo"
}

before_pod() {
  onnxruntime_c_pod
  onnxruntime_objc_pod
  onnxruntime_spec_repo
  # Podfile 里指定用这两份 podspec（已经有了就换成现在的路径）
  local podfile="$APP_DIR/$IOS_DIR/Podfile" p
  for p in onnxruntime-objc onnxruntime-c; do
    sed -i "/^  pod '$p', :podspec => /d" "$podfile"
    sed -i "/^  pod 'Sentry'/a\\  pod '$p', :podspec => '$(onnxruntime_spec "$p")'" "$podfile"
  done
  echo "Podfile：onnxruntime-c、onnxruntime-objc 用 $CACHE_DIR 里的 podspec"

  # 上游的 :app:ios:podInstall 在 pod install 之前做的几步：生成共享模块的 podspec 和一个空的 framework（pod install 要它在），
  # 往 Info.plist 写版本号；再把 FFmpeg 的 MediampFFmpegKit.xcframework 放进 iOS 工程（上游打包前的 syncMediampFfmpegAppleRuntimeForXcode）
  gradle :app:shared:application:podspec :app:shared:application:generateDummyFramework :app:ios:patchInfoPlist \
    :app:ios:syncMediampFfmpegAppleRuntimeForXcode
}
