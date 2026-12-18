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

test('机は方眼紙のみ、そらは水色の方眼に近景と遠景の雲を重ねる', () => {
  const { planets, byId } = compile(data());
  const files = images(planets, types);
  assert.equal(byId.ichichome.sky.background, 'paper-bg-crumpled');
  const desk = images([byId.ichichome], types);
  assert.ok(!desk.has('cloud') && !desk.has('cloud-far'));
  assert.ok(!byId.ichichome.sky.cover);
  const skyFiles = images([byId.clouds], types);
  assert.equal(byId.clouds.sky.near, 'cloud');
  assert.equal(byId.clouds.sky.far, 'cloud-far');
  assert.equal(skyFiles.get('cloud'), 'cloud.png');
  assert.equal(skyFiles.get('cloud-far'), 'cloud-far.png');
  assert.equal(skyFiles.get('bg-sky-grid'), 'bg-sky-grid.webp?v=182');
  for (const id of ['plane','rocket']) {
    assert.equal(byId[id].sky.near, 'cloud');
    assert.equal(byId[id].sky.far, 'cloud-far');
  }
  for (const [id, key] of [['north-bank', 'bg-school-grid'], ['village', 'bg-town-grid'], ['sea', 'bg-sea-grid']]) {
    const { sky } = byId[id];
    assert.equal(sky.background, key);
    assert.equal(sky.cover, true);
    assert.ok(!sky.near && !sky.far);
    assert.equal(files.get(key), key + (id === 'sea' ? '.webp?v=184' : '.webp'));
  }
  assert.ok(![...files.keys()].some(key => key.startsWith('vista-')));
});

