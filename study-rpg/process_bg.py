#!/usr/bin/env python3
import numpy as np
from PIL import Image, ImageFilter
import glob, os

SRC = '/home/hatch/workspace/study-rpg-dev/build/assets-src/'
OUT = '/home/hatch/workspace/study-rpg-dev/build/assets/'

def find(name):
    return glob.glob(SRC + f'media-generation-{name}-0-*.webp')[0]

# discs: crop to detected disc bbox, square it, resize 1500
for name in ['planet-drawer', 'planet-mint']:
    im = Image.open(find(name)).convert('RGB')
    a = np.asarray(im).astype(np.int32)
    nonwhite = (a.mean(axis=2) < 242) | ((a.max(axis=2) - a.min(axis=2)) > 25)
    ys, xs = np.where(nonwhite)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    print(name, 'disc bbox', x0, x1, y0, y1)
    cx, cy = (x0 + x1)//2, (y0 + y1)//2
    r = max(x1 - x0, y1 - y0)//2
    im = im.crop((cx - r, cy - r, cx + r, cy + r)).resize((1500, 1500))
    im.save(OUT + ('disc-' + name.split('-')[1]) + '.png')

# sky: center-crop to 16:9, resize 960x540
im = Image.open(find('sky')).convert('RGB')
w, h = im.size
th = int(w * 9 / 16)
im = im.crop((0, (h - th)//2, w, (h - th)//2 + th)).resize((960, 540))
im.save(OUT + 'sky.png')
print('sky', im.size)

# tape: chroma key
im = Image.open(find('tape')).convert('RGB')
a = np.asarray(im).astype(np.int32)
dist = np.abs(a - np.array([255, 0, 255])).sum(axis=2)
alpha = np.where(dist < 200, 0, 255).astype(np.uint8)
alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)))
alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.7)))
rgba = im.convert('RGBA'); rgba.putalpha(Image.fromarray(alpha))
rgba = rgba.crop(rgba.getbbox())
rgba.thumbnail((500, 900))
rgba.save(OUT + 'tape.png')
print('tape', rgba.size)
