"""承認済みの色付き原画から、六人の技能商人を別のアトラスに登録する。"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image

COLUMNS = ("math", "english", "japanese")
ROWS = ("male", "female")
CELL_W, CELL_H, ART_H = 144, 150, 144


def export():
    """透過を保ってコマを取り出し、各人物の足元を同じ高さにそろえる。"""
    original = Image.open(ROOT / "art-source" / "技能商人-属性差し色.png").convert("RGBA")
    canvas = Image.new("RGBA", (CELL_W * len(COLUMNS), CELL_H * len(ROWS)))
    frames = {}

    for j, gender in enumerate(ROWS):
        for i, subject in enumerate(COLUMNS):
            name = f"{subject}-{gender}"
            cell = original.crop((original.width * i // 3, original.height * j // 2,
                                  original.width * (i + 1) // 3, original.height * (j + 1) // 2))
            # 輪郭の外にあるごく薄い点で、立ち位置の基準が広がらないようにする。
            content = cell.getchannel("A").point(lambda a: 255 if a >= 60 else 0).getbbox()
            assert content is not None
            x0, y0, x1, y1 = content
            assert x0 >= 8 and y0 >= 8 and x1 <= cell.width - 8 and y1 <= cell.height - 8, name
            drawn = cell.crop((x0 - 2, y0 - 2, x1 + 2, y1 + 2))
            w, h = round(drawn.width * ART_H / drawn.height), ART_H
            assert 60 <= w <= CELL_W - 6, (name, w)
            x = i * CELL_W + (CELL_W - w) // 2
            y = j * CELL_H + 3
            canvas.paste(drawn.resize((w, h), Image.Resampling.LANCZOS), (x, y))
            frames[name] = {
                "frame": dict(x=x, y=y, w=w, h=h),
                "sourceSize": dict(w=w, h=h),
                "spriteSourceSize": dict(x=0, y=0, w=w, h=h),
            }
    target = ROOT / "public" / "art" / "shop-skill-merchants"
    canvas.save(target.with_suffix(".png"), optimize=True)
    target.with_suffix(".json").write_text(
        json.dumps({"frames": frames, "meta": {"size": dict(w=canvas.width, h=canvas.height)}}, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    export()
