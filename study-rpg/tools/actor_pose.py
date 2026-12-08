"""人型スプライトと装備シートで共有するコマごとの基準位置。"""


def human_pose(motion, frame):
    bob = (0, 0, -1, -1, 0, 0, 1, 0)[frame] if motion else int(frame in (4, 5))
    reach = (0, 1, 2, 4, 3, 2, 1, 0)[frame] if motion == 2 else 0
    cast = (0, 1, 3, 4, 5, 4, 2, 0)[frame] if motion == 3 else 0
    return bob, reach, cast


def equipment_pose(motion, frame, staff=False):
    """人物素材内のピクセル座標。左向きはシート全体を反転する。"""
    bob, reach, cast = human_pose(motion, frame)
    swing = ((5, -10), (7, -7), (10, -5), (12, -2), (11, 2), (10, 4), (8, 1), (5, -10))
    channel = ((6, -10), (5, -12), (4, -12), (3, -13), (2, -13), (3, -13), (4, -12), (5, -11))
    if motion == 3:
        direction = channel[frame]
    elif motion == 2:
        dx, dy = swing[frame]
        direction = (dx, dy - 4) if staff else (dx, dy)
    else:
        direction = (3 if staff else 5, -12)
    return (15, 2 + bob), (16, 14 + bob), (22 + reach, 20 + bob - cast), direction
