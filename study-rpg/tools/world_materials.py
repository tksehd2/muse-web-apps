"""商人の絵に合わせた、継ぎ目の出にくい地面と室内材を作る。"""

import math
import random

from PIL import Image, ImageColor, ImageDraw

DENSITY = 2
TILE_PIXELS = 32
FIELD_REPEAT = 4
FIELD_TEXTURE_SIZE = TILE_PIXELS * FIELD_REPEAT
FIELD_FIRST = {"grass": 19, "paving": 35, "quay": 51}
WALL_PALETTES = (
    ("#be8762", "#e8be90", "#865541"),
    ("#83947d", "#bbbc9c", "#55665a"),
    ("#ac7e79", "#d7aaa1", "#704d56"),
    ("#a58a64", "#e0c294", "#715442"),
)
MAT_COLORS = {
    "head": "#ab8967", "body": "#ad8069", "weapon": "#9a6b60",
    "english": "#67899a", "math": "#7d799d", "japanese": "#8d7086",
}


def tone(rgb, offset):
    """一貫した画材のまま、光と影の段階を作る。"""
    return tuple(max(0, min(255, round(c + offset))) for c in rgb)


def surface(w, h, color, seed=0, texture=1, vertical=0):
    """粒立ちを細かく抑えた紙／木／石の色むら。端で繰り返しても帯が出ない。"""
    rng = random.Random(seed)
    base = ImageColor.getrgb(color)
    image = Image.new("RGBA", (w, h))
    data = []
    for y in range(h):
        for x in range(w):
            fade = min(1, min(x, y, w - 1 - x, h - 1 - y) / 4)
            cloud = math.sin(x * .31 + y * .13 + seed) * 1.9 + math.sin(y * .42 - x * .13) * .9
            n = texture * fade * (cloud + rng.uniform(-3.6, 3.6)) + vertical * (1 - y / h)
            data.append(tone(base, n) + (255,))
    image.putdata(data)
    return image


def grass(variant):
    image = surface(32, 32, "#9baa77", 219 + variant, 1.6)
    layer = Image.new("RGBA", image.size)
    d = ImageDraw.Draw(layer)
    rng = random.Random(719 + variant)
    for i in range(4 + variant):
        x, y = rng.randint(4, 26), rng.randint(5, 27)
        d.ellipse((x - 3, y - 1, x + 4, y + 1), fill=(82, 112, 64, 44))
        d.line((x, y, x - 2, y - 2), fill=(120, 145, 83, 150))
        d.line((x, y, x + 1, y - 3), fill=(199, 199, 122, 147))
        d.point((x + 2, y), fill=(215, 208, 147, 125))
        if i % 4 == 0:
            d.point((x - 1, y - 1), fill=(234, 215, 156, 110))
    image.alpha_composite(layer)
    return image


def stone(variant, kind):
    palettes = {
        "paving": ("#c9ac8b", "#e5c9a4", "#ae927c"),
        "quay": ("#9e9d8e", "#c3bdad", "#868a84"),
        "shop": ("#a9ad94", "#c8c4a7", "#8d9784"),
        "room-surround": ("#3c524e", "#435b55", "#374f4c"),
    }
    mortar, face, edge = palettes[kind]
    image = surface(32, 32, mortar, 13, .65)
    marks = Image.new("RGBA", image.size)
    d = ImageDraw.Draw(marks)
    rng = random.Random(184 + variant)
    for row in range(2):
        y = row * 16
        offset = -16 if row else 0
        for x in range(offset, 32, 32):
            d.rounded_rectangle((x, y + 1, x + 30, y + 14), radius=2, fill=face)
            d.line((x + 2, y + 2, x + 28, y + 2), fill=tone(ImageColor.getrgb(face), 3 if kind == "room-surround" else 9))
            d.line((x + 2, y + 14, x + 28, y + 14), fill=edge)
    image.alpha_composite(marks)
    wear = Image.new("RGBA", image.size)
    d = ImageDraw.Draw(wear)
    for _ in range(18):
        x, y = rng.randint(2, 29), rng.randint(3, 28)
        if not 3 <= y % 16 <= 12:
            continue
        d.line((x, y, x + rng.randint(0, 3), y), fill=(*ImageColor.getrgb(edge), rng.randint(18, 44)))
    image.alpha_composite(wear)
    return image


