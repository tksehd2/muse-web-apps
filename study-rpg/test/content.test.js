import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTOR_ART, ACTOR_FRAME, GEAR_ART, GEAR_FRAME, GROUND_ART, HOUSE_ART, PROP_ART,
  SHOP_MERCHANT_IDLE, SHOP_MERCHANT_BLINK, SHOP_SKILL_ART, WORLD_ART, PAINTED_ART, FIELD_UI_ART, FX_ART } from '../src/content/art.js';
import { RESIDENT_TEMPLATES, placeResident } from '../src/content/residents.js';
import { makeShop, SHOP_ROLES } from '../src/content/shops.js';
import { FIELD_TYPES } from '../src/field/interactions.js';
import { MOVEMENT_TYPES } from '../src/field/movement.js';
import { ENEMY_PATTERNS } from '../src/battle/enemy-patterns.js';
import { ELEMENTS, SKILLS } from '../src/rules.js';
import { fieldObjectsFor, HOUSES, OUTDOOR_AREAS, RESIDENTS, TILE } from '../src/world.js';

function uniqueIds(list) {
  assert.equal(new Set(list.map(item => item.id)).size, list.length, 'ID が重複しています');
  for (const item of list) assert.match(item.id, /^[a-z0-9][a-z0-9-]*$/);
}

test('売り場ごとに男女二種類の絵が同じアトラスにあり、店で組み合わせられる', () => {
  const files = JSON.parse(readFileSync(new URL('../public/art/shop-merchants.json', import.meta.url), 'utf8'));
  assert.equal(Object.keys(files.frames).length, 12);
  for (const role of Object.keys(SHOP_ROLES)) for (const appearance of ['male', 'female']) {
    const { x, y, w, h } = files.frames[`${role}-${appearance}`].frame;
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= files.meta.size.w && y + h <= files.meta.size.h);
    const shop = makeShop('sample', { [role]: appearance });
    assert.ok(shop.furniture.some(prop => prop.frame === `${role}-${appearance}`));
    assert.ok(existsSync(new URL(`../public/art/${SHOP_ROLES[role].wares[0]}-icon.png`, import.meta.url)));
  }
});

test('装備と技能の商人十二人に足元を固定した八コマずつが揃っている', () => {
  const { atlas, count, motions, rest } = SHOP_MERCHANT_IDLE;
  const asset = name => new URL(`../public/art/${atlas}.${name}`, import.meta.url);
  const { frames } = JSON.parse(readFileSync(asset('json'), 'utf8'));
  const png = readFileSync(asset('png'));
  assert.equal(count, 8);
  assert.ok(rest.min > 0 && rest.max > rest.min);
  const staff = Object.keys(SHOP_ROLES)
    .flatMap(role => ['male', 'female'].map(variant => `${role}-${variant}`));
  assert.deepEqual(Object.keys(motions).sort(), staff.sort());
  assert.equal(Object.keys(frames).length, staff.length * count);
  for (const [row, [name, { rate }]] of Object.entries(motions).entries()) {
    assert.ok(rate > 0);
    for (let n = 0; n < count; n++) {
      const { frame: {x, y, w, h}, spriteSourceSize, sourceSize } = frames[`${name}-${n}`];
      assert.deepEqual(spriteSourceSize, {x: 0, y: 0, w, h});
      assert.deepEqual(sourceSize, {w, h});
      assert.equal(y, row * (h + 4) + 2);
      assert.ok(x + w <= png.readUInt32BE(16) && y + h <= png.readUInt32BE(20));
    }
  }
});

test('十二人のまばたきは静止コマと同じ寸法の素材を使う', () => {
  const { texture, width, height, rate, order } = SHOP_MERCHANT_BLINK;
  const idleAtlas = JSON.parse(readFileSync(new URL(`../public/art/${SHOP_MERCHANT_IDLE.atlas}.json`, import.meta.url), 'utf8'));
  const names = Object.keys(SHOP_MERCHANT_IDLE.motions);
  for (const name of names) assert.deepEqual(idleAtlas.frames[`${name}-0`].sourceSize, {w: width, h: height});
  const png = readFileSync(new URL(`../public/art/${texture}.png`, import.meta.url));
  assert.equal(png.readUInt32BE(16), width * 2);
  assert.equal(png.readUInt32BE(20), height * names.length);
  assert.deepEqual(order, [0, 1, 0]);
  assert.ok((order.length + 2) * 1000 / rate + 600 < SHOP_MERCHANT_IDLE.rest.min);
});

