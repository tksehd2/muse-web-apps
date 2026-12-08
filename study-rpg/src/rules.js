// 描画に依存しない、豊洲一丁目の出題・成長・保存ルール。
import { emptyGear, equipmentValue, GEAR_BY_ID, GEAR_SLOTS, gearEffects } from './equipment.js';
import { housingFrom, newHousing } from './housing.js';
import { APPEARANCES, cleanHeroName, DEFAULT_NAME } from './hero-identity.js';

export const STORAGE_KEY = 'toyosu-quiz-rpg-v1';
export const TUNING = Object.freeze({
  chestCooldownMs: 15 * 60_000,
  defenseMax: 100,
  defenseMinGain: 28,
  defenseMaxGain: 52,
  defenseIntroMs: 320,
  defenseTimeMs: 11_000,
  defenseResultMs: 720,
  respawnAfterSteps: 16,
  criticalChance: .15,
});

export const ELEMENTS = Object.freeze({
  fire: { label: 'ひ', accent: '#ff9267', beats: 'grass' },
  water: { label: 'みず', accent: '#70c8fc', beats: 'fire' },
  grass: { label: 'くさ', accent: '#a5e487', beats: 'water' },
});

export const SUBJECTS = Object.freeze({
  math: { label: '算数', reading: 'さんすう', element: 'fire', starter: 'spark' },
  english: { label: '英語', reading: 'えいご', element: 'water', starter: 'wave' },
  japanese: { label: '国語', reading: 'こくご', element: 'grass', starter: 'petal' },
});

export const SKILLS = Object.freeze([
  { id: 'spark', subject: 'math', name: 'ひのや', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'wave', subject: 'english', name: 'みずのなみ', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'petal', subject: 'japanese', name: 'はなのかぜ', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'heal', subject: 'math', name: 'ひとやすみ', tier: 0, value: 12, price: 10, kind: 'heal' },
  { id: 'sun', subject: 'math', name: 'たいようのひ', tier: 1, value: 16, price: 20, kind: 'attack' },
  { id: 'tide', subject: 'english', name: 'おおきななみ', tier: 1, value: 16, price: 20, kind: 'attack' },
  { id: 'bloom', subject: 'japanese', name: 'はなふぶき', tier: 1, value: 16, price: 20, kind: 'attack' },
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
export const maxHp = level => 32 + (level - 1) * 8;
export const playerMaxHp = player => equipmentValue(maxHp(player.level), gearEffects(player, 'hp'));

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

export function freshSave(subject = null, identity = {}) {
  const starterSubject = Object.hasOwn(SUBJECTS, subject) ? subject : null;
  const starter = starterSubject ? SUBJECTS[starterSubject].starter : null;
  return {
    version: 3, ...spawn, hp: maxHp(1), level: 1, exp: 0, gold: 0, steps: 0,
    name: cleanHeroName(identity.name) || DEFAULT_NAME,
    appearance: APPEARANCES.includes(identity.appearance) ? identity.appearance : 'male',
    starterSubject, ownedSkills: starter ? [starter] : [], loadout: [starter, null, null, null],
    ownedGear: [], equipped: emptyGear(),
    housing: newHousing(),
    notes: [], chests: {}, field: {}, defeated: {}, defense: 0,
  };
}

export function readSave(storage) {
  const initial = freshSave();
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (saved?.version !== initial.version || !Object.hasOwn(SUBJECTS, saved.starterSubject) ||
        !Array.isArray(saved.notes) || !Array.isArray(saved.ownedSkills) ||
        !saved.ownedSkills.every(id => Object.hasOwn(SKILL_BY_ID, id)) ||
        !saved.ownedSkills.includes(SUBJECTS[saved.starterSubject].starter) ||
        !Array.isArray(saved.loadout) || saved.loadout.length !== 4 ||
        !saved.loadout.some(id => SKILL_BY_ID[id]?.kind === 'attack') ||
        !saved.loadout.every(id => id === null || saved.ownedSkills.includes(id)) ||
        !Number.isInteger(saved.x) || !Number.isInteger(saved.y) ||
        !Number.isFinite(saved.hp) || !Number.isInteger(saved.level) || saved.level < 1 ||
        !Number.isSafeInteger(saved.gold) || saved.gold < 0) return initial;
    const ownedGear = Array.isArray(saved.ownedGear) ? saved.ownedGear.filter(id => Object.hasOwn(GEAR_BY_ID, id)) : [];
    const equipped = emptyGear();
    for (const slot of Object.keys(GEAR_SLOTS)) {
      const id = saved.equipped?.[slot];
      if (ownedGear.includes(id) && GEAR_BY_ID[id].slot === slot) equipped[slot] = id;
    }
    const state = { ...initial, ...saved, ownedGear, equipped, housing: housingFrom(saved.housing),
      name: cleanHeroName(saved.name) || DEFAULT_NAME,
      appearance: APPEARANCES.includes(saved.appearance) ? saved.appearance : initial.appearance };
    state.hp = Math.min(state.hp, playerMaxHp(state));
    return state;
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
  save.chests[chest.id] = now + (chest.cooldownMs ?? TUNING.chestCooldownMs);
  save.gold += chest.gold;
  return { gold: chest.gold, remaining: 0 };
}

export const hasSkill = (save, id) => save.ownedSkills.includes(id);

export function purchaseSkill(save, id) {
  if (!save.starterSubject || !Object.hasOwn(SKILL_BY_ID, id)) return false;
  const { price } = SKILL_BY_ID[id];
  if (hasSkill(save, id) || save.gold < price) return false;
  save.gold -= price;
  save.ownedSkills.push(id);
  return true;
}

function nextLoadout(save, slot, id) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= save.loadout.length || !hasSkill(save, id)) return null;
  const next = save.loadout.slice();
  const previous = next.indexOf(id);
  if (previous !== -1) next[previous] = next[slot];
  next[slot] = id;
  return next.some(skill => SKILL_BY_ID[skill]?.kind === 'attack') ? next : null;
}

