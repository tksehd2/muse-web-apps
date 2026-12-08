import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arenaEnemyHud, arenaLayout, arenaSurfaces, clampFocus, nextFocus, projectionFor, TILE_DISPLAY_PX } from '../src/view.js';
import { HEIGHT, TILE, WIDTH } from '../src/world.js';
import { actorLayersAt, fieldDepth } from '../src/field/render-order.js';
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

test('遠景の絵に依存せず、二人の足場は共通の路面に収まる', () => {
  const area = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
  for (const frame of [{width: 320, height: 224}, {width: 390, height: 620},
    {width: 1366, height: 768}, {width: 2560, height: 1600}]) {
    const view = projectionFor(frame);
    const layout = arenaLayout(view);
    const surfaces = arenaSurfaces(area, view, layout);
    assert.ok(surfaces.groundY <= layout.enemy.y - 20);
    assert.ok(surfaces.groundY <= layout.player.y - 20);
    assert.equal(surfaces.distantY + surfaces.distantHeight, surfaces.groundY);
    assert.ok(surfaces.distantY <= (HEIGHT - view.height) / 2);
    assert.ok(surfaces.groundY + surfaces.groundHeight >= (HEIGHT + view.height) / 2);
    assert.ok(surfaces.width >= view.width);
    assert.deepEqual(arenaLayout(view), layout);
  }
});

test('追従の余白内は動かさず、外へ出てもプレイヤーにぴったり張り付かない', () => {
  const view = { width: 320, height: 260 }, target = { x: 168, y: 134 };
  assert.deepEqual(nextFocus(target, { x: 152, y: 150 }, view, bounds, zone), target);
  assert.deepEqual(nextFocus(target, { x: 136, y: 134 }, view, bounds, zone), target);
  assert.deepEqual(nextFocus(target, { x: 120, y: 182 }, view, bounds, zone), { x: 152, y: 158 });
});

test('相手の名前とレベルは、狭い縦横どちらでも体力ゲージの上に収まる', () => {
  for (const frame of [{ width: 320, height: 336 }, { width: 397, height: 220 }, { width: 830, height: 640 }]) {
    const area = { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    const view = projectionFor(frame), label = { width: 86, height: 15 };
    const { enemy } = arenaLayout(view);
    const hud = arenaEnemyHud(enemy, area, view, label);
    const left = (WIDTH - view.width) / 2, top = (HEIGHT - view.height) / 2;
    assert.ok(hud.labelX - label.width / 2 >= left + 4);
    assert.ok(hud.labelX + label.width / 2 <= left + view.width - 4);
    assert.ok(hud.labelY - label.height >= top + 4);
    assert.ok(hud.labelY < hud.y - 3);
  }
});

test('マップ端は表示範囲で止め、既に全部見える軸は中央に置く', () => {
  assert.deepEqual(clampFocus({ x: -800, y: -800 }, { width: 320, height: 260 }, bounds), { x: 64, y: 50 });
  assert.deepEqual(clampFocus({ x: 800, y: 800 }, { width: 320, height: 260 }, bounds), { x: 256, y: 174 });
  assert.deepEqual(clampFocus({ x: -800, y: 800 }, { width: 600, height: 500 }, bounds), { x: 160, y: 112 });
});

test('足元の奥行きと配置ごとの補正で、立ち位置に応じて物の前後が変わる', () => {
  const tree = fieldDepth(62);
  assert.ok(actorLayersAt(46).body < tree);
  assert.ok(actorLayersAt(78).body > tree);
  assert.ok(actorLayersAt(62).body > tree);
  assert.ok(actorLayersAt(62).shadow < actorLayersAt(62).body);
  assert.ok(fieldDepth(62, 20) > actorLayersAt(78).body);
  assert.ok(fieldDepth(62, -20) < actorLayersAt(46).body);
});
