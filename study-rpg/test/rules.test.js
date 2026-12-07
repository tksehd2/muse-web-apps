import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  makeQuiz, freshSave, readSave, writeSave, openChest, TUNING, rollDefense, damageFor,
  rewardFor, STORAGE_KEY, SKILL_BY_ID, recordMiss,
} from '../src/rules.js';
import { HOUSES, DIRECTIONS, STREET, streetDoor, roomFor, isBlocked, outdoorAreaAt, bootResidents, armResidents, advanceResidents, canStep, targetAt } from '../src/world.js';

function 計算式を解く(expr) {
  const [a, op, b, second, c] = expr.split(' ');
  if (op === '×') return Number(a) * Number(b) + Number(c);
  if (second === '÷') return Number(a) + Number(b) / Number(c);
  return op === '＋' ? Number(a) + Number(b) : Number(a) - Number(b);
}

test('算数は直接計算、整数解、別解なし。まぜた計算ではかけ算・わり算が先', () => {
  const operators = new Set();
  for (let t = 0; t <= 1; t++) {
    for (let i = 0; i < 230; i++) {
      const q = makeQuiz('math', t);
      assert.equal(q.answer, String(計算式を解く(q.question)));
      assert.equal(Number.isInteger(Number(q.answer)), true);
      assert.equal(new Set(q.options).size, 4);
      assert.equal(q.options.filter(x => x === q.answer).length, 1);
      for (const symbol of ['＋', '−', '×', '÷']) if (q.question.includes(symbol)) operators.add(symbol);
    }
  }
  assert.equal(operators.size, 4);
});

test('英語・国語は両方向で、同じ段の異なる四択', () => {
  for (const subject of ['english', 'japanese']) {
    const prompts = new Set();
    for (let i = 0; i < 80; i++) {
      const q = makeQuiz(subject, i % 2);
      prompts.add(q.prompt);
      assert.equal(new Set(q.options).size, 4);
      assert.equal(q.options.filter(x => x === q.answer).length, 1);
    }
    assert.equal(prompts.size, 2);
  }
});

test('宝箱のクールタイムは保存を挟んでも残り、期限に再取得できる', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key), setItem: (key, data) => memory.set(key, data) };
  const original = freshSave(), chest = { id: 'asa', gold: 5 }, other = { id: 'hanami', gold: 7 };
  assert.equal(openChest(original, chest, 500).gold, 5);
  assert.equal(writeSave(storage, original), true);
  const restored = readSave(storage);
  assert.equal(openChest(restored, chest, 600).gold, 0);
  assert.equal(openChest(restored, other, 600).gold, 7);
  assert.equal(openChest(restored, chest, 500 + TUNING.chestCooldownMs).gold, 5);
  assert.equal(restored.gold, 17);
});

test('壊れた保存と使えない保存は新しい状態に戻せる', () => {
  const damaged = { getItem: key => key === STORAGE_KEY && '{' };
  assert.deepEqual(readSave(damaged), freshSave());
  assert.equal(writeSave({ setItem() { throw new Error('容量不足'); } }, freshSave()), false);
});

test('防御ゲージは低い乱数で4回、高い乱数で2回。発動後は空から再開', () => {
  const slow = freshSave(), fast = freshSave();
  for (let i = 0; i < 3; i++) assert.equal(rollDefense(slow, () => 0), false);
  assert.equal(rollDefense(slow, () => 0), true);
  assert.equal(slow.defense, 0);
  assert.equal(rollDefense(fast, () => .99999), false);
  assert.equal(rollDefense(fast, () => .99999), true);
  assert.equal(fast.defense, 0);
  assert.equal(rollDefense(fast, () => 0), false);
});

test('属性弱点は二倍、弱い相手の報酬が減っても1Gをもらえる', () => {
  const foe = { weakness: 'math', gold: 4, exp: 9, level: 1 };
  assert.deepEqual(damageFor(SKILL_BY_ID.spark, foe, 1), { damage: 20, weak: true });
  assert.deepEqual(damageFor(SKILL_BY_ID.wave, foe, 1), { damage: 10, weak: false });
  assert.deepEqual(rewardFor({ ...freshSave(), level: 20 }, foe), { gold: 1, exp: 0, levelUp: false });
});

test('無回答は自分の答えを空にして、正解・解説と一緒に保存する', () => {
  const save = freshSave(), quiz = makeQuiz('math', 0, () => .5);
  recordMiss(save, quiz, null);
  assert.equal(save.notes[0].selected, null);
  assert.equal(save.notes[0].answer, quiz.answer);
  assert.equal(save.notes[0].explanation, quiz.explanation);
});

test('全ての家の正面と室内入口を行き来できる', () => {
  for (const house of HOUSES) {
    const door = streetDoor(house), room = roomFor(house.id);
    assert.equal(isBlocked('street', door.x, door.y + 1), false);
    assert.equal(targetAt({ map: 'street', x: door.x, y: door.y + 1, facing: 'up' }, []).kind, 'door');
    assert.equal(isBlocked(house.id, room.entry.x, room.entry.y), false);
    assert.equal(targetAt({ map: house.id, ...room.entry, facing: 'down' }, []).kind, 'exit');
  }
  assert.equal(new Set(HOUSES.map(h => h.layout)).size, 3);
});

