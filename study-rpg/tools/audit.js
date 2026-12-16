import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const root = new URL('../', import.meta.url);

// 元のファイル名を再実装せず、実際のローダー・UI関数から参照を収集する。
export function inventory() {
  const images = {};
  Game.prototype.preload.call({ load: { on() {}, image(key, path) {
    if (Object.hasOwn(images, key)) throw Error('画像キーの重複: ' + key);
    images[key] = path.split('?')[0];
  } } });
  const urls = [
    ...Object.values(images), ...Object.values(GACHA_CAPSULE),
    ...SFX_NAMES.map(id => 'assets/audio/sfx-' + id + '.mp3'),
    ...Object.values(BGM_FILES).map(id => 'assets/audio/' + id + '.ogg'),
    ...FIELD_UI_ART.map(actionPicture),
  ];
  const snippets = [
    ...['add','minus','empty','sound-off','sound-on'].map(id => uiPicture(id)),
    ...Object.keys(ELEMENTS).map(id => icon('element', id)),
    ...SKILLS.map(s => icon('skill', s.id)),
    ...GEAR.map(g => icon('gear', g.family + gearArtVer(g.family))),
    ...[...DECOR, ...PLANET_DECOR].map(decorPicture),
  ];
  for (const html of snippets) urls.push(...html.match(/assets\/[\w./-]+\.png/g) ?? []);
  const worlds = PLANETS.map(p => ({
    id: p.id, radius: p.R, tapes: p.tapes, entry: p.entryS, name: p.name,
    objects: [...PLACEMENTS[p.id].back, ...PLACEMENTS[p.id].front].filter(e => e.type !== 'foe'),
    enemies: p.enemies, targets: fieldTargets[p.id],
  }));
  const monsters = Object.fromEntries(Object.entries(FOE_TYPES).map(([id,foe]) =>
    [id,{...foe,textureKeys:foeTextureKeys(foe)}]));
  return { urls, images, worlds, monsters };
}

export function checkAssets({ urls, images, worlds, monsters }) {
  const used = new Set(urls);
  for (const file of ['index.html','style.css','manifest.webmanifest','game.js']) {
    const text = readFileSync(new URL(file, root), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const url of text.match(/assets\/[\w/-]+\.(?:png|webp|mp3|ogg)\b/g) ?? []) used.add(url);
  }
  const files = new Set(readdirSync(new URL('assets/', root), { recursive: true, withFileTypes: true })
    .filter(f => f.isFile()).map(f => relative(fileURLToPath(root), join(f.parentPath, f.name)).split(sep).join('/')));
  const missing = [...used].filter(key => !files.has(key));
  const unused = [...files].filter(key => !used.has(key));
  assert.deepEqual(missing, [], '参照先がありません: ' + missing.join(', '));
  assert.deepEqual(unused, [], '未参照の候補（削除前に要確認）: ' + unused.join(', '));
  const pngs = new Map();
  const get = key => {
    assert.ok(images[key], '未登録の画像: ' + key);
    if (!pngs.has(key)) pngs.set(key, PNG.sync.read(readFileSync(new URL(images[key], root))));
    return pngs.get(key);
  };
  const warnings = [];
  const usedTypes = new Set(worlds.flatMap(p => p.enemies.map(f => f.foeType)));
  for (const [id, f] of Object.entries(monsters)) {
    assert.ok(usedTypes.has(id), '未配置の敵: ' + id);
    const { canvas: [w,h] } = f.rig;
    const base = get(f.texBase);
    const scale = base.width / w;
    assert.ok(scale === base.height / h && scale === 2, id + ': 表示寸法に対して2倍の素材が必要です');
    for (const key of f.textureKeys) {
      const image = get(key);
      assert.deepEqual([image.width, image.height], [base.width, base.height], key + ': 座標系が不一致');
      const extra = fragments(image);
      if (extra > 0) warnings.push(key + ': 独立した画素の塊 ' + extra + ' 個（目視確認）');
    }
  }
  for (const p of worlds) {
    // 透明な余白を除いた幅に巡回範囲を加え、円周の継ぎ目を含めて隣接候補を調べる。
    const objects = p.objects.map(e => ({
      label: e.type + '@' + e.deg, pos: e.deg * Math.PI / 180 * p.radius,
      half: visibleWidth(get(e.type)) / 2,
    }));
    for (const f of p.enemies) objects.push({
      label: f.id, pos: f.homeS, half: f.rig.canvas[0] / 2 + (f.patrolS[1] - f.patrolS[0]) / 2,
    });
    for (const t of p.tapes) objects.push({ label: t.id, pos: t.s, half: 48, guard: t.guardId });
    for (const [i, a] of objects.entries()) for (const b of objects.slice(i+1)) {
      if (a.guard === b.label || b.guard === a.label) continue;
      const d = Math.abs(a.pos - b.pos);
      const overlap = a.half + b.half - Math.min(d, 2 * Math.PI * p.radius - d);
      if (overlap > 0) warnings.push(p.id + ': ' + a.label + ' / ' + b.label + ' 幅の重なり候補 ' + Math.ceil(overlap) + 'px');
    }
  }
  return { files: files.size, images: Object.keys(images).length, warnings };
}

function visibleWidth({ width, data }) {
  let left = width, right = -1;
  for (let i=0; i<data.length/4; i++) if (data[i*4+3] >= 96) {
    left = Math.min(left, i%width);
    right = Math.max(right, i%width);
  }
  assert.ok(right >= left, '透明な画像');
  return right - left + 1;
}

// アルファ値を使って8方向の連結成分を数える。顔や意図した離れた線もあるため分離は警告扱い。
export function fragments({ width, height, data }) {
  const mask = new Uint8Array(width*height);
  for (let i=0; i<mask.length; i++) mask[i] = Number(data[4*i+3] >= 48);
  assert.ok(mask.includes(0) && mask.includes(1), '透明部分または描画部分がないパーツ');
  let components = 0;
  for (let i=0; i<mask.length; i++) {
    if (!mask[i]) continue;
    const stack = [i];
    mask[i] = 0;
    let count = 0;
    while (stack.length) {
      const pos = stack.pop();
      count++;
      for (let dy=-1; dy<=1; dy++) for (let dx=-1; dx<=1; dx++) {
        const x = pos%width + dx, j = pos + dy*width + dx;
        if (x < 0 || x >= width || !mask[j]) continue;
        mask[j] = 0;
        stack.push(j);
      }
    }
    if (count >= 3) components++;
  }
  assert.ok(components > 0, '有効なパーツがありません');
  return components-1;
}
