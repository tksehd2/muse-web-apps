// study-rpg — full faithful re-port of the old game (old-source/) into the
// planet-view build. KEEP from the v25 build: planet view mechanics, tape
// travel, DOM shell + ratios, doodle skin, save key 'toyosu-quiz-rpg-v1'.
// Everything else is ported from old-source/src/*. See PORT_REPORT.md.
// =====================================================================
// rules.js — 出題・成長・保存ルール (ported verbatim; APPEARANCES replaced
// by the two protagonists per the user's design — see hero-identity below)
// =====================================================================
const STORAGE_KEY = 'toyosu-quiz-rpg-v1';
const TUNING = Object.freeze({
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

const ELEMENTS = Object.freeze({
  fire: { label: 'ひ', accent: '#ff9267', beats: 'grass' },
  water: { label: 'みず', accent: '#70c8fc', beats: 'fire' },
  grass: { label: 'くさ', accent: '#a5e487', beats: 'water' },
});

const SUBJECTS = Object.freeze({
  math: { label: '算数', reading: 'さんすう', element: 'fire', starter: 'spark' },
  english: { label: '英語', reading: 'えいご', element: 'water', starter: 'wave' },
  japanese: { label: '国語', reading: 'こくご', element: 'grass', starter: 'petal' },
});

const SKILLS = Object.freeze([
  { id: 'spark', subject: 'math', name: 'ひのや', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'wave', subject: 'english', name: 'みずのなみ', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'petal', subject: 'japanese', name: 'はなのかぜ', tier: 0, value: 10, price: 8, kind: 'attack' },
  { id: 'heal', subject: 'math', name: 'ひとやすみ', tier: 0, value: 12, price: 10, kind: 'heal' },
  { id: 'sun', subject: 'math', name: 'たいようのひ', tier: 1, value: 16, price: 20, kind: 'attack' },
  { id: 'tide', subject: 'english', name: 'おおきななみ', tier: 1, value: 16, price: 20, kind: 'attack' },
  { id: 'bloom', subject: 'japanese', name: 'はなふぶき', tier: 1, value: 16, price: 20, kind: 'attack' },
]);
const SKILL_BY_ID = Object.fromEntries(SKILLS.map(skill => [skill.id, skill]));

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

const pickInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const maxHp = level => 32 + (level - 1) * 8;
const playerMaxHp = player => equipmentValue(maxHp(player.level), gearEffects(player, 'hp'));

function shuffle(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = pickInt(rng, 0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function makeQuiz(subject, tier = 0, rng = Math.random) {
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

const spawn = Object.freeze({ map: 'street', x: 10, y: 8, facing: 'up' });

function freshSave(subject = null, identity = {}) {
  const starterSubject = Object.hasOwn(SUBJECTS, subject) ? subject : null;
  const starter = starterSubject ? SUBJECTS[starterSubject].starter : null;
  return {
    version: 3, ...spawn, hp: maxHp(1), level: 1, exp: 0, gold: 0, steps: 0,
    name: cleanHeroName(identity.name) || DEFAULT_NAME,
    appearance: APPEARANCES.includes(identity.appearance) ? identity.appearance : 'pencil',
    starterSubject, ownedSkills: starter ? [starter] : [], loadout: [starter, null, null, null],
    ownedGear: [], equipped: emptyGear(),
    housing: newHousing(),
    notes: [], chests: {}, field: {}, defeated: {}, defense: 0,
  };
}

function readSave(storage) {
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

function writeSave(storage, save) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

function openChest(save, chest, now = Date.now()) {
  const readyAt = save.chests[chest.id] ?? 0;
  if (now < readyAt) return { gold: 0, remaining: readyAt - now };
  save.chests[chest.id] = now + (chest.cooldownMs ?? TUNING.chestCooldownMs);
  save.gold += chest.gold;
  return { gold: chest.gold, remaining: 0 };
}

const hasSkill = (save, id) => save.ownedSkills.includes(id);

function purchaseSkill(save, id) {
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

const canEquipSkill = (save, slot, id) => nextLoadout(save, slot, id) !== null;

function equipSkill(save, slot, id) {
  const next = nextLoadout(save, slot, id);
  if (!next) return false;
  save.loadout = next;
  return true;
}

function rollDefense(save, rng = Math.random) {
  save.defense += pickInt(rng, TUNING.defenseMinGain, TUNING.defenseMaxGain);
  if (save.defense < TUNING.defenseMax) return false;
  save.defense = 0;
  return true;
}

function isWeakHit(skill, foe) {
  return skill.kind === 'attack' && ELEMENTS[SUBJECTS[skill.subject].element].beats === foe.element;
}

function rolledCritical(player, rng) {
  const extra = gearEffects(player, 'critical')[0]?.grade ?? 0;
  return rng() < (Math.round(TUNING.criticalChance * 100) + extra) / 100;
}

function damageFor(skill, foe, rng = Math.random, player) {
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

function healingFor(skill, player, rng = Math.random) {
  const critical = rolledCritical(player, rng);
  const base = skill.value * (critical ? 1.5 : 1);
  const missing = Math.max(0, playerMaxHp(player) - player.hp);
  const amount = Math.min(equipmentValue(base, gearEffects(player, 'heal')), missing);
  return { critical, amount, gearBonus: amount - Math.min(Math.round(base), missing) };
}

function incomingDamageFor(player, value, element) {
  return equipmentValue(value, gearEffects(player, 'guard', element), true);
}

function recordMiss(save, quiz, selected) {
  const note = { ...quiz, selected, at: Date.now() };
  delete note.options;
  save.notes.unshift(note);
  return note;
}

const expForNext = level => 12 + (level - 1) * 8;

function rewardFor(save, foe) {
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

// =====================================================================
// equipment.js (ported verbatim)
// =====================================================================
const GEAR_SLOTS = Object.freeze({ weapon: 'ぶき', head: 'あたま', body: 'ふく' });
const GRADES = ['ほんのすこし', 'すこし', '', 'おおきく', 'とてもおおきく'];
const FAMILIES = [
  { id: 'sword', slot: 'weapon', name: 'きのつるぎ', effect: 'attack', color: 0xca9764 },
  { id: 'fire-rod', slot: 'weapon', name: 'ひのつえ', effect: 'elementAttack', element: 'fire', color: 0xff8358 },
  { id: 'water-rod', slot: 'weapon', name: 'みずのつえ', effect: 'elementAttack', element: 'water', color: 0x80d9ff },
  { id: 'grass-rod', slot: 'weapon', name: 'くさのつえ', effect: 'elementAttack', element: 'grass', color: 0xa7db7d },
  { id: 'keen-sword', slot: 'weapon', name: 'めいじんのつるぎ', effect: 'critical', color: 0xcadce9 },
  { id: 'lucky-sword', slot: 'weapon', name: 'ラッキーソード', effect: 'instant', color: 0xffdb82 },
  { id: 'cap', slot: 'head', name: 'ぼうし', effect: 'hp', color: 0xefbb68 },
  { id: 'band', slot: 'head', name: 'はちまき', effect: 'heal', color: 0xff94b5 },
  { id: 'vest', slot: 'body', name: 'ベスト', effect: 'guard', color: 0x8dc483 },
  { id: 'raincoat', slot: 'body', name: 'レインコート', effect: 'elementGuard', element: 'water', color: 0x75baee },
];
const PRICES = [8, 15, 24, 34, 45];
const GEAR = Object.freeze(FAMILIES.flatMap(({ id, ...family }) => PRICES.map((price, index) =>
  Object.freeze({ ...family, family: id, id: `${id}-${index + 1}`, price, grade: index + 1 }))));
const GEAR_BY_ID = Object.freeze(Object.fromEntries(GEAR.map(item => [item.id, item])));
const emptyGear = () => ({ weapon: null, head: null, body: null });
const hasGear = (save, id) => save.ownedGear.includes(id);

function purchaseGear(save, id) {
  if (!save.starterSubject || !Object.hasOwn(GEAR_BY_ID, id)) return false;
  const { price } = GEAR_BY_ID[id];
  if (hasGear(save, id) || save.gold < price) return false;
  save.gold -= price;
  save.ownedGear.push(id);
  return true;
}

function setGear(save, slot, id) {
  if (!Object.hasOwn(GEAR_SLOTS, slot) || (id !== null && (!hasGear(save, id) || GEAR_BY_ID[id]?.slot !== slot))) return false;
  save.equipped[slot] = id;
  return true;
}

function gearEffects(save, effect, element) {
  return Object.values(save?.equipped ?? {}).map(id => GEAR_BY_ID[id]).filter(item => item &&
    (item.effect === effect || (item.effect === `element${effect[0].toUpperCase()}${effect.slice(1)}` && item.element === element)));
}

function equipmentValue(value, effects, decrease = false) {
  const base = Math.round(value);
  if (!effects.length || value <= 0) return base;
  const rate = effects.reduce((total, item) => total + item.grade, 0) / 100;
  const minimum = Math.max(...effects.map(item => item.grade));
  const adjusted = Math.round(value * (decrease ? 1 - rate : 1 + rate));
  return decrease ? Math.max(1, Math.min(adjusted, base - minimum)) : Math.max(adjusted, base + minimum);
}

const GEAR_ELEMENT_NAMES = { fire: 'ひ', water: 'みず', grass: 'くさ' };
function gearDescription(item) {
  const how = GRADES[item.grade - 1];
  const element = GEAR_ELEMENT_NAMES[item.element];
  const phrases = {
    attack: ['こうげきダメージが', 'ふえる'],
    elementAttack: [`${element}の こうげきダメージが`, 'ふえる'],
    critical: ['クリティカルが', 'でやすくなる'],
    instant: ['いちげきで かつ ことが', 'ふえる'],
    hp: ['さいだいHPが', 'ふえる'],
    heal: ['かいふくりょうが', 'ふえる'],
    guard: ['うける ダメージが', 'へる'],
    elementGuard: [`${element}の ダメージが`, 'へる'],
  };
  return [phrases[item.effect][0], how, phrases[item.effect][1]].filter(Boolean).join(' ');
}

// =====================================================================
// housing.js (ported verbatim)
// =====================================================================
const STARTER_HOME = 'home-start';
const RARITIES = ['N', 'R', 'SR', 'SSR', 'SSSR'];
const HIGH_FIRST = [...RARITIES].reverse();
const LOOT = Object.freeze({ N: [.08, 12], R: [.03, 24], SR: [.01, 40], SSR: [.003, 75], SSSR: [.001, 120] });
const DECOR = Object.freeze([
  { id: 'flower-pot', name: 'こばなの はち', rarity: 'N', width: 1, height: 1, blocks: true },
  { id: 'patch-rug', name: 'つぎはぎマット', rarity: 'R', width: 2, height: 1, blocks: false },
  { id: 'map-desk', name: 'ぼうけんの つくえ', rarity: 'SR', width: 2, height: 2, blocks: true },
  { id: 'glass-shelf', name: 'ひかる たな', rarity: 'SSR', width: 2, height: 1, blocks: true },
  { id: 'star-fountain', name: 'ほしぞらの いずみ', rarity: 'SSSR', width: 2, height: 2, blocks: true },
  { id: 'magic-circle', name: 'ほしの まほうじん', rarity: 'SR', cosmetic: true },
]);
const DECOR_BY_ID = Object.freeze(Object.fromEntries(DECOR.map(item => [item.id, item])));
const GIFT = ['N', 'SR', 'SSSR'];
const zeros = () => Object.fromEntries(RARITIES.map(rank => [rank, 0]));

function newHousing() {
  return { homes: [STARTER_HOME], items: {}, placed: {}, cosmetic: null, wins: 0, tutorial: 0, due: 5, pity: zeros(), found: [] };
}

const _count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const homeKey = key => typeof key === 'string' && /^[a-z][a-z0-9-]*$/.test(key) && !Object.hasOwn(Object.prototype, key);
const knownDecor = id => typeof id === 'string' && Object.hasOwn(DECOR_BY_ID, id);
const coordinate = value => Number.isSafeInteger(value);

function housingFrom(value) {
  const state = newHousing();
  state.homes = [...new Set([STARTER_HOME, ...(Array.isArray(value?.homes) ? value.homes.filter(homeKey) : [])])];
  for (const item of DECOR) {
    const amount = _count(value?.items?.[item.id]);
    if (amount) state.items[item.id] = item.cosmetic ? 1 : amount;
  }
  for (const home of state.homes) if (Array.isArray(value?.placed?.[home])) {
    state.placed[home] = value.placed[home].filter(item => knownDecor(item?.id) && !DECOR_BY_ID[item.id].cosmetic &&
      coordinate(item.x) && coordinate(item.y)).map(({ id, x, y }) => ({ id, x, y }));
  }
  if (knownDecor(value?.cosmetic) && DECOR_BY_ID[value.cosmetic].cosmetic && state.items[value.cosmetic]) state.cosmetic = value.cosmetic;
  state.wins = _count(value?.wins);
  state.tutorial = Math.min(GIFT.length, _count(value?.tutorial));
  state.due = _count(value?.due) || 5;
  state.found = Array.isArray(value?.found) ? RARITIES.filter(rank => value.found.includes(rank)) : [];
  for (const rank of RARITIES) state.pity[rank] = Math.min(LOOT[rank][1], _count(value?.pity?.[rank]));
  return state;
}

function randomRank(rng) {
  let roll = rng();
  for (const rank of HIGH_FIRST) {
    if (roll < LOOT[rank][0]) return rank;
    roll -= LOOT[rank][0];
  }
}

function giveDecor(housing, item, houseLoot) {
  if (item.cosmetic && housing.items[item.id]) return false;
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  if (!item.cosmetic && !housing.found.includes(item.rarity)) housing.found.push(item.rarity);
  houseLoot.push(item.id);
  return true;
}

function awardDecor(housing, rng = Math.random) {
  housing.wins++;
  const houseLoot = [];
  const natural = randomRank(rng);
  const teaching = housing.tutorial < GIFT.length;
  if (!teaching) for (const rank of RARITIES) housing.pity[rank] = Math.min(LOOT[rank][1], housing.pity[rank] + 1);
  const highest = HIGH_FIRST.find(rank => rank === natural || housing.pity[rank] >= LOOT[rank][1]);
  if (highest) {
    const options = DECOR.filter(item => item.rarity === highest && (!item.cosmetic || !housing.items[item.id]));
    const picked = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    if (giveDecor(housing, picked, houseLoot) && !teaching) housing.pity[highest] = 0;
  }
  if (teaching) {
    const rank = GIFT[housing.tutorial];
    const appeared = houseLoot.some(id => DECOR_BY_ID[id].rarity === rank && !DECOR_BY_ID[id].cosmetic);
    if (housing.wins >= housing.due || (appeared && (housing.tutorial > 0 || housing.wins >= 3))) {
      if (!housing.found.includes(rank)) giveDecor(housing, DECOR.find(item => item.rarity === rank && !item.cosmetic), houseLoot);
      housing.tutorial++;
      housing.due = housing.wins + 10;
    }
  }
  return houseLoot;
}

const placementsFor = (housing, home) => housing?.placed?.[home] ?? [];
const inPlacement = (area, x, y) => !!area && coordinate(x) && coordinate(y) &&
  x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;

function furnitureAt(housing, home, x, y) {
  return placementsFor(housing, home).find(item => inPlacement({ ...DECOR_BY_ID[item.id], x: item.x, y: item.y }, x, y));
}

function placeFurniture(housing, home, area, id, x, y) {
  if (!housing.homes.includes(home) || !knownDecor(id) || !housing.items[id] || DECOR_BY_ID[id].cosmetic) return false;
  const { width, height } = DECOR_BY_ID[id];
  if (!inPlacement(area, x, y) || !inPlacement(area, x + width - 1, y + height - 1)) return false;
  for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
    if (furnitureAt(housing, home, x + dx, y + dy)) return false;
  }
  (housing.placed[home] ??= []).push({ id, x, y });
  if (--housing.items[id] === 0) delete housing.items[id];
  return true;
}

function storeFurniture(housing, home, x, y) {
  if (!housing.homes.includes(home)) return false;
  const item = furnitureAt(housing, home, x, y);
  if (!item) return false;
  housing.placed[home].splice(housing.placed[home].indexOf(item), 1);
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  return true;
}

function wearCosmetic(housing, id) {
  if (id !== null && (!knownDecor(id) || !DECOR_BY_ID[id].cosmetic || !housing.items[id])) return false;
  housing.cosmetic = id;
  return true;
}

function nearestHome(homes, owned, point) {
  let nearest, distance = Infinity;
  for (const home of homes) {
    if (!owned.includes(home.id)) continue;
    const gap = Math.abs(home.x + 2 - point.x) + Math.abs(home.y + 4 - point.y);
    if (gap < distance) { nearest = home; distance = gap; }
  }
  return nearest;
}

// =====================================================================
// hero-identity.js — appearance choices replaced by the two protagonists
// (user design: 연필군/지우개짱 replace the old male/female characters)
// =====================================================================
const DEFAULT_NAME = 'ぼうけんしゃ';
const APPEARANCES = ['pencil', 'eraser'];
const APPEARANCE_LABELS = Object.freeze({ pencil: 'えんぴつくん', eraser: 'けしごむちゃん' });

function cleanHeroName(value) {
  if (typeof value !== 'string') return '';
  const name = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  return Array.from(name).slice(0, 12).join('');
}

// =====================================================================
// dialogue.js (ported verbatim)
// =====================================================================
const YOMIGANA = /([0-9]*\p{Script=Han}+)\(([\p{Script=Hiragana}ー]+)\)/gu;
const MINUTE_READINGS = [
  'れいふん', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん',
  'はっぷん', 'きゅうふん', 'じゅっぷん', 'じゅういっぷん', 'じゅうにふん', 'じゅうさんぷん', 'じゅうよんぷん', 'じゅうごふん',
];

function parseDialogue(source) {
  const parts = [];
  let end = 0;
  for (const match of source.matchAll(YOMIGANA)) {
    if (match.index > end) parts.push(source.slice(end, match.index));
    parts.push({ base: match[1], reading: match[2] });
    end = match.index + match[0].length;
  }
  if (end < source.length) parts.push(source.slice(end));
  return parts;
}

function dialogueLabel(parts, useReading = false) {
  return parts.map(part => typeof part === 'string' ? part : useReading ? part.reading : part.base).join('');
}

function closedChestDialogue(remainingMs) {
  const minutes = Math.ceil(remainingMs / 60_000);
  const reading = MINUTE_READINGS[minutes];
  const suffix = [0, 1, 3, 4, 6, 8].includes(minutes % 10) ? 'ぷん' : 'ふん';
  const time = reading ? `${minutes}分(${reading})` : `${minutes} 分(${suffix})`;
  return {
    name: '宝箱(たからばこ)',
    lines: [`からっぽ。あと ${time}ほどでもう一度(いちど)開(あ)けられるよ。`],
    cursor: 0,
  };
}

// =====================================================================
// content/residents.js (ported verbatim)
// =====================================================================
const RESIDENT_TEMPLATES = Object.freeze({
  guide: { kind: 'talk', actor: 'guide', name: 'みちこさん', interval: 1750, movement: 'patrol' },
  sign: { kind: 'talk', actor: 'sign' },
  rival: {
    kind: 'foe', actor: 'rival', name: 'リク', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'strong-hit'] },
    level: 2, hp: 44, power: 7, gold: 10, exp: 9, backdrop: 'park', duel: true, instantDefeatImmune: true,
    interval: 1350, movement: 'patrol',
  },
  droplet: {
    kind: 'foe', actor: 'droplet', name: 'しずくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['big-wave', 'water-shot'] },
    level: 1, hp: 34, power: 5, gold: 6, exp: 5, backdrop: 'canal', interval: 760, movement: 'chase', notice: 4,
  },
  leaf: {
    kind: 'foe', actor: 'leaf', name: 'はっぱまる', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike'], onceBelow: { fraction: .5, skill: 'leaf-renew' } },
    level: 1, hp: 36, power: 5, gold: 7, exp: 6, backdrop: 'park', interval: 930, movement: 'flee', notice: 3,
  },
});

function placeResident(template, placement) {
  if (!Object.hasOwn(RESIDENT_TEMPLATES, template)) throw new Error(`住人の種類が見つかりません: ${template}`);
  return { ...RESIDENT_TEMPLATES[template], ...placement };
}

// =====================================================================
// content/shops.js (ported verbatim)
// =====================================================================
const SHOP_ROLES = Object.freeze({
  head: { label: 'ぼうし', type: 'gear', x: 4, y: 7, ink: 0x9a7956, light: 0xe5bf8a,
    wares: ['gear-cap', 'gear-band'] },
  body: { label: 'ふく', type: 'gear', x: 8, y: 7, ink: 0xaf725b, light: 0xffc596,
    wares: ['gear-vest', 'gear-raincoat'] },
  weapon: { label: 'ぶき', type: 'gear', x: 6, y: 11, ink: 0x9a5d51, light: 0xe5b495,
    wares: ['gear-sword', 'gear-keen-sword', 'gear-fire-rod'] },
  english: { label: 'えいごの わざ', type: 'skill', x: 14, y: 7, ink: 0x577d9a, light: 0xa8d4f2,
    wares: ['skill-wave', 'skill-tide'] },
  math: { label: 'さんすうの わざ', type: 'skill', x: 18, y: 7, ink: 0x696b9d, light: 0xc5c0ec,
    wares: ['skill-spark', 'skill-heal', 'skill-sun'] },
  japanese: { label: 'こくごの わざ', type: 'skill', x: 16, y: 11, ink: 0x946884, light: 0xe9b2c7,
    wares: ['skill-petal', 'skill-bloom'] },
});

function makeShop(id, staff) {
  const furniture = [], targets = [];
  for (const [role, { x, y }] of Object.entries(SHOP_ROLES)) {
    const appearance = staff[role] === 'female' ? 'female' : 'male';
    furniture.push({ type: 'shop-merchant', x, y: y - 1, frame: `${role}-${appearance}` });
    furniture.push({ type: 'shop-stand', x, y, width: 3, role });
    targets.push({ id: `${id}-merchant-${role}`, kind: 'merchant', role, x, y,
      trigger: 'front', requiresFacing: 'up', frontWidth: 3, markerHeight: 14 });
  }
  return { furniture, targets };
}

// =====================================================================
// content/room-layouts.js (ported verbatim)
// =====================================================================
const ROOM_LAYOUTS = [
  {
    furniture: [{ type: 'bed', x: 6, y: 6 }, { type: 'shelf', x: 10, y: 5 }, { type: 'table', x: 10, y: 8 }, { type: 'plant', x: 16, y: 10 }],
    walls: [],
  },
  {
    furniture: [{ type: 'bed', x: 15, y: 6 }, { type: 'shelf', x: 8, y: 5 }, { type: 'table', x: 14, y: 8 }, { type: 'plant', x: 6, y: 11 }, { type: 'bench', x: 8, y: 9 }],
    walls: [{ x: 11, y: 5 }, { x: 11, y: 6 }, { x: 11, y: 7 }],
  },
  {
    furniture: [{ type: 'bed', x: 14, y: 6 }, { type: 'shelf', x: 14, y: 5 }, { type: 'table', x: 8, y: 8 }, { type: 'plant', x: 15, y: 10 }, { type: 'shelf', x: 11, y: 5 }],
    walls: [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 7, y: 7 }, { x: 12, y: 8 }, { x: 13, y: 8 }],
  },
  {
    theme: 'shop', bounds: { left: 2, right: 21, top: 5, bottom: 13 },
    furniture: [{ type: 'plant', x: 2, y: 11 }, { type: 'plant', x: 20, y: 11 }],
    walls: [],
  },
  {
    theme: 'home', bounds: { left: 8, top: 5, right: 15, bottom: 13 },
    furniture: [{ type: 'bed', x: 13, y: 7 }, { type: 'plant', x: 14, y: 11 }],
    walls: [],
  },
];

// =====================================================================
// content/regions/ichichome.js + north-bank.js (ported verbatim)
// =====================================================================
const _shopAoi = makeShop('aoi', { head: 'female', body: 'male', weapon: 'female',
  english: 'male', math: 'female', japanese: 'male' });

const STREET = Object.freeze({ left: -6, top: -5, right: 26, bottom: 19, canal: 20 });

function ichichomeGround(x, y) {
  if (x >= STREET.canal) return 'water';
  if (x === 19 || (x === 18 && (y < 0 || y > 13))) return 'quay';
  if ((x >= 9 && x <= 12) || (y >= 6 && y <= 8) ||
      (y === 5 && (x === 4 || x >= 13 && x <= 17)) ||
      (y === 14 && (x === 4 || x >= 13 && x <= 17)) || (x === 6 && y >= 0 && y <= 5) ||
      (x >= -4 && (y === -2 || y === 16)) ||
      (x === -4 && y >= -2 && y <= 16) || (x >= -4 && x < 1 && y === 3)) return 'paving';
  return 'grass';
}

const ichichome = {
  id: 'ichichome', bounds: STREET, ground: ichichomeGround,
  interactables: [
    { id: 'canal-fish-feed', kind: 'fishFeed', x: 19, y: 8, trigger: 'tile', requiresFacing: 'right',
      asset: 'fish-feed-spot', markerAt: { x: 20, y: 8 }, splash: { x: 21, y: 8 } },
  ],
  houses: [
    { id: STARTER_HOME, title: 'わたしの いえ', x: 4, y: -4, roof: 4, layout: 4, wall: 0, sign: 'home-sign',
      placement: { x: 9, y: 6, width: 3, height: 3 },
      interactables: [{ id: 'home-furniture-sign', kind: 'decorate', x: 12, y: 10, asset: 'home-plaque' }] },
    { id: 'asa', title: '朝日の家', x: 2, y: 1, roof: 0, layout: 0, wall: 0,
      interactables: [{ kind: 'chest', id: 'asa', x: 15, y: 6, gold: 5 }] },
    { id: 'aoi', title: 'ぶきや', x: 13, y: 1, roof: 1, layout: 3, wall: 1, sign: 'weapon-shop-sign',
      furniture: _shopAoi.furniture, interactables: _shopAoi.targets },
    { id: 'hanami', title: '花だなの家', x: 2, y: 10, roof: 2, layout: 2, wall: 2,
      interactables: [{ kind: 'chest', id: 'hanami', x: 7, y: 6, gold: 7 }] },
    { id: 'minato', title: '運河のそばの家', x: 13, y: 10, roof: 3, layout: 0, wall: 1, mirror: true,
      interactables: [{ kind: 'chest', id: 'minato', x: 7, y: 6, gold: 6 }] },
  ],
  objects: [
    { type: 'tree', x: 7, y: 3 }, { type: 'tree-gold', x: 8, y: 11 },
    { type: 'tree', x: 18, y: 12 }, { type: 'tree', x: 1, y: 14 },
    { type: 'flowers', x: 7, y: 1 }, { type: 'flowers', x: 17, y: 9 },
    { type: 'flowers', x: 4, y: 9 }, { type: 'flowers', x: 14, y: 5 },
    { type: 'bench', x: 7, y: 5 }, { type: 'bench', x: 9, y: 13 },
    { type: 'lamp', x: 12, y: 5 }, { type: 'lamp', x: 19, y: 9 },
    { type: 'tree-gold', x: -5, y: -2 }, { type: 'tree', x: -2, y: 0 },
    { type: 'tree-gold', x: -5, y: 10 }, { type: 'tree', x: -2, y: 13 },
    { type: 'bench', x: -2, y: 3 }, { type: 'bench', x: -3, y: 12 },
    { type: 'flowers', x: -5, y: 1 }, { type: 'flowers', x: -4, y: 2 }, { type: 'flowers', x: -4, y: 13 },
    { type: 'tree', x: 3, y: -4 }, { type: 'tree-gold', x: 15, y: -4 }, { type: 'tree', x: 6, y: 17 },
    { type: 'flowers', x: 4, y: 0 }, { type: 'flowers', x: 14, y: -3 }, { type: 'flowers', x: 16, y: 17 },
    { type: 'bench', x: 8, y: 0 }, { type: 'bench', x: 17, y: 16 },
    { type: 'lamp', x: 19, y: -3 }, { type: 'lamp', x: 19, y: 17 }, { type: 'lamp', x: -4, y: 8 },
  ],
  plantings: [
    { x: -72, y: 28, type: 'planter-pink' }, { x: -82, y: 50, type: 'shrub-bed' },
    { x: 126, y: 59, type: 'shrub-bed' }, { x: 196, y: 62, type: 'planter-pink' },
    { x: 289, y: 80, type: 'shrub-bed' }, { x: 202, y: 203, type: 'shrub-bed' },
    { x: 300, y: 237, type: 'planter-pink' },
  ],
  residents: [
    placeResident('guide', { id: 'guide', x: 10, y: 6, facing: 'down',
      patrol: [{ x: 10, y: 6 }, { x: 10, y: 5 }, { x: 11, y: 5 }, { x: 11, y: 6 }],
      lines: ['豊洲(とよす)一丁目(いっちょうめ)へようこそ！ 近(ちか)くの人(ひと)や家(いえ)は、まんなかのボタンで調(しら)べられるよ。', '北(きた)の「おうち」は きみの家(いえ)だよ。見(み)つけた かぐを そこに かざれるよ。'] }),
    placeResident('sign', { id: 'sign', name: '一丁目(いっちょうめ)の立(た)て札(ふだ)', x: 11, y: 11,
      lines: ['ここは豊洲(とよす)一丁目(いっちょうめ)。北東(ほくとう)の青(あお)い屋根(やね)は ぶきやだよ。', '家(いえ)の中(なか)の宝箱(たからばこ)は、時間(じかん)がたつとまた開(あ)けられるよ。'] }),
    placeResident('sign', { id: 'park-sign', name: '西(にし)の小(ちい)さな公園(こうえん)', x: -3, y: 4,
      lines: ['西(にし)の公園(こうえん)から北(きた)へまわると、運河(うんが)の遊歩道(ゆうほどう)まで歩(ある)けるよ。'] }),
    placeResident('rival', { id: 'riku', x: 13, y: 7, facing: 'left',
      patrol: [{ x: 13, y: 7 }, { x: 14, y: 7 }, { x: 14, y: 8 }, { x: 13, y: 8 }] }),
    placeResident('droplet', { id: 'drop', x: 17, y: 6, facing: 'left',
      patrol: [{ x: 17, y: 6 }, { x: 18, y: 6 }, { x: 19, y: 6 }, { x: 19, y: 7 }, { x: 18, y: 7 }, { x: 17, y: 7 }] }),
    placeResident('leaf', { id: 'leaf', x: 6, y: 7, facing: 'right',
      patrol: [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 5, y: 8 }, { x: 6, y: 8 }] }),
  ],
};

const northBank = {
  id: 'north-bank', bounds: { left: 9, top: -13, right: 26, bottom: -5 },
  ground(x, y) {
    if (x >= 20) return 'water';
    if (x >= 18) return 'quay';
    if (x <= 11 || y === -12 || y === -7) return 'paving';
    return 'grass';
  },
  houses: [],
  objects: [
    { type: 'tree-gold', x: 13, y: -10 }, { type: 'tree', x: 16, y: -11 },
    { type: 'bench', x: 15, y: -8 }, { type: 'lamp', x: 19, y: -10 },
    { type: 'flowers', x: 10, y: -12 }, { type: 'flowers', x: 14, y: -11 }, { type: 'flowers', x: 17, y: -7 },
  ],
  plantings: [{ x: 231, y: -191, type: 'planter-pink' }, { x: 271, y: -119, type: 'shrub-bed' }],
  residents: [
    placeResident('sign', { id: 'north-sign', name: '運河(うんが)の北広場(きたひろば)', x: 12, y: -9,
      lines: ['ここは運河(うんが)の北広場(きたひろば)。道(みち)を南(みなみ)にもどると、一丁目(いっちょうめ)の家(いえ)が見(み)えてくるよ。'] }),
  ],
};

const OUTDOOR_AREAS = Object.freeze([ichichome, northBank]);

// =====================================================================
// field/movement.js (ported verbatim)
// =====================================================================
const DIRECTIONS = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};
const _offsets = Object.values(DIRECTIONS);
const samePos = (a, b) => a.x === b.x && a.y === b.y;
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const neighbors = point => _offsets.map(({ dx, dy }) => ({ x: point.x + dx, y: point.y + dy }));
const facingBetween = (from, to) => to.x !== from.x ? (to.x > from.x ? 'right' : 'left') : (to.y > from.y ? 'down' : 'up');
const chasesIntoBattle = npc => npc.kind === 'foe' && npc.movement === 'chase';

function firstTile(npc, free, arrived) {
  const queue = [{ point: npc, first: null }];
  const seen = new Set([`${npc.x},${npc.y}`]);
  for (let i = 0; i < queue.length; i++) {
    const { point, first } = queue[i];
    for (const next of neighbors(point)) {
      const key = `${next.x},${next.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!free(next)) continue;
      if (arrived(next)) return first ?? next;
      queue.push({ point: next, first: first ?? next });
    }
  }
  return null;
}

function patrolMove({ npc, free, stepToward }) {
  if (!npc.patrol?.length) return {};
  if (samePos(npc, npc.patrol[npc.patrolIndex])) npc.patrolIndex = (npc.patrolIndex + 1) % npc.patrol.length;
  const waypoint = npc.patrol[npc.patrolIndex];
  return free(waypoint) ? { step: stepToward(point => samePos(point, waypoint)) } : {};
}

const MOVEMENT_TYPES = Object.freeze({
  patrol: patrolMove,
  chase(context) {
    const { npc, player, gap, stepToward } = context;
    const hostile = chasesIntoBattle(npc);
    if (gap > npc.notice) return hostile ? { ...patrolMove(context), alerted: false } : patrolMove(context);
    if (hostile && !npc.alerted) return { alerted: true, face: facingBetween(npc, player) };
    if (hostile && gap === 1) return { face: facingBetween(npc, player), contact: true };
    if (gap === 1) return { face: facingBetween(npc, player) };
    return { step: stepToward(point => manhattan(point, player) === 1) };
  },
  flee(context) {
    const { npc, player, gap, free } = context;
    if (gap <= npc.notice) return { step: neighbors(npc).find(point => manhattan(point, player) > gap && free(point)) };
    const intent = patrolMove(context);
    return intent.step && manhattan(intent.step, player) <= npc.notice ? {} : intent;
  },
});

function chooseResidentMove(npc, player, free, types = MOVEMENT_TYPES) {
  if (!npc.movement || !Object.hasOwn(types, npc.movement)) return {};
  const intent = types[npc.movement]({
    npc, player, gap: manhattan(npc, player), free, neighbors,
    stepToward: predicate => firstTile(npc, free, predicate),
  });
  if (intent.step && (manhattan(npc, intent.step) !== 1 || !free(intent.step))) return {};
  return intent;
}

// =====================================================================
// world.js (ported; TILE grid logic unchanged, rendering lives in the scene)
// =====================================================================
const TILE = 16, COLS = 22, ROWS = 15, WIDTH = COLS * TILE, HEIGHT = ROWS * TILE;
const HOUSES = OUTDOOR_AREAS.flatMap(area => area.houses);
const RESIDENTS = OUTDOOR_AREAS.flatMap(area => area.residents);
const OUTDOOR_INTERACTABLES = OUTDOOR_AREAS.flatMap(area => area.interactables ?? []);
const HOUSE_BY_ID = new Map(HOUSES.map(house => [house.id, house]));
const EMPTY = Object.freeze([]);
const EMPTY_FIELD = { field: {} };

const OUTDOOR_LIMITS = Object.fromEntries(['left', 'top', 'right', 'bottom'].map(edge => [
  edge, (edge === 'left' || edge === 'top' ? Math.min : Math.max)(...OUTDOOR_AREAS.map(area => area.bounds[edge])),
]));

function outdoorAreaAt(x, y) {
  return OUTDOOR_AREAS.find(({ bounds: area }) => x >= area.left && x < area.right && y >= area.top && y < area.bottom);
}

function fieldObjectsFor(map) {
  return map === 'street' ? OUTDOOR_INTERACTABLES : HOUSE_BY_ID.get(map)?.interactables ?? EMPTY;
}

function roomFor(id) {
  const house = HOUSE_BY_ID.get(id);
  if (!house) return null;
  const layout = ROOM_LAYOUTS[house.layout];
  return {
    house, furniture: [...layout.furniture, ...(house.furniture ?? [])].map(item => ({ ...item, x: house.mirror ? 22 - item.x : item.x })),
    theme: layout.theme, bounds: layout.bounds ?? { left: 5, top: 5, right: 18, bottom: 13 },
    walls: layout.walls, interactables: fieldObjectsFor(id),
    entry: { x: 11, y: 12 },
    exit: { id, kind: 'exit', x: 11, y: 13, house },
  };
}

function homeRespawn(save) {
  const current = roomFor(save.map);
  const point = current ? { x: current.house.x + 2, y: current.house.y + 4 } : save;
  const home = nearestHome(HOUSES.filter(h => h.placement), save.housing.homes, point);
  return home ? { map: home.id, ...roomFor(home.id).entry, facing: 'up' } : null;
}

const streetDoor = house => ({ id: house.id, kind: 'door', x: house.x + 2, y: house.y + 3, house });
const OUTDOOR_DOORS = HOUSES.map(streetDoor);
const terrainAt = (x, y) => outdoorAreaAt(x, y)?.ground(x, y);

// content/art.js prop/ground blocking (ported)
const PROP_BLOCKS = Object.freeze({ flowers: false, 'fish-feed-spot': false, 'river-fish': false });
const propBlocks = type => PROP_BLOCKS[type] ?? true;
const groundBlocks = type => type === undefined || type === 'water';

function placedBlocker(objects, point, state) {
  return objects.some(object => samePos(object, point) && fieldBlocks(object, state));
}

function isBlocked(map, x, y, state = EMPTY_FIELD) {
  const point = { x, y };
  if (map === 'street') {
    const area = outdoorAreaAt(x, y);
    if (!area || groundBlocks(area.ground(x, y))) return true;
    if (area.houses.some(h => x >= h.x && x <= h.x + 4 && y >= h.y && y <= h.y + 3)) return true;
    return placedBlocker(area.interactables ?? EMPTY, point, state) ||
      area.objects.some(obj => propBlocks(obj.type) && samePos(obj, point));
  }
  const room = roomFor(map);
  if (!room) return true;
  const { left, top, right, bottom } = room.bounds;
  if (x < left || x >= right || y < top || y >= bottom) return true;
  return room.walls.some(tile => samePos(tile, point)) ||
    room.furniture.some(obj => propBlocks(obj.type) && obj.y === y && Math.abs(obj.x - x) <= ((obj.width ?? 1) - 1) / 2) ||
    placedBlocker(room.interactables, point, state) || DECOR_BY_ID[furnitureAt(state.housing, map, x, y)?.id]?.blocks === true;
}

function bootResidents(save) {
  const residents = RESIDENTS.map(item => ({
    ...item, home: item.patrol?.[0] ?? { x: item.x, y: item.y }, patrolIndex: 0,
    nextStepAt: Infinity, hidden: (save.defeated[item.id] ?? -1) > save.steps, alerted: false,
  }));
  if (save.map === 'street') separateResidents(save, residents);
  return residents;
}

function chaseContactAt(save, residents, x, y) {
  if (save.map !== 'street') return undefined;
  const foe = residents.find(npc => !npc.hidden && chasesIntoBattle(npc) && npc.x === x && npc.y === y);
  return foe && !isBlocked(save.map, x, y, save) ? foe : undefined;
}

function canStep(save, residents, x, y) {
  return !isBlocked(save.map, x, y, save) && (save.map !== 'street' ||
    !residents.some(npc => !npc.hidden && npc.x === x && npc.y === y));
}

function freeForResident(npc, point, save, residents) {
  return !samePos(point, save) && !isBlocked('street', point.x, point.y, save) &&
    !residents.some(other => other !== npc && !other.hidden && samePos(other, point));
}

function separateResidents(save, residents) {
  for (const npc of residents) {
    if (!npc.movement || npc.hidden || !samePos(save, npc)) continue;
    const clear = neighbors(npc).find(point => freeForResident(npc, point, save, residents));
    if (clear) Object.assign(npc, clear);
  }
}

function armResidents(save, residents, now) {
  if (save.map === 'street') separateResidents(save, residents);
  for (const npc of residents) if (npc.movement) npc.nextStepAt = now + npc.interval;
}

function advanceResidents(save, residents, now) {
  const changed = [];
  if (save.map !== 'street') return { changed };
  for (const npc of residents) {
    if (!npc.movement || now < npc.nextStepAt) continue;
    npc.nextStepAt = now + npc.interval;
    if (npc.hidden) {
      if ((save.defeated[npc.id] ?? Infinity) > save.steps || !freeForResident(npc, npc.home, save, residents)) continue;
      Object.assign(npc, npc.home, { hidden: false, patrolIndex: 0, alerted: false });
      changed.push(npc);
      continue;
    }
    const { step, face, alerted, contact } = chooseResidentMove(npc, save, point => freeForResident(npc, point, save, residents));
    const alertChanged = alerted !== undefined && alerted !== npc.alerted;
    const faceChanged = face && face !== npc.facing;
    if (alertChanged) npc.alerted = alerted;
    if (step) {
      Object.assign(npc, step, { facing: facingBetween(npc, step) });
    } else if (faceChanged) npc.facing = face;
    if (step || faceChanged || alertChanged) changed.push(npc);
    if (contact && chasesIntoBattle(npc)) return { changed, contact: npc };
  }
  return { changed };
}

function targetAt(save, residents) {
  const room = roomFor(save.map);
  const targets = save.map === 'street'
    ? [...OUTDOOR_DOORS, ...residents.filter(npc => !npc.hidden && !chasesIntoBattle(npc)), ...OUTDOOR_INTERACTABLES]
    : room ? [room.exit, ...room.interactables] : EMPTY;
  return chooseFieldTarget(save, targets, DIRECTIONS[save.facing] ?? DIRECTIONS.up);
}

// =====================================================================
// field/interactions.js (ported verbatim; 'tape' is the kept planet-view
// travel mechanic from the current build, added as a field type)
// =====================================================================
const FIELD_TYPES = Object.freeze({
  door: {
    label: target => target.house?.sign ? `${target.house.title}に入る` : '家に入る', icon: 'door', markerHeight: 27,
    adjacent: (target, state) => state.y === target.y + 1,
    run: (target, context) => context.enterHouse(target.house),
  },
  exit: {
    label: '外に出る', icon: 'door',
    run: (target, context) => context.exitHouse(target.house),
  },
  talk: {
    label: '話す・読む', icon: 'talk',
    run: (target, context) => context.showDialogue({ name: target.name, lines: target.lines, cursor: 0 }),
  },
  foe: {
    label: target => target.duel ? '対戦する' : '戦う', icon: 'battle',
    run: (target, context) => context.startBattle(target),
  },
  fishFeed: {
    label: 'えさを投げる', icon: 'fish-feed',
    run: (target, context) => context.worldEffect(playFishFeed, target),
  },
  merchant: {
    label: target => `${SHOP_ROLES[target.role].label}を みる`,
    icon: 'merchant', blocks: true, markerHeight: 27,
    run: (target, context) => context.openShop(target.role),
  },
  decorate: {
    label: 'かぐを かざる', icon: 'decorate', blocks: true,
    run: (target, context) => context.openDecoration(),
  },
  chest: {
    label: '宝箱を調べる', icon: 'chest', blocks: true, originY: .86,
    texture: (target, state, now) => (state.chests[target.id] ?? 0) > now
      ? target.openAsset ?? 'chest-open' : target.asset ?? 'chest',
    refreshAt: (target, state) => state.chests[target.id],
    run(target, context) {
      const reward = openChest(context.state, target, context.now());
      if (!reward.gold) return context.showDialogue(closedChestDialogue(reward.remaining));
      context.playSound('coin');
      context.floatAt(target.x, target.y, `+${reward.gold}G`);
      return context.fieldChanged();
    },
  },
  tape: {
    label: 'テープで 移動する', icon: 'door', markerHeight: 27,
    run: (target, context) => context.travelTape(target),
  },
});

const typeOf = (target, types) => target && Object.hasOwn(types, target.kind) ? types[target.kind] : undefined;

function fieldPresentation(target, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  if (!type) return { label: 'アクション', icon: 'idle', markerHeight: 26 };
  const label = typeof type.label === 'function' ? type.label(target) : type.label;
  return { label, icon: type.icon ?? target.kind, markerHeight: target.markerHeight ?? type.markerHeight ?? 26 };
}

function fieldBlocks(target, state, types = FIELD_TYPES) {
  const rule = target.blocks ?? typeOf(target, types)?.blocks;
  return typeof rule === 'function' ? rule(target, state) : rule === true;
}

function fieldVisual(target, state, now, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  const texture = type?.texture?.(target, state, now) ?? target.asset;
  return texture ? { texture, ...(target.frame === undefined ? {} : { frame: target.frame }),
    originY: target.originY ?? type?.originY ?? .88 } : null;
}

function nextFieldRefresh(targets, state, now, types = FIELD_TYPES) {
  let soonest = Infinity;
  for (const target of targets) {
    const at = typeOf(target, types)?.refreshAt?.(target, state);
    if (at > now && at < soonest) soonest = at;
  }
  return soonest;
}

function chooseFieldTarget(state, targets, direction, types = FIELD_TYPES) {
  const ready = targets.filter(target => {
    const type = typeOf(target, types);
    return type && (!target.requiresFacing || state.facing === target.requiresFacing) &&
      (!type.available || type.available(target, state));
  });
  const same = (target, x, y) => target.x === x && target.y === y;
  const frontX = state.x + direction.dx, frontY = state.y + direction.dy;
  return ready.find(target => target.trigger !== 'tile' && (same(target, frontX, frontY) ||
    (target.frontWidth && direction.dx === 0 && target.y === frontY && Math.abs(target.x - frontX) <= (target.frontWidth - 1) / 2))) ??
    ready.find(target => target.trigger === 'tile' && same(target, state.x, state.y)) ??
    ready.find(target => target.trigger !== 'tile' && target.trigger !== 'front' &&
      Math.abs(target.x - state.x) + Math.abs(target.y - state.y) === 1 &&
      (typeOf(target, types).adjacent?.(target, state) ?? true));
}

function makeFieldRunner(types = FIELD_TYPES) {
  const active = new Set();
  return (target, context) => {
    const run = typeOf(target, types)?.run;
    if (!run) return false;
    const key = JSON.stringify([context.state.map, target.kind, target.id ?? [target.x, target.y]]);
    if (active.has(key)) return false;
    active.add(key);
    try {
      const result = run(target, context);
      if (result && typeof result.then === 'function') {
        return Promise.resolve(result).finally(() => active.delete(key));
      }
      active.delete(key);
      return true;
    } catch (error) {
      active.delete(key);
      throw error;
    }
  };
}

// tape travel (kept from the current build): tape strips at the region seam.
const TAPES = Object.freeze([
  { id: 'tape-north', kind: 'tape', x: 11, y: -5, region: 'ichichome', to: { x: 11, y: -6 } },
  { id: 'tape-south', kind: 'tape', x: 11, y: -6, region: 'north-bank', to: { x: 11, y: -5 } },
]);
function tapeTargetAt(save) {
  if (save.map !== 'street') return undefined;
  const region = outdoorAreaAt(save.x, save.y)?.id;
  return TAPES.find(t => t.region === region && manhattan(t, save) <= 1);
}

// =====================================================================
// battle/enemy-patterns.js (ported verbatim)
// =====================================================================
const ENEMY_SKILLS = Object.freeze({
  'water-shot': { style: 'english' },
  'big-wave': { name: 'おおなみ', style: 'english', projectile: 'wave', extra: 2, shake: .007,
    charge: { tint: 0x83d9ff } },
  'ember-strike': { style: 'math' },
  'strong-hit': { name: 'つよい こうげき', style: 'math', extra: 2, shake: .006,
    charge: { tint: 0xffc986, incoming: .75 } },
  'leaf-strike': { style: 'japanese' },
  'leaf-renew': { name: 'ひかりの かいふく', heal: 6 },
});

const rollPlayerHit = (skill, battle, player, rng) => damageFor(skill, battle.foe, rng, player);
const chargedSkill = battle => ENEMY_SKILLS[battle.memory?.charged];

function enemyStrike(battle, skill = {}) {
  return {
    kind: 'strike', name: skill.name, damage: battle.foe.power + (skill.extra ?? 0),
    element: battle.foe.element, defenseSubject: battle.foe.subject, style: skill.style ?? 'hit',
    projectile: skill.projectile, charged: !!skill.charge, shake: skill.shake ?? 0,
  };
}

function executeSkill(battle, id) {
  if (!Object.hasOwn(ENEMY_SKILLS, id)) throw new Error(`敵のわざがありません: ${id}`);
  const skill = ENEMY_SKILLS[id];
  return skill.heal ? { kind: 'recover', name: skill.name, amount: skill.heal } : enemyStrike(battle, skill);
}

const ENEMY_PATTERNS = Object.freeze({
  standard: { playerHit: rollPlayerHit, choose: enemyStrike },
  rotation: {
    hint: battle => chargedSkill(battle) ? `つぎは ${chargedSkill(battle).name}` : '',
    playerHit(skill, battle, player, rng) {
      const hit = rollPlayerHit(skill, battle, player, rng);
      const multiplier = chargedSkill(battle)?.charge?.incoming;
      if (!multiplier || hit.instant) return hit;
      return { ...hit, damage: Math.max(1, Math.floor(hit.damage * multiplier)), braced: true };
    },
    choose(battle) {
      const plan = battle.foe.battlePlan;
      const memory = battle.memory;
      if (memory.charged) {
        const id = memory.charged;
        delete memory.charged;
        return executeSkill(battle, id);
      }
      if (plan.onceBelow && !memory.usedBelow && battle.hp <= battle.foe.hp * plan.onceBelow.fraction) {
        memory.usedBelow = true;
        return executeSkill(battle, plan.onceBelow.skill);
      }
      const index = (memory.cursor ?? 0) % plan.cycle.length;
      const id = plan.cycle[index];
      memory.cursor = index + 1;
      const skill = ENEMY_SKILLS[id];
      if (skill?.charge) {
        memory.charged = id;
        return { kind: 'charge', name: skill.name, tint: skill.charge.tint };
      }
      return executeSkill(battle, id);
    },
  },
});

const ENEMY_ACTIONS = Object.freeze({
  strike: {
    defensible: true,
    message: (move, battle) => `${battle.foe.name}の${move.name ?? '攻撃'}！`,
    run: (move, context) => context.hitPlayer(move.damage, move.element, move),
  },
  charge: {
    message: (move, battle) => `${battle.foe.name}が ちからを ためている！`,
    run: (move, context) => context.arena.prepareFoe(move.tint),
  },
  recover: {
    message: (move, battle) => `${battle.foe.name}の ${move.name}！`,
    async run(move, context) {
      await context.arena.recoverFoe(move.amount);
      context.restoreEnemy(move.amount);
    },
  },
});

function patternFor(battle, patterns) {
  const key = battle.foe.battlePattern ?? (battle.foe.battlePlan ? 'rotation' : 'standard');
  if (!Object.hasOwn(patterns, key)) throw new Error(`敵の戦闘パターンがありません: ${key}`);
  return patterns[key];
}

function playerHitFor(skill, battle, player, patterns = ENEMY_PATTERNS, rng = Math.random) {
  return (patternFor(battle, patterns).playerHit ?? ENEMY_PATTERNS.standard.playerHit)(skill, battle, player, rng);
}

const enemyHint = battle => patternFor(battle, ENEMY_PATTERNS).hint?.(battle) ?? '';

function prepareEnemyTurn(battle, patterns = ENEMY_PATTERNS, actions = ENEMY_ACTIONS) {
  battle.enemyTurns++;
  const move = patternFor(battle, patterns).choose(battle);
  if (!Object.hasOwn(actions, move.kind)) throw new Error(`敵の行動がありません: ${move.kind}`);
  const action = actions[move.kind];
  return {
    message: action.message(move, battle),
    defenseSubject: action.defensible ? move.defenseSubject : undefined,
    style: move.style, projectile: move.projectile, charged: move.charged,
    run: context => action.run(move, context),
  };
}

// =====================================================================
// title-motion.js — adapted: the title preview draws the protagonist rig
// (pencil/eraser parts) instead of the old human actor sheet.
// =====================================================================
const RIG_GEOMETRY = Object.freeze({
  pencil: {
    anchor: [337, 850],
    parts: {
      body: { dx: 0, dyBottom: -79 }, handL: { dx: -242, dyCenter: -401 }, handR: { dx: 239, dyCenter: -401 },
      footL: { dx: -96, dyCenter: -50 }, footR: { dx: 131, dyCenter: -48 },
    },
  },
  eraser: {
    anchor: [329, 845],
    parts: {
      body: { dx: 0, dyBottom: -137 }, handL: { dx: -269, dyCenter: -334 }, handR: { dx: 265, dyCenter: -334 },
      footL: { dx: -87, dyCenter: -74 }, footR: { dx: 90, dyCenter: -75 },
    },
  },
});

function titleRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

function animateTitleHero(canvas, state) {
  const appearance = APPEARANCES.includes(state.appearance) ? state.appearance : 'pencil';
  const geo = RIG_GEOMETRY[appearance];
  const imgs = {};
  for (const name of ['body', 'handL', 'handR', 'footL', 'footR']) {
    const img = new Image();
    img.src = `assets/part-${appearance}-${name}.png`;
    imgs[name] = img;
  }
  const pad = new Image(); pad.src = 'assets/art/painted/fx-title-pad.png';
  const g = canvas.getContext('2d');
  const logicalWidth = canvas.width, logicalHeight = canvas.height;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const foot = 64;              // foot line in the 144x72 logical canvas
  const sc = 52 / 850;          // crop units -> preview px (hero ~52px tall)
  let handle, last, target = 72, x = 72, direction = 1, changed = 0, idleUntil = 0, walkDist = 0;

  function drawPart(name, dxPx, dyPx, rot) {
    const img = imgs[name];
    if (!img.complete || !img.naturalWidth) return;
    const p = geo.parts[name];
    const w = img.naturalWidth * sc, h = img.naturalHeight * sc;
    const cx = x + (p.dx + dxPx) * sc * direction;
    const cy = name === 'body'
      ? foot + (p.dyBottom + dyPx) * sc - h
      : foot + (p.dyCenter + dyPx) * sc - h / 2;
    g.save();
    g.translate(Math.round(cx), Math.round(cy + h / 2));
    g.scale(direction, 1);
    g.rotate(rot * direction);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
  }

  function tick(now) {
    if (!last) { last = now; changed = now; idleUntil = now + 1100 + titleRandom() * 1700; }
    const dt = Math.min(40, now - last);
    last = now;
    if (!reduced && x === target && now >= idleUntil) {
      direction = titleRandom() < .5 ? -1 : 1;
      if (x < 48) direction = 1;
      if (x > 96) direction = -1;
      target = Math.max(37, Math.min(107, x + direction * (15 + titleRandom() * 14)));
      changed = now;
      idleUntil = now + 1900 + titleRandom() * 2100;
    }
    const moving = x !== target;
    if (moving) {
      const stepPx = Math.min(dt * .043, Math.abs(target - x));
      x += Math.sign(target - x) * stepPx;
      walkDist += stepPx;
    }
    const t = now / 1000;
    const ph = walkDist / 34 * Math.PI; // reuse the in-game walk phase relation
    g.clearRect(0, 0, logicalWidth, logicalHeight);
    if (pad.complete && pad.naturalWidth) g.drawImage(pad, 13, foot - 4, 118, 14);
    if (moving && !reduced) {
      drawPart('footL', 15 * Math.sin(ph), -10 * Math.max(0, Math.sin(ph)), 0);
      drawPart('footR', 15 * Math.sin(ph + Math.PI), -10 * Math.max(0, Math.sin(ph + Math.PI)), 0);
      drawPart('handL', -11 * Math.sin(ph), 2.5 * Math.sin(2 * ph), .12 * Math.sin(ph));
      drawPart('handR', 11 * Math.sin(ph), 2.5 * Math.sin(2 * ph + Math.PI), -.12 * Math.sin(ph));
      drawPart('body', 0, -4 * Math.abs(Math.sin(ph)), .038 * Math.sin(ph));
    } else {
      const b = reduced ? 0 : Math.sin(t * 1000 / 380);
      drawPart('footL', 0, 0, 0);
      drawPart('footR', 0, 0, 0);
      drawPart('handL', 0, 3 * b, .09 * b);
      drawPart('handR', 0, -3 * b, -.09 * b);
      drawPart('body', 0, 3.5 * b, .01 * b);
    }
    handle = requestAnimationFrame(tick);
  }
  handle = requestAnimationFrame(tick);
  return {
    point() {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      return { x: left + x * width / logicalWidth, y: top + (foot - 26) * height / logicalHeight };
    },
    stop: () => cancelAnimationFrame(handle),
  };
}

// =====================================================================
// panels.js (ported; art paths point at the copied original art tree,
// appearance choices are the two protagonists)
// =====================================================================
const html = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const artRoot = 'assets/art/';
const painted = artRoot + 'painted/';
const uiPicture = (id, className = 'ui-icon') =>
  `<img class="${className}" src="${painted}ui-${id}.png" alt="" draggable="false">`;
const icon = (kind, id, label = '') =>
  `<img class="${kind}-icon" src="${painted}${kind}-${html(id)}-icon.png" alt="${html(label)}">`;
const button = (label, cmd, { arg = '', primary = false, disabled = false } = {}) =>
  `<button type="button" class="action${primary ? ' primary' : ''}" data-cmd="${cmd}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>${html(label)}</button>`;
const heading = (title, meta = '', level = 'h2') =>
  `<div class="panel-head"><${level} class="section-name">${html(title)}</${level}><span class="head-info">${typeof meta === 'string'
    ? html(meta) : icon('element', meta.element) + html(meta.text)}</span></div>`;
const panel = (title, body, footer = '', meta = '', level = 'h2') =>
  `<div class="ui ${footer ? 'has-footer' : ''}">${heading(title, meta, level)}${body}${footer ? `<div class="footer">${footer}</div>` : ''}</div>`;
const advanceControls = (cmd, label, { pending = false, description } = {}) =>
  `<img class="advance-cue" src="${painted}ui-advance.png" alt=""${pending ? ' hidden' : ''}>
   <button type="button" class="advance-hit" data-cmd="${cmd}" aria-label="${html(label)}"${description ? ' aria-description="' + html(description) + '"' : ''}></button>`;

const FIELD_UI_ART = Object.freeze(['idle', 'talk', 'battle', 'door', 'chest', 'fish-feed', 'merchant', 'decorate']);
const actionPicture = id => painted + `ui-${FIELD_UI_ART.includes(id) ? id : 'idle'}.png`;
const dialogueSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const DIALOGUE_STEP_MS = 32;
const dialogueUnits = text => dialogueSegmenter
  ? Array.from(dialogueSegmenter.segment(text), ({ segment }) => segment)
  : Array.from(text);

function appendDialoguePart(container, part) {
  if (typeof part === 'string') {
    const tail = container.lastChild;
    if (tail?.nodeType === Node.TEXT_NODE) tail.appendData(part);
    else container.append(part);
    return;
  }
  const ruby = document.createElement('ruby');
  const reading = document.createElement('rt');
  reading.textContent = part.reading;
  ruby.append(part.base, reading);
  container.append(ruby);
}

function choices(quiz, command) {
  return `<div class="choices">${quiz.options.map((answer, i) =>
    `<button type="button" class="choice" data-cmd="${command}" data-arg="${i}">${html(answer)}</button>`).join('')}</div>`;
}

const guardTitle = (id = '') => `<h2 class="guard-emblem"${id ? ` id="${id}"` : ''}>
  ${uiPicture('shield', 'guard-shield')}<span>ガードチャンス！</span></h2>`;

function skillButton(skill, command, arg, detail, weak = false, disabled = false) {
  if (!skill) return command === 'slot'
    ? `<button type="button" class="skill empty-skill" data-cmd="slot" data-arg="${arg}"><span class="icon" aria-hidden="true">${uiPicture('add')}</span><span class="label">あきわく</span><small>${html(detail)}</small></button>`
    : `<div class="skill empty-skill" aria-hidden="true"><span class="icon">${uiPicture('empty')}</span><span class="label">あきわく</span></div>`;
  const elementId = SUBJECTS[skill.subject].element;
  const element = ELEMENTS[elementId];
  return `<button type="button" class="skill" style="--accent:${element.accent}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${icon('skill', skill.id)}</span><span class="label">${html(skill.name)}</span>
    <small>${icon('element', elementId, element.label)}${html(detail)}${weak ? ' <em>よわて ×1.5</em>' : ''}</small>
  </button>`;
}

const skillValue = skill => `${skill.kind === 'heal' ? 'かいふく' : 'いりょく'} ${skill.value}`;

function gearButton(item, command, arg, title, detail, disabled = false) {
  const color = item?.color.toString(16).padStart(6, '0') ?? '76978e';
  return `<button type="button" class="skill gear-card" style="--accent:#${color}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${item ? icon('gear', item.family) : uiPicture('add')}</span><span class="label">${html(title)}</span>
    <small>${html(detail)}</small>
  </button>`;
}

const decorPicture = item => `<img class="decor-icon" src="${item.cosmetic ? painted : artRoot + 'world/'}decor-${item.id}.png" alt="">`;
const decorLabel = item => `<span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span> ${html(item.name)}`;
function noteBox(note) {
  if (!note) return '<div class="panel-body textbox">まだまちがいノートは空だよ。</div>';
  return `<div class="panel-body note-box">
    <p class="prompt">${html(note.question)}</p>
    <div class="answer-line"><span class="incorrect">自分の答え：${html(note.selected ?? '未回答')}</span><span class="correct">正解：${html(note.answer)}</span></div>
    <p class="explain">${html(note.explanation)}</p>
  </div>`;
}

function makePanels() {
  const game = document.querySelector('#game');
  const content = document.querySelector('#panel-content');
  const titleLayer = document.querySelector('#title-layer');
  const titleContent = document.querySelector('#title-content');
  let preview;
  const titleArt = appearance => `<img class="creation-portrait" src="assets/part-${appearance}-body.png" alt="">`;
  function purchaseList(role, items, gold, note) {
    const previous = content.querySelector('.merchant-list');
    const y = previous?.dataset.merchant === role ? previous.scrollTop : 0;
    content.innerHTML = `<section class="merchant-panel" aria-label="${html(SHOP_ROLES[role].label)}">
      <div class="skills shop-list merchant-list" data-merchant="${role}">${items}</div>
      <div class="footer merchant-footer"><span class="caption shop-note" role="status">${html(note)}</span>
        <span class="merchant-gold" aria-label="所持金">${gold}G</span>
        ${button('もどる', 'close-shop', { primary: true })}</div>
    </section>`;
    content.querySelector('.merchant-list').scrollTop = y;
  }
  const defense = document.querySelector('#defense-layer');
  const area = document.querySelector('.area-tag');
  const areaName = document.querySelector('#area-name');
  const hpValue = document.querySelector('#hp-now');
  const expMeter = document.querySelector('#exp-meter');
  const expFill = document.querySelector('#exp-fill');
  const expValue = document.querySelector('#exp-now');
  const goldValue = document.querySelector('#gold-now');
  const curtain = document.querySelector('#curtain');
  let areaTimer, revealTimer, revealAll;
  const cancelTalkReveal = () => {
    clearTimeout(revealTimer);
    revealAll = null;
  };
  function showAdvancePane(title, body, command, label) {
    content.innerHTML = `<div class="ui advance-pane">${heading(title)}${body}${advanceControls(command, label)}</div>`;
    content.querySelector('.advance-hit').focus({ preventScroll: true });
  }

  return {
    game, defense, curtain,
    title(state) {
      preview?.stop();
      titleLayer.hidden = false;
      titleLayer.classList.remove('title-opening');
      const started = !!state.starterSubject;
      titleContent.innerHTML = `<div class="title-screen">
        <div class="title-heading"><span class="title-town">豊洲一丁目</span><h1>豊洲クイズ探検</h1></div>
        <canvas class="title-avatar" aria-label="キャラクター" width="144" height="72"></canvas>
        <div class="title-actions">
          ${button(started ? `${state.name}の ぼうけんを はじめる` : 'キャラクターを つくる',
            started ? 'start-adventure' : 'new-character', { primary: true })}
          <p class="title-status" role="status"></p>
        </div></div>`;
      preview = animateTitleHero(titleContent.querySelector('canvas'), state);
    },
    characterCreate(appearance) {
      preview?.stop();
      preview = null;
      const starters = Object.entries(SUBJECTS).map(([id, subject]) => {
        const skill = SKILL_BY_ID[subject.starter];
        return `<label class="creation-option">
          <input type="radio" name="subject" value="${id}" required>
          <span>${icon('skill', skill.id)}<ruby>${subject.label}<rt>${subject.reading}</rt></ruby></span>
        </label>`;
      }).join('');
      titleContent.innerHTML = `<form class="creation-form" id="character-form">
        <h1>キャラクターを つくる</h1>
        <fieldset><legend>みため</legend><div class="creation-options">
          ${APPEARANCES.map(id => `<label class="creation-option">
            <input type="radio" name="appearance" value="${id}"${appearance === id ? ' checked' : ''}>
            <span>${titleArt(id)}${APPEARANCE_LABELS[id]}</span></label>`).join('')}
        </div></fieldset>
        <label class="creation-name">なまえ<input type="text" name="name" maxlength="12" autocomplete="off" required></label>
        <fieldset><legend>すきな かもく</legend><div class="creation-options subjects">${starters}</div></fieldset>
        <p class="title-status" role="status"></p>
        <div class="footer">${button('もどる', 'title-back')}<button type="submit" class="action primary">ぼうけんを はじめる</button></div>
      </form>`;
    },
    titleStatus(text) {
      const status = titleContent.querySelector('.title-status');
      if (status) status.textContent = text;
    },
    async revealAdventure(point) {
      const box = titleLayer.getBoundingClientRect();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        const avatar = titleContent.querySelector('.title-avatar');
        if (avatar && preview) {
          const from = preview.point();
          avatar.style.transform = `translate(${point.x - from.x}px, ${point.y - from.y}px) scale(.54)`;
        }
        const x = point.x - box.left, y = point.y - box.top;
        titleLayer.style.setProperty('--iris-x', `${x}px`);
        titleLayer.style.setProperty('--iris-y', `${y}px`);
        titleLayer.style.setProperty('--iris-r', '0px');
        titleLayer.classList.add('title-opening');
        await new Promise(resolve => setTimeout(resolve, 145));
        const radius = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y)) + 12;
        await new Promise(resolve => {
          let start;
          function grow(now) {
            start ??= now;
            const t = Math.min(1, (now - start) / 570);
            const progress = 1 - (1 - t) ** 2;
            titleLayer.style.setProperty('--iris-r', `${Math.round(radius * progress)}px`);
            if (t < 1) requestAnimationFrame(grow);
            else resolve();
          }
          requestAnimationFrame(grow);
        });
      }
      preview?.stop();
      preview = null;
      titleLayer.hidden = true;
      titleLayer.classList.remove('title-opening');
      titleContent.replaceChildren();
    },
    enterArea(name) {
      areaName.textContent = name;
      area.classList.remove('quiet');
      clearTimeout(areaTimer);
      areaTimer = setTimeout(() => area.classList.add('quiet'), 3200);
    },
    status(state) {
      const hp = `${state.hp}/${playerMaxHp(state)}`;
      const target = expForNext(state.level);
      const exp = `EXP ${state.exp}/${target}`;
      const gold = `${state.gold}G`;
      if (hpValue.textContent !== hp) hpValue.textContent = hp;
      if (expValue.textContent !== exp) {
        expValue.textContent = exp;
        expMeter.setAttribute('aria-valuemax', target);
        expMeter.setAttribute('aria-valuenow', state.exp);
        expFill.style.width = `${Math.max(0, Math.min(100, 100 * state.exp / target))}%`;
      }
      if (goldValue.textContent !== gold) goldValue.textContent = gold;
    },
    updateWorld(target) {
      const center = content.querySelector('.interact');
      if (!center) return;
      center.classList.toggle('ready', !!target);
      center.setAttribute('aria-disabled', String(!target));
      const { label, icon } = fieldPresentation(target);
      center.setAttribute('aria-label', label);
      if (center.dataset.icon !== icon) {
        center.dataset.icon = icon;
        center.querySelector('.interact-icon').src = actionPicture(icon);
      }
    },
    world(mapName, target) {
      const arrows = [['up', '上'], ['left', '左'], ['right', '右'], ['down', '下']];
      content.innerHTML = panel('豊洲クイズ探検', `<div class="panel-body walk-ui">
        <div class="dpad" aria-label="十字キー">${arrows.map(([dir, label]) =>
          `<button type="button" class="direction" data-dir="${dir}" data-cmd="move" data-arg="${dir}" aria-label="${label}">${uiPicture('advance', 'direction-icon')}</button>`).join('')}
          <button type="button" class="direction interact" data-cmd="interact" data-icon="idle" aria-label="アクション">${uiPicture('idle', 'interact-icon')}</button>
        </div>
      </div>`, '', mapName, 'h1');
      this.updateWorld(target);
    },
    talk(name, text, more) {
      cancelTalkReveal();
      const titleParts = parseDialogue(name), parts = parseDialogue(text);
      const label = more ? 'つぎへ' : 'とじる';
      content.innerHTML = `<div class="ui dialogue advance-pane">
        <div class="panel-head"><h2 class="section-name" aria-label="${html(dialogueLabel(titleParts))}"><span></span></h2></div>
        <p class="panel-body textbox dialogue-text"></p>
        ${advanceControls('talk-next', 'すべて表示', { pending: true, description: dialogueLabel(parts, true) })}
      </div>`;
      const title = content.querySelector('.dialogue h2 span');
      titleParts.forEach(part => appendDialoguePart(title, part));
      const advance = content.querySelector('.advance-hit');
      const cue = content.querySelector('.advance-cue');
      const visible = content.querySelector('.dialogue-text');
      revealAll = () => {
        cancelTalkReveal();
        visible.replaceChildren();
        parts.forEach(part => appendDialoguePart(visible, part));
        cue.hidden = false;
        advance.setAttribute('aria-label', label);
      };
      const units = parts.flatMap(part => typeof part === 'string' ? dialogueUnits(part) : [part]);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || units.length < 2) {
        revealAll();
      } else {
        let cursor = 0;
        const tick = () => {
          appendDialoguePart(visible, units[cursor++]);
          if (cursor === units.length) revealAll();
          else revealTimer = setTimeout(tick, DIALOGUE_STEP_MS);
        };
        tick();
      }
      advance.focus({ preventScroll: true });
    },
    finishTalkReveal() {
      if (!revealAll) return false;
      revealAll();
      return true;
    },
    cancelTalkReveal,
    menu(state, saved) {
      content.innerHTML = `<div class="ui town-menu" data-menu-view="actions">
        <div class="panel-head"><h2 class="section-name">探検メニュー</h2><div class="menu-top-actions">
          ${state.housing.items['magic-circle'] ? `<button type="button" class="action cosmetic-menu" data-cmd="cosmetics" aria-label="みため">${decorPicture(DECOR_BY_ID['magic-circle'])}</button>` : ''}
          ${button('ステータス', 'menu-summary')}</div></div>
        <div class="menu-values"><span>レベル ${state.level}</span><span>経験値 ${state.exp}/${expForNext(state.level)}</span><span>ゴールド ${state.gold}G</span></div>
        <p class="caption menu-save">保存：${saved ? 'このブラウザーに自動保存' : '利用できません'}</p>
        <div class="menu-actions">
          ${button('わざの入れかえ', 'loadout')}${button('そうび', 'equipment')}${button('まちがいノート', 'review')}
          ${button(state.muted ? '音：切' : '音：入', 'sound')}${button('もどる', 'world', { primary: true })}
        </div>
      </div>`;
    },
    toggleMenuSummary() {
      const menu = content.querySelector('.town-menu');
      const showStats = menu.dataset.menuView !== 'stats';
      menu.dataset.menuView = showStats ? 'stats' : 'actions';
      menu.querySelector('[data-cmd="menu-summary"]').textContent = showStats ? '操作へ' : 'ステータス';
    },
    loadout(state) {
      content.innerHTML = panel('わざの入れかえ', `<div class="panel-body skills">${state.loadout.map((id, i) =>
        skillButton(SKILL_BY_ID[id], 'slot', i, `${i + 1}番　${SUBJECTS[SKILL_BY_ID[id]?.subject]?.label ?? ''}`)).join('')}</div>`,
      `<span class="caption">入れかえる場所をえらぼう</span>${button('もどる', 'menu', { primary: true })}`);
    },
    pickSkill(state, slot, page) {
      const owned = SKILLS.filter(skill => hasSkill(state, skill.id));
      const list = owned.slice(page * 4, page * 4 + 4);
      const last = Math.ceil(owned.length / 4) - 1;
      content.innerHTML = panel(`${slot + 1}番のわざ`, `<div class="panel-body skills skill-library">${list.map(skill => {
        const canEquip = canEquipSkill(state, slot, skill.id);
        const detail = !canEquip ? 'こうげきわざを のこそう' : state.loadout.includes(skill.id) ? 'セットずみ' : skillValue(skill);
        return skillButton(skill, 'equip', skill.id, detail, false, !canEquip);
      }).join('')}</div>`, `${button('前', 'skill-page', { arg: page - 1, disabled: page === 0 })}
      <span class="caption">${page + 1}/${last + 1}</span>${button('次', 'skill-page', { arg: page + 1, disabled: page === last })}
      ${button('もどる', 'loadout')}`);
    },
    skillShop(state, subject, bought) {
      const items = SKILLS.filter(skill => skill.subject === subject).map(skill => {
        const owned = hasSkill(state, skill.id);
        const detail = `${skillValue(skill)} ・ ${owned ? 'もっている' : `${skill.price}G`}`;
        return skillButton(skill, 'buy-skill', skill.id, detail, false, owned || state.gold < skill.price);
      }).join('');
      purchaseList(subject, items, state.gold, bought ? `${SKILL_BY_ID[bought].name}を かったよ！` : '');
    },
    gearShop(state, slot, bought) {
      const items = GEAR.filter(item => item.slot === slot).map(item => {
        const owned = hasGear(state, item.id);
        return gearButton(item, 'buy-gear', item.id, `${item.name} ・ ${owned ? 'もっている' : `${item.price}G`}`,
          gearDescription(item), owned || state.gold < item.price);
      }).join('');
      purchaseList(slot, items, state.gold, bought ? `${GEAR_BY_ID[bought].name}を かったよ！` : '');
    },
    equipment(state) {
      const slots = Object.entries(GEAR_SLOTS).map(([slot, label]) => {
        const item = GEAR_BY_ID[state.equipped[slot]];
        return gearButton(item, 'pick-equipment', slot, `${label} ・ ${item?.name ?? 'なし'}`,
          item ? gearDescription(item) : 'えらんで そうびする');
      }).join('');
      content.innerHTML = panel('そうび', `<div class="panel-body skills skill-library">${slots}</div>`,
        button('もどる', 'menu', { primary: true }));
    },
    pickEquipment(state, slot) {
      const items = GEAR.filter(item => item.slot === slot && hasGear(state, item.id)).map(item =>
        gearButton(item, 'equip-gear', item.id, item.name, gearDescription(item), state.equipped[slot] === item.id)).join('');
      const remove = gearButton(null, 'equip-gear', '', 'はずす', 'なにも つけない', !state.equipped[slot]);
      content.innerHTML = panel(`${GEAR_SLOTS[slot]}の そうび`,
        `<div class="panel-body skills shop-list">${remove}${items || '<p class="caption">つけられる そうびを もっていないよ。</p>'}</div>`,
        button('もどる', 'equipment', { primary: true }));
    },
    decoration(housing, selected, message = '') {
      const items = DECOR.filter(item => !item.cosmetic && housing.items[item.id]).map(item =>
        `<button type="button" class="skill decor-entry" data-cmd="select-decor" data-arg="${item.id}" aria-pressed="${selected === item.id}">
          ${decorPicture(item)}<span class="label">${decorLabel(item)}</span><small>${item.width}×${item.height} ・ ${housing.items[item.id]}こ</small></button>`).join('');
      content.innerHTML = panel('かぐを かざる',
        `<div class="panel-body skills shop-list decor-list">${items || '<p class="caption">しまってある かぐは ないよ。</p>'}</div>`,
        `<span class="caption" role="status">${html(message || (selected === 'store' ? 'しまう かぐを タッチ' : 'かぐを えらんで、マスを タッチ'))}</span>
          <button type="button" class="action" data-cmd="select-decor" data-arg="store" aria-pressed="${selected === 'store'}">しまう</button>
          ${button('おわる', 'close-decoration', { primary: true })}`);
    },
    cosmetics(housing) {
      const choices = DECOR.filter(item => item.cosmetic && housing.items[item.id]).map(item =>
        `<button type="button" class="skill decor-entry" data-cmd="wear-cosmetic" data-arg="${item.id}" aria-pressed="${housing.cosmetic === item.id}">
          ${decorPicture(item)}<span class="label">${decorLabel(item)}</span><small>${housing.cosmetic === item.id ? 'つけている' : 'あしもとの えんしゅつ'}</small></button>`).join('');
      content.innerHTML = panel('みため', `<div class="panel-body skills skill-library">${choices}
        ${button('はずす', 'wear-cosmetic', { disabled: !housing.cosmetic })}</div>`, button('もどる', 'menu', { primary: true }));
    },
    review(notes, page) {
      content.innerHTML = panel('まちがいノート', noteBox(notes[page]), `${button('前', 'note-page', { arg: page - 1, disabled: page === 0 })}
        <span class="caption">${notes.length ? page + 1 : 0}/${notes.length}</span>
        ${button('次', 'note-page', { arg: page + 1, disabled: page + 1 >= notes.length })}
        ${button('もどる', 'menu', { primary: true })}`);
    },
    battle(state, foe, hint = '') {
      const element = ELEMENTS[foe.element];
      content.innerHTML = panel(foe.name + (foe.duel ? 'との対戦' : 'とのバトル'), `<div class="panel-body skills">${state.loadout.map(id => {
        const skill = SKILL_BY_ID[id];
        return skillButton(skill, 'skill', id, skill && skillValue(skill), skill && isWeakHit(skill, foe));
      }).join('')}</div>`, '', element ? { element: foe.element, text: hint || `あいて：${element.label}` } : hint);
    },
    attackQuiz(skill, quiz) {
      content.innerHTML = panel(skill.name, `<div class="panel-body quiz-body"><p class="question">${html(quiz.question)}</p>${choices(quiz, 'answer')}</div>`,
        `<span class="caption">${html(quiz.prompt)}</span>${button('やめる', 'cancel-quiz')}`, SUBJECTS[skill.subject].label);
    },
    defenseIntro() {
      defense.dataset.view = 'intro';
      defense.innerHTML = `<div role="status">${guardTitle()}</div>`;
      defense.hidden = false;
    },
    showDefense(quiz) {
      defense.dataset.view = 'quiz';
      const question = quiz.subject === 'math' ? `${quiz.question} = ?` : quiz.question;
      const answers = quiz.options.map((value, index) => `<button type="button" class="choice guard-choice"
        data-cmd="guard-answer" data-arg="${index}" aria-keyshortcuts="${index + 1}">
        <span class="guard-number" aria-hidden="true">${index + 1}.</span><span class="guard-option">${html(value)}</span>
      </button>`).join('');
      defense.innerHTML = `<section class="defense-quiz" aria-labelledby="defense-title">
        ${guardTitle('defense-title')}
        <p class="guard-instruction">こたえて ふせごう！</p>
        <div class="guard-time">
          <div class="timer" role="progressbar" aria-label="残り時間" aria-valuemin="0" aria-valuemax="100"><i></i></div>
          <span id="defense-seconds"></span>
        </div>
        <p class="guard-prompt">${html(quiz.prompt)}</p>
        <p class="question">${html(question)}</p>
        <div class="guard-answers">${answers}</div>
      </section>`;
      defense.hidden = false;
      return { bar: defense.querySelector('i'), clock: defense.querySelector('#defense-seconds'), quizView: defense.firstElementChild };
    },
    hideDefense() {
      defense.hidden = true;
      delete defense.dataset.view;
      defense.replaceChildren();
    },
    battleNote(note) {
      showAdvancePane('まちがいノート', noteBox(note), 'after-note', 'つぎへ');
    },
    message(title, text) {
      content.innerHTML = panel(title, `<p class="panel-body plain-message" role="status">${html(text)}</p>`);
    },
    result(name, rewards, state) {
      const title = rewards ? '勝利！' : '力つきた…';
      const text = rewards ? `＋${rewards.gold}G　＋${rewards.exp} EXP` : 'ちかくの じぶんの いえに もどるよ。';
      const loot = (rewards?.decor ?? []).map(id => {
        const item = DECOR_BY_ID[id];
        return `<div class="decor-prize" data-decor="${id}">${decorPicture(item)}<span>${decorLabel(item)}</span></div>`;
      }).join('');
      showAdvancePane(title, `<div class="panel-body result-box"><p class="headline">${html(text)}</p>
        ${rewards?.levelUp ? `<p>レベル ${state.level} に アップ！</p><p class="caption">さいだいHP：${playerMaxHp(state)}</p>` : `<p class="caption">${html(name)}</p>`}
        ${loot ? `<div class="decor-prizes">${loot}</div>` : ''}</div>`,
      'finish', '探検にもどる');
    },
  };
}

// =====================================================================
// field/fish-feed.js — adapted to the planet view: the same sequence
// (toss -> ripple -> droplets -> fish jump -> ripple) at the splash tile.
// =====================================================================
function playFishFeed(scene, target) {
  const shore = scene.tileSurfacePoint(target.x, target.y);
  const water = scene.tileSurfacePoint(target.splash.x, target.splash.y);
  const startX = shore.x + 5, startY = shore.y - 30, surface = water.y - 6;
  const epoch = scene.effectEpoch;
  const alive = () => epoch === scene.effectEpoch;
  const lerp = (a, b, t) => a + (b - a) * t;
  return new Promise(resolve => {
    const done = () => resolve();
    const mk = (key, x, y, w, h, depth) => {
      const img = scene.add.image(x, y, key).setDepth(depth);
      if (w) img.setDisplaySize(w, h);
      return img;
    };
    const ripple = (x, y, wide) => {
      if (!alive()) return;
      const ring = mk('fx-ripple', x, y, 22, 10, 60);
      scene.tweens.add({ targets: ring, scaleX: ring.scaleX * (wide ? 3.25 : 2.3), scaleY: ring.scaleY * 2.1,
        alpha: 0, duration: 370, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    };
    const droplets = (x, y) => {
      if (!alive()) return;
      for (const [dx, height] of [[-9, 9], [-4, 13], [3, 11], [8, 7]]) {
        const drop = mk('fx-droplet', x, y, 4, 6, 61);
        const progress = { value: 0 };
        scene.tweens.add({ targets: progress, value: 1, duration: 360, onUpdate: () => {
          const t = progress.value;
          drop.setPosition(x + dx * t, y - Math.sin(Math.PI * t) * height).setAlpha(1 - t);
        }, onComplete: () => drop.destroy() });
      }
    };
    const feed = mk('fx-feed', startX, startY, 8, 6, 61);
    const toss = { value: 0 };
    scene.tweens.add({ targets: toss, value: 1, duration: 285, onUpdate: () => {
      const t = toss.value;
      feed.setPosition(lerp(startX, water.x, t), lerp(startY, surface, t) - Math.sin(Math.PI * t) * 14);
    }, onComplete: () => {
      feed.setVisible(false); feed.destroy();
      if (!alive()) return done();
      ripple(water.x, surface, false);
      scene.time.delayedCall(90, () => {
        if (!alive()) return done();
        droplets(water.x, surface);
        const fish = mk('river-fish', water.x, surface, 0, 0, 62);
        fish.setScale(scene.Z * 1.4);
        const jump = { value: 0 };
        scene.tweens.add({ targets: jump, value: 1, duration: 570, onUpdate: () => {
          const t = jump.value;
          fish.setPosition(water.x + t * 12, surface - Math.sin(Math.PI * t) * 29)
            .setRotation(lerp(-.72, .56, t));
        }, onComplete: () => {
          fish.setVisible(false); fish.destroy();
          if (!alive()) return done();
          ripple(water.x + 12, surface, true);
          droplets(water.x + 12, surface);
          scene.time.delayedCall(380, done);
        } });
      });
    } });
  });
}

// =====================================================================
// main.js — game flow controller (ported; bridge.world/arena/sound are
// implemented by the single Phaser scene below)
// =====================================================================
const ui = makePanels();
const state = readSave(window.localStorage);
const initialRoom = roomFor(state.map);
const residents = bootResidents(state);
if (state.hp <= 0) {
  Object.assign(state, homeRespawn(state) ?? spawn, { hp: playerMaxHp(state) });
} else if (!initialRoom && state.map !== 'street') {
  Object.assign(state, spawn, { hp: playerMaxHp(state) });
} else if (initialRoom?.theme === 'shop' && isBlocked(state.map, state.x, state.y, state)) {
  Object.assign(state, initialRoom.entry, { facing: 'up' });
}
const bridge = { state, residents, target: () => currentTarget(), muted: !!state.muted, onReady };
let SCENE = null; // set by the Phaser scene on create
const scenes = {
  open: foe => SCENE ? SCENE.enterBattle(foe) : Promise.resolve(),
  close: () => { if (SCENE) SCENE.exitBattle(); },
};
bridge.sound = name => { if (SCENE) SCENE.playSound(name, bridge.muted); };
bridge.arena = new Proxy({}, { get: (_, prop) => (...args) => SCENE ? SCENE.arenaCall(prop, ...args) : Promise.resolve() });
bridge.world = new Proxy({}, { get: (_, prop) => (...args) => SCENE ? SCENE.worldCall(prop, ...args) : undefined });

let phase = 'loading', battle, quiz, chosenSkill, guardDeadline = 0, guardFrame = 0;
let page = 0, slot = 0, dialogue, saved = true;
let gearSlot = 'weapon';
let shopRole;
let selectedDecor = null;
let worldReady = false, waitingToOpen = false;
const randomTitleSkin = titleRandom() < .5 ? 'pencil' : 'eraser';
let moveAfter = 0, fieldTimer, residentTimer, heldMove;
const MOVE_SPACING_MS = 138;
const HOLD_DELAY_MS = 225;
const HOLD_REPEAT_MS = 150;

const wait = delay => new Promise(resolve => setTimeout(resolve, delay));
const setPhase = next => {
  if (phase === 'talk' && next !== 'talk') {
    ui.cancelTalkReveal();
    dialogue = null;
  }
  if (phase === 'world' && next !== 'world') {
    stopHold();
    clearTimeout(residentTimer);
    bridge.world.stopResidentWalks();
  }
  phase = next;
  ui.game.dataset.phase = next;
};
const persist = () => {
  saved = writeSave(window.localStorage, state);
  ui.status(state);
};
const mapName = () => roomFor(state.map)?.house.title ?? '豊洲一丁目';
const runFieldAction = makeFieldRunner();
function currentTarget() {
  return targetAt(state, residents) ?? tapeTargetAt(state);
}
const fieldContext = {
  state, now: Date.now,
  enterHouse, exitHouse, startBattle, openShop, openDecoration,
  travelTape(target) {
    Object.assign(state, { x: target.to.x, y: target.to.y, facing: 'up' });
    if (SCENE) SCENE.playTravelIn();
    refreshWorld();
    persist();
    enterWorld(true);
  },
  showDialogue(value) { dialogue = value; showTalk(); },
  playSound: name => bridge.sound(name),
  floatAt: (x, y, text) => bridge.world.float(x, y, text),
  worldEffect: (effect, target) => effect(SCENE, target),
  fieldChanged() {
    refreshWorld();
    persist();
    scheduleFieldRefresh();
  },
};

function onReady() {
  worldReady = true;
  const label = document.getElementById('loading-label');
  if (label) label.remove();
  if (waitingToOpen) void revealAdventure();
}

function showTitle() {
  setPhase('title');
  ui.title(state.starterSubject ? state : { appearance: randomTitleSkin });
}

function openCharacterCreator() {
  setPhase('character-create');
  ui.characterCreate(randomTitleSkin);
}

function createCharacter(form) {
  const data = new FormData(form);
  const name = cleanHeroName(data.get('name')), appearance = data.get('appearance');
  if (!name || !APPEARANCES.includes(appearance)) {
    ui.titleStatus('なまえと みためを えらんでね。');
    return;
  }
  const initial = freshSave(data.get('subject'), { name, appearance });
  if (!initial.starterSubject) return;
  Object.assign(state, initial);
  if (SCENE) SCENE.rebuildChar();
  ui.title(state);
  startAdventure();
}

function startAdventure() {
  if (!state.starterSubject || phase === 'adventure-opening') return;
  setPhase('adventure-opening');
  ui.game.querySelector('[data-cmd="start-adventure"]')?.setAttribute('disabled', '');
  if (!worldReady) {
    waitingToOpen = true;
    ui.titleStatus('まちを よみこみ中…');
  } else void revealAdventure();
}

async function revealAdventure() {
  waitingToOpen = false;
  ui.titleStatus('');
  refreshWorld();
  persist();
  ui.world(mapName(), bridge.target());
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await ui.revealAdventure(bridge.world.heroClientPoint());
  enterWorld(true);
}

function enterWorld(area = false) {
  stopHold();
  setPhase('world');
  restartResidentClock();
  ui.world(mapName(), bridge.target());
  if (area) ui.enterArea(mapName());
  scheduleFieldRefresh();
}

function refreshWorld(animate = false) {
  bridge.world.refresh(animate);
  if (phase === 'world') ui.updateWorld(bridge.target());
}

const isOutside = () => phase === 'world' && state.map === 'street' && !document.hidden;

function restartResidentClock() {
  clearTimeout(residentTimer);
  if (!isOutside()) return;
  armResidents(state, residents, performance.now());
  bridge.world.refreshResidents(residents, false);
  scheduleResidentTick();
}

function scheduleResidentTick() {
  if (!isOutside()) return;
  const next = Math.min(...residents.map(npc => npc.nextStepAt));
  if (!Number.isFinite(next)) return;
  residentTimer = setTimeout(() => {
    if (!isOutside()) return;
    const { changed, contact } = advanceResidents(state, residents, performance.now());
    if (changed.length) {
      bridge.world.refreshResidents(changed);
      ui.updateWorld(bridge.target());
    }
    if (contact) {
      startBattle(contact);
      return;
    }
    scheduleResidentTick();
  }, Math.max(1, next - performance.now()));
}

function stopHold(source) {
  if (!heldMove || (source !== undefined && source !== heldMove.source)) return;
  clearTimeout(heldMove.timer);
  heldMove = null;
}

function startHold(dir, source) {
  if (phase !== 'world' || heldMove?.source === source) return;
  stopHold();
  const hold = { source };
  heldMove = hold;
  step(dir);
  const repeat = () => {
    if (heldMove !== hold || phase !== 'world') return;
    step(dir);
    if (heldMove === hold) hold.timer = setTimeout(repeat, HOLD_REPEAT_MS);
  };
  if (heldMove === hold) hold.timer = setTimeout(repeat, HOLD_DELAY_MS);
}

function scheduleFieldRefresh() {
  clearTimeout(fieldTimer);
  const now = Date.now();
  const next = nextFieldRefresh(fieldObjectsFor(state.map), state, now);
  if (!Number.isFinite(next)) return;
  fieldTimer = setTimeout(() => {
    if (phase !== 'world') return;
    refreshWorld();
    scheduleFieldRefresh();
  }, next - now + 40);
}

function step(dir) {
  if (phase !== 'world' || !DIRECTIONS[dir] || performance.now() < moveAfter) return;
  const { dx, dy } = DIRECTIONS[dir];
  const turned = state.facing !== dir;
  state.facing = dir;
  const nextX = state.x + dx, nextY = state.y + dy;
  const contact = chaseContactAt(state, residents, nextX, nextY);
  if (contact) {
    contact.alerted = true;
    refreshWorld();
    startBattle(contact);
    return;
  }
  const moved = canStep(state, residents, nextX, nextY);
  if (moved) {
    state.x = nextX;
    state.y = nextY;
    if (state.map === 'street') state.steps++;
    moveAfter = performance.now() + MOVE_SPACING_MS;
    persist();
  }
  if (moved || turned) refreshWorld(moved);
}

function useAction() {
  if (phase !== 'world') return;
  runFieldAction(bridge.target(), fieldContext);
}

function enterHouse(house) {
  const room = roomFor(house.id);
  Object.assign(state, { map: room.house.id, ...room.entry, facing: 'up' });
  refreshWorld();
  persist();
  enterWorld(true);
}

function exitHouse(house) {
  Object.assign(state, { map: 'street', x: house.x + 2, y: house.y + 4, facing: 'up' });
  refreshWorld();
  persist();
  enterWorld(true);
}

function showTalk() {
  setPhase('talk');
  ui.talk(dialogue.name, dialogue.lines[dialogue.cursor], dialogue.cursor + 1 < dialogue.lines.length);
}

function nextTalk() {
  if (ui.finishTalkReveal()) return;
  if (++dialogue.cursor < dialogue.lines.length) showTalk();
  else enterWorld();
}

function transition() {
  ui.curtain.classList.remove('transition');
  void ui.curtain.offsetWidth;
  ui.curtain.classList.add('transition');
  return wait(285);
}

async function startBattle(foe) {
  if (phase !== 'world' || foe.hidden) return;
  battle = { foe, hp: foe.hp, won: false, enemyTurns: 0, memory: {}, pendingEnemyTurn: null };
  setPhase('transition');
  ui.message(foe.name, foe.duel ? '対戦スタート！' : 'バトルスタート！');
  await transition();
  await scenes.open(foe);
  ui.enterArea(foe.duel ? '対戦' : 'バトル');
  showBattle();
}

function showBattle() {
  setPhase('battle');
  ui.battle(state, battle.foe, enemyHint(battle));
}

function chooseSkill(id) {
  if (!state.loadout.includes(id) || !SKILL_BY_ID[id]) return;
  chosenSkill = SKILL_BY_ID[id];
  quiz = makeQuiz(chosenSkill.subject, chosenSkill.tier);
  setPhase('attack-quiz');
  ui.attackQuiz(chosenSkill, quiz);
}

function lockedBattle(label, message) {
  setPhase('resolving');
  ui.message(label, message);
}

async function submitAttack(index) {
  const selected = quiz.options[index];
  if (selected === undefined) return;
  const activeQuiz = quiz, skill = chosenSkill;
  quiz = chosenSkill = null;
  if (selected !== activeQuiz.answer) {
    lockedBattle('自分のターン', 'まちがい！ 相手の攻撃がくる！');
    await takeHit(battle.foe.power, battle.foe.element);
    showBattleNote(activeQuiz, selected);
    return;
  }

  bridge.arena.showSkillIcon(skill.id);
  if (skill.kind === 'heal') {
    const { amount, critical, gearBonus } = healingFor(skill, state);
    lockedBattle('自分のターン', `正解！ ${skill.name}！${critical ? ' クリティカル ×1.5！' : ''}${gearBonus ? ' そうびで かいふくアップ！' : ''}`);
    await bridge.arena.heal(amount, critical, gearBonus);
    state.hp += amount;
  } else {
    const { weak, critical, multiplier, damage, instant, gearBonus, braced } = playerHitFor(skill, battle, state);
    const bonus = [weak ? 'よわて' : '', critical ? 'クリティカル' : ''].filter(Boolean).join(' ＋ ');
    lockedBattle('自分のターン', instant ? 'そうびの わざで いちげき！' :
      `正解！ ${skill.name}！${bonus ? ` ${bonus} ×${multiplier}！` : ''}${gearBonus ? ' そうびで ダメージアップ！' : ''}${braced ? ' あいてが もちこたえた！' : ''}`);
    await bridge.arena.strike({ subject: skill.subject, amount: instant ? battle.hp : damage, weak, critical, gearBonus, instant });
    battle.hp = instant ? 0 : Math.max(0, battle.hp - damage);
    bridge.arena.showEnemyHp(battle.hp);
    if (battle.hp === 0) {
      await winBattle();
      return;
    }
  }
  persist();

  const incoming = prepareEnemyTurn(battle);
  lockedBattle('相手のターン', incoming.message);
  await wait(215);
  if (incoming.defenseSubject && rollDefense(state)) {
    persist();
    await showDefense(incoming);
  } else {
    persist();
    await runEnemyTurn(incoming);
    continueBattle();
  }
}

async function takeHit(amount, element, move) {
  const damage = incomingDamageFor(state, amount, element);
  if (damage < amount) lockedBattle('相手のターン', 'そうびで ダメージを へらした！');
  await bridge.arena.strike({ fromEnemy: true, amount: damage, gearBonus: amount - damage,
    enemyStyle: move?.style, projectile: move?.projectile, charged: move?.charged, quake: move?.shake });
  state.hp = Math.max(0, state.hp - damage);
  persist();
}

function runEnemyTurn(turn) {
  return turn.run({
    battle, state, hitPlayer: takeHit, arena: bridge.arena,
    restoreEnemy(amount) {
      battle.hp = Math.min(battle.foe.hp, battle.hp + amount);
      bridge.arena.showEnemyHp(battle.hp);
    },
  });
}

async function showDefense(turn) {
  battle.pendingEnemyTurn = turn;
  setPhase('defense-intro');
  ui.message('あいての ターン', 'ゲーム画面で ガード！');
  ui.defenseIntro();
  bridge.arena.cueGuard();
  await wait(TUNING.defenseIntroMs);

  quiz = makeQuiz(turn.defenseSubject);
  setPhase('defense');
  const { bar, clock, quizView } = ui.showDefense(quiz);
  guardDeadline = performance.now() + TUNING.defenseTimeMs;
  let lastSeconds;
  const tick = now => {
    if (phase !== 'defense') return;
    const remaining = Math.max(0, guardDeadline - now);
    const fraction = remaining / TUNING.defenseTimeMs;
    bar.style.transform = `scaleX(${fraction})`;
    const seconds = Math.ceil(remaining / 1000);
    if (seconds !== lastSeconds) {
      clock.textContent = `あと ${seconds} 秒`;
      bar.parentElement.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
      const urgent = seconds > 0 && seconds <= 3;
      quizView.classList.toggle('guard-urgent', urgent);
      if (urgent) bridge.sound('guard-tick');
      lastSeconds = seconds;
    }
    if (remaining === 0) submitGuard(null);
    else guardFrame = requestAnimationFrame(tick);
  };
  tick(performance.now());
}

async function submitGuard(index) {
  if (phase !== 'defense') return;
  const activeQuiz = quiz;
  const expired = index === null || performance.now() >= guardDeadline;
  const selected = expired ? null : activeQuiz.options[index];
  if (selected === undefined) return;
  const incoming = battle.pendingEnemyTurn;
  battle.pendingEnemyTurn = null;
  quiz = null;
  cancelAnimationFrame(guardFrame);
  ui.hideDefense();
  if (selected === activeQuiz.answer) {
    lockedBattle('あいての ターン', 'バリアで こうげきを ふせごう！');
    await bridge.arena.guard(() => lockedBattle('あいての ターン', 'ダメージなし！'), incoming);
    showBattle();
    return;
  }
  lockedBattle('あいての ターン', expired ? 'じかんぎれ！' : 'こたえが ちがう！');
  await Promise.all([bridge.arena.guardLabel(false), runEnemyTurn(incoming)]);
  showBattleNote(activeQuiz, selected);
}

function showBattleNote(activeQuiz, selected) {
  const note = recordMiss(state, activeQuiz, selected);
  persist();
  setPhase('battle-note');
  ui.battleNote(note);
}

function continueBattle() {
  if (state.hp > 0) showBattle();
  else {
    setPhase('result');
    ui.result(battle.foe.name, null, state);
  }
}

async function winBattle() {
  const { foe } = battle;
  battle.won = true;
  foe.hidden = true;
  foe.alerted = false;
  state.defeated[foe.id] = state.steps + TUNING.respawnAfterSteps;
  const reward = rewardFor(state, foe);
  reward.decor = awardDecor(state.housing);
  persist();
  lockedBattle('勝利！', `${foe.name}に勝った！`);
  await bridge.arena.victory(reward);
  setPhase('result');
  ui.result(foe.name, reward, state);
}

async function returnToTown() {
  setPhase('transition');
  ui.message('豊洲一丁目', '探検にもどるよ。');
  await transition();
  if (!battle.won) {
    Object.assign(state, homeRespawn(state) ?? spawn, { hp: playerMaxHp(state) });
    persist();
  }
  scenes.close();
  battle = null;
  refreshWorld();
  enterWorld(true);
}

const showMenu = () => {
  setPhase('menu');
  ui.menu(state, saved);
};
const showLoadout = () => {
  setPhase('loadout');
  ui.loadout(state);
};
const showSkillPage = () => {
  setPhase('choose-skill');
  ui.pickSkill(state, slot, page);
};
const showReview = () => {
  setPhase('review');
  ui.review(state.notes, page);
};

function setSkill(id) {
  if (!equipSkill(state, slot, id)) return;
  persist();
  showLoadout();
}

function openShop(role) {
  if (!Object.hasOwn(SHOP_ROLES, role)) return;
  shopRole = role;
  if (SHOP_ROLES[role].type === 'skill') {
    setPhase('skill-shop');
    ui.skillShop(state, role);
  } else {
    setPhase('gear-shop');
    ui.gearShop(state, role);
  }
}

function buySkill(id) {
  if (SKILL_BY_ID[id]?.subject !== shopRole || !purchaseSkill(state, id)) return;
  bridge.sound('coin');
  persist();
  ui.skillShop(state, shopRole, id);
}

function buyGear(id) {
  if (GEAR_BY_ID[id]?.slot !== shopRole || !purchaseGear(state, id)) return;
  bridge.sound('coin');
  persist();
  ui.gearShop(state, shopRole, id);
}

function showEquipment() {
  setPhase('equipment');
  ui.equipment(state);
}

function pickEquipment(nextSlot) {
  if (!Object.hasOwn(GEAR_SLOTS, nextSlot)) return;
  setPhase('pick-equipment');
  gearSlot = nextSlot;
  ui.pickEquipment(state, gearSlot);
}

function equipGear(id) {
  if (!setGear(state, gearSlot, id || null)) return;
  state.hp = Math.min(state.hp, playerMaxHp(state));
  bridge.world.updateEquipment();
  persist();
  showEquipment();
}

function openDecoration() {
  const { house } = roomFor(state.map) ?? {};
  if (!house?.placement || !state.housing.homes.includes(house.id)) return;
  selectedDecor = null;
  setPhase('decorate-home');
  bridge.world.showDecoration(house.placement);
  ui.decoration(state.housing, selectedDecor);
}

function selectDecoration(id) {
  if (id !== 'store' && (!Object.hasOwn(DECOR_BY_ID, id) || DECOR_BY_ID[id].cosmetic || !state.housing.items[id])) return;
  selectedDecor = id;
  ui.decoration(state.housing, selectedDecor);
}

function editDecoration(point) {
  const { house } = roomFor(state.map);
  if (!selectedDecor || !point) return;
  const { x, y } = point;
  const item = DECOR_BY_ID[selectedDecor];
  const onPlayer = item && inPlacement({ x, y, width: item.width, height: item.height }, state.x, state.y);
  const stored = selectedDecor === 'store';
  const changed = stored
    ? storeFurniture(state.housing, house.id, x, y)
    : !onPlayer && placeFurniture(state.housing, house.id, house.placement, selectedDecor, x, y);
  if (changed) {
    bridge.world.refreshHousing();
    bridge.world.showDecoration(house.placement);
    persist();
  }
  if (!stored && !state.housing.items[selectedDecor]) selectedDecor = null;
  ui.decoration(state.housing, selectedDecor, changed ? (stored ? 'しまったよ！' : 'かざったよ！') :
    (stored ? 'そこに かぐは ないよ。' : 'そこには おけないよ。'));
}

function closeDecoration() {
  bridge.world.showDecoration(null);
  enterWorld();
}

function setCosmetic(id) {
  if (!wearCosmetic(state.housing, id || null)) return;
  bridge.world.updateCosmetic();
  persist();
  ui.cosmetics(state.housing);
}

const commands = {
  title: { 'new-character': openCharacterCreator, 'start-adventure': startAdventure },
  'character-create': { 'title-back': showTitle },
  world: { move: step, interact: useAction, 'open-menu': showMenu },
  talk: { 'talk-next': nextTalk },
  'skill-shop': { 'buy-skill': buySkill, 'close-shop': () => enterWorld() },
  'gear-shop': { 'buy-gear': buyGear, 'close-shop': () => enterWorld() },
  menu: {
    world: () => enterWorld(),
    'menu-summary': () => ui.toggleMenuSummary(),
    sound: () => { bridge.muted = state.muted = !state.muted; persist(); showMenu(); },
    loadout: showLoadout,
    equipment: showEquipment,
    cosmetics: () => { setPhase('cosmetics'); ui.cosmetics(state.housing); },
    review: () => { page = 0; showReview(); },
  },
  loadout: { slot: arg => { slot = Number(arg); page = 0; showSkillPage(); }, menu: showMenu },
  equipment: { 'pick-equipment': pickEquipment, menu: showMenu },
  'pick-equipment': { 'equip-gear': equipGear, equipment: showEquipment },
  'decorate-home': { 'select-decor': selectDecoration, 'close-decoration': closeDecoration },
  cosmetics: { 'wear-cosmetic': setCosmetic, menu: showMenu },
  'choose-skill': { 'skill-page': arg => { page = Number(arg); showSkillPage(); }, equip: setSkill, loadout: showLoadout },
  review: { 'note-page': arg => { page = Number(arg); showReview(); }, menu: showMenu },
  battle: { skill: chooseSkill },
  'attack-quiz': { answer: arg => submitAttack(Number(arg)), 'cancel-quiz': () => { quiz = chosenSkill = null; showBattle(); } },
  defense: { 'guard-answer': arg => submitGuard(Number(arg)) },
  'battle-note': { 'after-note': continueBattle },
  result: { finish: returnToTown },
};

ui.game.addEventListener('submit', event => {
  if (event.target.id !== 'character-form') return;
  event.preventDefault();
  if (phase === 'character-create') createCharacter(event.target);
});

ui.game.addEventListener('click', event => {
  if (phase === 'decorate-home' && event.target.closest('#canvas-frame')) {
    editDecoration(bridge.world.tileAtClient(event.clientX, event.clientY));
    return;
  }
  const button = event.target.closest('button[data-cmd]');
  if (button?.disabled || !button) return;
  if (button.dataset.cmd === 'move' && event.detail > 0) return;
  commands[phase]?.[button.dataset.cmd]?.(button.dataset.arg);
});

const pointerSource = id => 'pointer:' + id;
ui.game.addEventListener('pointerdown', event => {
  if (phase !== 'world' || event.button !== 0 || !event.isPrimary) return;
  const button = event.target.closest('button[data-cmd="move"]');
  if (!button) return;
  button.setPointerCapture(event.pointerId);
  startHold(button.dataset.arg, pointerSource(event.pointerId));
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  window.addEventListener(type, event => stopHold(pointerSource(event.pointerId)));
}
ui.game.addEventListener('contextmenu', event => {
  if (event.target.closest('button[data-cmd="move"]')) event.preventDefault();
});
window.addEventListener('blur', () => stopHold());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopHold();
  if (phase === 'world') {
    restartResidentClock();
    if (document.hidden) bridge.world.stopResidentWalks();
  }
});

const keys = {
  ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
};
const keyName = key => key.length === 1 ? key.toLowerCase() : key;
window.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const key = keyName(event.key);
  if (event.target.closest?.('.advance-hit') && event.repeat && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    return;
  }
  if (phase === 'world' && keys[key]) {
    event.preventDefault();
    if (!event.repeat) startHold(keys[key], 'key:' + key);
  } else if (phase === 'world' && (key === 'Enter' || key === ' ') && !event.target.closest?.('button')) {
    event.preventDefault();
    if (!event.repeat) useAction();
  } else if (/^[1-4]$/.test(key) && !event.repeat) {
    const index = Number(key) - 1;
    if (phase === 'battle' && state.loadout[index]) chooseSkill(state.loadout[index]);
    else if (phase === 'attack-quiz') submitAttack(index);
    else if (phase === 'defense') submitGuard(index);
  } else if (key === 'Escape' && !event.repeat) {
    if (phase === 'character-create') showTitle();
    else if (phase === 'attack-quiz') commands[phase]['cancel-quiz']();
    else if (phase === 'talk' || phase === 'menu' || phase === 'skill-shop' || phase === 'gear-shop') enterWorld();
    else if (phase === 'decorate-home') closeDecoration();
    else if (phase === 'world' || phase === 'loadout' || phase === 'review' || phase === 'equipment' || phase === 'cosmetics') showMenu();
    else if (phase === 'pick-equipment') showEquipment();
    else if (phase === 'choose-skill') showLoadout();
  }
});
window.addEventListener('keyup', event => {
  const key = keyName(event.key);
  if (keys[key]) stopHold('key:' + key);
});

// =====================================================================
// Phaser scene — planet view (kept mechanics) + room view + battle mode.
// Movement feel (binding instructions): NO acceleration ramp-up — steps
// start immediately at full rate; the ease-out when stopping
// (deceleration) is kept; acceleration-tied skid bursts are removed.
// =====================================================================
const SPEED = 265;
const BASE_R = 1100;              // planet radius at Z = 1
const TILEPX = 96;                // arc px per tile at Z = 1
const LANE_PX = 7;                // radial px per map row at Z = 1
const PARTS = {
  body:  { key: 'pbody',  x: 0,    y: -79,  ox: 0.5, oy: 1.0 },
  handL: { key: 'phandL', x: -242, y: -401, ox: 0.5, oy: 0.5 },
  handR: { key: 'phandR', x: 239,  y: -401, ox: 0.5, oy: 0.5 },
  footL: { key: 'pfootL', x: -96,  y: -50,  ox: 0.5, oy: 0.5 },
  footR: { key: 'pfootR', x: 131,  y: -48,  ox: 0.5, oy: 0.5 },
};
const EPARTS = {
  body:  { key: 'ebody',  x: 0,    y: -137, ox: 0.5, oy: 1.0 },
  handL: { key: 'ehandL', x: -269, y: -334, ox: 0.5, oy: 0.5 },
  handR: { key: 'ehandR', x: 265,  y: -334, ox: 0.5, oy: 0.5 },
  footL: { key: 'efootL', x: -87,  y: -74,  ox: 0.5, oy: 0.5 },
  footR: { key: 'efootR', x: 90,   y: -75,  ox: 0.5, oy: 0.5 },
};
const CK = 0.21; // character scale at Z = 1 (crop units -> screen px)

function terrainH(th) {
  return 26 * Math.sin(3 * th + 1.7) + 15 * Math.sin(7 * th + 0.4) + 7 * Math.sin(13 * th + 4.1);
}
function terrainSlope(th, R) {
  return (78 * Math.cos(3 * th + 1.7) + 105 * Math.cos(7 * th + 0.4) + 91 * Math.cos(13 * th + 4.1)) / R;
}
const REGION_DISC = Object.freeze({ ichichome: 'disc-drawer', 'north-bank': 'disc-mint' });
const HOUSE_FILES = Object.freeze(['house-detail-0', 'house-detail-1', 'house-detail-2', 'house-detail-3', 'house-starter']);
const PROP_FILES = Object.freeze({
  tree: 'tree-detail', 'tree-gold': 'tree-gold-detail', flowers: 'flowers', bench: 'bench', lamp: 'lamp',
  sign: 'sign', chest: 'chest', 'chest-open': 'chest-open', bed: 'bed', shelf: 'shelf', table: 'table',
  plant: 'plant', 'planter-pink': 'planter-pink', 'shrub-bed': 'shrub-bed', 'fish-feed-spot': 'fish-feed-spot',
  'weapon-shop-sign': 'weapon-shop-sign', 'home-sign': 'home-sign', 'home-plaque': 'home-plaque', 'river-fish': 'river-fish',
});

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    const A = 'assets/', W = A + 'art/world/', P = A + 'art/painted/';
    ['disc-drawer', 'disc-mint', 'sky', 'far', 'tape'].forEach(k => this.load.image(k, A + k + '.png'));
    Object.values(PARTS).forEach(p => this.load.image(p.key, A + 'part-pencil-' + p.key.slice(1) + '.png'));
    Object.values(EPARTS).forEach(p => this.load.image(p.key, A + 'part-eraser-' + p.key.slice(1) + '.png'));
    for (const actor of ['guide', 'rival', 'droplet', 'leaf']) {
      this.load.spritesheet(actor, P + actor + '.png', { frameWidth: 64, frameHeight: 64 });
    }
    for (const [key, file] of Object.entries(PROP_FILES)) this.load.image(key, W + file + '.png');
    HOUSE_FILES.forEach((file, i) => this.load.image('house-' + i, W + file + '.png'));
    for (const item of DECOR) if (!item.cosmetic) this.load.image('decor-' + item.id, W + 'decor-' + item.id + '.png');
    this.load.image('shop-counter', W + 'shop-counter.png');
    this.load.image('shop-shelf', W + 'shop-shelf.png');
    for (const role of Object.keys(SHOP_ROLES)) this.load.image('shop-mat-' + role, W + 'shop-mat-' + role + '.png');
    this.load.image('threshold', W + 'threshold.png');
    this.load.image('shop-gear-keeper', A + 'art/shop-gear-keeper.png');
    this.load.image('shop-skill-keeper', A + 'art/shop-skill-keeper.png');
    for (const key of ['ripple', 'droplet', 'feed', 'fire', 'water', 'leaf', 'hit', 'burst-fire', 'burst-water',
      'burst-leaf', 'burst-guard', 'barrier', 'ring', 'spark', 'shadow', 'pad',
      'health-track', 'health-fill', 'health-lag', 'health-danger', 'grid-free', 'grid-taken', 'home-grid']) {
      this.load.image('fx-' + key, P + 'fx-' + key + '.png');
    }
    for (const { id } of SKILLS) this.load.image(`skill-${id}-icon`, P + `skill-${id}-icon.png`);
    for (const id of ['fire', 'water', 'grass']) this.load.image(`element-${id}`, P + `element-${id}-icon.png`);
    for (const id of ['talk', 'alert']) this.load.image('ui-' + id, P + `ui-${id}.png`);
    for (const g of GEAR) this.load.image(`gear-${g.family}-icon`, P + `gear-${g.family}-icon.png`);
    this.load.spritesheet('magic-circle', P + 'magic-circle.png', { frameWidth: 40, frameHeight: 24 });
    for (const name of ['hit', 'hit-weak', 'hit-critical', 'cast', 'guard-ready', 'guard-tick', 'guard', 'coin', 'win']) {
      this.load.audio(name, A + 'art/' + name + '.wav');
    }
  }

  computeZ() {
    // Bounded view compensation (binding instruction): wider view on small
    // screens, capped zoom on large ones. Z applies to ALL world rendering.
    return Phaser.Math.Clamp(this.W / 900, 0.60, 1.20);
  }

  create() {
    this.W = this.scale.width; this.H = this.scale.height;
    this.AX = this.W / 2; this.AY = this.H - 64;
    this.Z = this.computeZ();
    this.scale.on('resize', gameSize => {
      this.W = gameSize.width; this.H = gameSize.height;
      this.AX = this.W / 2; this.AY = this.H - 64;
      const z = this.computeZ();
      if (Math.abs(z - this.Z) > 0.001) { this.Z = z; this.applyCharScale(); this.renderCurrent(true); }
      this.layoutDynamic();
    });
    this.drawPaper();
    this.makeSkyFx();
    this.faceSign = state.facing === 'left' ? -1 : 1;
    this.world = this.add.container(0, 0);
    this.roomC = this.add.container(0, 0).setVisible(false);
    this.fxC = this.add.container(0, 0).setDepth(40);
    this.makeParticles();
    this.makeChar();
    this.marker = this.add.image(0, 0, 'ui-talk').setOrigin(0.5, 1).setDepth(30).setVisible(false);
    this.makeBattleHud();
    this.phi = 0; this.phiD = 0; this.camLift = 0; this.camX = 0;
    this.rs = null; this.ry = state.y; this.prevRs = 0; this.velRender = 0;
    this.faceSign = state.facing === 'left' ? -1 : 1;
    this.walkPhase = 0; this.handBoost = 0; this.charFx = { dx: 0, dy: 0 };
    this.regionId = null; this.roomId = null; this.decorationArea = null;
    this.battleMode = null; this.foeCue = null; this.effectEpoch = 0;
    this.renderCurrent(true);
    this.rs = this.tileToS(state.x); this.prevRs = this.rs;
    this.phi = this.phiD = this.rs / this.Reff;
    SCENE = this;
    bridge.onReady();
    window.__game = {
      get map() { return state.map; },
      get x() { return state.x; }, get y() { return state.y; },
      get steps() { return state.steps; },
      get planet() { return SCENE ? SCENE.regionId : null; },
      get phase() { return phase; },
      get Z() { return SCENE ? SCENE.Z : 1; },
      get save() { return state; },
      interact: () => useAction(),
      move: dir => { startHold(dir, 'debug'); setTimeout(() => stopHold('debug'), 170); },
    };
  }

  get Reff() { return BASE_R * this.Z; }
  tileToS(x) { return (x - STREET.left + 0.5) * TILEPX * this.Z; }
  rAt(y, sPx) { return this.Reff + terrainH(sPx / this.Reff) * this.Z - (y - 8) * LANE_PX * this.Z; }
  polarScreen(sPx, rPx) {
    const dx = sPx / this.Reff - this.phiD;
    return { x: this.AX + rPx * Math.sin(dx), y: this.AY + this.Reff + this.camLift - rPx * Math.cos(dx) };
  }
  tileSurfacePoint(x, y) {
    const s = this.tileToS(x);
    const p = this.polarScreen(s, this.rAt(y, s));
    return { x: p.x, y: p.y };
  }
  floorBaseY() { return this.AY + 34 * this.Z; }
  roomTileX(x) { return (x - 11 + 0.5) * TILEPX * this.Z; }
  roomTileY(y) { return this.floorBaseY() - (12 - y) * 30 * this.Z; }
  roomScreenPoint(x, y) {
    return { x: this.roomC.x + this.roomTileX(x), y: this.roomTileY(y) };
  }

  drawPaper() {
    this.skyImg = this.add.image(0, 0, 'sky').setOrigin(0, 0).setDisplaySize(this.W, this.H).setDepth(-3);
  }
  makeSkyFx() {
    this.farA = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farB = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farA.setDisplaySize(this.W, this.W * 316 / 1800);
    this.farB.setDisplaySize(this.W, this.W * 316 / 1800);
    this.farW = this.W;
    this.nextDisc = this.add.image(this.AX, 92, 'disc-mint').setDepth(-1).setAlpha(0).setScale(0.1).setTint(0x93a3b8);
  }
  updateSkyFx(t) {
    if (!this.farA) return;
    const span = this.farW;
    let off = (-(this.phiD * this.Reff) * 0.045 - t * 0.004) % span;
    if (off > 0) off -= span;
    this.farA.setX(off); this.farB.setX(off + span);
    const tape = (this.streetObjs || []).find(o => o.kind === 'tape');
    if (tape && this.nextDisc) {
      const C = Math.PI * 2 * this.Reff;
      let d = (tape.sPx - (this.rs || 0)) % C;
      if (d > C / 2) d -= C; else if (d < -C / 2) d += C;
      const prox = Phaser.Math.Clamp(1 - Math.abs(d) / (1700 * this.Z), 0, 1);
      const targetA = prox * 0.5;
      this.nextDisc.setAlpha(this.nextDisc.alpha + (targetA - this.nextDisc.alpha) * 0.06);
      this.nextDisc.setPosition(Phaser.Math.Clamp(this.AX + d * 0.5, 100, this.W - 100), 92 + 8 * Math.sin(t / 900));
      this.nextDisc.setScale(0.07 + prox * 0.07);
    }
  }
  makeParticles() {
    const pg = this.add.graphics();
    pg.fillStyle(0xfff6da, 1); pg.fillRect(0, 0, 7, 4); pg.generateTexture('scrap', 7, 4); pg.clear();
    pg.fillStyle(0xe9ddc2, 1); pg.fillCircle(4, 4, 4); pg.generateTexture('dust', 8, 8); pg.destroy();
    this.scrap = this.add.particles(0, 0, 'scrap', { speed: { min: 14, max: 58 }, angle: { min: 195, max: 345 }, scale: { start: 1, end: 0.35 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 280, max: 640 }, gravityY: 70, emitting: false }).setDepth(3);
    this.dust = this.add.particles(0, 0, 'dust', { speed: { min: 8, max: 32 }, angle: { min: 170, max: 370 }, scale: { start: 1, end: 2 }, alpha: { start: 0.5, end: 0 }, lifespan: { min: 300, max: 620 }, gravityY: -12, emitting: false }).setDepth(3);
  }
  layoutDynamic() {
    if (this.skyImg) this.skyImg.setDisplaySize(this.W, this.H);
    if (this.farA) {
      this.farA.setDisplaySize(this.W, this.W * 316 / 1800);
      this.farB.setDisplaySize(this.W, this.W * 316 / 1800);
      this.farW = this.W;
    }
  }

  // ---------- character rig (pencil + eraser) ----------
  makeChar() {
    if (this.char) this.char.destroy();
    const defs = state.appearance === 'eraser' ? EPARTS : PARTS;
    this.char = this.add.container(this.AX, this.AY + 2).setDepth(10);
    this.cosmeticSpr = this.add.sprite(0, -4, 'magic-circle').setOrigin(0.5, 0.5).setScale(2.4);
    if (!this.anims.exists('magic-circle-loop')) {
      this.anims.create({ key: 'magic-circle-loop', frames: this.anims.generateFrameNumbers('magic-circle', { start: 0, end: 7 }), frameRate: 9, repeat: -1 });
    }
    this.cosmeticSpr.play('magic-circle-loop');
    this.char.add(this.cosmeticSpr);
    this.parts = {};
    for (const [name, p] of Object.entries(defs)) {
      const spr = this.add.image(p.x, p.y, p.key).setOrigin(p.ox, p.oy);
      this.parts[name] = { spr, bx: p.x, by: p.y };
      this.char.add(spr);
    }
    this.char.bringToTop(this.parts.body.spr);
    this.applyCharScale();
    this.w_updateCosmetic();
  }
  rebuildChar() { this.makeChar(); }
  applyCharScale() {
    if (this.char) this.char.setScale(this.faceSign * CK * this.Z, CK * this.Z);
  }
  rigUpdate(t, moving) {
    const P = this.parts;
    if (!P) return;
    if (moving) {
      const ph = this.walkPhase;
      P.footL.spr.setPosition(P.footL.bx + 15 * Math.sin(ph), P.footL.by - 10 * Math.max(0, Math.sin(ph)));
      P.footR.spr.setPosition(P.footR.bx + 15 * Math.sin(ph + Math.PI), P.footR.by - 10 * Math.max(0, Math.sin(ph + Math.PI)));
      P.body.spr.setPosition(P.body.bx, P.body.by - 4 * Math.abs(Math.sin(ph)));
      P.body.spr.setRotation(0.038 * Math.sin(ph));
      P.handL.spr.setPosition(P.handL.bx - 11 * Math.sin(ph), P.handL.by + 2.5 * Math.sin(2 * ph));
      P.handL.spr.setRotation(0.12 * Math.sin(ph));
      P.handR.spr.setPosition(P.handR.bx + 11 * Math.sin(ph), P.handR.by + 2.5 * Math.sin(2 * ph + Math.PI));
      P.handR.spr.setRotation(-0.12 * Math.sin(ph) + (this.handBoost || 0));
    } else {
      const ph = t / 380;
      P.footL.spr.setPosition(P.footL.bx, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx, P.footR.by);
      P.body.spr.setPosition(P.body.bx, P.body.by + 3.5 * Math.sin(ph));
      P.body.spr.setRotation(0.01 * Math.sin(ph));
      P.handL.spr.setPosition(P.handL.bx, P.handL.by + 3 * Math.sin(ph + 0.8));
      P.handL.spr.setRotation(0.09 * Math.sin(ph + 0.8));
      P.handR.spr.setPosition(P.handR.bx, P.handR.by + 3 * Math.sin(ph + 0.8 + Math.PI));
      P.handR.spr.setRotation(-0.09 * Math.sin(ph + 0.8) + (this.handBoost || 0));
    }
  }

  // ---------- world building ----------
  renderCurrent(force = false) {
    this.effectEpoch++;
    if (state.map === 'street') {
      this.roomC.setVisible(false);
      this.world.setVisible(true);
      if (this.discImg) this.discImg.setVisible(true);
      const region = outdoorAreaAt(state.x, state.y) || ichichome;
      if (force || region.id !== this.regionId) this.buildStreet(region);
      this.roomId = null;
    } else {
      this.world.setVisible(false);
      if (this.discImg) this.discImg.setVisible(false);
      this.roomC.setVisible(true);
      if (force || state.map !== this.roomId) this.buildRoom();
      this.regionId = null;
    }
  }

  placeOnSurface(spr, sPx, y, sinkTiles = 0) {
    const th = sPx / this.Reff;
    const r = this.rAt(y, sPx) - sinkTiles * this.Z;
    spr.setPosition(r * Math.sin(th), -r * Math.cos(th));
    spr.setRotation(th);
  }

  buildStreet(region) {
    this.regionId = region.id;
    this.world.removeAll(true);
    if (!this.discImg) this.discImg = this.add.image(0, 0, REGION_DISC[region.id]).setDepth(-1);
    this.discImg.setTexture(REGION_DISC[region.id]).setVisible(true);
    const other = region.id === 'ichichome' ? 'north-bank' : 'ichichome';
    if (this.nextDisc) this.nextDisc.setTexture(REGION_DISC[other]);
    this.streetObjs = [];
    const addObj = (spr, sPx, y, kind, extra = {}) => {
      this.placeOnSurface(spr, sPx, y, extra.sink || 0);
      this.world.add(spr);
      const o = { spr, sPx, y, kind, ...extra };
      this.streetObjs.push(o);
      return o;
    };
    region.houses.forEach(h => {
      const spr = this.add.image(0, 0, 'house-' + h.roof).setOrigin(0.5, 1);
      spr.setScale(5.6 * TILEPX * this.Z / spr.width);
      addObj(spr, this.tileToS(h.x + 2), h.y + 3, 'house', { house: h });
      if (h.sign) {
        const sg = this.add.image(0, 0, h.sign).setOrigin(0.5, 1);
        sg.setScale(0.9 * TILEPX * this.Z / sg.width);
        addObj(sg, this.tileToS(h.x + 4), h.y + 3, 'sign-prop');
      }
    });
    const propW = { tree: 2.0, 'tree-gold': 2.0, bench: 1.3, lamp: 1.1, flowers: 1.1, 'planter-pink': 1.1, 'shrub-bed': 1.3 };
    region.objects.forEach(o => {
      const spr = this.add.image(0, 0, o.type).setOrigin(0.5, 1);
      spr.setScale((propW[o.type] || 1.2) * TILEPX * this.Z / spr.width);
      addObj(spr, this.tileToS(o.x), o.y, 'prop');
    });
    (region.plantings || []).forEach(p => {
      const spr = this.add.image(0, 0, p.type).setOrigin(0.5, 1);
      spr.setScale(110 * this.Z / spr.width);
      addObj(spr, (p.x / 16 - STREET.left + 0.5) * TILEPX * this.Z, p.y / 16, 'prop');
    });
    (region.interactables || []).forEach(t => {
      if (t.asset) {
        const spr = this.add.image(0, 0, t.asset).setOrigin(0.5, 1);
        spr.setScale(1.1 * TILEPX * this.Z / spr.width);
        addObj(spr, this.tileToS(t.markerAt ? t.markerAt.x : t.x), t.markerAt ? t.markerAt.y : t.y, 'spot', { target: t });
      }
    });
    TAPES.filter(t => t.region === region.id).forEach(t => {
      const spr = this.add.image(0, 0, 'tape').setOrigin(0.5, 1);
      spr.setScale(560 * this.Z / spr.height);
      addObj(spr, this.tileToS(t.x), t.y, 'tape', { target: t, sink: 4 });
    });
    this.residentObjs = new Map();
    residents.filter(npc => region.residents.some(r => r.id === npc.id)).forEach(npc => {
      let spr;
      if (npc.actor === 'sign') {
        spr = this.add.image(0, 0, 'sign').setOrigin(0.5, 1);
        spr.setScale(1.2 * TILEPX * this.Z / spr.width);
      } else {
        spr = this.add.sprite(0, 0, npc.actor).setOrigin(0.5, 1);
        spr.setDisplaySize(1.5 * TILEPX * this.Z, 1.5 * TILEPX * this.Z);
      }
      this.world.add(spr);
      const alert = this.add.image(0, 0, 'ui-alert').setOrigin(0.5, 1).setDisplaySize(17 * this.Z * 1.6, 17 * this.Z * 1.6).setVisible(false);
      this.world.add(alert);
      this.residentObjs.set(npc.id, { npc, spr, alert, rs: this.tileToS(npc.x), ry: npc.y, frame: -1 });
    });
  }

  buildRoom() {
    const room = roomFor(state.map);
    if (!room) return;
    this.roomId = state.map;
    this.roomC.removeAll(true);
    this.roomObjs = { chests: new Map(), decorLayer: null, gridLayer: null, targets: new Map() };
    const Z = this.Z, fb = this.floorBaseY();
    const g = this.add.graphics();
    const left = this.roomTileX(room.bounds.left - 2), right = this.roomTileX(room.bounds.right + 1);
    g.fillStyle(0xf3ead2, 1); g.fillRect(left, fb - 8.6 * 30 * Z, right - left, 8.6 * 30 * Z + 4);
    g.fillStyle(0xe7d9b8, 1); g.fillRect(left, fb - 30 * Z * 0.0 - 2, right - left, 2);
    g.fillStyle(0xd9c69c, 1); g.fillRect(left, fb, right - left, this.H - fb + 200);
    g.lineStyle(2, 0x5b4632, 0.55); g.strokeRect(left, fb - 8.6 * 30 * Z, right - left, 8.6 * 30 * Z);
    g.lineBetween(left, fb, right, fb);
    this.roomC.add(g);
    const put = (spr, x, y, wTiles) => {
      spr.setOrigin(0.5, 1);
      if (wTiles) spr.setScale(wTiles * TILEPX * Z / spr.width);
      spr.setPosition(this.roomTileX(x), this.roomTileY(y));
      this.roomC.add(spr);
      return spr;
    };
    room.furniture.forEach(f => {
      if (f.type === 'shop-merchant') {
        const role = f.frame.split('-')[0];
        const keeper = SHOP_ROLES[role].type === 'skill' ? 'shop-skill-keeper' : 'shop-gear-keeper';
        const spr = this.add.image(0, 0, keeper).setOrigin(0.5, 1);
        spr.setScale(1.5 * TILEPX * Z / spr.width);
        spr.setPosition(this.roomTileX(f.x), this.roomTileY(f.y));
        this.roomC.add(spr);
      } else if (f.type === 'shop-stand') {
        const counter = this.add.image(0, 0, 'shop-counter').setOrigin(0.5, 1);
        counter.setScale(3 * TILEPX * Z / counter.width);
        counter.setPosition(this.roomTileX(f.x), this.roomTileY(f.y));
        this.roomC.add(counter);
        const shelf = this.add.image(0, 0, 'shop-shelf').setOrigin(0.5, 1);
        shelf.setScale(2.6 * TILEPX * Z / shelf.width);
        shelf.setPosition(this.roomTileX(f.x), this.roomTileY(f.y - 2));
        this.roomC.add(shelf);
        SHOP_ROLES[f.role].wares.forEach((ware, i) => {
          const wicon = this.add.image(0, 0, ware + '-icon').setOrigin(0.5, 0.5);
          wicon.setDisplaySize(26 * Z, 26 * Z);
          wicon.setPosition(this.roomTileX(f.x - 1 + i), this.roomTileY(f.y - 2) - 8 * Z);
          this.roomC.add(wicon);
        });
        const mat = this.add.image(0, 0, 'shop-mat-' + f.role).setOrigin(0.5, 1);
        mat.setScale(3 * TILEPX * Z / mat.width);
        mat.setPosition(this.roomTileX(f.x), this.roomTileY(f.y + 1));
        this.roomC.add(mat);
      } else {
        put(this.add.image(0, 0, f.type), f.x, f.y, { bed: 2, shelf: 1.4, table: 1.8, plant: 0.9, bench: 1.6 }[f.type] || 1.2);
      }
    });
    room.interactables.forEach(t => {
      if (t.kind === 'chest') {
        const vis = fieldVisual(t, state, Date.now());
        const spr = this.add.image(0, 0, vis.texture).setOrigin(0.5, vis.originY);
        spr.setScale(1.1 * TILEPX * Z / spr.width);
        spr.setPosition(this.roomTileX(t.x), this.roomTileY(t.y));
        this.roomC.add(spr);
        this.roomObjs.chests.set(t.id, spr);
        this.roomObjs.targets.set(t.id ?? `${t.x},${t.y}`, { target: t, spr });
      } else if (t.asset) {
        const spr = put(this.add.image(0, 0, t.asset), t.x, t.y, 1.0);
        this.roomObjs.targets.set(t.id ?? `${t.x},${t.y}`, { target: t, spr });
      } else if (t.kind === 'merchant') {
        const stand = room.furniture.find(f => f.type === 'shop-stand' && f.role === t.role);
        if (stand) this.roomObjs.targets.set(t.id, { target: t, x: stand.x, y: stand.y });
      }
    });
    const exitSpr = this.add.image(0, 0, 'threshold').setOrigin(0.5, 1);
    exitSpr.setScale(1.6 * TILEPX * Z / exitSpr.width);
    exitSpr.setPosition(this.roomTileX(room.exit.x), this.roomTileY(room.exit.y));
    this.roomC.add(exitSpr);
    this.roomObjs.targets.set('exit', { target: room.exit, spr: exitSpr });
    this.buildDecorLayer(room);
    this.buildGridLayer(room);
  }

  buildDecorLayer(room) {
    if (this.roomObjs.decorLayer) this.roomObjs.decorLayer.destroy();
    const layer = this.add.container(0, 0);
    placementsFor(state.housing, room.house.id).forEach(p => {
      const item = DECOR_BY_ID[p.id];
      const spr = this.add.image(0, 0, 'decor-' + p.id).setOrigin(0, 1);
      spr.setDisplaySize(item.width * TILEPX * this.Z * 0.92, item.height * TILEPX * this.Z * 0.92 * (item.height > 1 ? 1.4 : 1));
      spr.setPosition(this.roomTileX(p.x) - item.width * TILEPX * this.Z / 2, this.roomTileY(p.y + item.height - 1));
      layer.add(spr);
    });
    this.roomC.add(layer);
    this.roomObjs.decorLayer = layer;
  }

  buildGridLayer(room) {
    if (this.roomObjs.gridLayer) this.roomObjs.gridLayer.destroy();
    const layer = this.add.container(0, 0).setVisible(false);
    if (room.house.placement) {
      const area = room.house.placement;
      for (let y = area.y; y < area.y + area.height; y++) {
        for (let x = area.x; x < area.x + area.width; x++) {
          const taken = !!furnitureAt(state.housing, room.house.id, x, y);
          const cell = this.add.image(0, 0, taken ? 'fx-grid-taken' : 'fx-grid-free').setOrigin(0.5, 1);
          cell.setDisplaySize(TILEPX * this.Z, 30 * this.Z);
          cell.setPosition(this.roomTileX(x), this.roomTileY(y));
          layer.add(cell);
        }
      }
    }
    this.roomC.add(layer);
    this.roomObjs.gridLayer = layer;
    if (this.decorationArea) layer.setVisible(true);
  }

  // ---------- per-frame ----------
  update(t, dtms) {
    const dt = Math.min(dtms, 50) / 1000;
    if (state.facing === 'left') this.faceSign = -1;
    else if (state.facing === 'right') this.faceSign = 1;
    if (state.map === 'street') this.updateStreet(t, dt);
    else this.updateRoom(t, dt);
    this.rigUpdate(t, this.movingNow);
    this.updateSkyFx(t);
    this.updateMarker(t);
    if (this.battleMode) this.updateBattleHud();
  }

  updateStreet(t, dt) {
    const Z = this.Z;
    if (this.rs === null) { this.rs = this.tileToS(state.x); this.prevRs = this.rs; }
    const targetS = this.tileToS(state.x);
    const d = targetS - this.rs;
    const maxRate = 820 * Z;
    if (Math.abs(d) < 46 * Z) this.rs += d * Math.min(1, dt * 9);      // ease-out stop (deceleration kept)
    else this.rs += Phaser.Math.Clamp(d, -maxRate * dt, maxRate * dt); // full speed immediately (no ramp-up)
    this.ry += (state.y - this.ry) * Math.min(1, dt * 9);
    this.velRender = dt > 0 ? (this.rs - this.prevRs) / dt : 0;
    this.prevRs = this.rs;
    this.movingNow = Math.abs(this.velRender) > 24;
    if (this.movingNow) {
      this.walkPhase = this.rs / (34 * Z);
      this.stepAcc = (this.stepAcc || 0) + Math.abs(this.velRender) * dt;
      while (this.stepAcc > 30 * Z) {
        this.stepAcc -= 30 * Z;
        this.scrap.emitParticle(1, this.char.x + Phaser.Math.Between(-7, 7), this.char.y - 1);
        if (Math.random() < 0.55) this.dust.emitParticle(1, this.char.x + Phaser.Math.Between(-6, 6), this.char.y - 1);
      }
    }
    const phiT = (this.rs - Phaser.Math.Clamp(this.velRender * 0.42, -165 * Z, 165 * Z)) / this.Reff;
    let diff = phiT - this.phiD;
    let stepA = diff * (1 - Math.exp(-7 * dt));
    const maxStep = 0.85 * dt;
    if (Math.abs(stepA) > maxStep) stepA = Math.sign(stepA) * maxStep;
    this.phiD += stepA;
    this.phi = this.phiD;
    const slope = terrainSlope(this.rs / this.Reff, this.Reff);
    const liftT = Phaser.Math.Clamp(-slope * 80, -8, 9) * Z;
    this.camLift += (liftT - this.camLift) * (1 - Math.exp(-4 * dt));
    this.updateWorldTransform();
    // hero screen position
    let hx = this.AX + (this.rs - this.phiD * this.Reff);
    let hy = this.AY + 2 - terrainH(this.rs / this.Reff) * Z + (this.ry - 8) * LANE_PX * Z + this.camLift;
    if (this.travelAnim) {
      const a = this.travelAnim;
      a.t += dt / 0.95;
      const p = Math.min(1, a.t), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      hx = Phaser.Math.Linear(a.fx, hx, e);
      hy = Phaser.Math.Linear(a.fy, hy, e);
      a.veil.clear(); a.veil.fillStyle(0xf7f3e7, Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.85); a.veil.fillRect(0, 0, this.W, this.H);
      if (p >= 1) { a.veil.destroy(); this.travelAnim = null; }
    }
    this.char.setPosition(hx + this.charFx.dx, hy + this.charFx.dy);
    this.applyCharScale();
    // residents
    if (this.residentObjs) {
      this.residentObjs.forEach(o => {
        const npc = o.npc;
        const inBattle = this.battleMode && this.battleMode.obj === o;
        o.spr.setVisible(!npc.hidden || inBattle);
        o.alert.setVisible(false);
        if (npc.hidden && !inBattle) return;
        if (inBattle) {
          const bm = this.battleMode;
          const p = this.polarScreen(bm.sPx, this.rAt(state.y, bm.sPx));
          o.spr.setPosition(p.x + bm.fx.dx, p.y + bm.fx.dy).setRotation(0);
          o.spr.setAlpha(bm.fx.alpha);
          this.setActorFrame(o, t, npc.facing, bm.acting);
          return;
        }
        const tS = this.tileToS(npc.x);
        const dd = tS - o.rs;
        o.rs += Phaser.Math.Clamp(dd, -700 * Z * dt, 700 * Z * dt);
        if (Math.abs(dd) < 30 * Z) o.rs += dd * Math.min(1, dt * 8);
        o.ry += (npc.y - o.ry) * Math.min(1, dt * 8);
        const r = this.rAt(o.ry, o.rs);
        const p = this.polarScreen(o.rs, r);
        o.spr.setPosition(p.x, p.y).setRotation((o.rs - this.phiD * this.Reff) / this.Reff * 0.35);
        this.setActorFrame(o, t, npc.facing, Math.abs(dd) > 4);
        if (npc.alerted) {
          o.alert.setVisible(true);
          o.alert.setPosition(p.x, p.y - o.spr.displayHeight - 4 + 3 * Math.sin(t / 300));
          o.alert.setRotation((o.rs - this.phiD * this.Reff) / this.Reff * 0.35);
        }
      });
    }
  }

  setActorFrame(o, t, facing, moving) {
    if (o.npc.actor === 'sign') return;
    const dirIdx = { up: 0, down: 1, left: 2, right: 3 }[facing] ?? 1;
    const row = (moving ? 4 : 0) + dirIdx;
    const idx = row * 8 + (Math.floor(t / (moving ? 95 : 330)) % 8);
    if (idx !== o.frame) { o.frame = idx; o.spr.setFrame(idx); }
  }

  updateRoom(t, dt) {
    const Z = this.Z;
    const targetX = this.roomTileX(state.x);
    if (this.roomRs === undefined) { this.roomRs = targetX; this.prevRoomRs = targetX; this.camX = targetX; }
    const d = targetX - this.roomRs;
    const maxRate = 820 * Z;
    if (Math.abs(d) < 46 * Z) this.roomRs += d * Math.min(1, dt * 9);
    else this.roomRs += Phaser.Math.Clamp(d, -maxRate * dt, maxRate * dt);
    this.roomRy = this.roomRy === undefined ? state.y : this.roomRy + (state.y - this.roomRy) * Math.min(1, dt * 9);
    const vel = dt > 0 ? (this.roomRs - this.prevRoomRs) / dt : 0;
    this.prevRoomRs = this.roomRs;
    this.movingNow = Math.abs(vel) > 24;
    if (this.movingNow) this.walkPhase = this.roomRs / (34 * Z);
    const camTarget = this.roomRs - Phaser.Math.Clamp(vel * 0.42, -165 * Z, 165 * Z);
    let cd = camTarget - this.camX;
    let cstep = cd * (1 - Math.exp(-7 * dt));
    const maxC = 700 * Z * dt;
    if (Math.abs(cstep) > maxC) cstep = Math.sign(cstep) * maxC;
    this.camX += cstep;
    this.roomC.setPosition(this.AX - this.camX, 0);
    this.char.setPosition(this.AX + (this.roomRs - this.camX) + this.charFx.dx,
      this.roomTileY(this.roomRy) + this.charFx.dy);
    this.applyCharScale();
  }

  updateWorldTransform() {
    this.world.setPosition(this.AX, this.AY + this.Reff + this.camLift);
    this.world.setRotation(-this.phiD);
    if (this.discImg) {
      const R = this.Reff;
      this.discImg.setDisplaySize(2 * R * 1.01, 2 * R * 1.01);
      this.discImg.setPosition(this.AX, this.AY + 2 + R + this.camLift - terrainH((this.rs || 0) / R));
      this.discImg.setRotation(-this.phiD);
    }
  }

  targetScreenAnchor(target) {
    if (!target) return null;
    if (state.map === 'street') {
      if (target.kind === 'tape') {
        const o = (this.streetObjs || []).find(s => s.kind === 'tape');
        if (o) { const p = this.polarScreen(o.sPx, this.rAt(o.y, o.sPx)); return { x: p.x, y: p.y - 60 * this.Z }; }
      }
      const s = this.tileToS(target.x);
      const p = this.polarScreen(s, this.rAt(target.y, s));
      let h = 1.5 * TILEPX * this.Z;
      if (target.kind === 'door') {
        const ho = (this.streetObjs || []).find(s2 => s2.kind === 'house' && s2.house.id === target.id);
        if (ho) h = ho.spr.displayHeight;
      }
      return { x: p.x, y: p.y - h };
    }
    const room = roomFor(state.map);
    if (!room || !this.roomObjs) return null;
    if (target.kind === 'exit') {
      const e = this.roomObjs.targets.get('exit');
      if (e) return { x: this.roomC.x + e.spr.x, y: e.spr.y - e.spr.displayHeight };
    }
    const rec = this.roomObjs.targets.get(target.id ?? `${target.x},${target.y}`);
    if (rec) {
      if (rec.spr) return { x: this.roomC.x + rec.spr.x, y: rec.spr.y - rec.spr.displayHeight };
      return { x: this.roomC.x + this.roomTileX(rec.x), y: this.roomTileY(rec.y) - 1.5 * TILEPX * this.Z };
    }
    const p = this.roomScreenPoint(target.x, target.y);
    return { x: p.x, y: p.y - 1.2 * TILEPX * this.Z };
  }

  updateMarker(t) {
    if (phase !== 'world') { this.marker.setVisible(false); return; }
    const target = bridge.target();
    const anchor = this.targetScreenAnchor(target);
    if (!anchor) { this.marker.setVisible(false); return; }
    const { markerHeight } = fieldPresentation(target);
    this.marker.setVisible(true);
    this.marker.setDisplaySize(17 * this.Z * 1.7, 17 * this.Z * 1.7);
    this.marker.setPosition(anchor.x, anchor.y - (markerHeight - 24) * this.Z * 0.6 - 4 + 3.5 * Math.sin(t / 320));
  }

  // ---------- bridge.world ----------
  worldCall(name, ...args) { const m = this['w_' + name]; return m ? m.apply(this, args) : undefined; }
  w_refresh(animate = false) {
    this.renderCurrent(false);
    if (!animate) {
      this.rs = this.tileToS(state.x); this.ry = state.y;
      this.roomRs = undefined; this.roomRy = state.y;
      if (this.residentObjs) this.residentObjs.forEach(o => { o.rs = this.tileToS(o.npc.x); o.ry = o.npc.y; });
      if (this.roomObjs) {
        const room = roomFor(state.map);
        room?.interactables.forEach(tt => {
          if (tt.kind === 'chest') {
            const spr = this.roomObjs.chests.get(tt.id);
            if (spr) spr.setTexture(fieldVisual(tt, state, Date.now()).texture);
          }
        });
      }
    }
  }
  w_refreshResidents(list, animate = true) {
    if (!animate && this.residentObjs) {
      (list || residents).forEach(npc => {
        const o = this.residentObjs.get(npc.id);
        if (o) { o.rs = this.tileToS(npc.x); o.ry = npc.y; }
      });
    }
  }
  w_stopResidentWalks() { /* render easing is frame-driven; controller timers govern logic */ }
  w_float(x, y, text, color = '#fff0a0') {
    const p = state.map === 'street' ? this.tileSurfacePoint(x, y) : this.roomScreenPoint(x, y);
    const label = this.add.text(p.x, p.y - 46 * this.Z, text, {
      fontFamily: 'sans-serif', color, fontSize: `${Math.round(15 * this.Z + 4)}px`, fontStyle: 'bold', stroke: '#25333c', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(55);
    this.tweens.add({ targets: label, y: label.y - 34 * this.Z, alpha: 0, delay: 300, duration: 650, onComplete: () => label.destroy() });
  }
  w_updateEquipment() { /* gear changes stats only; the old overlay sheets are human-shaped and do not fit the rig protagonists */ }
  w_updateCosmetic() {
    if (this.cosmeticSpr) this.cosmeticSpr.setVisible(state.housing.cosmetic === 'magic-circle');
  }
  w_refreshHousing() {
    if (state.map !== 'street') {
      const room = roomFor(state.map);
      if (room) { this.buildDecorLayer(room); this.buildGridLayer(room); }
    }
  }
  w_showDecoration(area) {
    this.decorationArea = area;
    if (this.roomObjs?.gridLayer) this.roomObjs.gridLayer.setVisible(!!area);
  }
  w_tileAtClient(clientX, clientY) {
    if (state.map === 'street') return null;
    const rect = document.getElementById('canvas-frame').getBoundingClientRect();
    const wx = clientX - rect.left - this.roomC.x;
    const wy = clientY - rect.top;
    const x = Math.floor(wx / (TILEPX * this.Z)) + 11;
    const y = 12 - Math.round((this.floorBaseY() - wy) / (30 * this.Z));
    return { x, y };
  }
  w_heroClientPoint() {
    const rect = document.getElementById('canvas-frame').getBoundingClientRect();
    return { x: rect.left + this.char.x, y: rect.top + this.char.y - 80 * this.Z };
  }
  playTravelIn() {
    const veil = this.add.graphics().setDepth(35);
    this.travelAnim = { t: 0, fx: this.AX + 260 * this.Z, fy: 60, veil };
  }
  playSound(name, muted) {
    if (muted) return;
    if (this.cache.audio.exists(name) && !this.sound.locked) this.sound.play(name, { volume: .44 });
  }

  // ---------- battle mode + bridge.arena ----------
  makeBattleHud() {
    this.hud = this.add.container(0, 0).setDepth(25).setVisible(false);
    this.hudTrack = this.add.image(0, 0, 'fx-health-track').setOrigin(0);
    this.hudLag = this.add.image(0, 0, 'fx-health-lag').setOrigin(0);
    this.hudFill = this.add.image(0, 0, 'fx-health-fill').setOrigin(0);
    this.hudElement = this.add.image(0, 0, 'element-water');
    this.hudName = this.add.text(0, 0, '', {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#fff1c9', stroke: '#243640', strokeThickness: 2,
    }).setOrigin(0.5, 1);
    this.hud.add([this.hudTrack, this.hudLag, this.hudFill, this.hudElement, this.hudName]);
    this.meter = { fill: 1, lag: 1 };
  }
  enterBattle(foe) {
    const obj = this.residentObjs ? this.residentObjs.get(foe.id) : null;
    const dirSign = this.faceSign || 1;
    this.battleMode = {
      foe, obj, sPx: (this.rs || this.tileToS(state.x)) + dirSign * 330 * this.Z,
      fx: { dx: 0, dy: 0, alpha: 1 }, acting: false,
    };
    if (obj) {
      obj.origH = obj.spr.displayHeight;
      obj.spr.setDisplaySize(1.9 * TILEPX * this.Z, 1.9 * TILEPX * this.Z);
    }
    this.meter = { fill: foe.hp, lag: foe.hp };
    this.hud.setVisible(true);
    this.hudName.setText(`Lv.${foe.level}  ${foe.name}`);
    this.hudElement.setTexture('element-' + foe.element);
    this.drawMeter();
    return Promise.resolve();
  }
  exitBattle() {
    this.clearFoeCue();
    if (this.battleMode?.obj) {
      const o = this.battleMode.obj;
      o.spr.setDisplaySize(1.5 * TILEPX * this.Z, 1.5 * TILEPX * this.Z);
      o.spr.setAlpha(1).clearTint();
    }
    this.battleMode = null;
    this.hud.setVisible(false);
  }
  foeScreen() {
    const bm = this.battleMode;
    const p = this.polarScreen(bm.sPx, this.rAt(state.y, bm.sPx));
    return { x: p.x + bm.fx.dx, y: p.y + bm.fx.dy, top: p.y - 1.9 * TILEPX * this.Z };
  }
  heroScreen() { return { x: this.char.x, y: this.char.y, top: this.char.y - 190 * CK * this.Z / 0.21 }; }
  drawMeter() {
    if (!this.battleMode) return;
    const foe = this.battleMode.foe;
    const fp = this.foeScreen();
    const Z = this.Z;
    const x = fp.x - 29 * Z, y = fp.top - 34 * Z;
    this.hudName.setPosition(fp.x, y - 2);
    const part = (img, value) => {
      img.setPosition(x + 3 * Z, y + 3 * Z).setDisplaySize(46 * Z, 5 * Z * 1.6);
      img.setVisible(value > 0);
      img.setCrop(0, 0, img.width * Phaser.Math.Clamp(value / foe.hp, 0, 1), img.height);
    };
    this.hudTrack.setPosition(x, y).setDisplaySize(52 * Z, 11 * Z * 1.6);
    this.hudFill.setTexture(this.meter.fill > foe.hp * .3 ? 'fx-health-fill' : 'fx-health-danger');
    part(this.hudLag, this.meter.lag > this.meter.fill ? this.meter.lag : 0);
    part(this.hudFill, this.meter.fill);
    this.hudElement.setPosition(x + 58 * Z, y + 6 * Z).setDisplaySize(13 * Z, 13 * Z);
  }
  updateBattleHud() { this.drawMeter(); if (this.foeCue) this.positionFoeCue(); }
  arenaCall(name, ...args) { const m = this['a_' + name]; return m ? m.apply(this, args) : Promise.resolve(); }
  tw(config) { return new Promise(resolve => this.tweens.add({ ...config, onComplete: resolve })); }
  bFloat(x, y, value, color = '#fff0ac') {
    const label = this.add.text(x, y, value, {
      fontFamily: 'sans-serif', color, fontSize: '19px', fontStyle: 'bold', stroke: '#27313e', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(45);
    this.tw({ targets: label, y: y - 26 * this.Z, alpha: 0, delay: 340, duration: 490 }).then(() => label.destroy());
  }
  burstAt(x, y, style, amount) {
    const art = { math: 'fx-burst-fire', english: 'fx-burst-water', japanese: 'fx-burst-leaf', guard: 'fx-burst-guard' }[style] || 'fx-hit';
    const impact = this.add.image(x, y, art).setDepth(42);
    impact.setDisplaySize(34 * this.Z, 34 * this.Z);
    this.tw({ targets: impact, scaleX: impact.scaleX * 2.1, scaleY: impact.scaleY * 2.1, alpha: 0, duration: 310, ease: 'Quad.easeOut' }).then(() => impact.destroy());
    const pic = style === 'english' ? 'fx-droplet' : style === 'japanese' ? 'fx-leaf' : 'fx-spark';
    for (let i = 0; i < amount; i++) {
      const angle = i * Math.PI * 2 / amount + Math.random() * .25;
      const distance = (13 + Math.random() * 39) * this.Z;
      const particle = this.add.image(x, y, pic).setDepth(42).setRotation(angle);
      const s = (3 + (i % 3)) * this.Z * 1.6;
      particle.setDisplaySize(s, s);
      this.tw({ targets: particle, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance,
        angle: particle.angle + 60, alpha: 0, duration: 250 + (i % 5) * 48, ease: 'Cubic.easeOut' }).then(() => particle.destroy());
    }
  }
  async projectileFx(fromPt, toPt, style, fromEnemy, variant) {
    const wave = variant === 'wave';
    const art = wave ? 'fx-water' : ({ math: 'fx-fire', english: 'fx-water', japanese: 'fx-leaf' }[style] || 'fx-hit');
    const size = (wave ? 46 : fromEnemy ? 20 : 27) * this.Z;
    const orb = this.add.image(fromPt.x, fromPt.y, art).setDepth(43).setFlipX(!fromEnemy);
    orb.setDisplaySize(size, wave ? size * 0.66 : size);
    await this.tw({ targets: orb, x: toPt.x, y: toPt.y, duration: 250, ease: 'Cubic.easeIn' });
    orb.destroy();
  }
  foePoint() { const f = this.foeScreen(); return { x: f.x, y: f.y - 95 * this.Z }; }
  heroPoint() { const h = this.heroScreen(); return { x: h.x, y: h.y - 95 * this.Z }; }

  async a_strike({ fromEnemy = false, subject = 'math', amount, weak = false, critical = false, gearBonus = 0, instant = false,
    enemyStyle = 'hit', projectile, charged = false, quake = 0 }) {
    if (!this.battleMode) return;
    const bm = this.battleMode;
    const style = fromEnemy ? enemyStyle : subject;
    const fromPt = fromEnemy ? this.foePoint() : this.heroPoint();
    const toPt = fromEnemy ? this.heroPoint() : this.foePoint();
    if (fromEnemy && charged) this.clearFoeCue();
    bm.acting = fromEnemy;
    if (!fromEnemy) {
      this.playSound('cast', bridge.muted);
      this.handBoost = -1.7;
      this.tweens.add({ targets: this, handBoost: 0, duration: 420, ease: 'Quad.easeOut' });
      const ring = this.add.image(fromPt.x, fromPt.y, style === 'english' ? 'fx-ripple' : 'fx-ring').setDepth(41).setAlpha(0.84);
      ring.setDisplaySize(50 * this.Z, 37 * this.Z);
      await this.tw({ targets: ring, scaleX: ring.scaleX * .35, scaleY: ring.scaleY * .35, duration: 255, ease: 'Quad.easeIn' });
      ring.destroy();
    } else {
      this.burstAt(fromPt.x, fromPt.y, style, 8);
    }
    await this.projectileFx(fromPt, toPt, style, fromEnemy, projectile);
    const major = instant || critical || quake > 0;
    if (fromEnemy && quake && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.cameras.main.shake(155, quake, true);
    }
    this.playSound(instant || critical ? 'hit-critical' : weak ? 'hit-weak' : 'hit', bridge.muted);
    this.burstAt(toPt.x, toPt.y, style, major ? 35 : weak ? 27 : 18);
    await wait(major ? 104 : weak ? 78 : 56);
    const recoil = (major ? 9 : weak ? 7 : 5) * this.Z * (fromEnemy ? -1 : 1);
    if (fromEnemy) {
      await this.tw({ targets: this.charFx, dx: recoil, alpha: 1, duration: 100, yoyo: true });
      this.charFx.dx = 0;
    } else {
      await this.tw({ targets: bm.fx, dx: recoil, duration: 100, yoyo: true });
      bm.fx.dx = 0;
    }
    this.bFloat(toPt.x, toPt.y - 20 * this.Z, instant ? 'いちげき！' : `−${amount}`,
      critical ? '#ffde91' : weak ? '#a8fff4' : gearBonus ? '#bcf4db' : fromEnemy ? '#ffc1a3' : '#fff0a0');
    bm.acting = false;
  }
  a_showEnemyHp(hp) {
    if (!this.battleMode) return Promise.resolve();
    const damaged = hp < this.meter.fill;
    this.tweens.killTweensOf(this.meter);
    if (!damaged) this.meter.lag = hp;
    this.tweens.add({ targets: this.meter, fill: hp, duration: 178, ease: 'Quad.easeOut', onUpdate: () => this.drawMeter() });
    if (damaged) this.tweens.add({ targets: this.meter, lag: hp, delay: 165, duration: 275, ease: 'Cubic.easeOut', onUpdate: () => this.drawMeter() });
    return Promise.resolve();
  }
  positionFoeCue() {
    if (!this.foeCue || !this.battleMode) return;
    const f = this.foePoint();
    this.foeCue.setPosition(f.x, f.y + 26 * this.Z);
  }
  async a_prepareFoe(tint) {
    if (!this.battleMode) return;
    this.clearFoeCue();
    const ring = this.add.image(0, 2, this.battleMode.foe.element === 'water' ? 'fx-ripple' : 'fx-ring');
    ring.setDisplaySize(52 * this.Z, 24 * this.Z);
    const base = { x: ring.scaleX, y: ring.scaleY };
    const sparks = Array.from({ length: 8 }, () => {
      const s = this.add.image(0, 0, 'fx-spark'); s.setDisplaySize(6 * this.Z, 6 * this.Z); return s;
    });
    this.foeCue = this.add.container(0, 0, [ring, ...sparks]).setDepth(24);
    this.foeCueSparks = sparks; this.foeCueRing = ring; this.foeCueBase = base;
    const pulse = { value: 0 };
    const repaint = () => {
      const step = pulse.value;
      ring.setScale(base.x * (1.05 - .22 * step), base.y * (1.05 - .22 * step)).setAlpha(.82 - .28 * step);
      sparks.forEach((spark, index) => {
        const angle = index * Math.PI / 4 + step * Math.PI / 2;
        spark.setPosition(Math.cos(angle) * (30 - 13 * step) * this.Z, Math.sin(angle) * (22 - 10 * step) * this.Z - 16 * this.Z)
          .setRotation(angle).setAlpha(Math.sin(step * Math.PI) * .76 + .16);
      });
    };
    repaint();
    this.positionFoeCue();
    this.foeCueTween = this.tweens.add({ targets: pulse, value: 1, duration: 530, repeat: -1, onUpdate: repaint });
    if (this.battleMode.obj) this.battleMode.obj.spr.setTint(tint);
    this.playSound('cast', bridge.muted);
    await wait(360);
  }
  clearFoeCue() {
    if (this.foeCueTween) this.foeCueTween.stop();
    if (this.foeCue) this.foeCue.destroy();
    this.foeCue = null; this.foeCueTween = null;
    if (this.battleMode?.obj) this.battleMode.obj.spr.clearTint();
  }
  async a_recoverFoe(amount) {
    if (!this.battleMode) return;
    const f = this.foePoint();
    this.playSound('guard', bridge.muted);
    this.burstAt(f.x, f.y, 'japanese', 24);
    this.bFloat(f.x, f.y - 24 * this.Z, `＋${amount}`, '#d8ffb2');
    await wait(220);
  }
  a_cueGuard() {
    this.playSound('guard-ready', bridge.muted);
    const h = this.heroPoint();
    const shimmer = this.add.image(h.x, h.y, 'fx-barrier').setDepth(41).setAlpha(0.35);
    shimmer.setDisplaySize(62 * this.Z, 62 * this.Z);
    this.tw({ targets: shimmer, alpha: 0, scaleX: shimmer.scaleX * 1.25, scaleY: shimmer.scaleY * 1.25, duration: 380 }).then(() => shimmer.destroy());
    return Promise.resolve();
  }
  async a_guardLabel(success) {
    const h = this.heroScreen();
    const label = this.add.text(h.x, h.top - 6, success ? 'ガードせいこう！' : 'ガードしっぱい！', {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: success ? '#c7fbff' : '#ffca9f',
      stroke: success ? '#1d3547' : '#462638', strokeThickness: 3,
    }).setOrigin(0.5, 1).setDepth(46);
    await this.tw({ targets: label, y: label.y - 18 * this.Z, alpha: 0, duration: TUNING.defenseResultMs, ease: 'Sine.easeOut' });
    label.destroy();
  }
  async a_guard(onBlock, incoming = {}) {
    if (!this.battleMode) return;
    const caption = this.a_guardLabel(true);
    const hp0 = this.heroPoint();
    const radius = 34 * this.Z;
    const barrier = this.add.image(hp0.x, hp0.y, 'fx-barrier').setDepth(43).setAlpha(0.4);
    barrier.setDisplaySize(radius * 0.9, radius * 0.9);
    await this.tw({ targets: barrier, displayWidth: radius * 2, displayHeight: radius * 2, alpha: 0.86, duration: 145, ease: 'Cubic.easeOut' });
    if (incoming.charged) this.clearFoeCue();
    this.battleMode.acting = true;
    const fp = this.foePoint();
    this.burstAt(fp.x, fp.y, incoming.style || 'hit', 8);
    const dx = fp.x - hp0.x, dy = fp.y - hp0.y;
    const k = radius / Math.max(radius, Math.hypot(dx, dy));
    const impact = { x: hp0.x + dx * k, y: hp0.y + dy * k };
    await this.projectileFx(fp, impact, incoming.style || 'hit', true, incoming.projectile);
    this.playSound('guard', bridge.muted);
    this.burstAt(impact.x, impact.y, 'guard', 28);
    this.bFloat(hp0.x, hp0.y - 20 * this.Z, '0', '#b7f9eb');
    onBlock();
    await Promise.all([
      this.tw({ targets: barrier, displayWidth: radius * 2.44, displayHeight: radius * 2.44, alpha: 0, duration: 460, ease: 'Quad.easeOut' }),
      caption,
    ]);
    barrier.destroy();
    this.battleMode.acting = false;
  }
  async a_heal(amount, critical = false, gearBonus = 0) {
    const h = this.heroPoint();
    this.playSound('guard', bridge.muted);
    this.burstAt(h.x, h.y, 'guard', critical ? 34 : 20);
    this.bFloat(h.x, h.y - 26 * this.Z, `＋${amount}`, '#d7ffab');
    await this.tw({ targets: this.char, alpha: 0.72, duration: 180, yoyo: true });
    this.char.setAlpha(1);
  }
  a_showSkillIcon(id) {
    const h = this.heroScreen();
    const icn = this.add.image(h.x, h.top - 8, `skill-${id}-icon`).setDepth(46).setAlpha(0.75);
    icn.setDisplaySize(30 * this.Z, 30 * this.Z);
    this.tw({ targets: icn, y: icn.y - 4, displayWidth: 40 * this.Z, displayHeight: 40 * this.Z, alpha: 1, duration: 142, ease: 'Back.easeOut' })
      .then(() => this.tw({ targets: icn, y: icn.y - 10, alpha: 0, delay: 210, duration: 240, ease: 'Sine.easeIn' }))
      .then(() => icn.destroy());
    return Promise.resolve();
  }
  async a_victory({ gold, exp }) {
    if (!this.battleMode) return;
    this.clearFoeCue();
    this.playSound('win', bridge.muted);
    const f = this.foePoint();
    this.burstAt(f.x, f.y, 'math', 24);
    this.bFloat(f.x, f.y - 16 * this.Z, `+${gold}G`);
    if (exp) this.bFloat(f.x - 50 * this.Z, f.y + 4, `+${exp} EXP`, '#bcf4db');
    await this.tw({ targets: this.battleMode.fx, alpha: 0.03, dy: 8 * this.Z, duration: 380 });
  }
}

showTitle();

new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'canvas',
  scale: { mode: Phaser.Scale.RESIZE, parent: 'canvas', width: '100%', height: '100%' },
  scene: [Game],
  backgroundColor: '#f7f3e7',
});
