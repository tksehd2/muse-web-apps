"""小さな家、家具、足元の魔法陣を描く。"""
import math
from draw_equipment import OUT, Image, ImageDraw

INK = "#353747"


def frame(w, h):
    image = Image.new("RGBA", (w, h))
    return image, ImageDraw.Draw(image)


def house():
    image, d = frame(80, 64)
    d.ellipse((5, 56, 76, 63), fill=(50, 53, 58, 70))
    d.rectangle((12, 26, 68, 58), fill="#f1d9ab", outline=INK, width=2)
    for y in range(33, 56, 4):
        d.line((14, y, 65, y), "#d6b892")
    d.rectangle((14, 49, 66, 56), fill="#b68e72")
    d.polygon([(6, 27), (15, 11), (39, 2), (64, 11), (74, 27), (74, 30), (6, 30)], fill="#6b9c8d", outline=INK)
    d.line([(15, 12), (39, 3), (64, 12)], "#b4cbb1", width=2)
    for y, a, b in [(13, 16, 63), (18, 13, 66), (23, 10, 70), (28, 7, 73)]:
        d.line((a, y, b, y), "#4d766c")
        for x in range(a + 6, b, 7):
            d.line((x, y - 3, x - 1, y - 1), "#81ae98")
    d.rectangle((7, 29, 73, 31), fill="#4c4651")
    d.rectangle((31, 35, 48, 58), fill="#a47360", outline=INK, width=2)
    d.rectangle((34, 38, 45, 54), fill="#bf8c6b", outline="#825d59")
    d.point((43, 48), "#ffe2a0")
    for x in (15, 52):
        d.rectangle((x, 37, x+12, 49), fill="#7398af", outline=INK, width=2)
        d.rectangle((x+3, 39, x+8, 46), fill="#a4ceca")
        d.line((x+6, 39, x+6, 47), INK)
    d.rectangle((27, 56, 53, 59), fill="#c3b0a1", outline=INK)
    d.rectangle((23, 59, 56, 62), fill="#9b918d", outline=INK)
    return image


def sign(inside):
    image, d = frame(33 if inside else 37, 20 if inside else 14)
    w, h = image.size
    if inside:
        d.rectangle((6, 10, 8, 18), fill="#8c665d", outline=INK)
        d.rectangle((w-9, 10, w-7, 18), fill="#8c665d", outline=INK)
    d.rounded_rectangle((0, 1, w-1, 13), radius=2, fill="#edce8f", outline=INK)
    d.line((3, 2, w-4, 2), "#fff0c9")
    if inside:
        for x in (9, 16):
            for y in (4, 8):
                d.rectangle((x, y, x+5, y+3), fill="#727b79", outline="#475666")
        d.rectangle((17, 9, 20, 10), fill="#e79f70")
    else:
        d.polygon([(10, 7), (18, 3), (26, 7), (25, 12), (11, 12)], fill="#679584", outline=INK)
        d.rectangle((16, 8, 20, 12), fill="#ba8569", outline=INK)
    return image


def furniture(id):
    w, h = {"flower-pot": (16, 22), "patch-rug": (32, 15), "map-desk": (32, 35),
            "glass-shelf": (32, 28), "star-fountain": (32, 35)}[id]
    image, d = frame(w, h)
    d.ellipse((1, h-6, w-2, h-1), fill=(56, 41, 50, 70))
    if id == "flower-pot":
        d.polygon([(3, 13), (12, 13), (11, 20), (5, 20)], fill="#bc7b66", outline=INK)
        d.line((7, 14, 8, 5), "#43786a", width=2)
        d.polygon([(2, 8), (6, 8), (8, 13), (4, 11)], fill="#7fa777", outline=INK)
        d.ellipse((4, 2, 11, 9), fill="#e38fab", outline=INK)
        d.rectangle((7, 5, 8, 6), fill="#ffd381")
    elif id == "patch-rug":
        d.rounded_rectangle((0, 1, 31, 12), 2, fill="#8a75a4", outline=INK)
        d.rectangle((2, 3, 29, 10), outline="#ecb8a0")
        for x in range(5, 29, 7):
            d.polygon([(x, 6), (x+2, 4), (x+4, 6), (x+2, 9)], fill="#e7b586")
    elif id == "map-desk":
        for x in (3, 24):
            d.rectangle((x, 19, x+4, 32), fill="#9a6956", outline=INK)
        d.rectangle((3, 22, 28, 27), fill="#805959", outline=INK)
        d.polygon([(4, 10), (25, 10), (31, 18), (30, 23), (1, 23), (0, 18)], fill="#c9976d", outline=INK)
        d.line((2, 19, 28, 19), "#f7ca8a")
        d.polygon([(9, 13), (21, 12), (24, 17), (8, 18)], fill="#f5dbaa", outline="#775f60")
        d.line([(11, 15), (15, 14), (17, 16), (21, 14)], "#9b8d72")
        d.rectangle((24, 8, 27, 13), fill="#658395", outline=INK)
    elif id == "glass-shelf":
        d.rectangle((2, 5, 29, 25), fill="#729b99", outline=INK)
        d.rectangle((5, 8, 26, 21), fill="#4e586a", outline=INK)
        for x, color in [(7, "#a1d5dd"), (14, "#f3c991"), (21, "#c8aedb")]:
            d.polygon([(x, 19), (x, 14), (x+2, 10), (x+4, 14), (x+4, 19)], fill=color, outline="#41516a")
            d.point((x+1, 14), "#eaf6e6")
        d.line((4, 23, 27, 23), "#b0d2bf")
    else:
        d.ellipse((1, 16, 31, 32), fill="#798aab", outline=INK, width=2)
        d.ellipse((4, 17, 28, 29), fill="#4c748d", outline="#c7d6ca")
        d.arc((6, 18, 26, 27), 10, 310, fill="#9cd9d6")
        d.polygon([(15, 3), (18, 10), (24, 12), (19, 16), (20, 22), (15, 19),
                   (10, 22), (11, 16), (6, 12), (12, 10)], fill="#edbf71", outline=INK)
        d.line([(15, 7), (15, 16)], "#fff2bd")
        d.point((23, 6), "#fff2bd")
        d.point((6, 8), "#a5e5e0")
    return image


def circle(index):
    image, d = frame(40, 24)
    d.ellipse((2, 4, 37, 21), outline=(144, 100, 201, 170), width=2)
    d.ellipse((5, 6, 34, 19), outline=(204, 188, 248, 200))
    for i in range(8):
        angle = (i * 8 + index) * math.tau / 64
        x, y = round(19.5 + 13 * math.cos(angle)), round(12.5 + 5 * math.sin(angle))
        d.point((x, y), "#e1ccff")
        if i % 2 == 0:
            d.point((x, y - 1), "#b1e2f2")
    d.line((16, 12, 23, 12), "#d8bdff")
    return image


if __name__ == "__main__":
    house().save(OUT / "house-starter.png", optimize=True)
    sign(False).save(OUT / "home-sign.png", optimize=True)
    sign(True).save(OUT / "home-plaque.png", optimize=True)
    for id in ("flower-pot", "patch-rug", "map-desk", "glass-shelf", "star-fountain"):
        furniture(id).save(OUT / f"decor-{id}.png", optimize=True)
    sheet = Image.new("RGBA", (40 * 8, 24))
    for index in range(8):
        sheet.paste(circle(index), (40 * index, 0))
    sheet.save(OUT / "magic-circle.png", optimize=True)
    circle(0).save(OUT / "decor-magic-circle.png", optimize=True)
