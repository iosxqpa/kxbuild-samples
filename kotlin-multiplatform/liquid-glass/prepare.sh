# liquid-glass 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 上游仓库里的 gradlew 没有可执行权限（git 里是 100644），doctor 和 Xcode 的脚本阶段都要直接运行 ./gradlew
  chmod +x "$APP_DIR/gradlew"
  echo "gradlew：加上可执行权限"
}
