import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GEAR, GEAR_BY_ID, equipmentValue, gearDescription, purchaseGear, setGear } from '../src/equipment.js';
import { damageFor, freshSave, healingFor, incomingDamageFor, playerMaxHp, readSave, SKILL_BY_ID } from '../src/rules.js';

test('すべての商品に五段階あり、効果の表示は数値を含まない', () => {
  for (const family of new Set(GEAR.map(item => item.family))) {
    const stock = GEAR.filter(item => item.family === family);
    assert.deepEqual(stock.map(item => item.grade), [1, 2, 3, 4, 5]);
    const descriptions = stock.map(gearDescription);
    assert.equal(new Set(descriptions).size, 5);
    assert.ok(descriptions.every(text => !/[0-9%％]/.test(text)));
  }
});

test('購入・装着できる枠を制限し、同じ枠は入れ替わり、再開しても三枠を保存する', () => {
  const player = { ...freshSave('math'), gold: 45 };
  assert.equal(purchaseGear(player, 'sword-5'), true);
  assert.equal(purchaseGear(player, 'sword-5'), false);
  assert.equal(purchaseGear(player, 'cap-1'), false);
  assert.equal(setGear(player, 'head', 'sword-5'), false);
  assert.equal(setGear(player, 'weapon', 'sword-5'), true);
  Object.assign(player, { gold: 50 });
  for (const id of ['sword-1', 'cap-1', 'vest-1']) assert.equal(purchaseGear(player, id), true);
  setGear(player, 'weapon', 'sword-1');
  setGear(player, 'head', 'cap-1');
  setGear(player, 'body', 'vest-1');
  assert.deepEqual(readSave({ getItem: () => JSON.stringify(player) }).equipped,
    { weapon: 'sword-1', head: 'cap-1', body: 'vest-1' });
  assert.equal(setGear(player, 'weapon', null), true);
  assert.equal(player.equipped.weapon, null);
});

test('割合は合算、最低値は最大段階だけ。被弾が装備だけで0にはならない', () => {
  const effects = [{ grade: 3 }, { grade: 5 }];
  assert.equal(equipmentValue(12, effects), 17);
  assert.equal(equipmentValue(1000, effects), 1080);
  assert.equal(equipmentValue(12, effects, true), 7);
  assert.equal(equipmentValue(1000, effects, true), 920);
  assert.equal(equipmentValue(5, effects, true), 1);
  assert.equal(equipmentValue(0, effects, true), 0);
});

test('攻撃・属性・回復・最大HP・属性防御に各装備が一度だけ作用する', () => {
  const player = freshSave('math');
  player.equipped = { weapon: 'fire-rod-3', head: 'band-2', body: 'raincoat-2' };
  const foe = { element: 'grass' };
  assert.equal(damageFor(SKILL_BY_ID.spark, foe, () => 0, player).damage, 33);
  assert.equal(damageFor(SKILL_BY_ID.wave, foe, () => 1, player).damage, 10);
  player.hp = 3;
  assert.equal(healingFor(SKILL_BY_ID.heal, player, () => 1).amount, 14);
  player.equipped.head = 'cap-5';
  assert.equal(playerMaxHp(player), 37);
  assert.equal(player.hp, 3);
  assert.equal(incomingDamageFor(player, 5, 'water'), 3);
  assert.equal(incomingDamageFor(player, 5, 'fire'), 5);
  player.equipped.body = 'vest-1';
  assert.equal(incomingDamageFor(player, 5, 'fire'), 4);
  assert.equal(GEAR_BY_ID['vest-1'].grade, 1);
});

test('クリティカルの確率を段階分だけ加算し、一撃は重要な対戦で抽選しない', () => {
  const player = freshSave('math');
  const foe = { element: 'water' };
  player.equipped.weapon = 'keen-sword-5';
  assert.equal(damageFor(SKILL_BY_ID.spark, foe, () => .199, player).critical, true);
  assert.equal(damageFor(SKILL_BY_ID.spark, foe, () => .20, player).critical, false);
  assert.equal(healingFor(SKILL_BY_ID.heal, player, () => .199).critical, true);
  player.equipped.weapon = 'lucky-sword-2';
  assert.equal(damageFor(SKILL_BY_ID.spark, foe, () => .019, player).instant, true);
  assert.equal(damageFor(SKILL_BY_ID.spark, foe, () => .02, player).instant, false);
  assert.equal(damageFor(SKILL_BY_ID.spark, { ...foe, boss: true }, () => 0, player).instant, false);
  assert.equal(damageFor(SKILL_BY_ID.spark, { ...foe, instantDefeatImmune: true }, () => 0, player).instant, false);
});