def water(phase):
    image = surface(32, 32, "#498d87", 414, 1.4)
    layer = Image.new("RGBA", image.size)
    d = ImageDraw.Draw(layer)
    for i, (base_x, base_y, length) in enumerate(((6, 7, 12), (21, 14, 8), (2, 22, 10), (19, 29, 12))):
        x = base_x + phase * (1 if i % 2 else -1)
        y = base_y + (phase == 2)
        for wrap in (-32, 0, 32):
            left = x + wrap
            path = [(left + n, y + round(math.sin(n * .45 + i) * .7)) for n in range(length)]
            d.line([(px + 1, py + 2) for px, py in path], fill=(46, 102, 103, 81), width=2)
            d.line(path, fill=(118, 190, 172, 148), width=1)
            d.line(path[3:7], fill=(169, 217, 188, 124))
    image.alpha_composite(layer)
    return image


def field_grass():
    """草の濃淡と少数の草束を、マップのマス目とは無関係に連続させる。"""
    size = FIELD_TEXTURE_SIZE
    rng = random.Random(1317)
    image = Image.new("RGBA", (size, size))
    data = []
    for y in range(size):
        for x in range(size):
            u, v = math.tau * x / size, math.tau * y / size
            growth = (math.sin(u + v * 2) * 3 + math.cos(u * 3 - v) * 2
                      + math.sin(u * 5 + v * 4) * 1.25 + rng.uniform(-2, 2))
            data.append(tone((151, 169, 113), growth) + (255,))
    image.putdata(data)
    layer = Image.new("RGBA", (size, size))
    d = ImageDraw.Draw(layer)
    for i in range(48):
        x, y = rng.randrange(size), rng.randrange(size)
        height = rng.choice((2, 3, 4, 5))
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                a, b = x + dx, y + dy
                d.ellipse((a - 3, b - 1, a + 4, b + 1), fill=(88, 117, 65, 60))
                d.line([(a, b), (a - 2, b - 2), (a - 4, b - 3)], fill=(116, 141, 77, 145))
                d.line([(a, b), (a + 1, b - height), (a + 2, b - height)], fill=(198, 201, 131, 190))
                d.line([(a + 1, b), (a + 3, b - 2)], fill=(164, 184, 111, 145))
                if i % 11 == 0:
                    d.point((a + 3, b - 3), fill=(231, 212, 156, 164))
    image.alpha_composite(layer)
    return image


def field_flagstones(kind):
    """石の端を小さく欠かせ、長短のある石を交互に並べて規則的なレンガ模様を抑える。"""
    size = FIELD_TEXTURE_SIZE
    rng = random.Random(1819 if kind == "paving" else 2471)
    if kind == "paving":
        mortar, stone_color, rows = "#b9a48b", "#d9c4a4", (23, 29, 24, 26, 26)
    else:
        mortar, stone_color, rows = "#8c9390", "#aeb6af", (32, 28, 36, 32)
    image = surface(size, size, mortar, 43, .75)
    y = 0
    for h in rows:
        # 各段を一周させ、端の石も両側で同じ形・色にする。
        x = -rng.randint(6, 20)
        widths = [rng.randint(17 if kind == "paving" else 24, 36) for _ in range(4)]
        remaining = size - sum(widths)
        if remaining < 16:
            widths[0] += remaining // 2
            widths[-1] += remaining - remaining // 2
        else:
            widths.append(remaining)
        for w in widths:
            color = tone(ImageColor.getrgb(stone_color), rng.uniform(-9, 9))
            face = surface(w, h, '#%02x%02x%02x' % color,
                           rng.randrange(990), 1.5, 8)
            d = ImageDraw.Draw(face)
            cut = (rng.randint(2, 4), rng.randint(2, 4))
            d.line([(cut[0], 2), (w - cut[1] - 2, 2)], fill=tone(color, 12))
            d.line([(1, 5), (1, h - 5)], fill=tone(color, 9))
            d.line([(3, h - 2), (w - 4, h - 2)], fill=tone(color, -22))
            d.line([(w - 2, 6), (w - 2, h - 4)], fill=tone(color, -15))
            for i in range(12):
                a, b = rng.randint(3, w - 5), rng.randint(4, h - 5)
                d.line((a, b, a + rng.randint(0, 3), b), fill=tone(color, rng.randint(-12, 9)))
            mask = Image.new("L", (w, h))
            ImageDraw.Draw(mask).polygon([(cut[0], 1), (w - cut[1] - 1, 1),
                (w - 2, 4), (w - 2, h - 4), (w - 5, h - 2), (4, h - 2),
                (1, h - 4), (1, 4)], fill=255)
            for wrapped in (-size, 0, size):
                image.paste(face, (x + wrapped, y), mask)
            x += w
        y += h
    return image


