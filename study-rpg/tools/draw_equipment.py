"""豊洲クイズ探検の装備シートと商品絵。既存の人物素材は上書きしない。"""
import math
import sys
from pathlib import Path
from actor_pose import equipment_pose

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".asset-tools"))
from PIL import Image, ImageDraw

OUT = ROOT / "public" / "art"
WIDTH, HEIGHT = 56, 40
LEFT, TOP = 12, 4
INK = "#34313f"
FAMILIES = (
    "sword", "fire-rod", "water-rod", "grass-rod", "keen-sword", "lucky-sword",
    "cap", "band", "vest", "raincoat",
)


def armament(draw, kind, hand, tip, show_hand=True):
    dx, dy = tip
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    hx, hy = hand

    def point(long, wide):
        return round(hx + long * ux - wide * uy), round(hy + long * uy + wide * ux)

    def shape(points, color, outline=None):
        draw.polygon([point(*p) for p in points], fill=color, outline=outline)

    def line(points, color, width=1):
        draw.line([point(*p) for p in points], fill=color, width=width)

    if kind.endswith("-rod"):
        shape([(-2, 0), (-1, -1), (10, -1), (11, 0), (10, 1), (-1, 1)], "#96664d", INK)
        line([(2, 0), (9, 0)], "#e8ac73")
        shape([(7, -2), (8, -2), (9, -1), (9, 1), (8, 2), (7, 2)], "#bd905d", INK)
        if kind == "fire-rod":
            shape([(9, -2), (12, -3), (16, -1), (13, 0), (15, 2), (11, 3), (9, 1)], "#e4714e", INK)
            shape([(10, -1), (13, -1), (12, 0), (13, 1), (11, 2)], "#ffd088")
            draw.point(point(12, -1), "#fff0c3")
        elif kind == "water-rod":
            shape([(9, -2), (11, -3), (14, -2), (16, 0), (14, 2), (11, 3), (9, 2)], "#69b9db", INK)
            shape([(12, -2), (15, 0), (12, 0), (10, 1)], "#d4f6ef")
            line([(10, 2), (13, 1), (15, 0)], "#3c799f")
        else:
            shape([(9, -2), (11, -4), (14, -4), (13, -1), (16, 1), (14, 3), (10, 2)], "#70a674", INK)
            line([(10, 1), (11, -1), (13, -3)], "#d8e49c")
            line([(11, 1), (14, 2)], "#a5d48a")
    else:
        main, dark, light, guard = {
            "sword": ("#c89461", "#87533e", "#edc288", "#a47959"),
            "keen-sword": ("#8fa9bd", "#596984", "#e0f3f2", "#657a97"),
            "lucky-sword": ("#dec27a", "#b57c50", "#fff0ac", "#a67761"),
        }[kind]
        shape([(-3, -1), (2, -1), (3, 0), (2, 1), (-3, 1), (-4, 0)], "#735259", INK)
        line([(-2, 0), (1, 0)], "#a37b69")
        shape([(3, -2), (12, -2), (15, 0), (12, 2), (3, 2)], main, INK)
        line([(4, -1), (12, -1), (14, 0)], light)
        line([(5, 1), (12, 1)], dark)
        shape([(1, -3), (3, -3), (4, -2), (3, 0), (4, 2), (3, 3), (1, 3), (2, 0)], guard, INK)
        if kind == "lucky-sword":
            draw.point(point(2, 0), "#7ecc97")
            draw.point(point(6, 0), "#fff0ac")
    if show_hand:
        draw.point((hx, hy), "#f2c799")
        draw.point((hx, hy + 1), "#cc9475")


