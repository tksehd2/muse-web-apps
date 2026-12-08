"""わざと属性の透過ドット絵。店頭・一覧・発動時で同じ絵を使う。"""
from draw_equipment import OUT, Image, ImageDraw

SKILL_IDS = ("spark", "wave", "petal", "heal", "sun", "tide", "bloom")
ELEMENT_IDS = ("fire", "water", "grass")
INK = "#343549"


def icon(kind):
    image = Image.new("RGBA", (24, 24))
    d = ImageDraw.Draw(image)

    def poly(points, color):
        d.polygon(points, fill=color, outline=INK)

    def petal(x, y, light, dark):
        poly([(x-4, y+3), (x-4, y), (x-1, y-3), (x+4, y-4),
              (x+3, y+1), (x+1, y+4), (x-2, y+5)], dark)
        d.line([(x-2, y+2), (x, y), (x+2, y-2)], light)

    if kind == "spark":
        poly([(3, 20), (3, 17), (12, 8), (11, 6), (21, 3), (22, 4),
              (19, 14), (17, 11), (7, 21)], "#e27c54")
        d.line([(5, 18), (16, 8), (19, 6)], "#ffdfa1", width=2)
        d.line([(8, 21), (11, 19), (16, 17)], "#f09c64")
        d.rectangle((3, 11, 4, 12), "#f5c176")
        d.point((12, 3), "#ffdc9a")
    elif kind in ("wave", "tide"):
        poly([(2, 17), (5, 14), (6, 9), (10, 5), (15, 4), (19, 6), (21, 10), (18, 12),
              (15, 9), (12, 10), (11, 13), (17, 14), (21, 13), (22, 16),
              (19, 20), (7, 21), (3, 20)], "#4b93b5")
        d.line([(5, 15), (7, 9), (10, 7), (15, 6), (18, 7), (20, 10)], "#d5f6e4", width=2)
        d.line([(5, 18), (10, 17), (14, 18), (19, 16)], "#82cfe0", width=2)
        if kind == "tide":
            poly([(2, 19), (6, 18), (10, 14), (13, 15), (15, 17), (19, 16),
                  (22, 18), (20, 21), (6, 22)], "#4eb3c6")
            d.line([(4, 20), (8, 18), (11, 16), (15, 19), (20, 18)], "#d8f8ed", width=2)
            d.rectangle((19, 3, 20, 4), "#84c6e1")
            d.point((22, 6), "#ddf7eb")
    elif kind == "petal":
        petal(13, 10, "#ffe5b9", "#d986a0")
        petal(7, 16, "#dce89d", "#85ae7b")
        d.line([(9, 20), (15, 19), (20, 15), (21, 12)], "#b4e6ad", width=2)
        d.line([(14, 21), (19, 19), (22, 16)], "#6b9c78")
        d.point((19, 5), "#ffd9ae")
    elif kind == "heal":
        poly([(7, 20), (3, 16), (3, 11), (6, 8), (10, 9), (12, 11), (15, 8),
              (19, 8), (22, 12), (21, 16), (16, 21), (12, 22)], "#7eb88c")
        d.line([(5, 13), (5, 11), (8, 10)], "#beebac", width=2)
        d.rectangle((10, 11, 13, 18), "#fff3c2")
        d.rectangle((8, 13, 15, 16), "#fff3c2")
        d.line([(18, 3), (18, 7)], "#f0d995")
        d.line([(16, 5), (20, 5)], "#f0d995")
    elif kind == "sun":
        poly([(12, 1), (14, 5), (17, 3), (17, 7), (22, 7), (20, 11),
              (23, 13), (19, 15), (20, 20), (16, 19), (13, 22), (10, 19),
              (5, 21), (6, 17), (2, 16), (5, 13), (1, 10), (6, 8), (5, 4), (10, 6)], "#e89955")
        d.ellipse((5, 5, 19, 19), fill="#ecab5d", outline=INK)
        d.ellipse((7, 6, 17, 17), fill="#ffd67f")
        d.ellipse((9, 8, 15, 14), fill="#fff2ad")
        d.arc((6, 6, 18, 18), 182, 306, fill="#fff6c3", width=2)
    elif kind == "bloom":
        for x, y, light, dark in [(8, 7, "#ffd6ca", "#cb7796"), (15, 7, "#ffe4ca", "#da8b9d"),
                                   (17, 14, "#ffe1cc", "#cf7d9b"), (9, 15, "#ffdfb5", "#c9809c")]:
            petal(x, y, light, dark)
        d.ellipse((9, 9, 15, 15), fill="#ecc164", outline=INK)
        d.point((11, 11), "#fff4b8")
        d.line([(12, 18), (14, 21), (19, 19), (22, 15)], "#aadca3", width=2)
        d.point((3, 4), "#f6dfb8")
        d.point((20, 6), "#f5a8ae")
    elif kind == "fire":
        poly([(12, 2), (16, 7), (16, 10), (20, 8), (21, 14), (19, 19),
              (16, 21), (8, 21), (4, 18), (3, 13), (7, 8), (7, 12), (10, 9)], "#e47e50")
        d.polygon([(8, 17), (9, 14), (12, 10), (14, 14), (16, 13), (17, 18),
                   (14, 20), (10, 20)], "#ffd281")
        d.point((12, 16), "#fff0b3")
    elif kind == "water":
        poly([(12, 2), (15, 7), (19, 11), (21, 15), (19, 19), (16, 21),
              (8, 21), (5, 19), (3, 15), (5, 11), (9, 7)], "#589fc1")
        d.line([(7, 15), (8, 12), (11, 9)], "#c4eff0", width=2)
        d.line([(8, 18), (12, 19), (16, 18)], "#8dd0da")
    elif kind == "grass":
        petal(10, 13, "#d9eea1", "#7ca56c")
        petal(16, 9, "#d9eea1", "#96bf76")
        d.line([(5, 21), (10, 16), (15, 12), (19, 7)], "#b7da88", width=2)
    else:
        raise KeyError(kind)
    return image


if __name__ == "__main__":
    for prefix, ids in (("skill", SKILL_IDS), ("element", ELEMENT_IDS)):
        for kind in ids:
            icon(kind).save(OUT / f"{prefix}-{kind}-icon.png", optimize=True)
