"""一丁目のオリジナルドット素材と効果音を決定的に生成する。"""
import math
import random
import struct
import sys
import wave
from pathlib import Path
from actor_pose import human_pose

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image, ImageDraw

OUT = ROOT / "public" / "art"
OUT.mkdir(parents=True, exist_ok=True)
INK = "#302b40"
PAD, MAP_W, MAP_H = 256, 352, 240


def canvas(w, h, bg=None):
    image = Image.new("RGBA", (w, h), bg)
    return image, ImageDraw.Draw(image)


def save(image, name):
    image.save(OUT / f"{name}.png", optimize=True)


def tile(i):
    grass = ["#abc677", "#acc977", "#a5c170"]
    stone = ["#e5cfb7", "#e8d4bc", "#e1cab0"]
    wood = ["#d3a174", "#bdc7ad", "#cea9a2"]
    quay = ["#cfcbc3", "#d2cec7", "#c9c6be"]
    colors = grass + stone + ["#257c85"] * 4 + wood + quay
    base = colors[i]
    image, d = canvas(16, 16, base)
    r = random.Random(i)
    if i < 3:
        for n in range((1, 3, 6)[i]):
            x, y = r.randrange(1, 13), r.randrange(1, 14)
            d.line([(x, y + 1), (x + 2, y + 1)], "#9eba6c")
            d.point((x + 1, y), "#91af64")
            if n % 2 == 0:
                d.point((x + 2, y - 1), "#bfd486")
    elif i < 6:
        d.line([(0, 15), (15, 15), (15, 0)], "#c6b19f")
        d.line([(1, 0), (13, 0)], "#f0dec8")
        d.line([(0, 1), (0, 13)], "#ebd8c1")
        for _ in range((2, 5, 9)[i - 3]):
            x, y = r.randrange(2, 13), r.randrange(2, 14)
            d.line([(x, y), (x + r.choice((0, 1, 2)), y)], "#d8c2a9")
            d.point((x, y + 1), "#ead7bf")
    elif i < 10:
        a = i - 6
        d.line([(1 + a, 4), (6 + a, 4)], "#479ba1")
        d.line([(9 - a, 10 + a % 2), (14 - a, 10 + a % 2)], "#348e98")
        d.line([(3 + a, 3), (4 + a, 3)], "#60b2b0")
        if a % 2 == 1:
            d.line([(1, 13), (3, 13)], "#348e98")
    elif i < 13:
        lines = ["#c88c5d", "#9fac96", "#bd9189"]
        c = lines[i - 10]
        for y in (0, 7, 15):
            d.line([(0, y), (15, y)], c)
        for x, y in [(6, 1), (12, 8)]:
            d.line([(x, y), (x, y + 6)], c)
    else:
        d.line([(0, 15), (15, 15), (15, 0)], "#aeadab")
        d.line([(1, 0), (13, 0)], "#e1dcd3")
        for _ in range(i - 11):
            x, y = r.randrange(2, 13), r.randrange(2, 13)
            d.line([(x, y), (x + r.choice((0, 1, 2)), y)], "#c0bdb7")
            d.point((x + 1, y + 1), "#dcd7cf")
    return image


tiles, _ = canvas(16 * 16, 16)
for index in range(16):
    tiles.alpha_composite(tile(index), (index * 16, 0))
save(tiles, "tiles")