def headpiece(draw, kind, x, y, direction):
    if kind == "cap":
        y -= 1  # ひさしが目に重ならない高さにする。
        draw.polygon([(x-6, y+5), (x-5, y+2), (x-2, y), (x+3, y), (x+6, y+2),
                      (x+7, y+6), (x+5, y+8), (x-5, y+8)], "#a99565", INK)
        draw.polygon([(x-4, y+3), (x-2, y+1), (x+3, y+1), (x+5, y+3),
                      (x+3, y+4), (x-4, y+5)], "#e3c78b")
        draw.line((x+1, y+2, x+2, y+5), "#bd9d6a")
        if direction == 0:
            draw.line((x-3, y+7, x+3, y+7), "#725947")
            draw.point((x, y+6), "#ffdf97")
        else:
            brim = 9 if direction in (2, 3) else 7
            draw.polygon([(x-5, y+6), (x+5, y+6), (x+brim, y+8),
                          (x+brim-1, y+9), (x-4, y+9)], "#ba8550", INK)
            draw.line((x-3, y+7, x+brim-2, y+7), "#f2d092")
            draw.point((x+1, y+5), "#ffdc84")
    else:
        draw.polygon([(x-7, y+4), (x-4, y+3), (x+4, y+3), (x+7, y+4),
                      (x+7, y+6), (x+4, y+7), (x-5, y+7), (x-7, y+6)], "#8d536b", INK)
        draw.line((x-5, y+4, x+4, y+4), "#eaa0a7")
        draw.line((x-4, y+5, x+4, y+5), "#c97588")
        if direction == 0 or direction in (2, 3):
            draw.polygon([(x-6, y+5), (x-4, y+6), (x-6, y+9), (x-8, y+10),
                          (x-7, y+7), (x-10, y+8), (x-9, y+6)], "#c97588", INK)
        else:
            draw.line((x-1, y+5, x+1, y+5), "#f4c58c")


def garment(draw, kind, x, y, direction):
    main, shadow, light, collar = {
        "vest": ("#789962", "#4d715a", "#a8bc7b", "#e2cb8d"),
        "raincoat": ("#598aa8", "#3f6485", "#89b6ca", "#f4cf89"),
    }[kind]
    hooded = kind == "raincoat"
    if hooded:
        draw.polygon([(x-5, y+2), (x-4, y), (x+3, y), (x+6, y+2),
                      (x+5, y+5), (x-5, y+5)], light, INK)
    draw.polygon([(x-4, y+1), (x-6, y+3), (x-5, y+10), (x-3, y+11),
                  (x+5, y+11), (x+6, y+10), (x+5, y+3), (x+3, y+1)], main, INK)
    draw.line((x+4, y+4, x+4, y+10), shadow)
    draw.line((x-4, y+10, x+4, y+10), shadow)
    if direction == 0:
        # リュックの輪郭と留め具を残し、両脇と裾で服を見せる。
        draw.rounded_rectangle((x-4, y+3, x+4, y+10), radius=2, fill="#eab163", outline=INK)
        draw.line((x-2, y+5, x+2, y+5), "#ffdc92")
        draw.line((x-2, y+8, x+2, y+8), "#a3715a")
    else:
        button_x = x+2 if direction in (2, 3) else x
        draw.line((x-4, y+3, x-2, y+3), light)
        draw.line((x-3, y+2, x-1, y+4, x+2, y+2), collar)
        draw.line((button_x, y+5, button_x, y+10), shadow)
        draw.point((button_x+1, y+7), collar)
        draw.line((x-3, y+8, x-1, y+8), light)
        if hooded:
            draw.point((x+3, y+9), "#a5cad1")


def overlay(kind, direction, motion, frame):
    image = Image.new("RGBA", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)
    head, torso, hand, tip = equipment_pose(motion, frame, kind.endswith("-rod"))
    def at(point):
        return LEFT + point[0], TOP + point[1]

    if kind in ("cap", "band"):
        headpiece(draw, kind, *at(head), direction)
    elif kind in ("vest", "raincoat"):
        garment(draw, kind, *at(torso), direction)
    else:
        armament(draw, kind, at(hand), tip, direction != 0)
    return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if direction == 2 else image


def icon(kind):
    image = Image.new("RGBA", (24, 24))
    draw = ImageDraw.Draw(image)
    if kind in ("cap", "band"):
        headpiece(draw, kind, 11, 7, 3)
    elif kind in ("vest", "raincoat"):
        garment(draw, kind, 11, 5, 1)
    else:
        armament(draw, kind, (6, 16), (10, -11), False)
    return image


def main():
    for kind in FAMILIES:
        sheet = Image.new("RGBA", (WIDTH * 8, HEIGHT * 16))
        for motion in range(4):
            for direction in range(4):
                for frame in range(8):
                    sheet.paste(overlay(kind, direction, motion, frame), (frame * WIDTH, (motion * 4 + direction) * HEIGHT))
        sheet.save(OUT / f"gear-{kind}.png", optimize=True)
        icon(kind).save(OUT / f"gear-{kind}-icon.png", optimize=True)


if __name__ == "__main__":
    main()
