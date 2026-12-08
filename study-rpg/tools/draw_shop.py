"""ぶきやの陳列棚、カウンター、店員のドット絵。"""
from draw_equipment import OUT, Image, ImageDraw, FAMILIES, icon as gear_icon
from draw_skills import SKILL_IDS, icon as skill_icon

INK = "#453541"
GOLD = "#efd39a"
PALETTES = {
    "gear": ("#9e654f", "#694750", "#ba805c", "#e4ac79", "#624351", "#e3a76f"),
    "skill": ("#527e77", "#3e535b", "#75a297", "#acd0af", "#3d5e66", "#a2c8ae"),
}


def frame(width, height):
    image = Image.new("RGBA", (width, height))
    return image, ImageDraw.Draw(image)


def place(image, item, x, y, radius):
    crop = item.crop(item.getbbox())
    crop.thumbnail((radius, radius), Image.Resampling.NEAREST)
    image.alpha_composite(crop, (x - crop.width // 2, y - crop.height // 2))


def books(d, x, y, colors):
    for i, color in enumerate(colors):
        bx = x + 3 * i
        height = (6, 8, 7, 5)[i % 4]
        d.rectangle((bx, y-height, bx+3, y), fill=color, outline=INK)
        d.point((bx+1, y-height+2), GOLD)


def scroll(d, x, y):
    d.polygon([(x, y+1), (x+3, y-1), (x+13, y-1), (x+15, y+1), (x+14, y+6),
               (x+3, y+6), (x+1, y+5)], fill="#efcf91", outline=INK)
    d.line([(x+3, y+1), (x+12, y+1)], "#fff0c1")
    d.rectangle((x+8, y, x+10, y+6), fill="#a85e65")
    d.point((x+9, y+3), "#f19486")


def rack(shop):
    image, d = frame(80, 45)
    main, dark, trim, light, backing, _ = PALETTES[shop]
    d.ellipse((2, 39, 77, 44), fill=(46, 46, 43, 62))
    d.rectangle((3, 4, 76, 40), fill=main, outline=INK, width=2)
    d.rectangle((7, 7, 72, 37), fill=backing)
    d.rectangle((4, 39, 9, 43), fill=dark, outline=INK)
    d.rectangle((70, 39, 75, 43), fill=dark, outline=INK)
    d.polygon([(0, 4), (5, 0), (74, 0), (79, 4), (79, 7), (0, 7)], fill=trim, outline=INK)
    d.line([(6, 1), (73, 1)], light)
    for y in (7, 23, 39):
        d.rectangle((3, y, 76, y+2), fill=trim)
        d.line([(5, y), (74, y)], light)
        d.line([(3, y+2), (76, y+2)], INK)
    d.line([(5, 8), (5, 38)], trim)
    d.line([(74, 8), (74, 38)], dark)
    if shop == "gear":
        # 商品一覧と同じ輪郭の品を、上下の段に並べる。
        for index, kind in enumerate(FAMILIES):
            x, y = 13 + index % 5 * 13, 15 + index // 5 * 16
            d.line([(x-5, y+6), (x+5, y+6)], trim)
            place(image, gear_icon(kind), x, y, 13)
    else:
        for index, kind in enumerate(SKILL_IDS):
            x, y = 15 + index % 4 * 16, 15 + index // 4 * 16
            d.rectangle((x-6, y-6, x+6, y+7), fill="#ccaf83", outline=INK)
            d.line((x-5, y-5, x+5, y-5), "#f4deab")
            d.point((x, y+6), "#835b68")
            place(image, skill_icon(kind), x, y, 10)
        books(d, 58, 37, ("#a96f7c", "#cf995d", "#7490a5", "#a391b5"))
    return image


def counter(shop):
    image, d = frame(50, 26)
    main, dark, trim, light, backing, _ = PALETTES[shop]
    d.ellipse((0, 20, 49, 25), fill=(45, 45, 44, 62))
    d.polygon([(4, 5), (45, 5), (48, 11), (47, 23), (2, 23), (1, 11)], fill=main, outline=INK)
    d.rectangle((5, 14, 44, 21), fill=dark)
    d.rectangle((7, 15, 42, 21), fill=backing)
    d.rectangle((8, 14, 41, 23), fill=main, outline=INK)
    d.line((10, 15, 39, 15), light)
    d.line((10, 22, 39, 22), dark)
    # 文字でなく、カウンターに武器と開いた本の紋を彫る。
    if shop == "gear":
        d.line([(18, 21), (30, 17)], INK, width=3)
        d.line([(20, 20), (30, 17)], "#f0d6a7")
        d.line([(21, 18), (23, 21)], "#e8b77d", width=2)
        d.point((19, 21), GOLD)
    else:
        d.polygon([(17, 16), (22, 16), (25, 18), (28, 16), (32, 16),
                   (32, 21), (27, 21), (25, 22), (22, 21), (17, 21)], fill="#f1d79e", outline=INK)
        d.line((25, 18, 25, 21), "#967762")
        d.line((19, 18, 22, 18), "#c29a75")
        d.line((28, 18, 30, 18), "#c29a75")
    d.polygon([(4, 4), (45, 4), (49, 9), (49, 13), (0, 13), (0, 9)], fill=trim, outline=INK)
    d.line([(5, 5), (44, 5)], light)
    d.line([(1, 10), (48, 10)], light)
    d.rectangle((35, 2, 44, 8), fill=main, outline=INK)
    d.rectangle((37, 3, 42, 5), fill="#e2d4a8")
    d.point((40, 7), GOLD)
    if shop == "gear":
        d.line([(6, 8), (23, 6)], "#563e48", width=3)
        d.line([(7, 7), (22, 5)], "#c4d6d3", width=2)
        d.line([(8, 6), (20, 5)], "#f1e7c8")
        d.rectangle((6, 6, 7, 9), fill=INK)
    else:
        scroll(d, 6, 3)
        d.line((12, 6, 14, 6), "#9c7462")
    return image


def keeper(shop):
    image, d = frame(32, 32)
    _, shadow, _, light, _, apron = PALETTES[shop]
    skin, shade = ("#d9a275", "#ba7e65") if shop == "gear" else ("#f1c19a", "#cb8c79")
    hair, sheen = ("#5b453e", "#89644e") if shop == "gear" else ("#514256", "#775872")
    d.ellipse((9, 27, 23, 30), fill=(45, 45, 44, 58))
    for x in (11, 17):
        d.rectangle((x, 22, x+4, 28), fill=shadow, outline=INK)
        d.line((x+1, 27, x+3, 27), "#c5bfac")
    d.polygon([(11, 14), (21, 14), (24, 18), (23, 23), (21, 22), (21, 25),
               (11, 25), (11, 22), (9, 23), (8, 18)], fill=shadow, outline=INK)
    d.rectangle((12, 17, 20, 24), fill=apron, outline=INK)
    d.line((13, 16, 12, 19), light)
    d.line((19, 16, 20, 19), light)
    d.line((14, 22, 18, 22), shadow)
    d.rectangle((9, 20, 11, 22), fill=skin)
    d.rectangle((21, 20, 23, 22), fill=skin)
    if shop == "skill":
        d.ellipse((18, 3, 24, 10), fill=hair, outline=INK)
        d.point((22, 5), sheen)
    d.rounded_rectangle((9, 5, 23, 16), radius=4, fill=skin, outline=INK)
    d.polygon([(8, 10), (9, 6), (13, 3), (19, 3), (23, 6), (24, 10), (20, 11), (18, 8),
               (15, 10), (12, 9), (10, 12)], fill=hair, outline=INK)
    d.line((12, 5, 18, 5), sheen)
    if shop == "gear":
        d.line((11, 7, 21, 7), apron)
        d.line((12, 13, 20, 13), shade)
        d.line((14, 14, 18, 14), hair)
    else:
        d.rectangle((11, 10, 14, 12), outline=INK)
        d.rectangle((17, 10, 20, 12), outline=INK)
        d.line((14, 11, 17, 11), INK)
        d.line((14, 14, 17, 14), shade)
    d.point((13, 11), INK)
    d.point((19, 11), INK)
    return image


if __name__ == "__main__":
    for shop in PALETTES:
        for name, painter in (("rack", rack), ("counter", counter), ("keeper", keeper)):
            painter(shop).save(OUT / f"shop-{shop}-{name}.png", optimize=True)
