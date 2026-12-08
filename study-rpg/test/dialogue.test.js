import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closedChestDialogue, dialogueLabel, parseDialogue } from '../src/dialogue.js';
import { RESIDENTS } from '../src/world.js';

test('半角括弧の読みを取り出し、通常の括弧や文はそのままにする', () => {
  const parts = parseDialogue('町の豊洲(とよす)一丁目(いっちょうめ)（北口）、番号(2)。');
  assert.deepEqual(parts, ['町の', { base: '豊洲', reading: 'とよす' },
    { base: '一丁目', reading: 'いっちょうめ' }, '（北口）、番号(2)。']);
  assert.equal(dialogueLabel(parts), '町の豊洲一丁目（北口）、番号(2)。');
  assert.equal(dialogueLabel(parts, true), '町のとよすいっちょうめ（北口）、番号(2)。');
});

test('会話・立て札・宝箱の題と文では、学年に関係なくすべての漢字に読みを付ける', () => {
  const sources = RESIDENTS.filter(actor => actor.kind === 'talk').flatMap(actor => [actor.name, ...actor.lines]);
  const chest = closedChestDialogue(89_000);
  sources.push(chest.name, ...chest.lines);
  for (const source of sources) {
    for (const part of parseDialogue(source)) {
      if (typeof part === 'string') assert.doesNotMatch(part, /\p{Script=Han}/u, source);
      else {
        assert.match(part.base, /\p{Script=Han}/u, source);
        assert.match(part.reading, /^[\p{Script=Hiragana}ー]+$/u);
      }
    }
  }
});

test('宝箱の残り時間は数字も含めた読みになり、助数詞の音が変わる', () => {
  for (const [minutes, reading] of [[1, 'いっぷん'], [2, 'にふん'], [10, 'じゅっぷん'], [15, 'じゅうごふん']]) {
    const message = closedChestDialogue(minutes * 60_000).lines[0];
    assert.deepEqual(parseDialogue(message)[1], { base: `${minutes}分`, reading });
  }
});
