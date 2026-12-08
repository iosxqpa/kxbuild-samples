# samples-compass_app 特有的步骤，由 build.sh 引入。

before_doctor() {
  # 示例数据里目的地和活动的图片放在 storage.googleapis.com/tripedia-images/ 下，现在都返回 403，卡片上没有图。
  # 换成 picsum.photos 的随机风景图：按原来的文件名取，同一个名字每次是同一张，和地名不对应。可以重复运行。
  local f
  for f in destinations activities; do
    sed -i -E 's#https://storage\.googleapis\.com/tripedia-images/[a-z]+/([A-Za-z0-9_-]+)\.jpg#https://picsum.photos/seed/\1/800/600#g' "$APP_DIR/assets/$f.json"
  done
  echo "示例数据的图片地址换成了 picsum.photos：$(grep -c 'picsum.photos/seed/' "$APP_DIR/assets/destinations.json") 个目的地、$(grep -c 'picsum.photos/seed/' "$APP_DIR/assets/activities.json") 个活动"
}
