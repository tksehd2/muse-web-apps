"""描き済みの人物・装着物・効果の画像を同じ座標のフレームへ収める。"""

from import_painted_art import SOURCE, OUT, cut
from PIL import Image, ImageOps

SIZE, BASELINE = 64, 58
OVERLAY = (112, 80)
ACTORS = ("hero", "hero-female", "guide", "rival", "droplet", "leaf")
# 立ち絵、左右の歩み、攻撃、発動の原画を既存のコマ順に登録する。
ACTOR_TIMELINES = ((0,)*8, (0,1,1,0,0,2,2,0), (0,4,3,3,3,4,0,0), (0,4,4,4,4,4,0,0))
KINDS = ("sword", "fire-rod", "water-rod", "grass-rod", "keen-sword",
         "lucky-sword", "cap", "band", "vest", "raincoat")
FX = ("fire", "water", "leaf", "hit", "burst-fire", "burst-water", "burst-leaf", "burst-guard",
      "barrier", "ring", "ripple", "droplet", "shadow", "pad", "spark", "feed")
SURFACE = ("edge-horizontal", "edge-vertical", "edge-quay", "edge-verge",
           "room-shadow", "room-trim", "partition", "counter-tag", "grid-free", "grid-taken",
           "health-track", "health-fill", "health-lag", "health-danger", "title-pad", "home-grid")


def load(name):
    return Image.open(SOURCE / f"{name}.png").convert("RGBA")


def actor_cell(atlas, index, columns, rows):
    """コマを切り出し、離れた半透明の点が足元を動かさないようにする。"""
    x, y = index % columns, index // columns
    cell = atlas.crop((x * atlas.width // columns, y * atlas.height // rows,
                       (x + 1) * atlas.width // columns, (y + 1) * atlas.height // rows))
    alpha = cell.getchannel("A")
    bounds = alpha.point(lambda n: 255 if n >= 165 else 0).getbbox()
    assert bounds is not None, index
    cell.putalpha(alpha.point(lambda n: n if n >= 30 else 0))
    return cell.crop(bounds)


def actor_poses(name):
    creature = name in ("droplet", "leaf")
    # 装備なしの主人公には、装飾のない短髪の原画を割り当てる。
    source = "critters" if creature else name + "-base" if name in ("hero", "hero-female") else name
    atlas = load(source)
    if creature:
        row = int(name == "leaf")
        base = [actor_cell(atlas, row * 4 + i, 4, 2) for i in range(4)]
        base.append(base[3])
        poses = [base, base, base, [ImageOps.mirror(im) for im in base]]
    else:
        facing = [[actor_cell(atlas, row * 5 + col, 5, 3) for col in range(5)] for row in range(3)]
        poses = [facing[1], facing[0], facing[2], [ImageOps.mirror(im) for im in facing[2]]]
    return poses


def register_actor(name):
    """立ち絵と連続コマの頭の中心、足までの高さをそろえる。"""
    sheet = Image.new("RGBA", (SIZE * 8, SIZE * 16))
    frames = actor_poses(name)
    for motion, timeline in enumerate(ACTOR_TIMELINES):
        for direction, poses in enumerate(frames):
            for tick, pose in enumerate(timeline):
                raw = poses[pose]
                max_h = 45 if name in ("droplet", "leaf") else 55
                pic = ImageOps.contain(raw, (61, max_h), Image.Resampling.LANCZOS)
                # 攻撃時に腕を伸ばしても、頭の位置を中心とする。
                head_region = pic.crop((0, 0, pic.width, max(1, pic.height * 2 // 5)))
                head = head_region.getbbox()
                mid = (head[0] + head[2]) // 2 if head else pic.width // 2
                left = max(0, min(SIZE - pic.width, SIZE // 2 - mid))
                sheet.paste(pic, (tick * SIZE + left, (motion * 4 + direction) * SIZE + BASELINE - pic.height))
    sheet.save(OUT / (name + ".png"), optimize=True)


def stamped(picture, size, center):
    """見えている装備そのものを描き直さず、指定の取り付け位置へ置く。"""
    sprite = Image.new("RGBA", OVERLAY)
    art = picture.resize(size, Image.Resampling.LANCZOS)
    sprite.paste(art, (round(center[0] - art.width / 2), round(center[1] - art.height / 2)))
    return sprite


def register_gear():
    wearables = load("wearable")
    weapon = load("equipment")
    for index, kind in enumerate(KINDS):
        sheet = Image.new("RGBA", (OVERLAY[0] * 8, OVERLAY[1] * 16))
        if index < 6:
            item = cut(weapon, index, 5, 2)
            item = ImageOps.contain(item, (34, 34), Image.Resampling.LANCZOS)
        else:
            pictures = [cut(wearables, (index - 6) * 3 + i, 3, 4) for i in range(3)]
        for motion, timeline in enumerate(ACTOR_TIMELINES):
            for direction in range(4):
                for t, p in enumerate(timeline):
                    left = 24
                    top = 8
                    if index < 6:
                        # 描いた剣と杖を手元に配置するだけ。斜めの原画を持ち方に合わせて回す。
                        angle, hand_x = ((44, 39), (14, 40), (90, 40), (14, 40))[direction]
                        if p == 3:
                            angle -= 65 if direction in (0, 1, 3) else -35
                            hand_x += 5
                        held = item.rotate(angle, Image.Resampling.BICUBIC, expand=True)
                        if direction == 2:
                            held = ImageOps.mirror(item.rotate(12 if p == 3 else 36,
                                                              Image.Resampling.BICUBIC, expand=True))
                            hand_x = SIZE - hand_x
                        frame = Image.new("RGBA", OVERLAY)
                        down_by = 35 if p >= 3 else 43
                        frame.paste(held, (left + hand_x - held.width // 2, top + down_by - (held.height * 4 // 5)))
                    else:
                        pic = pictures[(1,0,2,2)[direction]]
                        if direction == 3:
                            pic = ImageOps.mirror(pic)
                        dimensions, y = (
                            ((33, 17), 10), ((32, 10), 13), ((28, 21), 38), ((29, 22), 38),
                        )[index - 6]
                        frame = stamped(pic, dimensions, (left + 32, top + y))
                    sheet.paste(frame, (t * OVERLAY[0], (motion * 4 + direction) * OVERLAY[1]))
        sheet.save(OUT / f"gear-{kind}.png", optimize=True)


def register_effects():
    effects, surfaces = load("effects"), load("interfaces")
    for atlas, names in ((effects, FX), (surfaces, SURFACE)):
        for i, name in enumerate(names):
            art = cut(atlas, i, 4, 4)
            art.thumbnail((220, 180), Image.Resampling.LANCZOS)
            art.save(OUT / f"fx-{name}.png", optimize=True)


if __name__ == "__main__":
    for actor in ACTORS:
        register_actor(actor)
    register_gear()
    register_effects()
