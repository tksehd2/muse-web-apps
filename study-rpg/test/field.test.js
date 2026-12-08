import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { freshSave, readSave } from '../src/rules.js';
import {
  FIELD_TYPES, chooseFieldTarget, fieldBlocks, fieldPresentation, fieldVisual, makeFieldRunner, nextFieldRefresh,
} from '../src/field/interactions.js';
import { chooseResidentMove, DIRECTIONS, MOVEMENT_TYPES } from '../src/field/movement.js';
import { FIELD_MAP_CHANGING, runFieldEffect } from '../src/field/effects.js';
import { isBlocked, targetAt, terrain } from '../src/world.js';
import { SHOP_ROLES } from '../src/content/shops.js';

test('六つの売り場には正面の三マスから入れ、通路と在庫が独立している', () => {
  const player = { ...freshSave('math'), map: 'aoi', facing: 'up' };
  for (const [key, { x, y }] of Object.entries(SHOP_ROLES)) {
    for (const column of [x - 1, x, x + 1]) {
      assert.equal(isBlocked('aoi', column, y, player), true);
      assert.equal(isBlocked('aoi', column, y + 1, player), false);
      assert.equal(targetAt({ ...player, x: column, y: y + 1 }, []).role, key);
      assert.notEqual(targetAt({ ...player, x: column, y: y + 1, facing: 'right' }, [])?.role, key);
    }
    assert.equal(isBlocked('aoi', x, y - 1, player), true);
  }
  for (const x of [10, 11, 12]) for (let y = 5; y <= 12; y++) assert.equal(isBlocked('aoi', x, y, player), false);
});

test('正面・足元・隣接の順で対象を探し、指定方向でだけ足元のマークが出る', () => {
  const player = { ...freshSave(), x: 19, y: 8, facing: 'right' };
  const fish = { id: 'canal-feed', kind: 'fishFeed', trigger: 'tile', x: 19, y: 8, requiresFacing: 'right', markerAt: { x: 20, y: 8 } };
  const sign = { id: 'sample-sign', kind: 'talk', x: 19, y: 7 };
  const types = { ...FIELD_TYPES, fishFeed: { label: 'えさを投げる', icon: 'feed', run: () => true } };
  assert.equal(chooseFieldTarget(player, [sign, fish], DIRECTIONS.right, types), fish);
  assert.equal(fieldPresentation(fish, types).icon, 'feed');
  assert.equal(fieldBlocks(fish, player, types), false);
  assert.equal(chooseFieldTarget({ ...player, facing: 'up' }, [sign, fish], DIRECTIONS.up, types), sign);
  assert.equal(chooseFieldTarget({ ...player, y: 9 }, [fish], DIRECTIONS.right, types), undefined);

  const front = { ...sign, x: 20, y: 8, trigger: 'front' };
  assert.equal(chooseFieldTarget(player, [fish, front], DIRECTIONS.right, types), front);
  assert.equal(chooseFieldTarget({ ...player, facing: 'up' }, [front], DIRECTIONS.up, types), undefined);
});

test('水辺の演出を一度実行し、完了するまで同じ地点の連打を受け付けない', async () => {
  const calls = [];
  let callback;
  const target = { id: 'canal-feed', kind: 'fishFeed', x: 19, y: 8, splash: { x: 20, y: 8 } };
  const fixture = {
    label: 'えさを投げる',
    run: (place, context) => context.worldEffect((scene, point) => scene.splash(point.x, point.y), place.splash),
  };
  const runner = makeFieldRunner({ ...FIELD_TYPES, fishFeed: fixture });
  const context = {
    state: freshSave(),
    worldEffect(effect, point) {
      return effect({
        splash(x, y) {
          calls.push([x, y]);
          return new Promise(resolve => { callback = resolve; });
        },
      }, point);
    },
  };
  const result = runner(target, context);
  assert.equal(runner(target, context), false);
  assert.deepEqual(calls, [[20, 8]]);
  callback();
  await result;
  const again = runner(target, context);
  assert.deepEqual(calls, [[20, 8], [20, 8]]);
  callback();
  await again;
});