def world_texture_cells(image):
    """見た目の広い模様をマスに分け、論理タイルは一マスずつ描けるようにする。"""
    for y in range(0, image.height, TILE_PIXELS):
        for x in range(0, image.width, TILE_PIXELS):
            yield image.crop((x, y, x + TILE_PIXELS, y + TILE_PIXELS))


def wood(variant):
    dominant = ("#c9a27f", "#beaf8b", "#bf998a")[variant]
    image = surface(32, 32, dominant, 201 + variant, 1.55)
    light = tone(ImageColor.getrgb(dominant), 15)
    dark = tone(ImageColor.getrgb(dominant), -29)
    d = ImageDraw.Draw(image)
    for y in (0, 11, 22):
        d.line((0, y + 1, 31, y + 1), fill=light)
        d.line((0, y, 31, y), fill=dark)
        for mark in (3, 6, 9):
            x = (variant * 3 + y * 2 + mark * 5) % 19 + 2
            d.line((x, y + mark, min(x + 7, 31), y + mark), fill=tone(ImageColor.getrgb(dominant), -8))
    return image


def tiles():
    """旧版と同じフレーム番号の後に、商店の石床三枚を追加する。"""
    return [*(grass(i) for i in range(3)), *(stone(i, "paving") for i in range(3)),
            *(water(i) for i in range(4)), *(wood(i) for i in range(3)),
            *(stone(i, "quay") for i in range(3)), *(stone(i, "shop") for i in range(3)),
            *world_texture_cells(field_grass()), *world_texture_cells(field_flagstones("paving")),
            *world_texture_cells(field_flagstones("quay"))]


def wall(variant):
    panel, plaster, beam = WALL_PALETTES[variant]
    image = surface(32, 48, plaster, 306 + variant, 1.55, 5)
    d = ImageDraw.Draw(image)
    d.rectangle((0, 38, 31, 47), fill=beam)
    d.rectangle((0, 39, 31, 44), fill=panel)
    d.line((0, 39, 31, 39), fill=tone(ImageColor.getrgb(panel), 22))
    d.line((0, 37, 31, 37), fill=tone(ImageColor.getrgb(plaster), -17))
    d.line((0, 0, 31, 0), fill=tone(ImageColor.getrgb(plaster), 23))
    d.line((1, 3, 1, 36), fill=tone(ImageColor.getrgb(plaster), -14))
    d.line((2, 3, 2, 36), fill=tone(ImageColor.getrgb(plaster), 10))
    if variant == 3:
        d.line((16, 5, 16, 36), fill=tone(ImageColor.getrgb(plaster), -12))
    return image


