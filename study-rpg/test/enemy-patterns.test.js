import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enemyHint, ENEMY_ACTIONS, ENEMY_PATTERNS, playerHitFor, prepareEnemyTurn } from '../src/battle/enemy-patterns.js';
import { RESIDENT_TEMPLATES } from '../src/content/residents.js';
import { SKILL_BY_ID } from '../src/rules.js';

const foe = { name: 'しずくん', element: 'water', subject: 'english', power: 5 };

test('標準の敵は弱点倍率を保ち、防御可能な一手を一回だけ用意する', async () => {
  const battle = { foe, enemyTurns: 0 };
  assert.equal(playerHitFor(SKILL_BY_ID.petal, battle, { level: 1 }, ENEMY_PATTERNS, () => 1).damage, 15);
  const incoming = prepareEnemyTurn(battle);
  assert.equal(battle.enemyTurns, 1);
  assert.equal(incoming.defenseSubject, 'english');
  assert.equal(incoming.message, 'しずくんの攻撃！');
  let hit = 0;
  await incoming.run({ hitPlayer(amount, element) { assert.equal(element, 'water'); hit += amount; } });
  assert.equal(hit, 5);
});

test('新しい戦闘型は三回目だけ盾を張り、次の被ダメージを変えられる', async () => {
  const patterns = { ...ENEMY_PATTERNS, shield: {
    choose: battle => battle.enemyTurns % 3 === 0 ? { kind: 'raise-shield' } : ENEMY_PATTERNS.standard.choose(battle),
    playerHit(skill, battle, player, rng) {
      const hit = ENEMY_PATTERNS.standard.playerHit(skill, battle, player, rng);
      return battle.memory.shield ? { ...hit, damage: hit.damage / 2 } : hit;
    },
  } };
  const actions = { ...ENEMY_ACTIONS, 'raise-shield': {
    message: () => '盾をかまえた！', run: (move, context) => { context.battle.memory.shield = true; },
  } };
  const battle = { foe: { ...foe, battlePattern: 'shield' }, enemyTurns: 0, memory: {} };
  assert.equal(prepareEnemyTurn(battle, patterns, actions).defenseSubject, 'english');
  assert.equal(prepareEnemyTurn(battle, patterns, actions).defenseSubject, 'english');
  const third = prepareEnemyTurn(battle, patterns, actions);
  assert.equal(third.defenseSubject, undefined);
  await third.run({ battle });
  assert.equal(playerHitFor(SKILL_BY_ID.petal, battle, { level: 1 }, patterns, () => 1).damage, 7.5);
});

test('同じおおなみは敵の種族に関係なく共通のため演出と波を使う', async () => {
  for (const name of ['しずくん', 'みずのまもの']) {
    const battle = { foe: { ...RESIDENT_TEMPLATES.droplet, name }, hp: 34, enemyTurns: 0, memory: {} };
    const charge = prepareEnemyTurn(battle);
    assert.equal(charge.defenseSubject, undefined);
    assert.equal(enemyHint(battle), 'つぎは おおなみ');
    await charge.run({ arena: { prepareFoe(tint) { assert.equal(tint, 0x83d9ff); } } });
    const wave = prepareEnemyTurn(battle);
    assert.equal(enemyHint(battle), '');
    assert.equal(wave.defenseSubject, 'english');
    assert.equal(wave.projectile, 'wave');
    await wave.run({ hitPlayer(amount, element, move) {
      assert.equal(amount, 7);
      assert.equal(element, 'water');
      assert.ok(move.shake > 0 && move.charged);
    } });
    assert.match(prepareEnemyTurn(battle).message, /攻撃/);
  }
});

test('リクの強攻撃は色だけ違うためを使い、前の一手だけ少し耐える', async () => {
  const battle = { foe: RESIDENT_TEMPLATES.rival, hp: 44, enemyTurns: 0, memory: {} };
  const player = { level: 1 };
  assert.equal(prepareEnemyTurn(battle).defenseSubject, 'math');
  const charge = prepareEnemyTurn(battle);
  assert.equal(charge.defenseSubject, undefined);
  await charge.run({ arena: { prepareFoe(tint) { assert.equal(tint, 0xffc986); } } });
  assert.equal(playerHitFor(SKILL_BY_ID.spark, battle, player, ENEMY_PATTERNS, () => 1).damage, 7);
  const strong = prepareEnemyTurn(battle);
  await strong.run({ hitPlayer(amount) { assert.equal(amount, 9); } });
  assert.equal(playerHitFor(SKILL_BY_ID.spark, battle, player, ENEMY_PATTERNS, () => 1).damage, 10);
});

test('はっぱまるは半分以下のときに一度だけ回復する', async () => {
  const battle = { foe: RESIDENT_TEMPLATES.leaf, hp: 21, enemyTurns: 0, memory: {} };
  assert.equal(prepareEnemyTurn(battle).defenseSubject, 'japanese');
  battle.hp = 6;
  const move = prepareEnemyTurn(battle);
  assert.equal(move.defenseSubject, undefined);
  await move.run({ arena: { recoverFoe(amount) { assert.equal(amount, 6); } }, restoreEnemy(amount) { battle.hp += amount; } });
  assert.equal(battle.hp, 12);
  assert.equal(prepareEnemyTurn(battle).defenseSubject, 'japanese');
});
