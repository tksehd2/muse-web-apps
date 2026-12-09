// study-rpg reboot: doodle circular-planet side view (Phaser WEBGL)
// One planet loaded at a time. Travel = load destination, then travel animation.
const SPEED = 265;

const PLANETS = {
  drawer: {
    name: '서랍 속 행성', R: 2600, disc: 'disc-drawer',
    spawn: 0,
    props: [
      { key: 'house', s: -520, w: 250 },
      { key: 'shop', s: 470, w: 235 },
      { key: 'signpost', s: 130, w: 74 },
    ],
    npcs: [{ key: 'npc-eraser', s: -330, w: 92, name: '지우개짱', line: '연필군! 오늘도 공부하러 왔구나? 테이프 길을 따라가면 다른 행성에도 갈 수 있대!' }],
    // foe values from old content/residents.js field templates (droplet: level 1, power 5, gold 6, exp 5);
    // hp keeps the prototype meaning: number of hits to defeat.
    monsters: [{ s: 980, range: 150, hp: 2, name: '몬스터', level: 1, power: 5, gold: 6, exp: 5, element: 'water' }],
    tapes: [{ s: 1560, to: 'mint', label: '별무늬 테이프' }],
    sign: '← 내 집 · 문구점 →   숲 입구(공사중) · 테이프 길 → 다음 행성',
  },
  mint: {
    name: '민트 행성', R: 1450, disc: 'disc-mint',
    spawn: 0,
    props: [{ key: 'signpost', s: 170, w: 74 }],
    npcs: [],
    monsters: [],
    tapes: [{ s: -140, to: 'drawer', label: '별무늬 테이프' }],
    sign: '공사 중인 행성이야. 다음에 풍성해질 거야! 테이프 길 → 서랍 속 행성',
  },
};

// pencil parts: centers measured in the 700x900 design crop, anchor (337,850)
const PARTS = {
  body:  { key: 'pbody',  x: 0,    y: -79,  ox: 0.5, oy: 1.0 },
  handL: { key: 'phandL', x: -242, y: -401, ox: 0.5, oy: 0.5 },
  handR: { key: 'phandR', x: 239,  y: -401, ox: 0.5, oy: 0.5 },
  footL: { key: 'pfootL', x: -96,  y: -50,  ox: 0.5, oy: 0.5 },
  footR: { key: 'pfootR', x: 131,  y: -48,  ox: 0.5, oy: 0.5 },
};
const CK = 0.21; // character scale (crop units -> screen via container scale)

// terrain undulation: planet-local surface height, periodic in theta (gentle hills on the rim band)
function terrainH(th) {
  return 26 * Math.sin(3 * th + 1.7) + 15 * Math.sin(7 * th + 0.4) + 7 * Math.sin(13 * th + 4.1);
}
function terrainSlope(th, R) { // dh/ds at angle th
  return (78 * Math.cos(3 * th + 1.7) + 105 * Math.cos(7 * th + 0.4) + 91 * Math.cos(13 * th + 4.1)) / R;
}

// =====================================================================
// Ported systems — adapted from old-source/src/{rules,equipment,housing}.js
// and content/{shops,residents}.js. Values and rules are the old game's;
// only UI text is localized to Korean (build convention from stages 1-2).
// =====================================================================
const STORAGE_KEY = 'toyosu-quiz-rpg-v1'; // old rules.js

