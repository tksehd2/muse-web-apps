import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arenaLayout, clampFocus, nextFocus, projectionFor, TILE_DISPLAY_PX } from '../src/view.js';
import { TILE } from '../src/world.js';
const bounds = { left: -96, top: -80, right: 416, bottom: 304 };
const zone = { x: 32, y: 24 };

test('画面の幅と高さに関係なく一マス32pxで、画面が広いほど多く表示する', () => {
  for (const frame of [{ width: 963, height: 1032 }, { width: 390, height: 506 }]) {
    const view = projectionFor(frame);
    assert.equal(TILE * view.zoom, 32);
    assert.equal(TILE * view.zoom, TILE_DISPLAY_PX);
    assert.equal(view.width * view.zoom, frame.width);
    assert.equal(view.height * view.zoom, frame.height);
  }
  assert.ok(projectionFor({ width: 963, height: 1032 }).width > projectionFor({ width: 390, height: 506 }).width);
});

test('縦の小さな画面でも、双方のキャラクターと相手の体力ゲージを同倍率で収める', () => {
  const view = projectionFor({ width: 320, height: 340 });
  const { player, enemy } = arenaLayout(view);
  const left = 176 - view.width / 2, right = 176 + view.width / 2;
  const top = 120 - view.height / 2, bottom = 120 + view.height / 2;
  assert.ok(player.x - 28 > left);
  assert.ok(enemy.x + 35 < right);
  assert.ok(enemy.y - 72 > top);
  assert.ok(player.y + 5 < bottom);
});

test('追従の余白内は動かさず、外へ出てもプレイヤーにぴったり張り付かない', () => {
  const view = { width: 320, height: 260 }, target = { x: 168, y: 134 };
  assert.deepEqual(nextFocus(target, { x: 152, y: 150 }, view, bounds, zone), target);
  assert.deepEqual(nextFocus(target, { x: 136, y: 134 }, view, bounds, zone), target);
  assert.deepEqual(nextFocus(target, { x: 120, y: 182 }, view, bounds, zone), { x: 152, y: 158 });
});

test('マップ端は表示範囲で止め、既に全部見える軸は中央に置く', () => {
  assert.deepEqual(clampFocus({ x: -800, y: -800 }, { width: 320, height: 260 }, bounds), { x: 64, y: 50 });
  assert.deepEqual(clampFocus({ x: 800, y: 800 }, { width: 320, height: 260 }, bounds), { x: 256, y: 174 });
  assert.deepEqual(clampFocus({ x: -800, y: 800 }, { width: 600, height: 500 }, bounds), { x: 160, y: 112 });
});
