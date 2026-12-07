// 描画に依存しない、豊洲一丁目の出題・成長・保存ルール。
export const STORAGE_KEY = 'toyosu-quiz-rpg-v1';
export const TUNING = Object.freeze({
  chestCooldownMs: 15 * 60_000,
  defenseMax: 100,
  defenseMinGain: 28,
  defenseMaxGain: 52,
  defenseTimeMs: 11_000,
  respawnAfterSteps: 16,
});

export const SUBJECTS = Object.freeze({
  math: { label: '算数', accent: '#fbad54', element: 'ひかり' },
  english: { label: '英語', accent: '#70c8fc', element: 'みず' },
  japanese: { label: '国語', accent: '#efa2df', element: 'はな' },
});

export const SKILLS = Object.freeze([
  { id: 'spark', subject: 'math', name: 'ひかりの矢', tier: 0, need: 0, power: 10, mark: '✦' },
  { id: 'wave', subject: 'english', name: 'みずの波', tier: 0, need: 0, power: 10, mark: '≈' },
  { id: 'petal', subject: 'japanese', name: 'はなの風', tier: 0, need: 0, power: 10, mark: '❋' },
  { id: 'heal', subject: 'math', name: 'ひとやすみ', tier: 0, need: 0, heal: 12, mark: '＋' },
  { id: 'sun', subject: 'math', name: '太陽の光', tier: 1, need: 5, power: 16, mark: '☀' },
  { id: 'tide', subject: 'english', name: '大きな波', tier: 1, need: 5, power: 16, mark: '≋' },
  { id: 'bloom', subject: 'japanese', name: '花ふぶき', tier: 1, need: 5, power: 16, mark: '✿' },
]);
export const SKILL_BY_ID = Object.fromEntries(SKILLS.map(skill => [skill.id, skill]));

// 一行が一組。同じ段の別の語から選択肢をつくり、同義で別解が出る組は登録しない。
const ENGLISH = [
  [
    ['apple', 'りんご'], ['bird', 'とり'], ['chair', 'いす'], ['cloud', 'くも'],
    ['door', 'ドア'], ['fish', 'さかな'], ['flower', 'はな'], ['rain', 'あめ'],
    ['shoe', 'くつ'], ['snow', 'ゆき'], ['tree', '木'], ['water', '水'],
    ['book', '本'], ['hand', '手'], ['moon', '月'], ['train', '電車'],
    ['river', '川'], ['window', 'まど'], ['star', 'ほし'], ['garden', '庭'],
  ],
  [
    ['borrow', 'かりる'], ['choose', 'えらぶ'], ['climb', 'のぼる'], ['close', 'しめる'],
    ['draw', '絵をかく'], ['forget', 'わすれる'], ['listen', '耳をかたむける'], ['open', 'あける'],
    ['return', 'かえす'], ['teach', 'おしえる'], ['wait', 'まつ'], ['wash', 'あらう'],
    ['lend', 'かす'], ['push', 'おす'], ['pull', '引く'], ['carry', 'はこぶ'],
  ],
];

const JAPANESE = [
  [
    ['毎朝', 'まいあさ'], ['毎日', 'まいにち'], ['毎晩', 'まいばん'], ['毎週', 'まいしゅう'],
    ['教室', 'きょうしつ'], ['学校', 'がっこう'], ['図書館', 'としょかん'], ['体育館', 'たいいくかん'],
    ['道具', 'どうぐ'], ['花火', 'はなび'], ['電車', 'でんしゃ'], ['天気', 'てんき'],
    ['青空', 'あおぞら'], ['雨水', 'あまみず'], ['小雨', 'こさめ'], ['早起き', 'はやおき'],
    ['帰り道', 'かえりみち'], ['風車', 'かざぐるま'], ['水玉', 'みずたま'], ['読書', 'どくしょ'],
  ],
  [
    ['博物館', 'はくぶつかん'], ['水族館', 'すいぞくかん'], ['映画館', 'えいがかん'], ['運動場', 'うんどうじょう'],
    ['横断歩道', 'おうだんほどう'], ['図書室', 'としょしつ'], ['通学路', 'つうがくろ'], ['交差点', 'こうさてん'],
    ['観察', 'かんさつ'], ['発見', 'はっけん'], ['広場', 'ひろば'], ['植物', 'しょくぶつ'],
    ['朝焼け', 'あさやけ'], ['夕焼け', 'ゆうやけ'], ['公園', 'こうえん'], ['食堂', 'しょくどう'],
  ],
];

export const pickInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
export const maxHp = level => 32 + (level - 1) * 5;