test('一丁目のえさ台は通れて、運河を向いたマスにだけ操作が出る', () => {
  const state = { ...freshSave(), x: 19, y: 8, facing: 'right' };
  const spot = targetAt(state, []);
  assert.equal(spot.id, 'canal-fish-feed');
  assert.equal(fieldPresentation(spot).icon, 'fish-feed');
  assert.equal(fieldVisual(spot, state, 0).texture, 'fish-feed-spot');
  assert.equal(isBlocked(state.map, spot.x, spot.y), false);
  assert.equal(terrain(spot.splash.x, spot.splash.y), 'water');
  assert.equal(isBlocked(state.map, spot.splash.x, spot.splash.y), true);
  assert.equal(targetAt({ ...state, facing: 'up' }, []), undefined);
});

test('フィールド演出を中断すると画像・動き・タイマーを片づけて完了する', async () => {
  const calls = [];
  const scene = {
    events: new EventEmitter(),
    tweens: { add: () => ({ stop: () => calls.push('動きを止める') }) },
    time: { delayedCall: () => ({ remove: () => calls.push('タイマーを外す') }) },
  };
  const result = runFieldEffect(scene, scope => {
    scope.keep({ destroy: () => calls.push('画像を消す') });
    scope.animate({ targets: {} });
    scope.delay(20, () => assert.fail('中断後は再開しない'));
  });
  scene.events.emit(FIELD_MAP_CHANGING);
  await result;
  assert.deepEqual(calls, ['動きを止める', 'タイマーを外す', '画像を消す']);
  assert.equal(scene.events.listenerCount('sleep'), 0);
  assert.equal(scene.events.listenerCount('shutdown'), 0);
});

test('宝箱は配置場所とは独立したIDで複数置け、古い保存と箱別の時刻を使える', () => {
  const { field: ignored, ...oldSave } = freshSave('math');
  const state = readSave({ getItem: () => JSON.stringify({ ...oldSave, chests: { asa: 400 } }) });
  assert.deepEqual(state.field, {});
  const chests = [
    { id: 'asa', kind: 'chest', x: 4, y: 6, gold: 5 },
    { id: 'canal-chest', kind: 'chest', x: 5, y: 6, gold: 7, cooldownMs: 50 },
  ];
  const runner = makeFieldRunner();
  const events = [];
  let now = 100;
  const context = {
    state, now: () => now,
    showDialogue: value => events.push(value.name),
    playSound: sound => events.push(sound),
    floatAt: (x, y, text) => events.push([x, y, text]),
    fieldChanged: () => events.push('保存'),
  };
  assert.equal(fieldBlocks(chests[0], state), true);
  assert.equal(fieldVisual(chests[0], state, now).texture, 'chest-open');
  runner(chests[0], context);
  assert.equal(state.gold, 0);
  runner(chests[1], context);
  assert.equal(state.gold, 7);
  assert.equal(state.chests['canal-chest'], 150);
  assert.equal(nextFieldRefresh(chests, state, now), 150);
  assert.deepEqual(events, ['宝箱(たからばこ)', 'coin', [5, 6, '+7G'], '保存']);
  now = 150;
  assert.equal(fieldVisual(chests[1], state, now).texture, 'chest');
  assert.equal(nextFieldRefresh(chests, state, now), 400);
});

test('巡回点なしの新しい移動型も選べて、飛び越えと衝突は共通処理で防ぐ', () => {
  const actor = { x: 3, y: 4, movement: 'stepEast' }, player = { x: 6, y: 4 };
  const east = { x: 4, y: 4 };
  const types = { ...MOVEMENT_TYPES, stepEast: () => ({ step: east }), warp: () => ({ step: { x: 5, y: 4 } }) };
  assert.deepEqual(chooseResidentMove(actor, player, () => true, types), { step: east });
  assert.deepEqual(chooseResidentMove(actor, player, () => false, types), {});
  assert.deepEqual(chooseResidentMove({ ...actor, movement: 'warp' }, player, () => true, types), {});
});
