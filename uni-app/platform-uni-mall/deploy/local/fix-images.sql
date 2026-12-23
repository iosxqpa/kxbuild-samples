-- 示例数据里放在作者阿里云 OSS 上的图（桶已经不公开，403）换掉。
-- 192.168.0.100:20013 是本机 nginx（deploy/.env 的 NGINX_PORT），换了机器要改。
-- 用法：docker exec -i platform-mysql mysql -uroot -p<密码> platform < deploy/local/fix-images.sql

-- 首页轮播：启用的两条换成自己画的图
UPDATE mall_ad SET image_url = 'http://192.168.0.100:20013/local/banner-food.jpg' WHERE id = 2;
UPDATE mall_ad SET image_url = 'http://192.168.0.100:20013/local/banner-newuser.jpg' WHERE id = 3;
UPDATE mall_ad SET image_url = '' WHERE id = 1;  -- 没启用

-- 首页分类入口：用同名一级分类自带的图标（mall_category.icon_url，在网易严选 CDN 上）
UPDATE mall_channel ch JOIN mall_category c ON c.name = ch.name AND c.parent_id = 0
   SET ch.icon_url = c.icon_url;
-- 「服装」示例数据指到了「饮食」（1005002），改成服装（1010000）
UPDATE mall_channel SET url = '/pages/category/category?id=1010000' WHERE name = '服装';