function shuffle(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = pickInt(rng, 0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function makeQuiz(subject, tier = 0, rng = Math.random) {
  const advanced = tier > 0;
  if (subject !== 'math') {
    const rows = (subject === 'english' ? ENGLISH : JAPANESE)[Number(advanced)];
    const row = rows[pickInt(rng, 0, rows.length - 1)];
    const column = pickInt(rng, 0, 1);
    const answer = row[1 - column];
    const options = shuffle(rows.filter(item => item[1 - column] !== answer), rng)
      .slice(0, 3).map(item => item[1 - column]);
    const prompt = subject === 'english'
      ? (column === 0 ? '日本語では？' : '英語では？')
      : (column === 0 ? '読み方は？' : '漢字で書くと？');
    return { subject, prompt, question: row[column], answer, options: shuffle([answer, ...options], rng), explanation: `「${row[0]}」 ⇔ 「${row[1]}」` };
  }
  const kind = pickInt(rng, 0, advanced ? 4 : 2);
  let question, value, explanation;
  if (kind === 0) {
    const a = pickInt(rng, 21, advanced ? 195 : 69);
    const b = pickInt(rng, 12, advanced ? 91 : 55);
    value = a + b;
    question = `${a} ＋ ${b}`;
    explanation = `${a} ＋ ${b} ＝ ${value}`;
  } else if (kind === 1) {
    const a = pickInt(rng, 44, advanced ? 190 : 95);
    const b = pickInt(rng, 16, a - 9);
    value = a - b;
    question = `${a} − ${b}`;
    explanation = `${a} − ${b} ＝ ${value}`;
  } else if (kind === 2) {
    const a = pickInt(rng, 18, advanced ? 98 : 59);
    const quotient = pickInt(rng, 6, 24);
    const divisor = pickInt(rng, 2, advanced ? 5 : 3);
    const b = quotient * divisor;
    value = a + quotient;
    question = `${a} ＋ ${b} ÷ ${divisor}`;
    explanation = `わり算が先。 ${b} ÷ ${divisor} ＝ ${quotient}。 ${a} ＋ ${quotient} ＝ ${value}。`;
  } else {
    const a = pickInt(rng, 3, 9), b = pickInt(rng, 3, 9), c = pickInt(rng, 12, 39);
    const product = a * b;
    value = product + c;
    question = `${a} × ${b} ＋ ${c}`;
    explanation = `かけ算が先。 ${a} × ${b} ＝ ${product}。 ${product} ＋ ${c} ＝ ${value}。`;
  }
  const nearby = [1, -1, 2, -2, 5, -5, 10, -10].map(n => value + n).filter(n => n > 0);
  const answer = String(value);
  const options = shuffle([answer, ...shuffle(nearby, rng).slice(0, 3).map(String)], rng);
  return { subject, prompt: '計算しよう', question, answer, options, explanation };
}

export const spawn = Object.freeze({ map: 'street', x: 10, y: 8, facing: 'up' });

export function freshSave() {
  return {
    version: 1, ...spawn, hp: maxHp(1), level: 1, exp: 0, gold: 0, steps: 0,
    correct: { math: 0, english: 0, japanese: 0 }, loadout: ['spark', 'wave', 'petal', 'heal'],
    notes: [], chests: {}, defeated: {}, defense: 0,
  };
}

export function readSave(storage) {
  const initial = freshSave();
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (saved?.version !== initial.version || !Array.isArray(saved.notes) ||
        !Array.isArray(saved.loadout) || saved.loadout.length !== 4 ||
        !saved.loadout.every(id => id === null || SKILL_BY_ID[id]) ||
        !Number.isInteger(saved.x) || !Number.isInteger(saved.y) ||
        !Number.isFinite(saved.hp) || !Number.isInteger(saved.level) || saved.level < 1) return initial;
    return { ...initial, ...saved, correct: { ...initial.correct, ...saved.correct } };
  } catch {
    return initial;
  }
}

export function writeSave(storage, save) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function openChest(save, chest, now = Date.now()) {
  const readyAt = save.chests[chest.id] ?? 0;
  if (now < readyAt) return { gold: 0, remaining: readyAt - now };
  save.chests[chest.id] = now + TUNING.chestCooldownMs;
  save.gold += chest.gold;
  return { gold: chest.gold, remaining: 0 };
}

export function rollDefense(save, rng = Math.random) {
  save.defense += pickInt(rng, TUNING.defenseMinGain, TUNING.defenseMaxGain);
  if (save.defense < TUNING.defenseMax) return false;
  save.defense = 0;
  return true;
}

export function damageFor(skill, foe, level) {
  const weak = skill.subject === foe.weakness;
  return { weak, damage: (skill.power + level - 1) * (weak ? 2 : 1) };
}

export function recordMiss(save, quiz, selected) {
  const note = { ...quiz, selected, at: Date.now() };
  delete note.options;
  save.notes.unshift(note);
  return note;
}

export const expForNext = level => 12 + (level - 1) * 8;

export function rewardFor(save, foe) {
  const gap = Math.max(0, save.level - foe.level);
  const gold = Math.max(1, Math.floor(foe.gold / (1 + gap)));
  const exp = Math.max(0, Math.floor(foe.exp / (1 + gap * 2)) - gap);
  save.gold += gold;
  save.exp += exp;
  const oldLevel = save.level;
  while (save.exp >= expForNext(save.level)) {
    save.exp -= expForNext(save.level);
    save.level++;
  }
  if (oldLevel !== save.level) save.hp = maxHp(save.level);
  return { gold, exp, levelUp: oldLevel !== save.level };
}