test('広場から新しい公園と運河沿いまで歩ける。水面や町の外には入れない', () => {
  const start = freshSave();
  const queue = [{ x: start.x, y: start.y }], visits = new Set([`${start.x},${start.y}`]);
  const residents = bootResidents(start);
  while (queue.length) {
    const pos = queue.shift();
    for (const { dx, dy } of Object.values(DIRECTIONS)) {
      const x = pos.x + dx, y = pos.y + dy, key = `${x},${y}`;
      if (visits.has(key) || !canStep(start, residents, x, y)) continue;
      visits.add(key);
      queue.push({ x, y });
    }
  }
  assert.equal(STREET.right - STREET.left, 32);
  assert.equal(STREET.bottom - STREET.top, 24);
  for (const spot of ['-4,3', '-6,9', '19,-4', '19,18', '10,-6', '19,-12']) assert.equal(visits.has(spot), true, spot);
  for (const edge of ['-7,9', '20,-4', '8,-6', '19,-14', '19,19']) assert.equal(visits.has(edge), false, edge);
  assert.equal(outdoorAreaAt(10, -5).id, 'ichichome');
  assert.equal(outdoorAreaAt(10, -6).id, 'north-bank');
  assert.equal(outdoorAreaAt(8, -6), undefined);
});

test('間仕切りと家具を避けても全ての宝箱に歩いて行ける', () => {
  for (const house of HOUSES.filter(h => h.chest)) {
    const { entry, chest } = roomFor(house.id);
    const queue = [entry], visited = new Set([`${entry.x},${entry.y}`]);
    let adjacent = false;
    while (queue.length) {
      const stand = queue.shift();
      if (Math.abs(chest.x - stand.x) + Math.abs(chest.y - stand.y) === 1) adjacent = true;
      for (const { dx, dy } of Object.values(DIRECTIONS)) {
        const x = stand.x + dx, y = stand.y + dy, key = `${x},${y}`;
        if (visited.has(key) || isBlocked(house.id, x, y)) continue;
        visited.add(key);
        queue.push({ x, y });
      }
    }
    assert.equal(adjacent, true, house.title);
  }
});

const coords = actor => [actor.x, actor.y];
const gridGap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

test('NPCはプレイヤーの歩数ではなく、個別の経過時間で一歩ずつ動く', () => {
  const save = freshSave(), residents = bootResidents(save);
  const guide = residents.find(npc => npc.id === 'guide');
  const drop = residents.find(npc => npc.id === 'drop');
  armResidents(save, residents, 0);
  assert.deepEqual(advanceResidents(save, residents, drop.interval - 1), []);
  assert.equal(advanceResidents(save, residents, drop.interval).includes(drop), true);
  assert.deepEqual(coords(drop), [18, 6]);
  assert.deepEqual(coords(guide), [10, 6]);
  advanceResidents(save, residents, guide.interval);
  assert.deepEqual(coords(guide), [10, 5]);
  assert.equal(save.steps, 0);
});

test('再開時に休止中の移動をまとめて反映せず、屋内では町の住人を動かさない', () => {
  const save = freshSave(), residents = bootResidents(save);
  const start = residents.map(coords);
  armResidents(save, residents, 10_000);
  assert.deepEqual(advanceResidents(save, residents, 10_200), []);
  assert.deepEqual(advanceResidents({ ...save, map: 'asa' }, residents, 20_000), []);
  assert.deepEqual(residents.map(coords), start);
});

test('しずくんは範囲内で一歩近づき、隣で止まる。プレイヤーと重ならない', () => {
  const save = { ...freshSave(), x: 15, y: 6, facing: 'right' }, residents = bootResidents(save);
  const drop = residents.find(npc => npc.id === 'drop');
  armResidents(save, residents, 0);
  advanceResidents(save, residents, drop.interval);
  assert.deepEqual(coords(drop), [16, 6]);
  assert.equal(targetAt(save, residents).id, 'drop');
  advanceResidents(save, residents, drop.interval * 2);
  assert.deepEqual(coords(drop), [16, 6]);
  assert.equal(canStep(save, residents, drop.x, drop.y), false);
});

test('はっぱまるは近づくと一歩離れ、逃げ終わってもすぐに危険範囲に戻らない', () => {
  const save = { ...freshSave(), x: 8, y: 7 }, residents = bootResidents(save);
  const leaf = residents.find(npc => npc.id === 'leaf');
  const before = { ...leaf };
  armResidents(save, residents, 0);
  advanceResidents(save, residents, leaf.interval);
  assert.equal(gridGap(before, leaf), 1);
  assert.ok(gridGap(leaf, save) > gridGap(before, save));
  for (let turn = 2; turn <= 6; turn++) advanceResidents(save, residents, leaf.interval * turn);
  assert.ok(gridGap(leaf, save) > leaf.notice);
});

test('家や他の住人と重ならず、巡回に戻るときもマスを飛び越えない', () => {
  const save = { ...freshSave(), x: 15, y: 6, facing: 'right' }, residents = bootResidents(save);
  const drop = residents.find(npc => npc.id === 'drop');
  residents.push({ id: 'test-sign', x: 16, y: 6, hidden: false });
  armResidents(save, residents, 0);
  const before = { ...drop };
  advanceResidents(save, residents, drop.interval);
  assert.equal(gridGap(before, drop), 1);
  assert.notDeepEqual(coords(drop), [16, 6]);
  Object.assign(save, { x: -4, y: 3 });
  for (let t = 2; t <= 6; t++) {
    const previous = { ...drop };
    advanceResidents(save, residents, drop.interval * t);
    assert.ok(gridGap(previous, drop) <= 1);
    assert.equal(isBlocked('street', drop.x, drop.y), false);
    assert.equal(new Set(residents.map(npc => coords(npc).join(','))).size, residents.length);
  }
});