def house(variant):
    trim, roof, lit, facade = [
        ("#a76353", "#ce856a", "#e4a080", "#fce6c9"),
        ("#415f72", "#638798", "#83a8b0", "#eae8d4"),
        ("#757252", "#9c9d71", "#bbbd8d", "#f3debd"),
        ("#655c68", "#7f7984", "#a198a2", "#eee0cf"),
    ][variant]
    edges, shade = "#534b50", "#c5af90"
    r = random.Random(109 + variant)
    image, d = canvas(80, 64)
    d.polygon([(4, 53), (13, 49), (69, 47), (79, 54), (79, 58), (75, 61), (17, 61), (3, 58)], (48, 61, 49, 54))
    d.rectangle((5, 23, 73, 55), facade, edges)
    d.rectangle((6, 29, 72, 33), shade)
    d.rectangle((68, 30, 72, 53), shade)
    d.rectangle((6, 52, 72, 56), "#a49d8e")
    d.line([(8, 53), (70, 53)], "#d4c4ad")
    for x in (11, 25, 54, 64):
        d.line([(x, 54), (x, 55)], "#8f8881")
    roof_y = 3 if variant in (0, 3) else 7
    d.polygon([(0, 26), (7, roof_y + 5), (14, roof_y), (66, roof_y),
               (72, roof_y + 5), (79, 26), (78, 30), (1, 30)], fill=edges)
    for y in range(roof_y + 1, 26):
        left = int(13 * (26 - y) / (26 - roof_y)) + 1
        d.line([(left, y), (79 - left, y)], trim if (y - roof_y) % 5 == 0 else roof)
        if (y - roof_y) % 5 == 2:
            for x in range(left + 2 + ((y // 5) % 2) * 4, 77 - left, 9):
                d.line([(x, y), (x + r.randrange(2, 7), y)], lit)
        if (y - roof_y) % 5 in (3, 4):
            for x in range(left + 6 + ((y // 5) % 2) * 5, 77 - left, 9):
                d.point((x, y), trim)
    d.rectangle((2, 26, 77, 28), trim)
    d.line([(4, 26), (75, 26)], lit)
    if variant == 1:
        d.rectangle((5, 32, 9, 52), "#8c9b98")
        d.line([(6, 33), (6, 50)], "#e2decb")
    if variant == 3:
        d.rectangle((53, 4, 68, 11), trim, edges)
        d.line([(54, 5), (66, 5)], lit)
    d.rectangle((30, 33, 49, 36), lit, edges)
    d.rectangle((30, 36, 49, 55), shade, edges)
    d.rectangle((33, 38, 46, 54), "#75615a", "#564947")
    d.rectangle((35, 40, 44, 45), "#adc4bb", "#574f52")
    d.line([(39, 40), (39, 44)], "#727e78")
    d.line([(43, 49), (44, 49)], "#f8cb73")
    d.rectangle((29, 56, 50, 58), "#b0a39a", edges)
    d.rectangle((27, 59, 52, 60), "#c0b3a2")
    for x, width in [(10, 14), (54, 14)]:
        if variant == 1 and x > 50:
            width = 12
        d.rectangle((x, 36, x + width, 47), "#4f5c65", edges)
        d.rectangle((x + 2, 38, x + width - 2, 45), "#79a9b6")
        d.polygon([(x + 2, 43), (x + 6, 38), (x + 10, 38), (x + 5, 45)], "#b7d4cf")
        d.line([(x + width // 2, 38), (x + width // 2, 46)], "#5e7480")
        d.line([(x - 1, 48), (x + width + 1, 48)], shade)
        if variant in (0, 2, 3):
            d.rectangle((x, 49, x + width, 53), "#9e765c", edges)
            for k in range(x + 1, x + width - 1, 3):
                d.rectangle((k, 48 - r.randrange(0, 2), k + 2, 50), "#689460")
                d.point((k + 1, 47), "#ed9d91" if variant == 2 else "#c0c87e")
    return image


for index in range(4):
    save(house(index), f"house-{index}")


def prop(name):
    sizes = {"tree": (38, 43), "tree-gold": (38, 43), "bed": (20, 25), "table": (23, 19), "shelf": (19, 24), "lamp": (12, 27)}
    image, d = canvas(*sizes.get(name, (20, 18)))
    w, h = image.size
    if name != "flowers":
        d.ellipse((2, h - 6, w - 2, h - 1), (53, 57, 48, 72))
    if name in ("tree", "tree-gold"):
        shades = ("#375547", "#487a55", "#689459", "#90ae5d", "#bed077") if name == "tree" else (
            "#53614a", "#718453", "#9aa355", "#bcad57", "#d9cb77")
        dark, deep, mid, lit, fleck = shades
        d.polygon([(11, 38), (15, 34), (16, 23), (22, 22), (23, 34), (27, 37), (24, 39),
                   (21, 38), (18, 36), (16, 39)], "#806551", "#524c43")
        d.line([(18, 27), (18, 33), (15, 37)], "#c49d70")
        d.line([(21, 29), (21, 35), (23, 37)], "#665242")
        d.polygon([(3, 21), (3, 15), (6, 15), (6, 10), (9, 10), (9, 7), (14, 7), (14, 4),
                   (20, 4), (20, 2), (25, 2), (25, 5), (30, 5), (30, 8), (33, 8), (33, 13),
                   (36, 13), (36, 21), (34, 21), (34, 25), (30, 25), (30, 28), (24, 28),
                   (24, 31), (17, 31), (17, 29), (10, 29), (10, 26), (6, 26), (6, 23)], deep, dark)
        for pts in [
            [(5, 16), (8, 16), (8, 12), (12, 12), (12, 9), (17, 9), (17, 12), (20, 13), (20, 18), (16, 18), (16, 22), (9, 22), (9, 20), (5, 20)],
            [(14, 9), (15, 6), (22, 6), (22, 4), (25, 4), (25, 7), (28, 7), (28, 11), (32, 11), (32, 16), (27, 16), (27, 20), (23, 20), (23, 15), (18, 15), (18, 12)],
            [(23, 19), (27, 19), (27, 16), (34, 16), (34, 20), (31, 20), (31, 24), (25, 24), (25, 27), (21, 27), (21, 23)],
            [(9, 23), (14, 22), (17, 19), (19, 22), (19, 25), (23, 25), (23, 28), (20, 29), (16, 27), (11, 27)],
        ]:
            d.polygon(pts, mid)
        for x, y, size in [(9, 15, 4), (12, 12, 4), (17, 8, 5), (21, 7, 4), (24, 11, 5), (27, 18, 5), (14, 23, 5)]:
            d.rectangle((x, y, x + size, y + 2), lit)
            d.line([(x + 1, y - 1), (x + size - 1, y - 1)], fleck)
        if name == "tree-gold":
            image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    elif name == "flowers":
        for x, y, shade in [(4, 11, "#ed959d"), (10, 8, "#f6cd70"), (14, 12, "#f294a2")]:
            d.line([(x, y), (x, y + 4), (x + 2, y + 3)], "#537e51")
            d.rectangle((x - 1, y - 1, x + 1, y + 1), shade)
            d.point((x, y), "#fff0c3")
    elif name == "bench":
        for x in (3, 15):
            d.rectangle((x, 7, x + 2, 15), "#59474d")
        d.rectangle((1, 4, 18, 8), "#c97850", INK)
        d.rectangle((1, 9, 18, 12), "#ebac68", INK)
        d.line([(2, 5), (17, 5)], "#efb16f")
    elif name == "lamp":
        d.rectangle((5, 8, 7, 24), "#4c535d", INK)
        d.polygon([(1, 5), (5, 2), (8, 2), (10, 5), (9, 11), (2, 11)], "#fff1ad", INK)
        d.rectangle((4, 6, 7, 9), "#fade82")
        d.line([(6, 12), (6, 22)], "#767d79")
    elif name == "sign":
        d.rectangle((8, 6, 11, 15), "#ab6b4d", INK)
        d.rectangle((2, 3, 17, 10), "#e8ac71", INK)
        d.line([(5, 5), (14, 5)], "#9e6354")
        d.line([(6, 7), (12, 7)], "#9e6354")
    elif name in ("chest", "chest-open"):
        d.rectangle((2, 7, 17, 15), "#c77b4c", INK)
        d.rectangle((4, 9, 15, 13), "#955c50")
        if name == "chest":
            d.rounded_rectangle((2, 4, 17, 10), radius=2, fill="#ebac54", outline=INK)
            d.line([(4, 6), (15, 6)], "#ffe191")
            d.rectangle((8, 8, 11, 12), "#ffcc63", INK)
        else:
            d.polygon([(2, 7), (2, 2), (15, 2), (17, 7)], "#bb744b", INK)
            d.rectangle((4, 7, 15, 9), "#392b3e")
    elif name == "bed":
        d.rounded_rectangle((2, 1, 17, 22), radius=2, fill="#b87959", outline=INK)
        d.rectangle((4, 4, 15, 19), "#7189ac", INK)
        d.rectangle((5, 5, 14, 8), "#fff0cf")
        d.rectangle((5, 11, 14, 17), "#8ab4bc")
        d.line([(5, 11), (14, 11)], "#c2d5ca")
    elif name == "shelf":
        d.rectangle((2, 2, 16, 20), "#9f6251", INK)
        for y in (4, 11):
            d.rectangle((4, y, 14, y + 5), "#513e47")
            for x, c in [(4, "#e4936d"), (7, "#7babaa"), (11, "#e9c77c")]:
                d.rectangle((x, y + 1, x + 1, y + 4), c)
    elif name == "table":
        d.rectangle((4, 8, 6, 16), "#7c4f43", INK)
        d.rectangle((16, 8, 18, 16), "#7c4f43", INK)
        d.rounded_rectangle((2, 3, 20, 12), radius=2, fill="#c38358", outline=INK)
        d.line([(5, 5), (17, 5)], "#e6ad69")
        d.rectangle((9, 6, 14, 10), "#e2ded1")
    elif name == "plant":
        d.polygon([(6, 10), (14, 10), (12, 15), (8, 15)], "#c98358", INK)
        d.line([(10, 11), (10, 4)], "#395f4d")
        d.ellipse((5, 4, 9, 8), "#529058")
        d.ellipse((10, 3, 15, 6), "#7eb56f")
        d.ellipse((8, 1, 12, 4), "#a6bf74")
    return image


for name in ("tree", "tree-gold", "flowers", "bench", "lamp", "sign", "chest", "chest-open", "bed", "shelf", "table", "plant"):
    save(prop(name), name)


def river_fish():
    image, d = canvas(24, 16)
    ink = "#293e48"
    d.polygon([(7, 6), (3, 3), (1, 3), (3, 8), (1, 12), (3, 12), (8, 10)], "#d25d58", ink)
    d.polygon([(8, 7), (9, 4), (12, 2), (15, 3), (15, 5)], "#dd7159", ink)
    d.polygon([(5, 7), (8, 5), (14, 4), (18, 5), (22, 7), (23, 9), (20, 11),
               (16, 12), (10, 12), (7, 10)], "#f5ba6b", ink)
    d.line([(9, 10), (13, 11), (18, 10), (20, 9)], "#fa715b", width=2)
    d.line([(8, 7), (12, 6), (16, 6), (17, 7)], "#ffdfa0")
    d.polygon([(10, 8), (13, 9), (12, 12), (9, 11)], "#d97854")
    d.rectangle((18, 7, 19, 8), "#263744")
    d.point((18, 7), "#fff4cf")
    return image


def fish_feed_spot():
    image, d = canvas(16, 12)
    d.ellipse((2, 6, 14, 10), (65, 70, 69, 65))
    d.polygon([(2, 4), (4, 3), (12, 3), (14, 4), (14, 7), (12, 9), (4, 9), (2, 7)], "#71857d", "#495e61")
    d.rectangle((4, 4, 12, 6), "#e1d4ae")
    d.line([(5, 7), (11, 7)], "#9daad0")
    for x, y in [(5, 5), (8, 4), (9, 6), (11, 5)]:
        d.point((x, y), "#98694b")
    return image


def weapon_shop_sign():
    image, d = canvas(41, 14)
    d.rounded_rectangle((0, 0, 40, 13), radius=2, fill="#f7dfa5", outline="#423739")
    d.line((2, 1, 38, 1), "#fff2ce")
    d.line((2, 12, 38, 12), "#ba8a5b")
    # 刃とひらがなが、近づかなくても青い屋根の前で読める看板。
    d.polygon([(3, 10), (9, 4), (12, 3), (11, 6), (5, 11)], "#7da5ad", "#344951")
    d.line((4, 8, 7, 11), "#344951")
    d.point((9, 5), "#effcf0")
    letters = (
        (".###.#.", "....###", "...#...", "..#..#.", "...#..#", "#...#.#", ".###..."),  # ぶ
        ("...#...", ".#####.", "...#...", "#######", "....#..", ".#.....", "..####."),  # き
        ("...#...", ".#.###.", "..##..#", "###...#", "..#..#.", "...#...", "...#..."),  # や
    )
    for index, letter in enumerate(letters):
        for y, row in enumerate(letter):
            for x, dot in enumerate(row):
                if dot == "#":
                    d.point((15 + 8 * index + x, 3 + y), "#354848")
    return image


save(river_fish(), "river-fish")
save(fish_feed_spot(), "fish-feed-spot")
save(weapon_shop_sign(), "weapon-shop-sign")


def human(actor, direction, motion, f):
    image, d = canvas(32, 32)
    shirt, shade, hair, accessory = {
        "hero": ("#4a8ac1", "#325b92", "#363247", "#f2ae52"),
        "hero-female": ("#8373ab", "#5d5487", "#554052", "#70bbb6"),
        "guide": ("#b07794", "#845971", "#624f4a", "#f4d386"),
        "rival": ("#d36f61", "#a4525a", "#574039", "#78b3a9"),
    }[actor]
    side = direction in (2, 3)
    behind = direction == 0
    bob, reach, cast = human_pose(motion, f)
    back = 10 if side else 11
    if behind or side:
        d.rounded_rectangle((back - 2, 17 + bob, back + 6, 24 + bob), radius=2, fill=accessory, outline=INK)
        d.line([(back, 21 + bob), (back + 4, 21 + bob)], "#b4784c")
    step_a = (0, 1, 2, 1, 0, -1, -2, -1)[f] if motion == 1 else 0
    step_b = -step_a
    for x, step in [(11, step_a), (17, step_b)]:
        d.rectangle((x, 22 + bob, x + 3, 27 + step), "#566080", INK)
        d.rectangle((x, 26 + step, x + 4, 28 + step), "#e5d8ba", INK)
    d.rounded_rectangle((11, 14 + bob, 21, 24 + bob), radius=2, fill=shirt, outline=INK)
    d.line([(13, 22 + bob), (20, 22 + bob)], shade)
    d.line([(12, 16 + bob), (14, 17 + bob)], "#dcd4bc")
    if behind:
        d.rounded_rectangle((12, 16 + bob, 20, 24 + bob), radius=2, fill=accessory, outline=INK)
        d.line([(14, 18 + bob), (18, 18 + bob)], "#f8d899")
        d.line([(14, 22 + bob), (18, 22 + bob)], "#9b7267")
    elif side:
        d.line([(10, 18 + bob), (10, 22 + bob)], "#ffe09e" if actor == "hero" else accessory)
    if not behind and not side:
        d.line([(16, 17 + bob), (16, 22 + bob)], "#dae1cc")
    d.rectangle((10, 17 + bob, 12, 22 + bob - cast // 2), shade, INK)
    d.line([(20, 18 + bob), (22 + reach, 20 + bob - cast)], shirt, width=3)
    d.rectangle((21 + reach, 20 + bob - cast, 22 + reach, 21 + bob - cast), "#f1c596")
    d.rounded_rectangle((9, 5 + bob, 22, 16 + bob), radius=4, fill="#f2c799", outline=INK)
    d.polygon([(8, 10 + bob), (9, 6 + bob), (12, 4 + bob), (19, 4 + bob), (22, 7 + bob),
               (23, 10 + bob), (21, 12 + bob), (19, 10 + bob), (16, 11 + bob), (15, 9 + bob),
               (13, 12 + bob), (11, 12 + bob), (10, 13 + bob)], fill=hair, outline=INK)
    d.line([(12, 6 + bob), (17, 6 + bob)], "#715a5c")
    d.line([(10, 8 + bob), (13, 7 + bob), (15, 8 + bob)], "#564653")
    if behind:
        d.rectangle((10, 9 + bob, 21, 14 + bob), hair)
        d.line([(13, 15 + bob), (19, 15 + bob)], hair)
    elif side:
        d.point((20, 11 + bob), "#fff3d0")
        d.line([(19, 11 + bob), (19, 13 + bob)], "#3a333f")
        d.line([(17, 14 + bob), (19, 14 + bob)], "#da987e")
        d.point((20, 15 + bob), "#ae7468")
    else:
        for x in (13, 19):
            d.line([(x, 11 + bob), (x, 12 + bob if f == 6 and motion == 0 else 13 + bob)], INK)
        d.line([(15, 14 + bob), (17, 14 + bob)], "#ae7366")
    if actor == "hero-female":
        # 髪とリボンだけ輪郭を変え、装備の頭・胴・手の基準点は保つ。
        d.polygon([(10, 9+bob), (8, 11+bob), (7, 15+bob), (8, 19+bob), (12, 18+bob),
                   (12, 15+bob), (11, 12+bob)], fill=hair, outline=INK)
        d.line([(9, 12+bob), (9, 16+bob), (10, 17+bob)], "#865c70")
        d.rectangle((7, 10+bob, 11, 12+bob), "#e4969a", INK)
        d.point((9, 10+bob), "#f9c399")
        if behind:
            d.line([(12, 14+bob), (18, 14+bob)], "#76596e")
    if direction == 2:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return image


def monster(name, motion, f):
    image, d = canvas(32, 32)
    main, light, dark = ("#56bec2", "#b3e0d1", "#38888f") if name == "droplet" else ("#99b967", "#d1d777", "#678951")
    bounce = (0, 0, -1, -2, -2, -1, 0, 0)[f] if not motion else (0, -1, -3, -4, -3, -2, -1, 0)[f]
    d.ellipse((7, 22 + bounce, 13, 27 + bounce), dark, INK)
    d.ellipse((19, 22 + bounce, 25, 27 + bounce), dark, INK)
    if name == "droplet":
        d.polygon([(15, 3 + bounce), (19, 9 + bounce), (23, 13 + bounce), (25, 17 + bounce),
                   (24, 22 + bounce), (20, 25 + bounce), (11, 25 + bounce), (7, 22 + bounce),
                   (6, 17 + bounce), (8, 12 + bounce), (12, 8 + bounce)], fill=main, outline=INK)
        d.line([(13, 9 + bounce), (10, 13 + bounce), (9, 15 + bounce)], light, width=2)
        d.line([(15, 10 + bounce), (13, 12 + bounce), (11, 16 + bounce)], "#83d7cb")
        d.line([(9, 21 + bounce), (11, 23 + bounce), (19, 23 + bounce), (22, 20 + bounce)], dark, width=2)
    else:
        d.ellipse((6, 9 + bounce, 25, 25 + bounce), main, INK)
        d.polygon([(15, 12 + bounce), (13, 6 + bounce), (20, 5 + bounce), (24, 2 + bounce),
                   (25, 6 + bounce), (21, 11 + bounce)], fill=dark, outline=INK)
        d.line([(16, 10 + bounce), (22, 6 + bounce)], light)
        d.line([(9, 17 + bounce), (11, 14 + bounce), (14, 13 + bounce)], light, width=2)
    d.line([(12, 16 + bounce), (12, 18 + bounce)], INK)
    d.line([(20, 16 + bounce), (20, 18 + bounce)], INK)
    d.point((12, 16 + bounce), "#eef4d2")
    d.point((20, 16 + bounce), "#eef4d2")
    d.line([(14, 20 + bounce), (16, 22 + bounce), (18, 20 + bounce)], INK)
    d.point((16, 21 + bounce), "#e9aa9d")
    d.line([(9, 19 + bounce), (10, 19 + bounce)], "#dc9a9a")
    d.line([(22, 19 + bounce), (23, 19 + bounce)], "#dc9a9a")
    return image


for actor in ("hero", "hero-female", "guide", "rival", "droplet", "leaf"):
    sheet, _ = canvas(32 * 8, 32 * 16)
    for motion in range(4):
        for direction in range(4):
            for f in range(8):
                frame = human(actor, direction, motion, f) if actor in ("hero", "hero-female", "guide", "rival") else monster(actor, motion, f)
                sheet.alpha_composite(frame, (f * 32, (motion * 4 + direction) * 32))
    save(sheet, actor)


def street_surround():
    w, h = MAP_W + PAD * 2, MAP_H + PAD * 2
    image, d = canvas(w, h, "#abc677")
    bank = PAD + 320
    cache = [tile(i) for i in range(16)]
    for top in range(0, h, 16):
        for left in range(0, w, 16):
            x, y = (left - PAD) // 16, (top - PAD) // 16
            if 0 <= x < 22 and 0 <= y < 15:
                continue
            pattern = (37 * x + 17 * y + x * y) % 23
            canal = 20 <= x < 30
            quay = x in (19, 30)
            path = (9 <= x <= 12 and -6 <= y <= 22) or (
                -7 <= x <= 8 and (y in (-5, -4, 17, 18) or x in (-5, -4) and 15 >= y >= 0))
            idx = 6 + pattern % 4 if canal else (13 if quay else 3 if path else 0) + (2 if pattern < 2 else 1 if pattern < 12 else 0)
            image.paste(cache[idx], (left, top))
    for y in (0, PAD + MAP_H):
        end = PAD if y == 0 else h
        for x, side in [(bank, -1), (bank + 160, 1)]:
            d.rectangle((x + side * 2 - 1, y, x + side * 2 + 1, end - 1), "#bdbaaa")
            d.line([(x - 1 if side == -1 else x, y), (x - 1 if side == -1 else x, end - 1)], "#818f87")
            for py in range(y + 1, end, 16):
                px = x - 9 if side == -1 else x + 2
                d.rectangle((px, py + 1, px + 8, py + 6), "#6f7976")
                d.rectangle((px, py + 1, px + 6, py + 4), "#c4c8b2")
                d.line([(px + 1, py + 1), (px + 5, py + 1)], "#ebe7ce")
    # 近景の端には柵を置き、歩ける範囲と町の遠景を分ける。
    for y in (-5, 241):
        for x in range(-6, 316, 13):
            dx, dy = x + PAD, y + PAD
            d.rectangle((dx, dy + 4, dx + 12, dy + 7), "#83946e")
            d.rectangle((dx, dy, dx + 12, dy + 2), "#e1d7b6")
            d.rectangle((dx + 4, dy - 2, dx + 5, dy + 5), "#8e8c72")
    for y in range(1, 236, 13):
        d.rectangle((PAD - 6, PAD + y, PAD - 4, PAD + y + 12), "#d4caaa")
        d.rectangle((PAD - 6, PAD + y, PAD - 3, PAD + y + 2), "#96947a")
    # 木立、植栽、ベンチの高さは歩けるマップと同じドット尺度。
    def detailed_tree(name):
        path = OUT / f"{name}-detail.png"
        return Image.open(path).convert("RGBA") if path.is_file() else prop(name)

    tree = detailed_tree("tree")
    gold = detailed_tree("tree-gold")
    blooms = prop("flowers")
    bench = prop("bench")
    for x, y, variant in [
        (-75, 28, 0), (-38, 70, 1), (-83, 158, 1), (-36, 218, 0), (-68, 264, 0),
        (34, -33, 0), (65, -17, 1), (105, -55, 0), (224, -30, 0), (259, -47, 1),
        (25, 279, 0), (65, 291, 1), (104, 283, 0), (242, 282, 1), (279, 306, 0),
        (504, -38, 0), (531, 31, 1), (518, 106, 0), (522, 187, 1), (503, 269, 0),
    ]:
        sprite = gold if variant else tree
        image.alpha_composite(sprite, (x + PAD - sprite.width // 2, y + PAD - sprite.height + 4))
    for x, y, sprite in [(-39, 103, blooms), (-72, 189, blooms), (124, -22, blooms), (268, -16, blooms),
                         (80, 261, blooms), (221, 261, blooms), (135, 273, bench), (291, -53, bench)]:
        image.alpha_composite(sprite, (x + PAD - 10, y + PAD - 12))
    return image


def room_surround():
    w, h = MAP_W + PAD * 2, MAP_H + PAD * 2
    image, d = canvas(w, h, "#43605a")
    for y in range(-16, h, 16):
        for x in range(-16, w, 25):
            xx = x + (12 if (y // 16) % 2 else 0)
            d.line([(xx + 1, y + 14), (xx + 23, y + 14), (xx + 23, y + 1)], "#3d5652")
            if (x - 3 * y) % 7 == 0:
                d.line([(xx + 7, y + 6), (xx + 12, y + 6)], "#4b685e")
    return image


save(street_surround(), "street-surround")
save(room_surround(), "room-surround")


def arena(canal):
    w, h = MAP_W + PAD * 2, MAP_H + PAD * 2
    image, d = canvas(w, h, "#c2d8ca")
    sky, horizon = ("#d0e0d0", "#acd0c7") if canal else ("#d6e3cc", "#b9d6bf")
    d.rectangle((0, 0, w, PAD + 73), sky)
    r = random.Random(72 + canal)
    for a in range(20):
        x, y = r.randrange(0, w), r.randrange(145, 325)
        ww = r.randrange(20, 88)
        d.polygon([(x, y), (x + 7, y), (x + 7, y - 4), (x + 15, y - 4),
                   (x + 15, y - 10), (x + ww - 3, y - 10), (x + ww, y - 3),
                   (x + ww + 8, y - 3), (x + ww + 8, y + 1), (x, y + 1)], "#e1e9d7")
    ky = PAD + 70
    for i in range(34):
        x, level = (i * 29 - 8), r.randrange(16, 38)
        color = horizon if i % 3 else "#a0b8ad"
        d.rectangle((x, ky - level, x + r.randrange(17, 28), ky + 31), color)
        if i % 5 == 0:
            d.line([(x + 3, ky - level + 5), (x + 14, ky - level + 5)], "#c0d4c4")
    if canal:
        d.rectangle((0, PAD + 67, w, PAD + 112), "#629da0")
        for x in range(-8, w, 25):
            y = PAD + r.randrange(73, 104)
            d.line([(x, y), (x + 12, y)], "#94c5bb", width=2)
            d.line([(x + 4, y + 5), (x + 10, y + 5)], "#7db2b0")
    else:
        for i, x in enumerate(range(-11, w + 9, 21)):
            y = PAD + 64 + r.randrange(-11, 9)
            shade = ("#83aa75", "#91b47d", "#789c73")[i % 3]
            d.polygon([(x - 3, PAD + 112), (x + 1, y + 13), (x + 6, y + 4), (x + 14, y),
                       (x + 22, y + 7), (x + 29, y + 20), (x + 33, PAD + 112)], shade)
            d.line([(x + 16, y + 19), (x + 18, PAD + 110)], "#749070", width=2)
    d.rectangle((0, PAD + 119, w, h), "#dac5a0" if canal else "#c9bb93")
    d.polygon([(0, PAD + 150), (w, PAD + 114), (w, h), (0, h)], "#e3cbaa")
    d.polygon([(0, PAD + 180), (w, PAD + 131), (w, PAD + 155), (0, PAD + 210)], "#ead3b3")
    d.polygon([(0, PAD + 252), (w, PAD + 172), (w, PAD + 177), (0, PAD + 262)], "#d8bf9f")
    if canal:
        d.rectangle((0, PAD + 99, w, PAD + 103), "#86a3a0")
        d.line([(0, PAD + 99), (w, PAD + 99)], "#b8cec0")
        d.rectangle((0, PAD + 111, w, PAD + 113), "#6b8d8c")
        for x in range(8, w, 24):
            d.rectangle((x, PAD + 95, x + 4, PAD + 122), "#607c79")
            d.line([(x, PAD + 95), (x + 3, PAD + 95)], "#abbfb1")
    else:
        d.rectangle((0, PAD + 111, w, PAD + 117), "#a8b984")
        d.line([(0, PAD + 112), (w, PAD + 112)], "#bfd29a")
    for _ in range(530):
        x, y = r.randrange(0, w), r.randrange(PAD + 132, h)
        d.line([(x, y), (x + r.randrange(1, 4), y)], r.choice(("#d6bd9f", "#dec6a9", "#ead2b2")))
    return image


save(arena(True), "arena-canal")
save(arena(False), "arena-park")


def tone(name, notes, seconds):
    rate = 22050
    with wave.open(str(OUT / f"{name}.wav"), "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        data = bytearray()
        for i in range(int(rate * seconds)):
            t = i / rate
            part = seconds / len(notes)
            n = min(len(notes) - 1, int(t / part))
            local = t - n * part
            envelope = min(1, local / 0.009) * (1 - local / part) ** 1.7
            osc = math.sin(math.tau * notes[n] * t) + 0.17 * math.sin(math.tau * 2 * notes[n] * t)
            data.extend(struct.pack("<h", int(osc * envelope * 7200)))
        out.writeframes(data)


tone("hit", [220, 118, 76], 0.20)
tone("hit-weak", [520, 780, 440], 0.17)
tone("hit-critical", [164, 880, 1320, 740], 0.22)
tone("cast", [392, 523, 659], 0.26)
tone("guard-ready", [370, 740, 1110, 740], 0.25)
tone("guard-tick", [704, 528], 0.10)
tone("guard", [293, 440, 659, 880], 0.32)
tone("coin", [659, 988, 1318], 0.27)
tone("win", [523, 659, 784, 1046], 0.44)