def window():
    image = Image.new("RGBA", (40, 28))
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((0, 1, 39, 27), 4, fill="#59453c")
    d.rounded_rectangle((2, 2, 37, 23), 3, fill="#cfa37b")
    d.rectangle((5, 5, 34, 21), fill="#577d80")
    d.rectangle((7, 6, 32, 18), fill="#8cbbb2")
    d.polygon([(7, 6), (16, 6), (9, 16), (7, 16)], fill="#c4d7bb")
    d.polygon([(22, 6), (30, 6), (22, 17), (18, 17)], fill="#b9d0bd")
    d.line((19, 5, 19, 22), fill="#765c4b", width=2)
    d.line((4, 24, 35, 24), fill="#e8bf91", width=2)
    return image


def feeding_spot():
    image = Image.new("RGBA", (32, 24))
    d = ImageDraw.Draw(image)
    d.ellipse((3, 10, 29, 22), fill=(42, 101, 98, 106))
    d.ellipse((5, 10, 26, 20), outline=(178, 218, 190, 220), width=2)
    d.ellipse((7, 7, 23, 13), fill=(63, 95, 71, 170))
    d.ellipse((8, 5, 22, 10), fill="#aac186", outline="#5d8166")
    d.line((11, 8, 19, 8), fill="#ddcf96")
    d.ellipse((19, 2, 21, 4), fill="#f7dfaa")
    return image


def shop_mat(color, seed):
    """売り場ごとの色を控えめに入れた平たい織物。通行範囲は変えない。"""
    rgb = ImageColor.getrgb(color)
    image = Image.new("RGBA", (88, 28))
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((1, 4, 86, 27), 3, fill=(65, 49, 43, 65))
    d.rounded_rectangle((1, 0, 86, 24), 3, fill=tone(rgb, -29))
    woven = surface(78, 19, color, seed, 2, 4)
    image.paste(woven, (5, 3))
    d = ImageDraw.Draw(image)
    d.rectangle((5, 3, 82, 21), outline=tone(rgb, 37), width=1)
    d.rectangle((8, 6, 79, 18), outline=tone(rgb, 12), width=1)
    for x in (24, 43, 62):
        d.polygon([(x, 8), (x + 4, 12), (x, 16), (x - 4, 12)], fill=tone(rgb, 18))
        d.point((x, 12), fill=tone(rgb, 37))
    return image


def threshold():
    """従来の出入口と同じ位置に置く木枠と踏み板。"""
    image = Image.new("RGBA", (44, 20))
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((0, 0, 43, 19), 2, fill="#544340")
    d.rounded_rectangle((3, 2, 40, 16), 2, fill="#af8563")
    d.rounded_rectangle((6, 5, 37, 14), 2, fill="#cca785")
    d.line((8, 5, 35, 5), fill="#e6c5a1")
    d.line((8, 12, 35, 12), fill="#c39a74")
    return image


def fish():
    """水面演出のサイズと基準位置を変えず、魚の色とハイライトを合わせる。"""
    image = Image.new("RGBA", (48, 32))
    d = ImageDraw.Draw(image)
    d.polygon([(15, 16), (3, 7), (3, 24), (16, 20)], fill="#b98863", outline="#513e42")
    d.ellipse((13, 7, 43, 25), fill="#cf9470", outline="#513e42", width=2)
    d.ellipse((18, 9, 41, 17), fill="#edb783")
    d.line((23, 23, 31, 23), fill="#f1c89f", width=2)
    d.ellipse((35, 12, 39, 16), fill="#3f393d")
    d.point((36, 12), fill="#fff1bd")
    return image.resize((24, 16), Image.Resampling.LANCZOS)


