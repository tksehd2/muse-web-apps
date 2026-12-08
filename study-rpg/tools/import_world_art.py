"""環境の透過原画を座標の変わらない2倍密度のマップ素材に書き出す。"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image
from world_materials import export as export_materials

ART = ROOT / "art-source"
OUT = ROOT / "public" / "art" / "world"
SCALE = 2
# フレームの幅・高さ、以前の影や足元を含む描画用の矩形。
PROPS = (
    ("tree-detail", 56, 49, (2, 2, 54, 45)), ("tree-gold-detail", 46, 48, (4, 2, 41, 44)),
    ("planter-pink", 38, 20, (1, 2, 37, 18)), ("shrub-bed", 20, 19, (2, 2, 18, 17)),
    ("bench", 20, 18, (1, 4, 19, 18)), ("lamp", 12, 27, (1, 2, 11, 27)),
    ("flowers", 20, 18, (3, 7, 17, 17)), ("sign", 20, 18, (2, 3, 19, 18)),
    ("bed", 20, 25, (2, 1, 19, 25)), ("shelf", 19, 24, (2, 2, 18, 24)),
    ("table", 23, 19, (2, 3, 22, 19)), ("plant", 20, 18, (2, 1, 19, 18)),
)
FURNISHING = (
    ("chest", 20, 18, (2, 4, 19, 18)), ("chest-open", 20, 18, (2, 2, 19, 18)),
    ("home-sign", 37, 14, (0, 1, 37, 14)), ("weapon-shop-sign", 41, 14, (0, 0, 41, 14)),
    ("home-plaque", 33, 20, (0, 1, 33, 19)), ("decor-flower-pot", 16, 22, (1, 2, 15, 22)),
    ("decor-glass-shelf", 32, 28, (1, 5, 31, 28)), ("decor-map-desk", 32, 35, (0, 8, 32, 35)),
    ("decor-patch-rug", 32, 15, (0, 1, 32, 15)), ("decor-star-fountain", 32, 35, (1, 3, 32, 35)),
    ("shop-counter", 48, 20, (0, 0, 48, 20)), ("shop-shelf", 50, 22, (0, 0, 50, 22)),
)


def cell(atlas, col, row, columns, rows, bottom=None):
    """セルの透過を残し、不要なはみ出しや飾り床を切り出し範囲から外す。"""
    x0, y0 = atlas.width * col // columns, atlas.height * row // rows
    y1 = atlas.height * (row + 1) // rows if bottom is None else y0 + bottom
    patch = atlas.crop((x0, y0, atlas.width * (col + 1) // columns, y1))
    a = patch.getchannel("A")
    area = a.point(lambda p: 255 if p >= 100 else 0).getbbox()
    assert area is not None, (col, row)
    a = a.point(lambda p: p if p >= 18 else 0)
    patch.putalpha(a)
    return patch.crop(area), area


def export_prop(sprite, spec):
    """画像の形を保ち、足元を元のフレームの下端にそろえる。"""
    name, w, h, (l, t, r, b) = spec
    width, height = (r - l) * SCALE, (b - t) * SCALE
    if name in ("shop-counter", "shop-shelf", "chest", "chest-open", "decor-patch-rug"):
        # 店の台・開閉する箱は、同じ横幅に収めて上や手前の商品位置を変えない。
        fitted = sprite.resize((width, height), Image.Resampling.LANCZOS)
    else:
        ratio = min(width / sprite.width, height / sprite.height)
        fitted = sprite.resize((round(sprite.width * ratio), round(sprite.height * ratio)), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (w * SCALE, h * SCALE))
    frame.paste(fitted, ((l + r) * SCALE // 2 - fitted.width // 2, b * SCALE - fitted.height))
    frame.save(OUT / f"{name}.png", optimize=True)


def export_houses():
    """玄関の横中心と敷居の高さをマップに合わせる。"""
    atlas = Image.open(ART / "環境-住宅.png").convert("RGBA")
    houses = (
        ("house-detail-0", 0, 0, 241, 61, None),
        ("house-detail-1", 1, 0, 252, 61, None),
        ("house-detail-2", 2, 0, 232, 61, None),
        ("house-detail-3", 0, 1, 277, 61, 429),
        ("house-starter", 1, 1, 252, 62, None),
    )
    for name, col, row, door, step, bottom in houses:
        sprite, area = cell(atlas, col, row, 3, 2, bottom)
        from_left = door - area[0]
        assert 0 < from_left < sprite.width, name
        ratio = min(154 / sprite.width, 78 / max(from_left, sprite.width - from_left),
                    (step * SCALE - 4) / sprite.height)
        fitted = sprite.resize((round(sprite.width * ratio), round(sprite.height * ratio)), Image.Resampling.LANCZOS)
        x = round(40 * SCALE - from_left * ratio)
        y = step * SCALE - fitted.height
        frame = Image.new("RGBA", (80 * SCALE, 64 * SCALE))
        assert 0 <= x < frame.width and x + fitted.width <= frame.width and y >= 0, name
        frame.paste(fitted, (x, y))
        frame.save(OUT / f"{name}.png", optimize=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    export_houses()
    for pack, specs in (("環境-植栽家具.png", PROPS), ("環境-店と小物.png", FURNISHING)):
        atlas = Image.open(ART / pack).convert("RGBA")
        for n, spec in enumerate(specs):
            sprite, _ = cell(atlas, n % 4, n // 4, 4, 3)
            export_prop(sprite, spec)
    export_materials(OUT)


if __name__ == "__main__":
    main()
