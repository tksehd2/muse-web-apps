"""描き済みの原画を切り出し、ゲームの画像枠へ収める。作図はしない。"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image, ImageOps

SOURCE = ROOT / "art-source" / "統一画風"
OUT = ROOT / "public" / "art" / "painted"
UI = (
    "heart", "menu", "idle", "advance",
    None, "talk", "battle", "door",
    "chest", "fish-feed", "merchant", "decorate",
    "add", "empty", "shield", "alert",
)
GEAR = ("sword", "fire-rod", "water-rod", "grass-rod", "keen-sword",
        "lucky-sword", "cap", "band", "vest", "raincoat")
SPELLS = (
    "skill-spark", "skill-wave", "skill-petal", "skill-heal",
    "skill-sun", "skill-tide", "skill-bloom", "element-fire",
    "element-water", "element-grass", None, None,
)


def cut(atlas, index, cols, rows):
    """セルから絵の周りの透明余白だけを落とす。"""
    x, y = index % cols, index // cols
    cell = atlas.crop((x * atlas.width // cols, y * atlas.height // rows,
                       (x + 1) * atlas.width // cols, (y + 1) * atlas.height // rows))
    visible = cell.getchannel("A").point(lambda n: 255 if n >= 80 else 0).getbbox()
    assert visible is not None
    return cell.crop(visible)


def framed(picture, dimensions, margin=0):
    canvas = Image.new("RGBA", dimensions)
    element = ImageOps.contain(picture, (dimensions[0] - margin * 2, dimensions[1] - margin * 2),
                               Image.Resampling.LANCZOS)
    canvas.paste(element, ((canvas.width - element.width) // 2, (canvas.height - element.height) // 2))
    return canvas


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for pack, names, cols, rows in (("ui", UI, 4, 4), ("equipment", GEAR, 5, 2), ("spells", SPELLS, 4, 3)):
        atlas = Image.open(SOURCE / (pack + ".png")).convert("RGBA")
        for i, name in enumerate(names):
            if name is None:
                continue
            if pack == "ui":
                filename = "ui-" + name
                dimensions = (96, 96) if name == "shield" else (48, 48)
            else:
                filename = ("gear-" if pack == "equipment" else "") + name + "-icon"
                dimensions = (24, 24)
            framed(cut(atlas, i, cols, rows), dimensions, 1).save(OUT / (filename + ".png"), optimize=True)
        if pack == "spells":
            # 描き済みの二枚のコマを使い、光る絵をコードで生成しない。
            dim, lit = (cut(atlas, i, 4, 3) for i in (10, 11))
            sheet = Image.new("RGBA", (320, 24))
            for i, image in enumerate((dim, dim, lit, lit, lit, lit, dim, dim)):
                sheet.paste(framed(image, (40, 24)), (40 * i, 0))
            sheet.save(OUT / "magic-circle.png", optimize=True)
            framed(dim, (40, 24)).save(OUT / "decor-magic-circle.png", optimize=True)
    # 戦闘の奥は遠景だけ。戦闘者が乗る石畳は一枚の共通原画から切り出す。
    park = Image.open(SOURCE / "park.png").convert("RGB")
    floor = park.crop((0, round(park.height * .56), park.width, park.height))
    ImageOps.fit(floor, (864, 480), Image.Resampling.LANCZOS).save(OUT / "arena-ground.png", optimize=True)
    for name, scenic_end in (("park", .435), ("canal", .574)):
        art = Image.open(SOURCE / (name + ".png")).convert("RGB")
        distant = art.crop((0, 0, art.width, round(art.height * scenic_end)))
        ImageOps.fit(distant, (864, 280), Image.Resampling.LANCZOS, centering=(.5, 1)).save(
            OUT / ("arena-" + name + ".png"), optimize=True)


if __name__ == "__main__":
    main()
