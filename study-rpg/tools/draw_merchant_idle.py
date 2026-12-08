"""装備・技能商人の待機用アトラス。靴を固定して上体を少し沈める。"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image

OUT = ROOT / "public" / "art"
MERCHANTS = (
    "head-female", "body-male", "weapon-female", "head-male", "body-female", "weapon-male",
    "english-male", "math-female", "japanese-male", "english-female", "math-male", "japanese-female",
)
# ゲーム内の72ピクセルの高さと静止コマの基準位置を変えない。
WIDTH, SOURCE_HEIGHT, TOP = 68, 72, 2
HEIGHT = SOURCE_HEIGHT + TOP
BLEED = 2
CELL_W, CELL_H = WIDTH + 2 * BLEED, HEIGHT + 2 * BLEED
GRID = 4
# 4倍の素材上での沈み幅。ゲーム内では最大1.5ピクセル。
BOBS = (0, 1, 3, 5, 6, 5, 3, 1)
BEND_Y, SHOES_Y = 53, HEIGHT - 8
# 原寸の顔で測った両目の範囲と代表的な肌色。眉や髪は範囲に含めない。
EYES = {
    "head-male": ((25, 21, 4, 5, (241, 195, 154)), (35, 21, 3, 5, (238, 191, 150))),
    "body-male": ((31, 21, 5, 5, (238, 194, 153)), (41, 21, 4, 4, (240, 194, 154))),
    "body-female": ((24, 23, 4, 5, (237, 195, 163)), (33, 24, 5, 5, (233, 191, 161))),
    "weapon-male": ((31, 20, 4, 4, (239, 193, 154)), (40, 20, 3, 4, (234, 188, 152))),
    "weapon-female": ((20, 22, 3, 5, (238, 194, 162)), (29, 22, 5, 5, (240, 193, 159))),
    "english-male": ((25, 18, 5, 5, (247, 206, 169)), (35, 17, 3, 6, (244, 199, 160))),
    "english-female": ((23, 20, 5, 5, (240, 198, 164)), (33, 20, 5, 5, (238, 193, 160))),
    "math-male": ((28, 21, 4, 5, (228, 185, 148)), (36, 21, 3, 5, (229, 184, 145))),
    "math-female": ((26, 22, 3, 5, (240, 197, 166)), (34, 22, 3, 5, (237, 192, 162))),
    "japanese-male": ((26, 19, 4, 5, (245, 200, 156)), (34, 19, 4, 5, (241, 195, 152))),
    "japanese-female": ((23, 20, 4, 5, (245, 200, 167)), (33, 20, 5, 5, (240, 193, 157))),
}


def lower_body_pose(rest, dip):
    """顔・胴・手持ち品は同じ形のまま下ろし、変形は靴より上に限る。"""
    if dip == 0:
        return rest
    width, height = rest.size
    top = BEND_Y * GRID + dip
    shoes = SHOES_Y * GRID
    bands = [0, top, *range(top + 2, shoes, 2), shoes, height]

    def source_y(y):
        t = max(0., min(1., (y - top) / (shoes - top)))
        return y - dip * (1 - t * t * (3 - 2 * t))

    mesh = [
        ((0, y, width, end),
         (0, source_y(y), 0, source_y(end), width, source_y(end), width, source_y(y)))
        for y, end in zip(bands, bands[1:])
    ]
    result = rest.transform(rest.size, Image.Transform.MESH, mesh, Image.Resampling.BILINEAR)
    # 上半身と靴は再補間せず、元画像の同じ画素を使う。
    result.paste(rest.crop((0, 0, width, top - dip)), (0, dip))
    result.paste(rest.crop((0, shoes, width, height)), (0, shoes))
    return result


def idle_poses(original):
    """靴を接地させたまま上体を上下させ、八コマを作る。"""
    target_h = SOURCE_HEIGHT * GRID
    target_w = round(target_h * original.width / original.height)
    source = original.resize((target_w, target_h), Image.Resampling.LANCZOS)
    left = (WIDTH * GRID - target_w) // 2
    rest = Image.new("RGBA", (WIDTH * GRID, HEIGHT * GRID))
    rest.paste(source, (left, TOP * GRID))
    frames = [lower_body_pose(rest, dip).resize((WIDTH, HEIGHT), Image.Resampling.BOX) for dip in BOBS]
    shoes = (0, SHOES_Y, WIDTH, HEIGHT)
    assert len({frame.crop(shoes).tobytes() for frame in frames}) == 1
    assert len({frame.tobytes() for frame in frames}) == len(set(BOBS))
    return frames


def hat_blink_poses(rest):
    """元になった静止コマの両目だけ描き直し、半目と閉じ目にする。"""
    def pixels(image, x, y, colors):
        for i, hex_rgb in enumerate(colors.split()):
            rgb = tuple(bytes.fromhex(hex_rgb))
            image.putpixel((x + i, y), rgb + (rest.getpixel((x + i, y))[3],))

    closed = rest.copy()
    # 輪郭、眉、口に触れない。閉じた瞼の周りは元絵と同じ暖色で塗る。
    for y, colors in enumerate((
        "d7a784 e8bc98 f2c9a4 f6d1ab",
        "a77960 d9ae8d eabf9d c1997c",
        "e9b792 643f35 694138 e1ba99",
        "edbf9a f1c4a1 f4cca8 f7d1ae",
        "f6bb9a f4bd9b f5c7a6 f6cda9",
    ), 24):
        pixels(closed, 24, y, colors)
    for y, colors in enumerate((
        "efc89f ebbe97 e8b894 e3b18f dcab89 d4a27f",
        "f4cba5 edc29e e6ba97 e1b491 d9a886 c79676",
        "d6ae90 956f56 ad866b d6ae8d a97960 dcac89",
        "f9d8b5 f3cbaa 633d34 633e35 e2b091 f4bd94",
        "fbdab7 f4cfae edc3a4 ecbea0 f5ba93 f6b78e",
    ), 24):
        pixels(closed, 33, y, colors)

    half = closed.copy()
    pixels(half, 24, 25, "a77960 bd977b 705044 8e6853")
    pixels(half, 25, 26, "b79171 42231e 4d2b24")
    pixels(half, 33, 25, "f4cba5 ad866b 69443a 5a382d 855e47")
    pixels(half, 34, 26, "956f56 492922 5a362b b0876e")

    return half, closed


def blink_poses(name, rest):
    """同じ立ち姿から眼の範囲内だけを塗り替え、半目と閉じ目を作る。"""
    if name == "head-female":
        return hat_blink_poses(rest)
    closed = rest.copy()
    half = rest.copy()

    def pixel(frame, x, y, color):
        frame.putpixel((x, y), (*color, rest.getpixel((x, y))[3]))

    for x, y, w, h, skin in EYES[name]:
        for i in range(w):
            for j in range(h):
                light = j - abs(i - (w - 1) / 2) * 2
                base = tuple(round(channel + light) for channel in skin)
                pixel(closed, x + i, y + j, base)
                pixel(half, x + i, y + j, base)
        for i in range(w):
            edge = i in (0, w - 1)
            lid_y = y + h // 2 - int(edge)
            pixel(closed, x + i, lid_y, (168, 117, 90) if edge else (101, 60, 47))
            pixel(half, x + i, lid_y - 1, (149, 103, 79) if edge else (88, 55, 47))
        pupil = x + w // 2
        pixel(half, pupil, y + h // 2, (69, 40, 35))
        if w >= 4:
            pixel(half, pupil - 1, y + h // 2, (115, 76, 59))
    return half, closed


def load_atlas(name):
    """元画像と切り出し位置をそろえて読み込む。"""
    picture = Image.open(OUT / f"{name}.png").convert("RGBA")
    frames = json.loads((OUT / f"{name}.json").read_text(encoding="utf-8"))["frames"]
    return picture, frames


def export():
    gear = load_atlas("shop-merchants")
    skill = load_atlas("shop-skill-merchants")
    size = (len(BOBS) * CELL_W, len(MERCHANTS) * CELL_H)
    atlas = Image.new("RGBA", size)
    blink = Image.new("RGBA", (WIDTH * 2, HEIGHT * len(MERCHANTS)))
    frames = {}
    for row, name in enumerate(MERCHANTS):
        # 技能商人は属性色を入れた絵を使い、旧配色へ戻さない。
        original_atlas, originals = skill if name in skill[1] else gear
        rect = originals[name]["frame"]
        x, y, w, h = (rect[k] for k in ("x", "y", "w", "h"))
        original = original_atlas.crop((x, y, x + w, y + h))
        poses = idle_poses(original)
        for i, frame in enumerate(blink_poses(name, poses[0])):
            blink.paste(frame, (WIDTH * i, HEIGHT * row))
        for index, frame in enumerate(poses):
            x, y = index * CELL_W + BLEED, row * CELL_H + BLEED
            atlas.paste(frame, (x, y))
            frames[f"{name}-{index}"] = {
                "frame": dict(x=x, y=y, w=WIDTH, h=HEIGHT),
                "sourceSize": dict(w=WIDTH, h=HEIGHT),
                "spriteSourceSize": dict(x=0, y=0, w=WIDTH, h=HEIGHT),
            }
    atlas.save(OUT / "shop-merchant-idle.png", optimize=True)
    blink.save(OUT / "shop-merchant-blink.png", optimize=True)
    (OUT / "shop-merchant-idle.json").write_text(
        json.dumps({"frames": frames, "meta": {"size": dict(w=size[0], h=size[1])}}, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    export()