def surround(destination, pieces):
    """マップ外側の余白にも同じ地色を使う。通行範囲や背景の大きさは変えない。"""
    width, height, pad = 864, 752, 256
    street = Image.new("RGBA", (width, height))
    room = Image.new("RGBA", street.size)
    pieces = [im.resize((16, 16), Image.Resampling.BOX) for im in pieces]
    room_pieces = [stone(i, "room-surround").resize((22, 16), Image.Resampling.BOX) for i in range(3)]
    for y in range(0, height, 16):
        for x in range(0, width, 16):
            wx, wy = (x - pad) // 16, (y - pad) // 16
            variant = (37 * wx + 17 * wy + wx * wy) % 23
            canal = 20 <= wx < 30
            quay = wx in (19, 30)
            path = (9 <= wx <= 12 and -6 <= wy <= 22) or (
                -7 <= wx <= 8 and (wy in (-5, -4, 17, 18) or wx in (-5,-4) and 15 >= wy >= 0))
            kind = "quay" if quay else "paving" if path else "grass"
            index = 6 + variant % 4 if canal else FIELD_FIRST[kind] + wy % FIELD_REPEAT * FIELD_REPEAT + wx % FIELD_REPEAT
            street.paste(pieces[index], (x, y))
        for x in range(-22, width, 22):
            xx = x + (11 if (y // 16) % 2 else 0)
            room.paste(room_pieces[(13 * x + y) % 3], (xx, y))
    # 遠景の護岸・植栽の位置は旧版から引き継ぐ。
    draw = ImageDraw.Draw(street)
    for bank in (pad + 320, pad + 480):
        draw.rectangle((bank - 2, 0, bank + 1, height - 1), fill="#ad9f8d")
        draw.line((bank, 0, bank, height - 1), fill="#d4c3aa")
        for y in range(3, height, 16):
            draw.rectangle((bank - 7, y, bank - 1, y + 4), fill="#71817a")
            draw.rectangle((bank - 7, y, bank - 2, y + 2), fill="#ccc0a7")
    def miniature(name):
        im = Image.open(destination / (name + ".png")).convert("RGBA")
        return im.resize((im.width // 2, im.height // 2), Image.Resampling.BOX)

    tree, gold, bloom, bench = map(miniature, ("tree-detail", "tree-gold-detail", "flowers", "bench"))
    for x, y, variant in (
        (-75, 28, 0), (-38, 70, 1), (-83, 158, 1), (-36, 218, 0), (-68, 264, 0),
        (34, -33, 0), (65, -17, 1), (105, -55, 0), (224, -30, 0), (259, -47, 1),
        (25, 279, 0), (65, 291, 1), (104, 283, 0), (242, 282, 1), (279, 306, 0),
        (504, -38, 0), (531, 31, 1), (518, 106, 0), (522, 187, 1), (503, 269, 0),
    ):
        sprite = gold if variant else tree
        street.alpha_composite(sprite, (x + pad - sprite.width // 2, y + pad - sprite.height + 4))
    for x, y, sprite in ((-39, 103, bloom), (-72, 189, bloom), (124, -22, bloom), (268, -16, bloom),
                          (80, 261, bloom), (221, 261, bloom), (135, 273, bench), (291, -53, bench)):
        street.alpha_composite(sprite, (x + pad - 10, y + pad - 12))
    street.save(destination / "street-surround.png", optimize=True)
    room.save(destination / "room-surround.png", optimize=True)


def export(destination):
    """地形と窓など、繰り返し模様をコードから同じ品質で再生成する。"""
    pieces = tiles()
    atlas = Image.new("RGBA", (len(pieces) * TILE_PIXELS, TILE_PIXELS))
    for i, piece in enumerate(pieces):
        atlas.paste(piece, (i * TILE_PIXELS, 0))
    atlas.save(destination / "tiles.png", optimize=True)
    for i in range(len(WALL_PALETTES)):
        wall(i).save(destination / f"wall-{i}.png", optimize=True)
    window().save(destination / "window.png", optimize=True)
    threshold().save(destination / "threshold.png", optimize=True)
    for i, (role, color) in enumerate(MAT_COLORS.items()):
        shop_mat(color, i).save(destination / f"shop-mat-{role}.png", optimize=True)
    feeding_spot().save(destination / "fish-feed-spot.png", optimize=True)
    fish().save(destination / "river-fish.png", optimize=True)
    surround(destination, pieces)
