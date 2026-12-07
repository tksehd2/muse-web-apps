"""シートの素材を個別フレームに切り出し、マップの座標にそろえる。"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image

SOURCE = ROOT / "art-source"
DESTINATION = ROOT / "public" / "art"


def read_tiles(name):
    atlas = Image.open(SOURCE / name).convert("RGBA")
    width, height = atlas.size
    for row in range(2):
        for col in range(2):
            tile = atlas.crop((col * width // 2, row * height // 2, (col + 1) * width // 2, (row + 1) * height // 2))
            # アルファの細い縁で基準位置をずらさず、切り出しの内側では元の透過を保つ。
            visible = tile.getchannel("A").point(lambda value: 255 if value >= 170 else 0).getbbox()
            if not visible:
                raise ValueError(f"{name}: {row + 1}段 {col + 1}列の素材が空です")
            yield tile.crop(visible)


def export(sprite, name, frame, baseline, entry=0.5):
    width, height = frame
    ratio = min((width - 2) / sprite.width, (baseline - 2) / sprite.height)
    scaled = sprite.resize((round(sprite.width * ratio), round(sprite.height * ratio)), Image.Resampling.NEAREST)
    x = max(1, min(width - scaled.width - 1, round(width / 2 - scaled.width * entry)))
    frame_image = Image.new("RGBA", frame)
    frame_image.alpha_composite(scaled, (x, baseline - scaled.height))
    frame_image.save(DESTINATION / f"{name}.png", optimize=True)


def main():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for index, (sprite, entry) in enumerate(zip(read_tiles("住宅アトラス.png"), (0.41, 0.48, 0.50, 0.50), strict=True)):
        export(sprite, f"house-detail-{index}", (80, 64), 61, entry)

    plants = (
        ("tree-detail", (56, 49), 45),
        ("tree-gold-detail", (46, 48), 44),
        ("planter-pink", (38, 20), 18),
        ("shrub-bed", (20, 19), 17),
    )
    for sprite, (name, size, baseline) in zip(read_tiles("植栽アトラス.png"), plants, strict=True):
        export(sprite, name, size, baseline)


if __name__ == "__main__":
    main()
