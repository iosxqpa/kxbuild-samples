# Kotlin Multiplatform 的步骤。由 build.sh 引入，不单独运行。
# 用到的变量：REPO COMMIT SUBDIR SUBMODULES KOTLIN JDK IOS_DIR XCODEPROJ（app.conf），
# SRC_DIR APP_DIR APP_CONF_DIR APP_LOG_DIR（build.sh 算出来的）。

# shellcheck source=../../lib/common.sh
source "$(dirname "${BASH_SOURCE[0]}")/../../lib/common.sh"

SUBMODULE_ARGS=(--recursive)

# Kotlin 的 CocoaPods 插件运行 pod 时设 LC_ALL=en_US.UTF-8（macOS 上总有这个 locale）。Linux 上没生成它的话，
# Ruby 退回 ASCII 编码，pod 在处理路径时报 Unicode Normalization not appropriate for ASCII-8BIT。让 Ruby 默认用 UTF-8
# kxbuild-workaround: kxbuild-kmp-cocoapods-tasks
export RUBYOPT="${RUBYOPT:+$RUBYOPT }-EUTF-8"

# 要这个版本或更新的：doctor 认得 Kotlin 2.5，会下 Kotlin/Native 的 iOS 运行时、在 Linux 上打开 iOS 真机目标。
KXBUILD_MIN=1.0.2026121512

check_tools() {
  need_cmd git "请先安装 git。"
  need_cmd kxbuild "请先安装 kxbuild（https://www.kxbuild.net），并把它的 bin 目录加进 PATH。"
  check_kxbuild_version
  need_cmd pod "CocoaPods 随 kxbuild 一起装，在 kxbuild 的 bin 目录里。"
  need_cmd kxbuildfix "它在 https://github.com/iosxqpa/kxbuildfix ，克隆后 go build -o kxbuildfix . ，再把所在目录加进 PATH。"
}

# 定下 JAVA_HOME：app.conf 写了 JDK 而且设了 JDK_HOME_CMD，就用它找到那个 JDK；不然用现有的 JAVA_HOME。
# Gradle、doctor、编译时 Xcode 脚本阶段里调的 Gradle 都用它。
setup_jdk() {
  if [ -n "${JDK:-}" ] && [ -n "${JDK_HOME_CMD:-}" ]; then
    local cmd home
    # shellcheck disable=SC2059
    printf -v cmd "$JDK_HOME_CMD" "$JDK"
    # shellcheck disable=SC2086
    home=$($cmd 2>/dev/null) || true
    [ -n "$home" ] && [ -x "$home/bin/java" ] || die "找不到 JDK $JDK（$cmd）。先装好它；用 mise 的话：mise install java@$JDK"
    export JAVA_HOME="$home"
  fi
  [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ] ||
    die "没有设 JAVA_HOME。${JDK:+这个项目要 JDK $JDK；用 mise 的话设 JDK_HOME_CMD=\"mise where java@%s\"，脚本会自己找。}"
  export PATH="$JAVA_HOME/bin:$PATH"
  echo "JDK：$JAVA_HOME"
}

# 在 Gradle 根目录运行 ./gradlew，输出写到下一个 gradleN.log。JDK 用 setup_jdk 定下的那个，
# 工程用 Gradle 工具链指定 JDK 的（jvm.toolchain），也让它在这里找。
gradle() {
  local log; log=$(next_log gradle)
  say "./gradlew $*（输出在 $log）"
  SECONDS=0
  (cd "$APP_DIR" && ./gradlew --no-daemon "-Porg.gradle.java.installations.paths=$JAVA_HOME" "$@" >> "$log" 2>&1) || {
    grep -E "^\* What went wrong|^> |^e: " "$log" | grep -v "^> Task\|^> Configure" | cut -c1-300 | head -10 || true
    die "Gradle 失败，看 $log"
  }
  echo "${SECONDS} 秒。"
}

# kxbuild doctor <iOS 工程>：认出 Kotlin Multiplatform 工程，下 Kotlin/Native 的 iOS 运行时，在这台电脑上打开 iOS 真机目标；
# 在 gradle.properties 里加一行 kotlin.native.binary.enableDebugTransparentStepping=false。
doctor() {
  local log; log=$(next_log doctor)
  say "kxbuild doctor（输出在 $log）"
  kxbuild doctor -v "$APP_DIR/$IOS_DIR/$XCODEPROJ" >> "$log" 2>&1 || { tail -20 "$log"; die "kxbuild doctor 失败，看 $log"; }
  grep -E "Detected Kotlin|Kotlin/Native" "$log" | cut -c1-200 | head -5 || true
  grep -q -E "iOS device target (already )?enabled" "$log" || die "doctor 没有打开 Kotlin/Native 的 iOS 目标，看 $log"
}

pod_install() {
  local log; log=$(next_log pod)
  say "pod install（输出在 $log）"
  SECONDS=0
  (cd "$APP_DIR/$IOS_DIR" && pod install >> "$log" 2>&1) || {
    grep -E "^\[!\]|error" "$log" | cut -c1-300 | head -10 || true
    die "pod install 失败，看 $log"
  }
  grep -E "Pod installation complete" "$log" || true
  echo "${SECONDS} 秒。"
}

# 编的是 .xcworkspace（pod install 之后才有），没有就是 .xcodeproj
workspace() {
  local ws="$IOS_DIR/${XCODEPROJ%.xcodeproj}.xcworkspace"
  if [ -d "$APP_DIR/$ws" ]; then echo "$ws"; else echo "$IOS_DIR/$XCODEPROJ"; fi
}

# 去掉工程里声明的能力（通配符描述文件给不了）。
remove_caps() {
  say "kxbuildfix appcaps rm-cap --all（去掉工程里声明的能力）"
  kxbuildfix appcaps rm-cap "$APP_DIR/$(workspace)" --all | tail -6
}

# kxbuild build，输出写到下一个 buildN.log。Xcode 的脚本阶段会调 Gradle 编 Kotlin，第一次要几十分钟。
build_app() {
  local log ws rc=0
  log=$(next_log build)
  ws=$(workspace)
  say "kxbuild build $ws -c Release${*:+ $*}（输出在 $log）"
  SECONDS=0
  (cd "$APP_DIR" && kxbuild build "$ws" -c Release "$@" >> "$log" 2>&1) || rc=$?
  if [ $rc -ne 0 ]; then
    grep -n -E "error:|ERROR|^e: |FAILED" "$log" | cut -c1-300 | head -12 || true
    skip_result fail
    die "编译失败（${SECONDS} 秒），完整输出在 $log。Kotlin 的报错以 e: 开头，在 Gradle 的输出里"
  fi
  echo "编译成功，${SECONDS} 秒。"
  find "$APP_DIR/$IOS_DIR/build" -maxdepth 1 -name '*.ipa' 2>/dev/null | sed 's/^/ipa：/'
  skip_result ok
}