const ELEMENTS = Object.freeze({
  fire: { label: '불', accent: '#ff9267', beats: 'grass' },
  water: { label: '물', accent: '#70c8fc', beats: 'fire' },
  grass: { label: '풀', accent: '#a5e487', beats: 'water' },
});
const SUBJECTS = Object.freeze({
  math: { label: '산수', element: 'fire', starter: 'spark' },
  english: { label: '영어', element: 'water', starter: 'wave' },
  japanese: { label: '국어', element: 'grass', starter: 'petal' },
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
const SKILL_BY_ID = Object.fromEntries(SKILLS.map(s => [s.id, s]));

// --- equipment.js ---
const GEAR_SLOTS = Object.freeze({ weapon: '무기', head: '머리', body: '몸' });
const GEAR_GRADES = ['아주 조금', '조금', '', '크게', '아주 크게'];
const GEAR_FAMILIES = [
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
const GEAR_PRICES = [8, 15, 24, 34, 45];
const GEAR = Object.freeze(GEAR_FAMILIES.flatMap(({ id, ...family }) => GEAR_PRICES.map((price, index) =>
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
const GEAR_ELEMENT_NAMES = { fire: '불', water: '물', grass: '풀' };
function gearDescription(item) { // equipment.js gearDescription, Korean UI text
  const how = GEAR_GRADES[item.grade - 1];
  const element = GEAR_ELEMENT_NAMES[item.element];
  const phrases = {
    attack: ['공격 데미지가', '늘어난다'],
    elementAttack: [`${element} 속성 공격 데미지가`, '늘어난다'],
    critical: ['크리티컬이', '나오기 쉬워진다'],
    instant: ['한 방에 이길 확률이', '늘어난다'],
    hp: ['최대 HP가', '늘어난다'],
    heal: ['회복량이', '늘어난다'],
    guard: ['받는 데미지가', '줄어든다'],
    elementGuard: [`${element} 속성 데미지가`, '줄어든다'],
  };
  return [phrases[item.effect][0], how, phrases[item.effect][1]].filter(Boolean).join(' ');
}

// --- housing.js ---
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
const DECOR_GIFT = ['N', 'SR', 'SSSR'];
const decorZeros = () => Object.fromEntries(RARITIES.map(rank => [rank, 0]));
function newHousing() {
  return { homes: [STARTER_HOME], items: {}, placed: {}, cosmetic: null, wins: 0, tutorial: 0, due: 5, pity: decorZeros(), found: [] };
}
const _count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const _homeKey = key => typeof key === 'string' && /^[a-z][a-z0-9-]*$/.test(key) && !Object.hasOwn(Object.prototype, key);
const _knownDecor = id => typeof id === 'string' && Object.hasOwn(DECOR_BY_ID, id);
const _coordinate = value => Number.isSafeInteger(value);
function housingFrom(value) {
  const state = newHousing();
  state.homes = [...new Set([STARTER_HOME, ...(Array.isArray(value?.homes) ? value.homes.filter(_homeKey) : [])])];
  for (const item of DECOR) {
    const amount = _count(value?.items?.[item.id]);
    if (amount) state.items[item.id] = item.cosmetic ? 1 : amount;
  }
  for (const home of state.homes) if (Array.isArray(value?.placed?.[home])) {
    state.placed[home] = value.placed[home].filter(item => _knownDecor(item?.id) && !DECOR_BY_ID[item.id].cosmetic &&
      _coordinate(item.x) && _coordinate(item.y)).map(({ id, x, y }) => ({ id, x, y }));
  }
  if (_knownDecor(value?.cosmetic) && DECOR_BY_ID[value.cosmetic].cosmetic && state.items[value.cosmetic]) state.cosmetic = value.cosmetic;
  state.wins = _count(value?.wins);
  state.tutorial = Math.min(DECOR_GIFT.length, _count(value?.tutorial));
  state.due = _count(value?.due) || 5;
  state.found = Array.isArray(value?.found) ? RARITIES.filter(rank => value.found.includes(rank)) : [];
  for (const rank of RARITIES) state.pity[rank] = Math.min(LOOT[rank][1], _count(value?.pity?.[rank]));
  return state;
}
function _randomRank(rng) {
  let roll = rng();
  for (const rank of HIGH_FIRST) {
    if (roll < LOOT[rank][0]) return rank;
    roll -= LOOT[rank][0];
  }
}
function _giveDecor(housing, item, houseLoot) {
  if (item.cosmetic && housing.items[item.id]) return false;
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  if (!item.cosmetic && !housing.found.includes(item.rarity)) housing.found.push(item.rarity);
  houseLoot.push(item.id);
  return true;
}
function awardDecor(housing, rng = Math.random) {
  housing.wins++;
  const houseLoot = [];
  const natural = _randomRank(rng);
  const teaching = housing.tutorial < DECOR_GIFT.length;
  if (!teaching) for (const rank of RARITIES) housing.pity[rank] = Math.min(LOOT[rank][1], housing.pity[rank] + 1);
  const highest = HIGH_FIRST.find(rank => rank === natural || housing.pity[rank] >= LOOT[rank][1]);
  if (highest) {
    const options = DECOR.filter(item => item.rarity === highest && (!item.cosmetic || !housing.items[item.id]));
    const picked = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    if (_giveDecor(housing, picked, houseLoot) && !teaching) housing.pity[highest] = 0;
  }
  if (teaching) {
    const rank = DECOR_GIFT[housing.tutorial];
    const appeared = houseLoot.some(id => DECOR_BY_ID[id].rarity === rank && !DECOR_BY_ID[id].cosmetic);
    if (housing.wins >= housing.due || (appeared && (housing.tutorial > 0 || housing.wins >= 3))) {
      if (!housing.found.includes(rank)) _giveDecor(housing, DECOR.find(item => item.rarity === rank && !item.cosmetic), houseLoot);
      housing.tutorial++;
      housing.due = housing.wins + 10;
    }
  }
  return houseLoot;
}
const placementsFor = (housing, home) => housing?.placed?.[home] ?? [];
const inPlacement = (area, x, y) => !!area && _coordinate(x) && _coordinate(y) &&
  x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;
function furnitureAt(housing, home, x, y) {
  return placementsFor(housing, home).find(item => inPlacement({ ...DECOR_BY_ID[item.id], x: item.x, y: item.y }, x, y));
}
function placeFurniture(housing, home, area, id, x, y) {
  if (!housing.homes.includes(home) || !_knownDecor(id) || !housing.items[id] || DECOR_BY_ID[id].cosmetic) return false;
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
  if (id !== null && (!_knownDecor(id) || !DECOR_BY_ID[id].cosmetic || !housing.items[id])) return false;
  housing.cosmetic = id;
  return true;
}
// home room interior bounds (content/room-layouts.js, theme 'home': left 8, top 5, right 15, bottom 13)
const HOME_AREA = Object.freeze({ x: 8, y: 5, width: 15 - 8 + 1, height: 13 - 5 + 1 });

// --- content/shops.js roles (stock is derived per role like old main.js openShop) ---
const SHOP_ROLES = Object.freeze({
  head: { label: '모자', type: 'gear' },
  body: { label: '옷', type: 'gear' },
  weapon: { label: '무기', type: 'gear' },
  english: { label: '영어 스킬', type: 'skill' },
  math: { label: '산수 스킬', type: 'skill' },
  japanese: { label: '국어 스킬', type: 'skill' },
});

// --- rules.js ---
const DEFAULT_NAME = 'ぼうけんしゃ';
const APPEARANCES = ['male', 'female'];
function cleanHeroName(value) {
  if (typeof value !== 'string') return '';
  const name = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  return Array.from(name).slice(0, 12).join('');
}
const pickInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const maxHp = level => 32 + (level - 1) * 8;
const playerMaxHp = player => equipmentValue(maxHp(player.level), gearEffects(player, 'hp'));
const expForNext = level => 12 + (level - 1) * 8;
function freshSave(subject = null, identity = {}) {
  const starterSubject = Object.hasOwn(SUBJECTS, subject) ? subject : null;
  const starter = starterSubject ? SUBJECTS[starterSubject].starter : null;
  return {
    version: 3, map: 'street', x: 10, y: 8, facing: 'up', hp: maxHp(1), level: 1, exp: 0, gold: 0, steps: 0,
    name: cleanHeroName(identity.name) || DEFAULT_NAME,
    appearance: APPEARANCES.includes(identity.appearance) ? identity.appearance : 'male',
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
  try { storage.setItem(STORAGE_KEY, JSON.stringify(save)); return true; } catch { return false; }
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
function _nextLoadout(save, slot, id) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= save.loadout.length || !hasSkill(save, id)) return null;
  const next = save.loadout.slice();
  const previous = next.indexOf(id);
  if (previous !== -1) next[previous] = next[slot];
  next[slot] = id;
  return next.some(skill => SKILL_BY_ID[skill]?.kind === 'attack') ? next : null;
}
const canEquipSkill = (save, slot, id) => _nextLoadout(save, slot, id) !== null;
function equipSkill(save, slot, id) {
  const next = _nextLoadout(save, slot, id);
  if (!next) return false;
  save.loadout = next;
  return true;
}
function recordMiss(save, quiz, selected) {
  const note = { ...quiz, selected, at: Date.now() };
  delete note.options;
  save.notes.unshift(note);
  return note;
}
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
function incomingDamageFor(player, value, element) {
  return equipmentValue(value, gearEffects(player, 'guard', element), true);
}
const skillDetail = skill => `${skill.kind === 'heal' ? '회복' : '위력'} ${skill.value}`;

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    const A = 'assets/';
    ['house', 'shop', 'signpost', 'monster', 'npc-eraser', 'disc-drawer', 'disc-mint', 'sky', 'tape', 'far', 'icon-battle'].forEach(k => this.load.image(k, A + k + '.png'));
    Object.values(PARTS).forEach(p => this.load.image(p.key, A + 'part-pencil-' + p.key.slice(1) + '.png'));
  }

  create() {
    this.W = this.scale.width; this.H = this.scale.height;
    this.AX = this.W / 2; this.AY = this.H - 64;
    this.scale.on('resize', gameSize => {
      this.W = gameSize.width; this.H = gameSize.height;
      this.AX = this.W / 2; this.AY = this.H - 64;
      this.layoutDynamic();
    });
    if (window.__input) window.__input.onInteract = () => this.onInteract();
    this.drawPaper();
    this.makeSkyFx();
    this.world = this.add.container(0, 0);
    this.makeChar();
    this.makeParticles();
    this.state = 'play';
    this.vel = 0; this.stepAcc = 0; this.skidCd = 0; this.camLift = 0; this.lean = 0;
    this.inputState = { dir: 0 };
    this.bindKeys();
    // real player state: old rules.js save format in localStorage, auto-loaded.
    let sv = readSave(window.localStorage);
    if (!sv.starterSubject) { // no character yet in this build: start as the math hero (battles are math)
      sv = freshSave('math', { name: '연필군' });
      writeSave(window.localStorage, sv);
    }
    if (sv.hp <= 0) sv.hp = playerMaxHp(sv); // old main.js boot rule: revive with full HP
    this.save = sv;
    if (window.__input) window.__input.onMenu = () => this.toggleMenu();
    const loadingLabel = document.getElementById('loading-label');
    if (loadingLabel) loadingLabel.remove(); // assets are in: hide the DOM loading label
    this.syncHud();
    this.loadPlanet('drawer', PLANETS.drawer.spawn);
    window.__game = {
      get s() { return Math.round(this_s.s); },
      get planet() { return this_s.planetId; },
      get phi() { return +this_s.phiD.toFixed(3); },
      get charX() { return Math.round(this_s.char.x); },
      travel: id => this_s.startTravel(id),
    };
    const this_s = this;
  }

  // old main.js persist(): write the save, then refresh the status toolbar
  persist() {
    writeSave(window.localStorage, this.save);
    this.syncHud();
  }
  syncHud() {
    if (!window.__hud || !this.save) return;
    window.__hud.set({
      hp: this.save.hp, hpMax: playerMaxHp(this.save),
      exp: this.save.exp, expMax: expForNext(this.save.level),
      gold: this.save.gold,
    });
  }

  drawPaper() {
    this.skyImg = this.add.image(0, 0, 'sky').setOrigin(0, 0).setDisplaySize(this.W, this.H).setDepth(-3);
  }

  // parallax sky layer + next-planet silhouette (presentation only)
  makeSkyFx() {
    this.farA = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farB = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farA.setDisplaySize(this.W, this.W * 316 / 1800);
    this.farB.setDisplaySize(this.W, this.W * 316 / 1800);
    this.farW = this.W;
    this.nextDisc = this.add.image(this.AX, 92, 'disc-mint').setDepth(-1).setAlpha(0).setScale(0.1).setTint(0x93a3b8);
  }

  updateSkyFx(t) {
    const span = this.farW;
    let off = (-(this.phiD * this.P.R) * 0.045 - t * 0.004) % span;
    if (off > 0) off -= span;
    this.farA.setX(off); this.farB.setX(off + span);
    const tape = this.tapeObjs && this.tapeObjs[0];
    if (tape && this.nextDisc) {
      const C = Math.PI * 2 * this.P.R;
      let d = (tape.s - this.s) % C;
      if (d > C / 2) d -= C; else if (d < -C / 2) d += C;
      const prox = Phaser.Math.Clamp(1 - Math.abs(d) / 1700, 0, 1);
      const targetA = prox * 0.5;
      this.nextDisc.setAlpha(this.nextDisc.alpha + (targetA - this.nextDisc.alpha) * 0.06);
      this.nextDisc.setPosition(Phaser.Math.Clamp(this.AX + d * 0.5, 100, this.W - 100), 92 + 8 * Math.sin(t / 900));
      this.nextDisc.setScale(0.07 + prox * 0.07);
    }
  }

  // footstep paper-scrap / dust particles (presentation only)
  makeParticles() {
    const pg = this.add.graphics();
    pg.fillStyle(0xfff6da, 1); pg.fillRect(0, 0, 7, 4); pg.generateTexture('scrap', 7, 4); pg.clear();
    pg.fillStyle(0xe9ddc2, 1); pg.fillCircle(4, 4, 4); pg.generateTexture('dust', 8, 8); pg.destroy();
    this.scrap = this.add.particles(0, 0, 'scrap', { speed: { min: 14, max: 58 }, angle: { min: 195, max: 345 }, scale: { start: 1, end: 0.35 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 280, max: 640 }, gravityY: 70, emitting: false }).setDepth(3);
    this.dust = this.add.particles(0, 0, 'dust', { speed: { min: 8, max: 32 }, angle: { min: 170, max: 370 }, scale: { start: 1, end: 2 }, alpha: { start: 0.5, end: 0 }, lifespan: { min: 300, max: 620 }, gravityY: -12, emitting: false }).setDepth(3);
  }

  // ---------- planet ----------
  loadPlanet(id, spawnS) {
    this.planetId = id;
    this.P = PLANETS[id];
    this.world.removeAll(true);
    if (this.tagObjs) this.tagObjs.forEach(tg => tg.destroy());
    this.tagObjs = [];
    const P = this.P, R = P.R;
    // the planet disc is scene-level (not in the rotating world container) so its rim can
    // be glued to the hero's feet every frame — see updateWorldTransform
    if (!this.discImg) this.discImg = this.add.image(0, 0, P.disc).setDepth(-1);
    this.discImg.setTexture(P.disc);
    this.propObjs = [];
    P.props.forEach(p => {
      const spr = this.add.image(0, 0, p.key).setOrigin(0.5, 1);
      spr.setScale(p.w / spr.width);
      this.placeOnSurface(spr, p.s, 6);
      this.world.add(spr); this.propObjs.push({ ...p, spr });
    });
    this.npcObjs = P.npcs.map(n => {
      const spr = this.add.image(0, 0, n.key).setOrigin(0.5, 1);
      spr.setScale(n.w / spr.width);
      this.world.add(spr);
      const tag = this.add.text(0, 0, '···', { fontSize: '26px', color: '#5b4632', fontStyle: 'bold' }).setOrigin(0.5, 1).setVisible(false).setDepth(15);
      this.tagObjs.push(tag);
      return { ...n, spr, tag, phase: Math.random() * 6 };
    });
    this.monObjs = P.monsters.map(m => {
      const spr = this.add.image(0, 0, 'monster').setOrigin(0.5, 1);
      spr.setScale(96 / spr.width);
      this.world.add(spr);
      const tag = this.add.image(0, 0, 'icon-battle').setOrigin(0.5, 1).setVisible(false).setDepth(15);
      tag.setDisplaySize(56, 56);
      this.tagObjs.push(tag);
      return { ...m, spr, tag, home: m.s, dir: 1, hp: m.hp, alive: true, phase: Math.random() * 6 };
    });
    this.tapeObjs = P.tapes.map(t => {
      const spr = this.add.image(0, 0, 'tape').setOrigin(0.5, 1);
      spr.setScale(560 / spr.height);
      this.placeOnSurface(spr, t.s, 4);
      this.world.add(spr);
      return { ...t, spr };
    });
    this.s = spawnS; this.phi = spawnS / R; this.phiD = this.phi;
    // area tag lives in the DOM shell: show the planet name, it fades out there (old-game behavior)
    if (window.__area) window.__area.show(P.name);
    const dest = P.tapes && P.tapes[0];
    if (dest && this.nextDisc) this.nextDisc.setTexture(PLANETS[dest.to].disc);
    this.updateWorldTransform();
  }

  placeOnSurface(spr, s, sink = 0) {
    const R = this.P.R, th = s / R, r = R + terrainH(th) - sink;
    spr.setPosition(r * Math.sin(th), -r * Math.cos(th));
    spr.setRotation(th);
  }

  updateWorldTransform() {
    this.world.setPosition(this.AX, this.AY + this.P.R + (this.camLift || 0));
    this.world.setRotation(-this.phiD);
    if (this.discImg && this.P) {
      const R = this.P.R;
      this.discImg.setDisplaySize(2 * R * 1.01, 2 * R * 1.01);
      // rim top == hero's feet: AY + 2 - terrainH(hero) + camLift
      this.discImg.setPosition(this.AX, this.AY + 2 + R + (this.camLift || 0) - terrainH(this.s / R));
      this.discImg.setRotation(-this.phiD);
    }
  }

  // re-layout everything that depends on the stage size
  layoutDynamic() {
    if (this.skyImg) this.skyImg.setDisplaySize(this.W, this.H);
    if (this.farA) {
      this.farA.setDisplaySize(this.W, this.W * 316 / 1800);
      this.farB.setDisplaySize(this.W, this.W * 316 / 1800);
      this.farW = this.W;
    }
    if (this.P) this.updateWorldTransform();
  }

  // ---------- character rig ----------
  makeChar() {
    this.char = this.add.container(this.AX, this.AY + 2);
    this.char.setScale(CK);
    this.parts = {};
    for (const [name, p] of Object.entries(PARTS)) {
      const spr = this.add.image(p.x, p.y, p.key).setOrigin(p.ox, p.oy);
      this.parts[name] = { spr, bx: p.x, by: p.y };
      this.char.add(spr);
    }
    // draw order: hands behind body? body first added = bottom; reorder: feet, hands, body on top
    this.char.bringToTop(this.parts.body.spr);
  }

  rigUpdate(t, moving, dir) {
    const P = this.parts;
    if (moving) {
      const ph = this.walkPhase;
      P.footL.spr.setPosition(P.footL.bx + 15 * Math.sin(ph), P.footL.by - 10 * Math.max(0, Math.sin(ph)));
      P.footR.spr.setPosition(P.footR.bx + 15 * Math.sin(ph + Math.PI), P.footR.by - 10 * Math.max(0, Math.sin(ph + Math.PI)));
      P.body.spr.setPosition(P.body.bx, P.body.by - 4 * Math.abs(Math.sin(ph)));
      P.body.spr.setRotation(0.038 * Math.sin(ph) + (this.lean || 0));
      P.handL.spr.setPosition(P.handL.bx - 11 * Math.sin(ph), P.handL.by + 2.5 * Math.sin(2 * ph));
      P.handL.spr.setRotation(0.12 * Math.sin(ph));
      P.handR.spr.setPosition(P.handR.bx + 11 * Math.sin(ph), P.handR.by + 2.5 * Math.sin(2 * ph + Math.PI));
      P.handR.spr.setRotation(-0.12 * Math.sin(ph));
    } else {
      const ph = t / 380;
      P.footL.spr.setPosition(P.footL.bx, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx, P.footR.by);
      P.body.spr.setPosition(P.body.bx, P.body.by + 3.5 * Math.sin(ph));
      P.body.spr.setRotation(0.01 * Math.sin(ph) + (this.lean || 0) * 0.4);
      P.handL.spr.setPosition(P.handL.bx, P.handL.by + 3 * Math.sin(ph + 0.8));
      P.handL.spr.setRotation(0.09 * Math.sin(ph + 0.8));
      P.handR.spr.setPosition(P.handR.bx, P.handR.by + 3 * Math.sin(ph + 0.8 + Math.PI));
      P.handR.spr.setRotation(-0.09 * Math.sin(ph + 0.8));
    }
  }

  // ---------- dialogue (DOM panel bridge) ----------
  showDialogue(name, text, onDone) {
    this.showDialogueLines([{ name, text }], onDone);
  }
  showDialogueLines(lines, onDone) {
    this.state = 'dialogue';
    window.__panel.showDialogue(lines, onDone || (() => { this.state = 'play'; }));
  }

  bindKeys() {
    this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,A,D,UP,SPACE,ENTER');
  }

  // ---------- interaction ----------
  near(list, tol) { return list.find(o => Math.abs(o.s - this.s) < tol); }

  // every interactable in range, nearest first — shared by onInteract and the ready light.
  // (fixed priority let the eraser NPC, whose range reaches the house doorway, hijack it.)
  nearestTarget() {
    const cands = [];
    const push = (list, tol, kind) => list.forEach(o => {
      const d = Math.abs(o.s - this.s);
      if (d < tol) cands.push({ d, kind, o });
    });
    push(this.npcObjs, 200, 'npc');
    this.propObjs.forEach(pr => {
      if (pr.key !== 'house' && pr.key !== 'shop') return;
      const d = Math.abs(pr.s - this.s);
      if (d < 200) cands.push({ d, kind: pr.key, o: pr });
    });
    this.monObjs.forEach(m => {
      if (!m.alive) return;
      const d = Math.abs(m.s - this.s);
      if (d < 150) cands.push({ d, kind: 'monster', o: m });
    });
    push(this.tapeObjs, 230, 'tape');
    cands.sort((a, b) => a.d - b.d);
    return cands[0] || null;
  }

  onInteract() {
    if (this.state === 'dialogue') { window.__panel.advanceDialogue(); return; }
    if (this.state !== 'play') return;
    const target = this.nearestTarget();
    if (target) {
      if (target.kind === 'npc') this.showDialogue(target.o.name, target.o.line);
      else if (target.kind === 'house') this.openHousing();
      else if (target.kind === 'shop') this.openShop();
      else if (target.kind === 'monster') this.startBattle(target.o);
      else if (target.kind === 'tape') this.startTravel(target.o.to);
      return;
    }
    if (Math.abs(130 - this.s) < 120 && this.planetId === 'drawer' || Math.abs(170 - this.s) < 120 && this.planetId === 'mint') {
      this.showDialogue('표지판', this.P.sign); return;
    }
  }

  // ---------- battle (DOM panel: problem + choices, old-game structure) ----------
  startBattle(mon) {
    this.state = 'battle';
    this.battleMon = mon;
    this.battleBusy = false;
    this.problem = this.genProblem();
    window.__panel.showBattle({
      title: `${mon.name}와의 배틀`,
      question: this.problem.q,
      choices: this.makeChoices(this.problem.v),
      skills: [],
      onPick: val => this.pickAnswer(val),
    });
  }
  genProblem() {
    const a = 2 + Math.floor(Math.random() * 8), b = 1 + Math.floor(Math.random() * 9);
    return Math.random() < 0.5 ? { q: `${a} + ${b} = ?`, v: a + b } : { q: `${a + b} − ${b} = ?`, v: a };
  }
  makeChoices(v) {
    const set = new Set([v]);
    const cands = [];
    if (v >= 10) cands.push(parseInt(String(v).split('').reverse().join(''), 10)); // digit swap
    cands.push(v + 1, v - 1, v + 2, v - 2, v + 10, v - 10, v + 3, v - 3, v + 11, v + 20);
    Phaser.Utils.Array.Shuffle(cands);
    for (const c of cands) {
      if (set.size >= 4) break;
      if (c >= 0 && !set.has(c)) set.add(c);
    }
    let extra = 4;
    while (set.size < 4) { if (!set.has(v + extra)) set.add(v + extra); extra += 1; }
    return Phaser.Utils.Array.Shuffle([...set]);
  }
  nextProblem() {
    this.problem = this.genProblem();
    window.__panel.battleNext(this.problem.q, this.makeChoices(this.problem.v));
  }
  pickAnswer(val) {
    if (this.state !== 'battle' || this.battleBusy) return;
    const mon = this.battleMon;
    if (val === this.problem.v) {
      mon.hp -= 1;
      this.tweens.add({ targets: this.char, x: this.char.x + (mon.s > this.s ? 46 : -46), duration: 130, yoyo: true });
      this.parts.handR.spr.setRotation(-1.9);
      this.time.delayedCall(140, () => this.parts.handR.spr.setRotation(0));
      mon.spr.setTintFill(0xffffff);
      this.time.delayedCall(150, () => mon.spr.clearTint());
      if (mon.hp <= 0) {
        mon.alive = false;
        this.tweens.add({ targets: mon.spr, scaleX: 0.05, scaleY: 0.05, alpha: 0, duration: 350 });
        // old winBattle(): rewardFor (gold/exp/level-up) + awardDecor (housing loot), then result
        const reward = rewardFor(this.save, mon);
        const decor = awardDecor(this.save.housing);
        this.persist();
        const lines = [
          { name: '', text: '몬스터를 물리쳤다!' },
          { name: '', text: `+${reward.gold} G · +${reward.exp} EXP` },
        ];
        if (reward.levelUp) lines.push({ name: '', text: `레벨 ${this.save.level}으로 올랐다! 최대 HP가 ${playerMaxHp(this.save)}이 됐다.` });
        decor.forEach(id => lines.push({ name: '', text: `가구 「${DECOR_BY_ID[id].name}」을(를) 손에 넣었다!` }));
        this.showDialogueLines(lines);
      } else {
        this.battleBusy = true;
        window.__panel.battleFeedback(`맞혔다! 몬스터 체력 ${mon.hp} 남음. 다음 문제!`);
        window.__panel.battleLock(true);
        this.time.delayedCall(700, () => { this.battleBusy = false; this.nextProblem(); });
      }
    } else {
      // old submitAttack() wrong branch: record the miss, the foe counterattacks
      // (takeHit with foe.power through guard effects), then the battle note shows.
      window.__panel.battleShake();
      const note = recordMiss(this.save, { question: this.problem.q, answer: String(this.problem.v), explanation: '' }, String(val));
      this.battleBusy = true;
      window.__panel.battleLock(true);
      const dmg = incomingDamageFor(this.save, mon.power, mon.element);
      window.__panel.battleFeedback(`틀렸어! 상대의 반격이 온다!`);
      this.tweens.add({ targets: this.char, x: this.char.x + (mon.s > this.s ? -26 : 26), duration: 120, yoyo: true, delay: 250 });
      this.time.delayedCall(600, () => {
        this.save.hp = Math.max(0, this.save.hp - dmg);
        this.persist();
        window.__panel.battleNote(
          { question: note.question, selected: note.selected, answer: note.answer, explanation: note.explanation },
          () => {
            this.battleBusy = false;
            if (this.save.hp <= 0) this.defeatFlow();
            else this.nextProblem();
          });
      });
    }
  }

  // old continueBattle()/returnToTown() defeat branch: message, then revive at home with full HP
  defeatFlow() {
    this.battleMon = null;
    this.showDialogueLines([
      { name: '', text: '힘을 다했다…' },
      { name: '', text: '가까운 내 집으로 돌아가자.' },
    ], () => {
      this.save.hp = playerMaxHp(this.save);
      this.loadPlanet('drawer', -520); // in front of My Home on the drawer planet
      this.persist();
      this.state = 'play';
    });
  }

  // ---------- menu (old panels.menu + main.js menu commands) ----------
  toggleMenu() {
    if (this.state === 'play') this.openMenu();
    else if (this.state === 'menu' || this.state === 'shop' || this.state === 'housing') this.closePanel();
  }
  closePanel() {
    window.__panel.showWalk();
    this.state = 'play';
  }
  openMenu() {
    this.state = 'menu';
    const s = this.save;
    const eq = slot => GEAR_BY_ID[s.equipped[slot]]?.name ?? '없음';
    window.__panel.showMenu({
      values: [`레벨 ${s.level}`, `경험치 ${s.exp}/${expForNext(s.level)}`, `골드 ${s.gold} G`],
      stats: [
        `HP ${s.hp}/${playerMaxHp(s)}`,
        `장비: 무기 ${eq('weapon')} · 머리 ${eq('head')} · 몸 ${eq('body')}`,
        `보유 스킬 ${s.ownedSkills.length}개 · 오답 노트 ${s.notes.length}개`,
        `전투 승리 ${s.housing.wins}회 · 가구 ${Object.keys(s.housing.items).length}종류`,
      ],
      saveNote: '저장: 이 브라우저에 자동 저장',
      hasCosmetic: !!s.housing.items['magic-circle'],
      actions: [
        { cmd: 'loadout', label: '스킬 교체' },
        { cmd: 'equipment', label: '장비' },
        { cmd: 'review', label: '오답 노트' },
        { cmd: 'sound', label: s.muted ? '소리: 끔' : '소리: 켬' },
        { cmd: 'close', label: '돌아가기', primary: true },
      ],
      onAction: cmd => this.menuAction(cmd),
    });
  }
  menuAction(cmd) {
    if (cmd === 'summary') return; // the bridge toggles the stats block locally
    if (cmd === 'close') { this.closePanel(); return; }
    if (cmd === 'sound') { this.save.muted = !this.save.muted; this.persist(); this.openMenu(); return; }
    if (cmd === 'cosmetics') { this.openCosmetics(); return; }
    if (cmd === 'loadout') { this.openLoadout(); return; }
    if (cmd === 'equipment') { this.openEquipment(); return; }
    if (cmd === 'review') { this.notePage = 0; this.openReview(); return; }
  }
  openLoadout() { // old panels.loadout
    const s = this.save;
    window.__panel.showList({
      title: '스킬 교체',
      caption: '교체할 슬롯을 고르자',
      items: s.loadout.map((id, i) => {
        const sk = SKILL_BY_ID[id];
        return { label: sk ? sk.name : '빈 슬롯', detail: `${i + 1}번 · ${sk ? SUBJECTS[sk.subject].label : ''}`, tag: i };
      }),
      footer: [{ label: '돌아가기', cmd: 'back', primary: true }],
      onPick: it => { this.skillSlot = it.tag; this.skillPage = 0; this.openSkillPick(); },
      onFooter: () => this.openMenu(),
    });
  }
  openSkillPick() { // old panels.pickSkill (4 per page)
    const s = this.save;
    const owned = SKILLS.filter(sk => hasSkill(s, sk.id));
    const last = Math.max(0, Math.ceil(owned.length / 4) - 1);
    this.skillPage = Math.min(this.skillPage ?? 0, last);
    const list = owned.slice(this.skillPage * 4, this.skillPage * 4 + 4);
    window.__panel.showList({
      title: `${this.skillSlot + 1}번 스킬`,
      caption: `${this.skillPage + 1}/${last + 1}`,
      items: list.map(sk => {
        const can = canEquipSkill(s, this.skillSlot, sk.id);
        return {
          label: sk.name, tag: sk.id, disabled: !can,
          detail: !can ? '공격 스킬을 남겨 두자' : s.loadout.includes(sk.id) ? '장착 중' : skillDetail(sk),
        };
      }),
      footer: [
        { label: '이전', cmd: 'prev', disabled: this.skillPage === 0 },
        { label: '다음', cmd: 'next', disabled: this.skillPage === last },
        { label: '돌아가기', cmd: 'back', primary: true },
      ],
      onPick: it => { if (equipSkill(s, this.skillSlot, it.tag)) { this.persist(); this.openLoadout(); } },
      onFooter: cmd => {
        if (cmd === 'back') this.openLoadout();
        else { this.skillPage += cmd === 'next' ? 1 : -1; this.openSkillPick(); }
      },
    });
  }
  openEquipment() { // old panels.equipment
    const s = this.save;
    window.__panel.showList({
      title: '장비',
      items: Object.entries(GEAR_SLOTS).map(([slot, label]) => {
        const item = GEAR_BY_ID[s.equipped[slot]];
        return {
          label: `${label} · ${item ? item.name : '없음'}`, tag: slot, kind: 'gear',
          detail: item ? gearDescription(item) : '골라서 장비하자',
          accent: item ? '#' + item.color.toString(16).padStart(6, '0') : undefined,
        };
      }),
      footer: [{ label: '돌아가기', cmd: 'back', primary: true }],
      onPick: it => { this.gearSlot = it.tag; this.openPickEquipment(); },
      onFooter: () => this.openMenu(),
    });
  }
  openPickEquipment() { // old panels.pickEquipment (+ explicit unequip in the footer)
    const s = this.save, slot = this.gearSlot;
    window.__panel.showList({
      title: `${GEAR_SLOTS[slot]} 장비`,
      emptyText: '착용할 수 있는 장비를 갖고 있지 않아.',
      items: GEAR.filter(g => g.slot === slot && hasGear(s, g.id)).map(g => ({
        label: g.name, tag: g.id, kind: 'gear', detail: gearDescription(g),
        accent: '#' + g.color.toString(16).padStart(6, '0'),
        disabled: s.equipped[slot] === g.id,
      })),
      footer: [
        ...(s.equipped[slot] ? [{ label: '해제', cmd: 'unequip' }] : []),
        { label: '돌아가기', cmd: 'back', primary: true },
      ],
      onPick: it => {
        if (setGear(s, slot, it.tag)) { s.hp = Math.min(s.hp, playerMaxHp(s)); this.persist(); this.openEquipment(); }
      },
      onFooter: cmd => {
        if (cmd === 'unequip') { setGear(s, slot, null); s.hp = Math.min(s.hp, playerMaxHp(s)); this.persist(); }
        this.openEquipment();
      },
    });
  }
  openReview() { // old panels.review (one note per page)
    const s = this.save, n = s.notes.length;
    this.notePage = Math.min(this.notePage ?? 0, Math.max(0, n - 1));
    const note = s.notes[this.notePage];
    window.__panel.showList({
      title: '오답 노트',
      emptyText: '아직 오답 노트가 비어 있어.',
      caption: n ? `${this.notePage + 1}/${n}` : '0/0',
      items: note ? [{ label: note.question, detail: `내 답: ${note.selected ?? '대답 없음'} · 정답: ${note.answer}${note.explanation ? ' · ' + note.explanation : ''}` }] : [],
      footer: [
        { label: '이전', cmd: 'prev', disabled: this.notePage === 0 },
        { label: '다음', cmd: 'next', disabled: this.notePage + 1 >= n },
        { label: '돌아가기', cmd: 'back', primary: true },
      ],
      onFooter: cmd => {
        if (cmd === 'back') this.openMenu();
        else { this.notePage += cmd === 'next' ? 1 : -1; this.openReview(); }
      },
    });
  }
  openCosmetics() { // old panels.cosmetics
    const s = this.save;
    window.__panel.showList({
      title: '모양',
      emptyText: '모양 아이템을 갖고 있지 않아.',
      items: DECOR.filter(d => d.cosmetic && s.housing.items[d.id]).map(d => ({
        label: d.name, tag: d.id, kind: 'decor', rarity: d.rarity,
        detail: s.housing.cosmetic === d.id ? '착용 중' : '발밑 연출',
        pressed: s.housing.cosmetic === d.id,
      })),
      footer: [
        ...(s.housing.cosmetic ? [{ label: '해제', cmd: 'off' }] : []),
        { label: '돌아가기', cmd: 'back', primary: true },
      ],
      onPick: it => { if (wearCosmetic(s.housing, it.tag)) { this.persist(); this.openCosmetics(); } },
      onFooter: cmd => {
        if (cmd === 'off') { wearCosmetic(s.housing, null); this.persist(); this.openCosmetics(); }
        else this.openMenu();
      },
    });
  }

  // ---------- shop (old main.js openShop + panels skillShop/gearShop purchase lists) ----------
  openShop() {
    this.state = 'shop';
    window.__panel.showList({
      title: '문구점',
      info: `${this.save.gold} G`,
      caption: '어떤 코너로 갈까?',
      items: Object.entries(SHOP_ROLES).map(([role, r]) => ({
        label: r.label, tag: role, detail: r.type === 'skill' ? '스킬을 팔고 있어' : '장비를 팔고 있어',
      })),
      footer: [{ label: '나가기', cmd: 'close', primary: true }],
      onPick: it => { this.shopRole = it.tag; this.openShopList(); },
      onFooter: () => this.closePanel(),
    });
  }
  openShopList(note) {
    const s = this.save, role = this.shopRole, r = SHOP_ROLES[role];
    const items = r.type === 'skill'
      ? SKILLS.filter(sk => sk.subject === role).map(sk => {
          const owned = hasSkill(s, sk.id);
          return { label: sk.name, tag: sk.id, disabled: owned || s.gold < sk.price, detail: `${skillDetail(sk)} · ${owned ? '보유 중' : sk.price + ' G'}` };
        })
      : GEAR.filter(g => g.slot === role).map(g => {
          const owned = hasGear(s, g.id);
          return {
            label: `${g.name} · ${owned ? '보유 중' : g.price + ' G'}`, tag: g.id, kind: 'gear',
            detail: gearDescription(g), disabled: owned || s.gold < g.price,
            accent: '#' + g.color.toString(16).padStart(6, '0'),
          };
        });
    window.__panel.showList({
      title: r.label, info: `${s.gold} G`, items, caption: note || '',
      footer: [{ label: '돌아가기', cmd: 'back', primary: true }],
      onPick: it => {
        const ok = r.type === 'skill' ? purchaseSkill(s, it.tag) : purchaseGear(s, it.tag);
        if (ok) {
          this.persist();
          const name = r.type === 'skill' ? SKILL_BY_ID[it.tag].name : GEAR_BY_ID[it.tag].name;
          this.openShopList(`${name}을(를) 샀다!`);
        }
      },
      onFooter: () => this.openShop(),
    });
  }

  // ---------- housing (old panels.decoration + housing.js placement on the room grid) ----------
  openHousing() {
    this.state = 'housing';
    this.decorSelected = null;
    this.renderHousing();
  }
  renderHousing(msg) {
    const h = this.save.housing, home = STARTER_HOME;
    const placed = placementsFor(h, home);
    const cells = [];
    for (let y = HOME_AREA.y; y < HOME_AREA.y + HOME_AREA.height; y++) {
      for (let x = HOME_AREA.x; x < HOME_AREA.x + HOME_AREA.width; x++) {
        const f = furnitureAt(h, home, x, y);
        const anchor = f && placed.find(p => p.id === f.id && p.x === x && p.y === y);
        cells.push({
          x, y, id: f ? f.id : null, rarity: f ? DECOR_BY_ID[f.id].rarity : null,
          mark: anchor ? DECOR_BY_ID[f.id].name.slice(0, 2) : (f ? '·' : ''),
          label: f ? DECOR_BY_ID[f.id].name : '',
        });
      }
    }
    window.__panel.showHousing({
      info: `승리 ${h.wins}회`,
      items: DECOR.filter(d => !d.cosmetic && h.items[d.id]).map(d => ({
        id: d.id, label: d.name, rarity: d.rarity,
        detail: `${d.width}×${d.height} · ${h.items[d.id]}개`,
        selected: this.decorSelected === d.id,
      })),
      cols: HOME_AREA.width, cells,
      caption: msg || (this.decorSelected === 'store' ? '치울 가구를 터치해줘'
        : this.decorSelected ? '놓을 칸을 터치해줘' : '가구를 고르고, 칸을 터치해줘'),
      footer: [
        { label: '치우기', cmd: 'store', pressed: this.decorSelected === 'store' },
        { label: '끝내기', cmd: 'close', primary: true },
      ],
      onSelect: id => { this.decorSelected = id; this.renderHousing(); },
      onCell: (x, y) => this.editHousing(x, y),
      onFooter: cmd => {
        if (cmd === 'close') this.closePanel();
        else { this.decorSelected = 'store'; this.renderHousing(); }
      },
    });
  }
  editHousing(x, y) { // old main.js editDecoration (minus the player-tile exclusion: no room scene here)
    const h = this.save.housing, home = STARTER_HOME;
    if (!this.decorSelected) { this.renderHousing('먼저 가구나 「치우기」를 골라줘.'); return; }
    let changed, msg;
    if (this.decorSelected === 'store') {
      changed = storeFurniture(h, home, x, y);
      msg = changed ? '치웠다!' : '거기에 가구는 없어.';
    } else {
      changed = placeFurniture(h, home, HOME_AREA, this.decorSelected, x, y);
      msg = changed ? '꾸몄다!' : '거기에는 놓을 수 없어.';
      if (changed && !h.items[this.decorSelected]) this.decorSelected = null;
    }
    if (changed) this.persist();
    this.renderHousing(msg);
  }

  // ---------- travel: load first, then travel animation ----------
  startTravel(toId) {
    if (this.state !== 'play') return;
    this.state = 'travel';
    const veil = this.add.graphics().setDepth(30);
    veil.fillStyle(0xf7f3e7, 0);
    const lt = this.add.text(this.AX, this.H / 2, '다음 행성 로딩 중···', { fontSize: '24px', color: '#4a3b28', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" }).setOrigin(0.5).setDepth(31).setAlpha(0);
    this.tweens.add({
      targets: lt, alpha: 1, duration: 250,
      onUpdate: tw => { veil.clear(); veil.fillStyle(0xf7f3e7, tw.getValue()); veil.fillRect(0, 0, this.W, this.H); },
      onComplete: () => {
        // load the destination planet (only one planet exists at a time)
        this.loadPlanet(toId, PLANETS[toId].spawn);
        // travel animation: hero rides the tape in from the sky
        this.char.setPosition(this.AX + 260, 60);
        this.tweens.add({
          targets: this.char, x: this.AX, y: this.AY + 2 - terrainH(PLANETS[toId].spawn / PLANETS[toId].R), duration: 950, ease: 'Quad.easeInOut',
          onComplete: () => {
            veil.clear(); lt.destroy();
            this.state = 'play';
          },
        });
        this.tweens.add({ targets: lt, alpha: 0, duration: 300 });
      },
    });
  }

  // ---------- main loop ----------
  update(t, dtms) {
    const dt = Math.min(dtms, 50) / 1000;
    let dir = (window.__input && window.__input.dir) || 0;
    if (this.keys && (this.keys.LEFT.isDown || this.keys.A.isDown)) dir = -1;
    if (this.keys && (this.keys.RIGHT.isDown || this.keys.D.isDown)) dir = 1;
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.onInteract();
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.UP)) this.onInteract();

    const R = this.P.R;
    const slope = terrainSlope(this.s / R, R);
    const moveSign = dir !== 0 ? dir : (Math.sign(this.vel) || 1);
    const slopeFactor = Phaser.Math.Clamp(1 - slope * moveSign * 2.0, 0.78, 1.3);
    const target = this.state === 'play' && dir !== 0 ? dir * SPEED * slopeFactor : 0;
    const rate = target !== 0 ? 950 : 2100; // start-up acceleration kept gentle (user tuning)
    this.vel += Phaser.Math.Clamp(target - this.vel, -rate * dt, rate * dt);
    if (target === 0 && Math.abs(this.vel) < 2) this.vel = 0;
    const moving = Math.abs(this.vel) > 4;
    if (this.state === 'play' && moving) {
      if (dir !== 0 && Math.sign(dir) !== Math.sign(this.vel) && Math.abs(this.vel) > 95 && this.skidCd <= 0) {
        this.dust.explode(9, this.char.x, this.char.y - 2);
        this.scrap.explode(5, this.char.x, this.char.y - 2);
        this.skidCd = 0.28;
      }
      this.s += this.vel * dt;
      this.walkPhase = this.s / 34;
      this.stepAcc += Math.abs(this.vel) * dt;
      while (this.stepAcc > 30) {
        this.stepAcc -= 30;
        this.scrap.emitParticle(1, this.char.x + Phaser.Math.Between(-7, 7), this.char.y - 1);
        if (Math.random() < 0.55) this.dust.emitParticle(1, this.char.x + Phaser.Math.Between(-6, 6), this.char.y - 1);
      }
    }
    this.skidCd = Math.max(0, this.skidCd - dt);
    this.lean = Phaser.Math.Clamp(this.vel / SPEED, -1, 1) * 0.06;
    // camera: look-ahead offset target (continuous buffer), eased + capped (anti-dizziness)
    if (this.state === 'play') this.phi = (this.s - Phaser.Math.Clamp(this.vel * 0.42, -165, 165)) / R;
    const diff = this.phi - this.phiD;
    let step = diff * (1 - Math.exp(-7 * dt));
    const maxStep = 0.85 * dt;
    if (Math.abs(step) > maxStep) step = Math.sign(step) * maxStep;
    this.phiD += step;
    const liftT = this.state === 'play' ? Phaser.Math.Clamp(-slope * 80, -8, 9) : 0;
    this.camLift += (liftT - this.camLift) * (1 - Math.exp(-4 * dt));
    this.updateWorldTransform();
    if (this.state !== 'travel' && this.state !== 'battle') this.char.setPosition(this.AX + (this.s - this.phiD * R), this.AY + 2 - terrainH(this.s / R) + this.camLift);
    this.rigUpdate(t, moving, dir);
    this.updateSkyFx(t);

    // npc idle + prompt
    this.npcObjs.forEach(n => {
      const th = n.s / this.P.R;
      const rr = this.P.R + terrainH(th) + 3 * Math.sin(t / 480 + n.phase);
      n.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
      n.spr.setRotation(th);
      const inRange = Math.abs(n.s - this.s) < 200 && this.state === 'play';
      n.tag.setVisible(inRange);
      if (inRange) {
        const d = n.s - this.phiD * this.P.R;
        n.tag.setPosition(this.AX + d, this.AY + 2 - terrainH(th) - n.spr.displayHeight - 8 + this.camLift);
        n.tag.setRotation(d / this.P.R);
      }
    });
    // monster patrol + encounter
    this.monObjs.forEach(m => {
      if (!m.alive) return;
      if (this.state !== 'battle') {
        m.s += m.dir * 42 * dt;
        if (Math.abs(m.s - m.home) > m.range) m.dir *= -1;
      }
      const th = m.s / this.P.R;
      const rr = this.P.R + terrainH(th);
      m.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
      m.spr.setRotation(th);
      m.spr.setScale((96 / m.spr.width) * (m.dir > 0 ? 1 : -1), 96 / m.spr.width);
      // old-game method: battle icon bubble over the monster's head when near; interact button starts the battle (no touch-to-battle)
      const inRange = this.state === 'play' && Math.abs(m.s - this.s) < 150;
      m.tag.setVisible(inRange);
      if (inRange) {
        const d = m.s - this.phiD * this.P.R;
        m.tag.setPosition(this.AX + d, this.AY + 2 - terrainH(th) - m.spr.displayHeight - 10 + this.camLift + 4 * Math.sin(t / 320 + m.phase));
      }
    });
    // old panels.updateWorld: the interact button lights up when a target is in range
    if (window.__input && window.__input.setReady) {
      const ready = this.state === 'play' && !!this.nearestTarget();
      if (ready !== this._interactReady) { this._interactReady = ready; window.__input.setReady(ready); }
    }
  }
}

new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'canvas',
  scale: { mode: Phaser.Scale.RESIZE, parent: 'canvas', width: '100%', height: '100%' },
  scene: [Game],
  backgroundColor: '#f7f3e7',
});
