-- 测试用户（AppDevLoginController 建的，UNION_ID = local-test-user）的默认收货地址。要先在 App 里点过一次「测试账号登录」。
-- 用法：docker exec -i platform-mysql mysql -uroot -p<密码> platform < deploy/local/seed-test-user.sql
DELETE a FROM mall_address a JOIN wx_user u ON u.id = a.user_id WHERE u.union_id = 'local-test-user';
INSERT INTO mall_address (user_id, user_name, is_default, tel_number, postal_Code, national_Code, province_Name, city_Name, county_Name, detail_Info)
SELECT id, '测试用户', 1, '13800138000', '230000', '340104', '安徽省', '合肥市', '蜀山区', '测试路 1 号' FROM wx_user WHERE union_id = 'local-test-user';
