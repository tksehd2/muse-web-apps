import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const load = file => readFileSync(new URL(file, root), 'utf8');
const scripts = [...load('index.html').matchAll(/<script src="([^"?]+\.js)(?:\?[^"]*)?"/g)]
  .map(m => m[1]).filter(file => !file.includes(':') && file !== 'game.js');
const ctx = vm.createContext({});
for (const file of scripts) vm.runInContext(load(file), ctx, { filename: file });
const { defs, links, layouts, types, skills, start, build, guard, images } = vm.runInContext(`({
  defs: WORLD_DEFS, links: CONNECTIONS, layouts: PLACEMENTS, types: FOE_TYPES,
  skills: ENEMY_SKILLS, start: START_WORLD, build: createWorldMap, guard: activeGuard, images: worldImages
})`, ctx);
const data = () => structuredClone({ defs, links, layouts, types });
const compile = d => build(d.defs, d.links, d.layouts, d.types, start);

test('学校とまちは一枚絵の方眼背景を使い、机は元の方眼紙と雲を保つ', () => {
  const { planets, byId } = compile(data());
  const files = images(planets, types);
  assert.equal(byId.ichichome.sky.background, 'paper-bg-crumpled');
  assert.equal(byId.ichichome.sky.near, 'cloud');
  assert.equal(byId.ichichome.sky.far, 'cloud-far');
  assert.ok(!byId.ichichome.sky.cover);
  for (const [id, key] of [['north-bank', 'bg-school-grid'], ['village', 'bg-town-grid']]) {
    const { sky } = byId[id];
    assert.equal(sky.background, key);
    assert.equal(sky.cover, true);
    assert.ok(!sky.near && !sky.far);
    assert.equal(files.get(key), key + '.webp');
  }
  assert.ok(![...files.keys()].some(key => key.startsWith('vista-')));
});

test('既存の座標・タイル数・往復・門番を保持する', () => {
  const { byId } = compile(data());
  for (const [id, tiles, R, entry, count] of [
    ['ichichome', 4, 815, 3888, 10], ['north-bank', 6, 1222, 2026, 10],
  ]) {
    const w = byId[id];
    assert.deepEqual([w.tiles, w.R, w.entryS, w.enemies.length], [tiles, R, entry, count]);
    const t = w.tapes.find(t => t.guardId);
    const boss = w.enemies.find(f => f.id === t.guardId);
    assert.equal(boss.foeType, id === 'ichichome' ? 'magnet' : 'teacher');
    assert.ok(Math.abs(boss.homeS - t.s) < 0.5);
    assert.equal(boss.patrolS[0], boss.patrolS[1]);
    const reverse = byId[t.toPlanet].tapes.find(r => r.s === t.toS);
    assert.equal(reverse.toPlanet, id);
    assert.equal(reverse.toS, t.s);
    assert.equal(guard(reverse, new Map()), null);
    const index = new Map([[boss.id, boss]]);
    assert.equal(guard(t, index), boss);
    boss.hidden = true;
    assert.equal(guard(t, index), null);
    assert.throws(() => guard(t, new Map()), /門番/);
  }
});

test('データだけで分岐・合流でき、配列順に依存しない', () => {
  const d = data();
  d.defs.push({ ...d.defs[1], id: 'test-branch', tiles: 8, saveY: 99, entry: 'test-back' });
  d.layouts['test-branch'] = { back: [], front: [] };
  d.links.push(
    { tex: 'test', a: { planet: 'ichichome', id: 'test-out', deg: 66 }, b: { planet: 'test-branch', id: 'test-back', deg: 150 } },
    { tex: 'test', a: { planet: 'test-branch', id: 'test-join', deg: 30 }, b: { planet: 'village', id: 'test-return', deg: 28 } },
  );
  d.defs.reverse();
  d.layouts.ichichome.back.reverse();
  const { byId, planets } = compile(d);
  const branch = byId['test-branch'];
  assert.equal(branch.R, 1630);
  assert.equal(branch.entryS, branch.tapes[0].s);
  assert.equal(branch.tapes[1].toPlanet, 'village');
  assert.ok(byId.village.tapes.some(t => t.id === 'test-return' && t.toPlanet === 'test-branch'));
  assert.equal(byId.ichichome.tapes[0].guardId, 'foe-magnet-ichichome-1');
  assert.equal(guard(byId.ichichome.tapes.find(t => t.id === 'test-out'), new Map()), null);
  assert.equal(images(planets, d.types).get('test'), 'test.png');
});

for (const [label, alter, expected] of [
  ['孤立', d => d.defs.push({ ...d.defs[1], id: 'isolated', saveY: -999 }), /到達できない/],
  ['存在しない接続先', d => d.links[0].a.planet = 'not-found', /接続先/],
  ['到着点の取り違え', d => d.defs[1].entry = 'tape-north', /到着テープ/],
  ['テープ重複', d => d.links[1].a.id = d.links[0].a.id, /テープID/],
  ['奇数タイル', d => d.defs[1].tiles = 5, /タイル数/],
  ['門番の参照切れ', d => d.layouts.ichichome.back.find(e => e.gate).gate = 'missing', /門番/],
  ['敵の保存番号重複', d => d.layouts.ichichome.back.find(e => e.gate).slot = 0, /保存番号/],
  ['保存座標重複', d => d.defs[1].saveY = d.defs[0].saveY, /保存座標/],
  ['不明な敵', d => delete d.types.teacher, /敵の配置/],
  ['前景の操作対象', d => d.layouts.ichichome.front.push({ type:'clinic', deg:90 }), /back/],
]) test('不正データを拒否：' + label, () => {
  const d = data();
  alter(d);
  assert.throws(() => compile(d), expected);
});