test('技能商人の男女六人は属性の差し色を描いた同じ寸法のアトラスから表示できる', () => {
  const { atlas, subjects } = SHOP_SKILL_ART;
  const { frames, meta } = JSON.parse(readFileSync(new URL(`../public/art/${atlas}.json`, import.meta.url), 'utf8'));
  const png = readFileSync(new URL(`../public/art/${atlas}.png`, import.meta.url));
  assert.deepEqual(Object.keys(frames).sort(), subjects.flatMap(subject => ['male', 'female']
    .map(variant => `${subject}-${variant}`)).sort());
  assert.deepEqual(meta.size, {w: png.readUInt32BE(16), h: png.readUInt32BE(20)});
  for (const { frame: {x, y, w, h} } of Object.values(frames)) {
    assert.equal(h, 144);
    assert.ok(x > 0 && y > 0 && x + w < meta.size.w && y + h < meta.size.h);
  }
});

test('区画が重ならず、地面・配置・IDが登録された範囲を使う', () => {
  uniqueIds(OUTDOOR_AREAS);
  uniqueIds(HOUSES);
  uniqueIds(RESIDENTS);
  uniqueIds([...RESIDENTS, ...fieldObjectsFor('street'), ...HOUSES.flatMap(house => fieldObjectsFor(house.id))]);
  for (const area of OUTDOOR_AREAS) {
    const a = area.bounds;
    for (const other of OUTDOOR_AREAS) {
      if (other === area) continue;
      const b = other.bounds;
      const overlaps = Math.max(a.left, b.left) < Math.min(a.right, b.right) && Math.max(a.top, b.top) < Math.min(a.bottom, b.bottom);
      assert.equal(overlaps, false, `${area.id} と ${other.id}`);
    }
    for (let y = a.top; y < a.bottom; y++) {
      for (let x = a.left; x < a.right; x++) {
        assert.ok(Object.hasOwn(GROUND_ART, area.ground(x, y)), `${area.id}: ${x},${y}`);
      }
    }
    for (const item of [...area.houses, ...area.residents, ...area.objects, ...(area.interactables ?? [])]) {
      assert.ok(a.left <= item.x && item.x < a.right && a.top <= item.y && item.y < a.bottom, item.id ?? item.type);
    }
    for (const prop of [...area.objects, ...(area.plantings ?? [])]) assert.ok(Object.hasOwn(PROP_ART, prop.type), prop.type);
  }
});

test('住人の種類を再利用でき、実際の配置の表示・移動・戦闘型が登録されている', () => {
  const copy = placeResident('droplet', { id: 'other-droplet', x: 4, y: 5 });
  assert.equal(copy.hp, RESIDENT_TEMPLATES.droplet.hp);
  assert.equal(copy.movement, 'chase');
  assert.equal(RESIDENT_TEMPLATES.droplet.x, undefined);
  for (const npc of RESIDENTS) {
    assert.ok(Object.hasOwn(FIELD_TYPES, npc.kind), npc.id);
    assert.ok(Object.hasOwn(ACTOR_ART, npc.actor) || Object.hasOwn(PROP_ART, npc.actor), npc.id);
    if (npc.movement) {
      assert.ok(Object.hasOwn(MOVEMENT_TYPES, npc.movement), npc.id);
      assert.ok(npc.interval > 0, npc.id);
    }
    if (npc.kind === 'foe') {
      assert.ok(Object.hasOwn(ENEMY_PATTERNS, npc.battlePattern ?? 'standard'), npc.id);
      assert.ok(Object.hasOwn(ACTOR_ART, npc.actor), npc.id);
      assert.ok(existsSync(new URL(`../public/art/arena-${npc.backdrop}.png`, import.meta.url)), npc.id);
    }
  }
});

