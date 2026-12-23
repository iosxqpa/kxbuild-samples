#!/usr/bin/env python3
"""画本机用的图：首页的两张轮播图（mall_ad 里启用的「活动 美食节」「新用户注册」），「新品首发」「人气推荐」顶上的底图，测试用户的头像。

原来的图在作者的阿里云 OSS 上，桶已经不公开（403）。商品图用的是库里自带的（网易严选 CDN 上的透明底 PNG），
字和底色自己画。输出到 static/，尺寸照首页 swiper 的 750×417rpx，按 2 倍画成 1500×834。

用法：python3 -I make-images.py（要 Pillow、Noto Sans CJK）
"""
import io
import pathlib
import urllib.request

from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path(__file__).resolve().parent / "static"
W, H = 1500, 834
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
CDN = "http://yanxuan.nosdn.127.net/"


def font(path, size):
    return ImageFont.truetype(path, size, index=2)  # ttc 里第 3 个是 SC


def product(name, size):
    data = urllib.request.urlopen(CDN + name, timeout=20).read()
    im = Image.open(io.BytesIO(data)).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    im.thumbnail((size, size), Image.LANCZOS)
    return im


def banner(out, bg, accent, ink, kicker, title, sub, button, products):
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    # 右边一个大圆托着商品
    cx, cy, r = 1080, 430, 330
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=accent)
    for name, size, (x, y) in products:
        p = product(name, size)
        im.paste(p, (x - p.width // 2, y - p.height // 2), p)
    x0 = 110
    d.text((x0, 180), kicker, font=font(FONT_REG, 44), fill=ink)
    d.text((x0, 245), title, font=font(FONT, 150), fill=ink)
    d.text((x0, 440), sub, font=font(FONT_REG, 52), fill=ink)
    f = font(FONT, 46)
    tw = d.textlength(button, font=f)
    d.rounded_rectangle((x0, 560, x0 + tw + 90, 650), radius=45, fill=ink)
    d.text((x0 + 45, 605), button, font=f, fill=bg, anchor="lm")
    im.save(out, quality=90)
    print(out)


OUT.mkdir(exist_ok=True)
banner(
    OUT / "banner-food.jpg",
    bg=(247, 236, 219), accent=(240, 204, 150), ink=(122, 62, 28),
    kicker="活动", title="美食节", sub="糕点小食 尝鲜价", button="去看看 ›",
    products=[("b2adc3fd9b84a289a1be03e8ee400e61.png", 470, (1010, 400)),
              ("9356cc27b22bd47ad43913d13226555f.png", 300, (1250, 600))],
)
banner(
    OUT / "banner-newuser.jpg",
    bg=(180, 40, 45), accent=(206, 78, 72), ink=(255, 246, 236),
    kicker="新用户注册", title="新人专享", sub="首单立减 包邮到家", button="立即注册 ›",
    products=[("8ab2d3287af0cefa2cc539e40600621d.png", 520, (1080, 440))],
)


# 测试用户（AppDevLoginController）的头像：浅色圆底上一个「测」字
av = Image.new("RGB", (240, 240), (244, 236, 226))
d = ImageDraw.Draw(av)
d.ellipse((0, 0, 239, 239), fill=(180, 40, 45))
d.text((120, 114), "测", font=font(FONT, 120), fill=(255, 246, 236), anchor="mm")
av.save(OUT / "avatar.png")
print(OUT / "avatar.png")


# 「新品首发」「人气推荐」顶上的底图（AppGoodsController 的 goods.banner）：750×278rpx，白字叠在上面，所以底要深一点
gb = Image.new("RGB", (1500, 556), (92, 62, 48))
for name, size, (x, y) in [("b2adc3fd9b84a289a1be03e8ee400e61.png", 420, (260, 300)),
                           ("8ab2d3287af0cefa2cc539e40600621d.png", 460, (760, 290)),
                           ("3bec70b85337c3eec182e54380ef7370.png", 420, (1250, 300))]:
    p = product(name, size)
    gb.paste(p, (x - p.width // 2, y - p.height // 2), p)
gb = Image.blend(gb, Image.new("RGB", gb.size, (60, 38, 28)), 0.55)
gb.save(OUT / "banner-goods.jpg", quality=90)
print(OUT / "banner-goods.jpg")
