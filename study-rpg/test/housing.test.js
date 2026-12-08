import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awardDecor, furnitureAt, housingFrom, LOOT, nearestHome, newHousing, placeFurniture, STARTER_HOME, storeFurniture, wearCosmetic } from '../src/housing.js';
import { freshSave } from '../src/rules.js';
import { homeRespawn, isBlocked, roomFor } from '../src/world.js';

test('一勝目にも最高の家具が出る。通常抽選が外れ続けても五・十五・二十五勝までに三つそろう', () => {
  const early = newHousing();
  assert.deepEqual(awardDecor(early, () => 0), ['star-fountain']);
  const housing = newHousing(), awards = [];
  for (let win = 1; win <= 25; win++) {
    const items = awardDecor(housing, () => .99);
    if (items.length) awards.push([win, ...items]);
  }
  assert.deepEqual(awards, [[5, 'flower-pot'], [15, 'map-desk'], [25, 'star-fountain']]);
  assert.equal(housing.tutorial, 3);
  const after = [];
  for (let win = 2; win <= 25; win++) after.push(...awardDecor(early, () => .99));
  assert.ok(!after.includes('star-fountain'));
});

test('天井が重なると最高だけを出し、低い方は次の勝利まで保持する', () => {
  const housing = { ...newHousing(), tutorial: 3, wins: 25 };
  housing.pity.N = LOOT.N[1] - 1;
  housing.pity.SSSR = LOOT.SSSR[1] - 1;
  assert.deepEqual(awardDecor(housing, () => .99), ['star-fountain']);
  assert.equal(housing.pity.N, LOOT.N[1]);
  assert.deepEqual(awardDecor(housing, () => .99), ['flower-pot']);
  assert.equal(housing.pity.SSSR, 1);
});

test('四マスを確認して置き、右下からも回収できる。出入口は家具で塞がない', () => {
  const player = freshSave('math'), { housing } = player, room = roomFor(STARTER_HOME);
  housing.items['map-desk'] = 1;
  housing.items['flower-pot'] = 1;
  const area = room.house.placement;
  assert.equal(placeFurniture(housing, STARTER_HOME, area, 'map-desk', 11, 8), false);
  assert.equal(placeFurniture(housing, STARTER_HOME, area, 'map-desk', 9, 6), true);
  assert.equal(furnitureAt(housing, STARTER_HOME, 10, 7).id, 'map-desk');
  assert.equal(placeFurniture(housing, STARTER_HOME, area, 'flower-pot', 10, 7), false);
  assert.equal(isBlocked(STARTER_HOME, 10, 7, player), true);
  assert.equal(isBlocked(STARTER_HOME, room.entry.x, room.entry.y, player), false);
  assert.equal(storeFurniture(housing, STARTER_HOME, 10, 7), true);
  assert.equal(housing.items['map-desk'], 1);
  assert.equal(isBlocked(STARTER_HOME, 10, 7, player), false);
});

test('未所有の家を除いて現在地から最短の家を選ぶ。旧セーブにも無料の家がある', () => {
  const owned = [{ id: 'a', x: 2, y: 4 }, { id: 'b', x: 12, y: 12 }, { id: 'c', x: 16, y: 13 }];
  assert.equal(nearestHome(owned, ['a', 'b'], { x: 18, y: 17 }).id, 'b');
  assert.equal(nearestHome(owned, ['a', 'b'], { x: 5, y: 8 }).id, 'a');
  const state = freshSave('math');
  state.housing = housingFrom(undefined);
  assert.equal(homeRespawn(state).map, STARTER_HOME);
});

test('見た目は一つだけ保存され、家具として置けず、外しても所持品は残る', () => {
  const housing = newHousing();
  housing.items['magic-circle'] = 1;
  assert.equal(wearCosmetic(housing, 'star-fountain'), false);
  assert.equal(wearCosmetic(housing, 'magic-circle'), true);
  assert.equal(housingFrom(housing).cosmetic, 'magic-circle');
  assert.equal(placeFurniture(housing, STARTER_HOME, { x: 0, y: 0, width: 3, height: 3 }, 'magic-circle', 0, 0), false);
  assert.equal(wearCosmetic(housing, null), true);
  assert.equal(housing.items['magic-circle'], 1);
});