test('海の桟橋は描画区間と同じ縦横比で、まちへの帰路を残す', () => {
  const { byId } = compile(data());
  const sea = byId.sea;
  const file = images([sea], types).get('band-sea');
  assert.equal(file, 'band-sea.webp?v=184');
  const bytes = readFileSync(new URL('assets/' + file.split('?')[0], root));
  const format = bytes.toString('ascii',12,16);
  assert.ok(['VP8X','VP8 ','VP8L'].includes(format));
  const size = format === 'VP8X' ? [bytes.readUIntLE(24,3)+1, bytes.readUIntLE(27,3)+1] :
    format === 'VP8L' ? [(bytes.readUInt32LE(21)&16383)+1, ((bytes.readUInt32LE(21)>>>14)&16383)+1] :
    [bytes.readUInt16LE(26)&16383, bytes.readUInt16LE(28)&16383];
  const {segPx,depth} = vm.runInContext('BAND',ctx);
  assert.equal(size[0]*depth, size[1]*segPx);
  const back = sea.tapes.find(t=>t.id==='tape-from-sea');
  assert.deepEqual([sea.saveY,back.deg,back.toPlanet,back.s],[-40,95,'village',sea.entryS]);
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
    if (f.rig.clips) {
      assert.ok(w > 0 && h > 0, id);
      assert.doesNotThrow(() => ctx.validateFoeClips(f.rig), id);
      assert.equal(ctx.foeTextureKeys(f).length, parts.length+1, id);
      continue;
    }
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

test('従来の13種の回転角・重なり順・寸法を保持する', () => {
  const original = {
    stapler:[180,87,.09], triangle:[158,150,.07], scotch:[224,120,.06], magnet:[211,225,.05],
    drawing:[119,120,-.74], textbook:[233,150,-.92], eraser:[116,150,-.98], teacher:[180,225,.68],
    cone:[136,120,-.48], umbrella:[180,150,-.7,'canopy'], bin:[150,150,-.66,'lid'],
    whistle:[246,225,-1.59,'armR'], flag:[246,225,.88],
  };
  for (const [id,expected] of Object.entries(original)) {
    const rig = types[id].rig;
    const front = (rig.parts ?? []).filter(p => p.front).map(p => p.role);
    assert.deepEqual([...rig.canvas,rig.clickRad,...front], expected, id);
  }
});

const clipRig = () => ({
  canvas:[80,100], pivot:[40,60], parts:[],
  clips:{
    idle:{ duration:1, tracks:{ base:{y:[0,-4,0],spin:2} } },
    move:{ duration:.5, tracks:{ base:{y:-12,spin:4} } },
    windup:{duration:.2,hold:true,tracks:{base:{scaleX:[1,1.2],spin:0}}},
    attack:{duration:.4,tracks:{base:{scaleY:[1,1.3,1]}},events:[{at:.1,event:'attackSound'}]},
  },
});

test('本体だけの敵でも待機・移動と戦闘を合成し、停止後の回転角を保持する', () => {
  const rig = clipRig();
  assert.deepEqual(Array.from(ctx.foeTextureKeys({texBase:'body',rig})),['body']);
  const events = [];
  const actor = ctx.createFoePlayer(rig, e => events.push(e));
  const other = ctx.createFoePlayer(rig);
  assert.equal(actor.update(.5,false).base.y,-4);
  assert.equal(actor.update(.125,true).base.y,-12);
  actor.play('windup');
  const ready = actor.update(.3,false).base;
  assert.equal(ready.rotation,1.5);
  assert.equal(ready.scaleX,1.2);
  assert.equal(other.update(0,false).base.scaleX,1);
  actor.play('attack');
  assert.equal(actor.update(.2,false).base.scaleY,1.3);
  actor.update(.25,false);
  assert.deepEqual(events,['attackSound']);
  actor.play('attack');
  actor.play('reset');
  assert.equal(actor.update(.2,false).base.scaleY,1);
  assert.deepEqual(events,['attackSound']);
});

test('複数階層の支点と自由な部品名を許可し、循環・未定義・不正な値を拒否する', () => {
  const rig = clipRig();
  rig.parts.push({role:'wheel',tex:'rotor',hinge:[40,33]},
    {role:'pin',parent:'wheel',tex:'button',hinge:[40,33]});
  rig.clips.idle.tracks.pin = {alpha:[.3,1,.3]};
  assert.equal(ctx.createFoePlayer(rig).update(.5,false).pin.alpha,1);
  for (const change of [
    r=>r.parts[0].parent='pin', r=>r.parts[1].role='wheel',
    r=>r.parts[0].hinge[1]=110, r=>r.clips.idle.tracks.bad={x:0},
    r=>r.clips.attack.duration=0, r=>r.clips.attack.events[0].at=-1,
    r=>r.clips.idle.tracks.pin.spin=[NaN], r=>r.clips.idle.tracks.pin.wrong=1,
  ]) {
    const wrong=structuredClone(rig);
    change(wrong);
    assert.throws(()=>ctx.validateFoeClips(wrong),/敵の動作/);
  }
});

test('従来の歩行・攻撃の両端で傘、ふた、コーン、笛を動かす', () => {
  const part = () => ({
    x:0, y:0, scale:.5,
    img:{ setY(y){this.y=y; return this;}, setX(x){this.x=x; return this;},
      setRotation(r){this.rotation=r; return this;}, setScale(x,y){this.scaleX=x; this.scaleY=y; return this;} },
  });
  function pose(id, stroke, walking=false) {
    const foe = types[id];
    const parts = Object.fromEntries(foe.rig.parts.map(p=>[p.role,part()]));
    const arm = part().img.setRotation(foe.rig.clickRad * stroke);
    const o = {foe, parts, base:part().img, arm, click:.25, clickRad:foe.rig.clickRad};
    ctx.animateWalkingFoe(o,0,walking);
    return o;
  }
  for (const id of ['drawing','textbook','eraser','teacher','cone','bin','umbrella','whistle','flag']) {
    const {parts} = pose(id,0,true);
    assert.equal(parts.legL.img.rotation,types[id].rig.stride);
    assert.equal(parts.legR.img.rotation,-types[id].rig.stride);
  }
  assert.equal(pose('umbrella',1).parts.canopy.img.scaleX,.56);
  assert.ok(pose('umbrella',-.32).parts.canopy.img.scaleX < .3);
  assert.equal(pose('bin',1).parts.lid.img.rotation,-1.04);
  assert.equal(pose('cone',1).base.rotation,.183);
  assert.equal(pose('whistle',1).parts.armR.img.rotation,0);
});

test('そらの5種は専用の動作から復帰し、音は指定時刻に一度だけ鳴る', () => {
  for (const [id,count] of Object.entries({ shizuku:5, hinata:6, kazaguruma:7, captain:5, professor:3 })) {
    const f = types[id], events = [];
    assert.equal(ctx.foeTextureKeys(f).length,count);
    const a = ctx.createFoePlayer(f.rig, e=>events.push(e));
    a.play('windup');
    const pose = a.update(.5,false);
    if (id === 'shizuku' || id === 'hinata') {
      for(const role of ['armL','armR','legL','legR']) assert.ok(pose[role], id+': '+role);
    }
    if (id === 'shizuku') assert.ok(pose.base.scaleY < .7);
    if (id === 'kazaguruma') assert.equal(pose.rotor.spin,0);
    a.play('attack');
    a.update(.04,false);
    assert.deepEqual(events,[]);
    a.update(.1,false);
    if (id === 'hinata') {
      assert.ok(pose.rays.scaleX > 1.2 && pose.rays.spin > 0 && pose.base.rotation === 0);
      for (const role of ['armL','armR','legL','legR']) assert.equal(pose[role].rotation,0);
    }
    if (id === 'kazaguruma') assert.ok(pose.rotor.spin > 12 && pose.hub.rotation === 0);
    if (id === 'captain') {
      assert.deepEqual(Array.from(f.rig.parts, p => p.role), ['mainGear','noseGear','wingNear','propeller']);
      assert.ok(pose.propeller.spin > 20 && pose.wingNear.angle < 0);
      assert.ok(!pose.legL && !pose.legR && pose.mainGear.angle < -.25 && pose.noseGear.angle > .25);
    }
    if (id === 'professor') assert.ok(pose.flame.scaleY > 1.2 && pose.base.y < -30);
    a.update(.6,false);
    if (id === 'captain') {
      for(const gear of [pose.mainGear,pose.noseGear]) assert.deepEqual([gear.angle,gear.y],[0,0]);
    }
    assert.deepEqual(events,f.attackSound ? ['attackSound'] : []);
    for (const mode of ['guard','damage','defeat','reset','victory','reset']) {
      a.play(mode);
      for (let i=0;i<30;i++) {
        for (const p of Object.values(a.update(1/60,false))) assert.ok(Object.values(p).every(Number.isFinite));
      }
    }
    assert.equal(pose.base.angle,0);
  }
});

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

test('そらは6区間、通常敵各3体、門番2体。片方を倒しても他方は通れない', () => {
  const { byId } = compile(data());
  const w = byId.clouds;
  assert.deepEqual([w.tiles, w.R, w.left, w.saveY, w.enemies.length, w.tapes.length], [6,1222,0,-30,11,3]);
  assert.equal(w.sky.background, 'bg-sky-grid');
  assert.equal(w.sky.cover, true);
  assert.equal(w.band.tex, 'band-sky');
  for (const type of ['shizuku','hinata','kazaguruma']) {
    assert.equal(w.enemies.filter(e => !e.boss && e.foeType === type).length, 3);
  }
  const guards = new Map(w.enemies.filter(e => e.boss).map(e => [e.id,e]));
  assert.equal(guards.size, 2);
  const entry = w.tapes.find(t => t.id === 'tape-from-clouds');
  assert.deepEqual([w.entryS,entry.deg,entry.toPlanet,guard(entry,guards)], [entry.s,95,'village',null]);
  for (const [dest,deg,kind] of [['plane',335,'captain'],['rocket',215,'professor']]) {
    const gate = w.tapes.find(t => t.toPlanet === dest);
    const other = w.tapes.find(t => t.guardId && t !== gate);
    const boss = guard(gate,guards);
    assert.deepEqual([gate.deg,boss.foeType,boss.hp,boss.level], [deg,kind,220,10]);
    boss.hidden = true;
    assert.equal(guard(gate,guards), null);
    assert.ok(guard(other,guards));
    boss.hidden = false;
    const [back] = byId[dest].tapes;
    assert.deepEqual([byId[dest].tapes.length,back.s,back.toPlanet,back.toS,guard(back,guards)],
      [1,gate.toS,'clouds',gate.s,null]);
  }
});

test('各惑星のシールショップとガチャは共通30品とレア度別の専用5品を共有する', () => {
  const { rollGacha, gachaFor, decorForSale, GACHA_PRICE, DECOR } =
    vm.runInContext('({rollGacha,gachaFor,decorForSale,GACHA_PRICE,DECOR})', ctx);
  const { byId } = compile(data());
  const worlds = {
    ichichome: ['pin-mushroom', 'pencil-pot', 'button-rock', 'memo-tree', 'pencil-lamp'],
    'north-bank': ['school-broom', 'school-desk', 'school-globe', 'school-blackboard', 'school-piano'],
    village: ['town-flowerbed', 'town-avenue-tree', 'town-traffic-light', 'town-fountain', 'town-ferris-wheel'],
    sea: ['sea-ring','sea-castle','sea-parasol','sea-treasure','sea-lighthouse'],
    clouds: ['sky-windsock', 'sky-bench', 'sky-cottage', 'sky-tower', 'sky-balloon'],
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

test('うみの6区間に3属性の敵を各3体配置し、竜宮城と潜水艦を独立して開ける',()=>{
  const {byId}=compile(data()), w=byId.sea;
  assert.deepEqual([w.tiles,w.name,w.enemies.length,w.tapes.length,w.gacha],[6,'うみ',11,3,'sea']);
  for(const [id,element] of [['bluecrab','fire'],['scallop','water'],['piergull','grass']]){
    assert.equal(w.enemies.filter(e=>!e.boss && e.foeType===id && e.element===element).length,3);
  }
  const guards=new Map(w.enemies.filter(e=>e.boss).map(e=>[e.id,e]));
  assert.equal(guards.size,2);
  for (const [dest,deg,id] of [['palace',335,'seaturtle'],['submarine',215,'deepguard']]){
    const gate=w.tapes.find(t=>t.toPlanet===dest);
    const boss=guard(gate,guards);
    assert.deepEqual([gate.deg,boss.foeType,boss.level,boss.hp],[deg,id,10,220]);
    boss.hidden=true;
    assert.equal(guard(gate,guards),null);
    assert.equal(w.tapes.filter(t=>guard(t,guards)).length,1);
    const [back]=byId[dest].tapes;
    assert.deepEqual([back.s,back.toPlanet,back.toS,guard(back,guards)],[gate.toS,'sea',gate.s,null]);
    boss.hidden=false;
  }
});

test('うみの全動作が復帰し、固有音を攻撃につき一度だけ通知する',()=>{
  for(const id of ['bluecrab','scallop','piergull','seaturtle','deepguard']){
    const f=types[id],events=[];
    const player=ctx.createFoePlayer(f.rig,e=>events.push(e));
    for(const name of ['guard','damage','windup','attack','victory','defeat','reset']){
      player.play(name);
      for(let i=0;i<60;i++){
        const pose=player.update(1/60,false);
        for(const part of Object.values(pose))assert.ok(Object.values(part).every(Number.isFinite),id);
        if(name==='reset')assert.equal(pose.base.angle,0);
      }
    }
    assert.deepEqual(events,id==='piergull'?[]:['attackSound']);
  }
});
