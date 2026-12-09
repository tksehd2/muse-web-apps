#!/usr/bin/env python3
"""Chroma-key generated assets (magenta) and cut the eraser NPC from the
doodle sheet (ink mask + hole fill for the white body)."""
import numpy as np
from scipy import ndimage
from PIL import Image, ImageFilter

SRC = '/home/hatch/workspace/study-rpg-dev/build/assets-src/'
OUT = '/home/hatch/workspace/study-rpg-dev/build/assets/'
import os; os.makedirs(OUT, exist_ok=True)
import glob

for path in glob.glob(SRC + 'media-generation-asset-*.webp'):
    name = path.split('asset-')[1].split('-0-')[0]
    im = Image.open(path).convert('RGB')
    a = np.asarray(im).astype(np.int32)
    dist = np.abs(a - np.array([255, 0, 255])).sum(axis=2)
    alpha = np.where(dist < 200, 0, 255).astype(np.uint8)
    alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)))  # erode 1px
    alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.7)))
    rgba = im.convert('RGBA'); rgba.putalpha(Image.fromarray(alpha))
    bbox = rgba.getbbox()
    rgba = rgba.crop(bbox)
    rgba.save(OUT + name + '.png')
    print(name, rgba.size)

# eraser NPC from doodle sheet
sheet = Image.open('/home/hatch/workspace/study-rpg-dev/concept/doodle-eraser-sheet.png').convert('RGB')
reg = sheet.crop((120, 370, 760, 1150))
a = np.asarray(reg).astype(np.int32)
lum = a.mean(axis=2); mx = a.max(axis=2); mn = a.min(axis=2)
ink = (lum < 135) | ((mx - mn) > 55)
lab, n = ndimage.label(ink)
objs = ndimage.find_objects(lab)
comps = []
for i, sl in enumerate(objs, 1):
    area = int((lab[sl] == i).sum())
    comps.append({'id': i, 'sl': sl, 'area': area})
comps.sort(key=lambda c: -c['area'])
body = comps[0]
mask = (lab == body['id'])
mask = ndimage.binary_fill_holes(mask)
# hands: components near body mid-height, outside body bbox
bx0, bx1 = body['sl'][1].start, body['sl'][1].stop
by0, by1 = body['sl'][0].start, body['sl'][0].stop
for c in comps[1:]:
    sl = c['sl']; cx = (sl[1].start+sl[1].stop)//2; cy = (sl[0].start+sl[0].stop)//2
    if 800 < c['area'] < 20000 and by0 + (by1-by0)*0.3 < cy < by1 - 10 and not (bx0 <= cx <= bx1):
        mask |= (lab == c['id'])
alpha = (mask.astype(np.uint8)) * 255
alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.MaxFilter(3)))
alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.7)))
rgba = reg.convert('RGBA'); rgba.putalpha(Image.fromarray(alpha))
rgba = rgba.crop(rgba.getbbox())
rgba.save(OUT + 'npc-eraser.png')
print('npc-eraser', rgba.size)
