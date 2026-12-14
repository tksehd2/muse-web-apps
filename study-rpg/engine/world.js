// ゲームと検証ツールで共有する、画面や保存領域に依存しないワールド構築処理。
const TILEPX = 96;
const BAND = { segPx: 1280, depth: 132 };
const arcFromTiles = (planet, x) => (x - planet.left + 0.5) * TILEPX;
const arcAt = (planet, deg) => deg * Math.PI / 180 * planet.R;

// カメラの累積移動量を一周分の遠景に対応させる。画面の外でだけ反対側へ回り込む。
function vistaOffset(vista, index, turns) {
  const count = vista.keys.length;
  const offset = index - (turns - vista.startDeg / 360) * count;
  return (offset - count * Math.floor(offset / count + .5)) * vista.width;
}
const FIELD_SHOP_ROLES = Object.freeze({
  'weapon-a': 'weapon', 'weapon-b': 'armor', 'skill-fire': 'math',
  'skill-water': 'english', 'skill-grass': 'japanese', 'sticker-shop': 'sticker',
});

function buildFieldTargets(planet, layout = PLACEMENTS[planet.id]) {
  const id = planet.id;
  const targets = [];
  for (const { type, deg } of layout.back) {
    if (type === 'foe') continue;
    const pos = { planet: id, s: arcAt(planet, deg) };
    if (type === 'clinic') targets.push({ ...pos, id: 'clinic-' + id, kind: 'clinic' });
    else if (Object.hasOwn(FIELD_SHOP_ROLES, type)) targets.push({
      ...pos, id: 'shop-' + type + '-' + id, kind: 'merchant', role: FIELD_SHOP_ROLES[type], shopIcon: type,
    });
    else if (type === 'signpost') targets.push({ ...pos, id: 'signpost-' + id + '-' + deg, kind: 'signpost' });
    else if (type === 'vending-machine') targets.push({ ...pos, id: 'vending-' + id, kind: 'vending' });
    else if (type === 'piggy-bank') targets.push({ ...pos, id: 'piggy-' + id + '-' + deg, kind: 'piggy', deg });
  }
  const order = ['clinic', 'merchant', 'signpost', 'vending', 'piggy'];
  return targets.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

function createWorldMap(defs, links, layouts, monsters, startId) {
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const validAngle = x => Number.isFinite(x) && x >= 0 && x < 360;
  const byId = Object.create(null);
  const rows = new Set();
  const planets = defs.map(def => {
    const { id, tiles, left, saveY } = def;
    check(typeof id === 'string' && /^[a-z][a-z0-9-]*$/.test(id) && !byId[id] && !['title', 'battle', 'boss'].includes(id), 'ワールドIDが不正または重複: ' + id);
    check(Number.isInteger(tiles) && tiles >= 4 && tiles % 2 === 0, id + ': タイル数は4以上の偶数');
    check(Number.isInteger(left) && Number.isInteger(saveY) && !rows.has(saveY), id + ': 保存座標が不正または重複');
    rows.add(saveY);
    check(def.name && def.sky?.background && def.band?.tex && Number.isInteger(def.band.fill), id + ': 表示設定が不足');
    for (const scene of ['field', 'battle', 'boss']) {
      check(typeof def.bgm?.[scene] === 'string' && def.bgm[scene].length > 0, id + ': BGMの設定が不足: ' + scene);
    }
    const R = Math.round(tiles * BAND.segPx / (2 * Math.PI));
    const vista = def.sky.vista;
    if (vista) {
      const { keys, width, startDeg, alpha, baseline } = vista;
      check(Array.isArray(keys) && keys.length >= 2 && new Set(keys).size === keys.length, id + ': 遠景の区間が不足または重複');
      check(validAngle(startDeg) && alpha > 0 && alpha <= 1 && baseline > 0 && baseline < 1, id + ': 遠景の表示設定が不正');
      // 端の1区間を入れ替えても最大表示幅を覆い、地面より遅く動くこと。
      check((keys.length - 1) * width >= 1280 && keys.length * width < 2 * Math.PI * R, id + ': 遠景の幅が不正');
    }
    return byId[id] = { ...def, R, tapes: [], enemies: [] };
  });
  check(byId[startId], '開始ワールドがありません: ' + startId);
  const endpoints = new Map();
  function connect(from, to, tex) {
    const world = byId[from.planet], dest = byId[to.planet];
    check(world && dest && world !== dest && tex, '接続先またはテープが不正: ' + from.id);
    check(typeof from.id === 'string' && /^[a-z][a-z0-9-]*$/.test(from.id) && !endpoints.has(from.id), 'テープIDが不正または重複: ' + from.id);
    check(validAngle(from.deg) && validAngle(to.deg), 'テープの角度が不正: ' + from.id);
    const tape = { id: from.id, planet: from.planet, deg: from.deg, kind: 'tape', s: Math.round(arcAt(world, from.deg)),
      toPlanet: dest.id, toS: Math.round(arcAt(dest, to.deg)), tex };
    check(!world.tapes.some(t => t.s === tape.s), '同じ位置にテープが重複: ' + from.id);
    world.tapes.push(tape);
    endpoints.set(from.id, tape);
  }
  for (const { a, b, tex } of links) {
    connect(a, b, tex);
    connect(b, a, tex);
  }

  const reachable = new Set([startId]);
  for (const id of reachable) for (const t of byId[id].tapes) reachable.add(t.toPlanet);
  for (const id of Object.keys(layouts)) check(byId[id], '配置先がありません: ' + id);
  const foeIds = new Set();
  for (const world of planets) {
    const { id, R } = world;
    check(reachable.has(id), '到達できないワールド: ' + id);
    if (id === startId) {
      check(Number.isInteger(world.spawnX), id + ': 開始座標がありません');
      world.entryS = arcFromTiles(world, world.spawnX);
      check(world.entryS >= 0 && world.entryS < 2 * Math.PI * R, id + ': 開始位置が範囲外');
    } else {
      const entry = endpoints.get(world.entry);
      check(entry?.planet === id, id + ': 到着テープが不正: ' + world.entry);
      world.entryS = entry.s;
    }
    const layout = layouts[id];
    check(Array.isArray(layout?.back) && Array.isArray(layout?.front), id + ': 配置がありません');
    check(!buildFieldTargets(world, { back: layout.front }).length, id + ': 操作対象は back に配置してください');
    const slots = new Set();
    for (const e of [...layout.back, ...layout.front]) {
      check(e.gate ? e.type === 'foe' && e.deg === undefined : validAngle(e.deg), id + ': 配置角度が不正: ' + e.type);
      if (e.type !== 'foe') continue;
      const type = monsters[e.foe];
      check(type?.rig && layout.back.includes(e), id + ': 敵の配置が不正: ' + e.foe);
      check(Number.isSafeInteger(e.slot) && e.slot >= 0 && !slots.has(e.slot), id + ': 敵の保存番号が不正または重複: ' + e.slot);
      slots.add(e.slot);
      const foeId = 'foe-' + e.foe + '-' + id + '-' + e.slot;
      check(!foeIds.has(foeId), '敵の保存IDが重複: ' + foeId);
      foeIds.add(foeId);
      const gate = endpoints.get(e.gate);
      if (e.gate) {
        check(gate?.planet === id && type.boss && !gate.guardId && !e.range, id + ': 門番の指定が不正: ' + e.gate);
        gate.guardId = foeId;
      }
      const range = gate ? 0 : e.range ?? 6;
      check(Number.isFinite(range) && range >= 0 && range < 180, foeId + ': 巡回範囲が不正');
      const deg = gate ? gate.deg : e.deg;
      const circ = 2 * Math.PI * R;
      const homeS = (arcAt(world, deg) % circ + circ) % circ;
      const half = arcAt(world, range);
      world.enemies.push({ ...type, id: foeId, planet: id, foeType: e.foe, homeS, patrolS: [homeS - half, homeS + half] });
    }
  }
  return { planets, byId, start: byId[startId] };
}

function bootFoes(save) {
  return PLANETS.flatMap(p => p.enemies.map(foe => ({
    ...foe, s: foe.homeS, patrolDir: 1, moving: false, alerted: false,
    hidden: (save.defeated[foe.id] ?? 0) > save.steps,
  })));
}

function activeGuard(tape, enemyById) {
  if (!tape.guardId) return null;
  const boss = enemyById.get(tape.guardId);
  if (!boss) throw new Error('門番がありません: ' + tape.id);
  return boss.hidden ? null : boss;
}

// キーとファイル名は一箇所で対応付ける。複数のワールドで使う画像は一度だけ読み込む。
function worldImages(planets, monsters) {
  const images = new Map();
  function add(key, file) {
    if (images.has(key) && images.get(key) !== file) throw new Error('画像キーが重複: ' + key);
    images.set(key, file);
  }
  const used = new Set();
  for (const p of planets) {
    add(p.band.tex, p.band.tex + '.webp' + (p.band.revision ? '?v=' + p.band.revision : ''));
    add(p.sky.background, p.sky.background + '.webp');
    for (const key of p.sky.vista?.keys ?? []) add(key, key + '.webp');
    for (const key of [p.sky.near, p.sky.far]) if (key) add(key, key + '.png');
    for (const tape of p.tapes) add(tape.tex, tape.tex + '.png');
    for (const foe of p.enemies) used.add(foe.foeType);
  }
  for (const id of used) {
    const { texBase, texArm, rig, suffix = '', revision } = monsters[id];
    const keys = rig.parts ? [texBase, ...rig.parts.map(part => part.tex)] : [texBase, texArm];
    for (const key of keys) add(key, key + suffix + '.png' + (revision ? '?v=' + revision : ''));
  }
  return images;
}

const { planets: PLANETS, byId: PLANET_BY_ID, start: START_PLANET } =
  createWorldMap(WORLD_DEFS, CONNECTIONS, PLACEMENTS, FOE_TYPES, START_WORLD);