export const canEquipSkill = (save, slot, id) => nextLoadout(save, slot, id) !== null;

export function equipSkill(save, slot, id) {
  const next = nextLoadout(save, slot, id);
  if (!next) return false;
  save.loadout = next;
  return true;
}

export function rollDefense(save, rng = Math.random) {
  save.defense += pickInt(rng, TUNING.defenseMinGain, TUNING.defenseMaxGain);
  if (save.defense < TUNING.defenseMax) return false;
  save.defense = 0;
  return true;
}

export function isWeakHit(skill, foe) {
  return skill.kind === 'attack' && ELEMENTS[SUBJECTS[skill.subject].element].beats === foe.element;
}

function rolledCritical(player, rng) {
  const extra = gearEffects(player, 'critical')[0]?.grade ?? 0;
  return rng() < (Math.round(TUNING.criticalChance * 100) + extra) / 100;
}

export function damageFor(skill, foe, rng = Math.random, player) {
  const weak = isWeakHit(skill, foe);
  const critical = rolledCritical(player, rng);
  const multiplier = weak && critical ? 3 : weak || critical ? 1.5 : 1;
  const base = skill.value * multiplier;
  const element = SUBJECTS[skill.subject].element;
  const damage = equipmentValue(base, gearEffects(player, 'attack', element));
  const instantGrade = gearEffects(player, 'instant')[0]?.grade ?? 0;
  const instant = instantGrade > 0 && !foe.boss && !foe.instantDefeatImmune && rng() < instantGrade / 100;
  return { weak, critical, multiplier, damage, instant, gearBonus: damage - Math.round(base) };
}

export function healingFor(skill, player, rng = Math.random) {
  const critical = rolledCritical(player, rng);
  const base = skill.value * (critical ? 1.5 : 1);
  const missing = Math.max(0, playerMaxHp(player) - player.hp);
  const amount = Math.min(equipmentValue(base, gearEffects(player, 'heal')), missing);
  return { critical, amount, gearBonus: amount - Math.min(Math.round(base), missing) };
}

export function incomingDamageFor(player, value, element) {
  return equipmentValue(value, gearEffects(player, 'guard', element), true);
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
  if (oldLevel !== save.level) save.hp = playerMaxHp(save);
  return { gold, exp, levelUp: oldLevel !== save.level };
}