test('戦闘数値・行動順・支点・パーツ名が有効', () => {
  for (const [id, f] of Object.entries(types)) {
    assert.equal(f.kind, 'foe', id);
    assert.ok(f.name && f.texBase && f.battlePlan.cycle.length, id);
    for (const field of ['level', 'hp', 'power', 'interval', 'skillGrade']) {
      assert.ok(Number.isInteger(f[field]) && f[field] > 0, id + ': ' + field);
    }
    assert.ok(f.skillGrade <= 4 && f.gold >= 0 && f.exp >= 0, id);
    for (const key of f.battlePlan.cycle) assert.ok(Object.hasOwn(skills, key), id + ': ' + key);
    const { canvas: [w,h], parts, hinge, clickRad, pace, stride, lift } = f.rig;
    assert.ok(w > 0 && h > 0 && Number.isFinite(clickRad), id);
    if (parts) {
      const expected = ['armL','armR','legL','legR'];
      if (f.rig.motion === 'open') expected.push('canopy');
      if (f.rig.motion === 'lid') expected.push('lid');
      assert.deepEqual(Array.from(parts, p => p.role).sort(), expected.sort(), id);
      assert.ok(tempoValid(pace, stride, lift), id);
    }
    for (const p of parts ?? [{ tex: f.texArm, hinge }]) {
      const [x,y] = p.hinge;
      assert.ok(p.tex && x >= 0 && x <= w && y >= 0 && y <= h, id + ': ' + p.tex);
    }
  }
});
function tempoValid(...values) {
  return values.every(n => Number.isFinite(n) && n > 0);
}

test('まちの三つの道と二人の門番は独立している', () => {
  const { byId } = compile(data());
  const w = byId.village;
  assert.deepEqual([w.tiles, w.R, w.tapes.length, w.enemies.length], [8, 1630, 3, 14]);
  const positions = w.tapes.map(t => [t.deg, t.toPlanet]);
  assert.deepEqual(Array.from(positions, row => Array.from(row)), [[95,'north-bank'],[215,'clouds'],[335,'sea']]);
  const guards = new Map(w.enemies.filter(f => f.boss).map(f => [f.id, f]));
  assert.equal(guards.size, 2);
  assert.equal(guard(w.tapes[0], guards), null);
  for (const exit of w.tapes.slice(1)) {
    const boss = guard(exit, guards);
    assert.equal(boss.foeType, exit.toPlanet === 'clouds' ? 'whistle' : 'flag');
    boss.hidden = true;
    assert.equal(guard(exit, guards), null);
    assert.ok(guard(w.tapes.find(t => t !== exit && t.guardId), guards));
    boss.hidden = false;
    const back = byId[exit.toPlanet].tapes.find(t => t.s === exit.toS);
    assert.equal(back.toPlanet, w.id);
    assert.equal(back.toS, exit.s);
    assert.equal(guard(back, guards), null);
  }
  for (const type of ['cone','umbrella','bin']) assert.equal(w.enemies.filter(f => f.foeType === type).length, 4);
});

test('各惑星のシールショップとガチャは共通30品とレア度別の専用5品を共有する', () => {
  const { rollGacha, gachaFor, decorForSale, GACHA_PRICE, DECOR } =
    vm.runInContext('({rollGacha,gachaFor,decorForSale,GACHA_PRICE,DECOR})', ctx);
  const { byId } = compile(data());
  const worlds = {
    ichichome: ['pin-mushroom', 'pencil-pot', 'button-rock', 'memo-tree', 'pencil-lamp'],
    'north-bank': ['school-broom', 'school-desk', 'school-globe', 'school-blackboard', 'school-piano'],
    village: ['town-flowerbed', 'town-avenue-tree', 'town-traffic-light', 'town-fountain', 'town-ferris-wheel'],
  };
  const ranks = [['N', 50, 0], ['R', 80, .60], ['SR', 150, .85], ['SSR', 350, .95], ['SSSR', 800, .99]];
  assert.equal(GACHA_PRICE, 80);
  assert.equal(DECOR.length, 30);
  assert.throws(() => gachaFor({ id: '未設定' }), /未設定/);
  for (const [world, ids] of Object.entries(worlds)) {
    const planet = byId[world];
    const { items, exclusive } = gachaFor(planet);
    assert.deepEqual(Array.from(exclusive, item => item.id), ids);
    assert.equal(items.length, 35);
    const expected = new Set([...ids, ...DECOR.map(item => item.id)]);
    assert.deepEqual(new Set(items.map(item => item.id)), expected);
    for (const id of Object.values(worlds).flat()) {
      assert.equal(Boolean(decorForSale(planet, id)), ids.includes(id));
    }
    const drawn = new Set();
    for (const [index, [rank, price, lower]] of ranks.entries()) {
      assert.equal(exclusive[index].rarity, rank);
      const pool = items.filter(item => item.rarity === rank);
      const upper = ranks[index + 1]?.[2] ?? 1;
      for (const [i, item] of pool.entries()) {
        assert.equal(item.price, price);
        for (const rate of [lower, upper - 1e-8]) {
          const draws = [rate, (i + .5) / pool.length];
          const prize = rollGacha(planet, () => draws.shift());
          assert.equal(prize, item);
          drawn.add(prize.id);
        }
      }
    }
    assert.deepEqual(drawn, expected);
  }
  for (const layout of Object.values(layouts)) {
    assert.ok(![...layout.back, ...layout.front].some(e => worlds.village.includes(e.type)));
  }
});
