# anx-reader 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 工程里写的是 ios/shareExtension（小写），仓库里的目录是 ios/ShareExtension（大写）。
  # Mac 的文件系统不分大小写，Linux 分，所以补一个链接。
  ln -sfn ShareExtension "$APP_DIR/ios/shareExtension"
}

after_doctor() {
  # 生成的代码（*.g.dart、*.freezed.dart）不在仓库里，上游 README 写了要自己生成。
  (cd "$APP_DIR" && run dart run build_runner build --delete-conflicting-outputs > build_runner.log 2>&1) ||
    die "生成代码失败，看 $APP_DIR/build_runner.log"
  tail -1 "$APP_DIR/build_runner.log"
}