test('登録した地面・キャラクター素材は読み込めるフレーム数を持つ', () => {
  const art = name => new URL(`../public/art/${name}.png`, import.meta.url);
  const size = name => {
    const header = readFileSync(art(name));
    return [header.readUInt32BE(16), header.readUInt32BE(20)];
  };
  const density = WORLD_ART.density;
  const world = name => WORLD_ART.directory + name;
  const tilePixels = TILE * density;
  const [tileWidth, tileHeight] = size(world('tiles'));
  assert.equal(tileWidth % tilePixels, 0);
  assert.equal(tileHeight, tilePixels);
  const frames = (tileWidth / tilePixels) * (tileHeight / tilePixels);
  for (const style of Object.values(GROUND_ART)) {
    const count = style.patternSize ? style.patternSize ** 2 : style.animation?.frames ?? 1;
    assert.ok(style.firstFrame + count <= frames);
  }
  assert.ok(WORLD_ART.shopFloor + 3 <= frames);
  for (const file of Object.values(ACTOR_ART)) {
    const [width, height] = size(PAINTED_ART + file);
    assert.equal(width % ACTOR_FRAME, 0);
    assert.equal(height % ACTOR_FRAME, 0);
    assert.ok((width / ACTOR_FRAME) * (height / ACTOR_FRAME) >= 128, file);
  }
  for (const file of GEAR_ART) {
    assert.deepEqual(size(PAINTED_ART + file), [8 * GEAR_FRAME.width, 16 * GEAR_FRAME.height], file);
    assert.deepEqual(size(PAINTED_ART + `${file}-icon`), [24, 24], file);
  }
  const skillFiles = SKILLS.map(({ id }) => `skill-${id}-icon`);
  const elements = Object.keys(ELEMENTS).map(id => `element-${id}-icon`);
  for (const file of [...skillFiles, ...elements]) assert.deepEqual(size(PAINTED_ART + file), [24, 24], file);
  assert.equal(new Set(skillFiles.map(file => readFileSync(art(PAINTED_ART + file)).toString('base64'))).size, SKILLS.length);
  for (const icon of [...FIELD_UI_ART, 'heart', 'menu', 'advance', 'add', 'empty', 'alert']) {
    assert.deepEqual(size(PAINTED_ART + `ui-${icon}`), [48, 48], icon);
  }
  assert.deepEqual(size(PAINTED_ART + 'ui-shield'), [96, 96]);
  for (const name of FX_ART) assert.ok(existsSync(art(PAINTED_ART + `fx-${name}`)));
  assert.deepEqual(size(PAINTED_ART + 'arena-ground'), [864, 480]);
  for (const backdrop of ['park', 'canal']) assert.deepEqual(size(PAINTED_ART + `arena-${backdrop}`), [864, 280]);
  for (const file of HOUSE_ART) assert.deepEqual(size(world(file)), [80 * density, 64 * density], file);
  for (const { file } of Object.values(PROP_ART)) {
    assert.deepEqual(size(world(file)), size(file).map(value => value * (file === 'river-fish' ? 1 : density)), file);
  }
  for (let wall = 0; wall <= WORLD_ART.shopWall; wall++) {
    assert.deepEqual(size(world(`wall-${wall}`)), [tilePixels, 24 * density]);
  }
  for (const role of Object.keys(SHOP_ROLES)) {
    assert.deepEqual(size(world(`shop-mat-${role}`)), [44 * density, 14 * density]);
  }
  for (const [name, width, height] of [
    ['shop-counter', 48, 20], ['shop-shelf', 50, 22], ['window', 20, 14], ['threshold', 22, 10],
  ]) assert.deepEqual(size(world(name)), [width * density, height * density]);
  for (const name of ['street-surround', 'room-surround']) {
    assert.deepEqual(size(world(name)), size(name), name);
  }
});
