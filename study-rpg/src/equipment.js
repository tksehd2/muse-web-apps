export const GEAR_SLOTS = Object.freeze({ weapon: 'ぶき', head: 'あたま', body: 'ふく' });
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
export const GEAR = Object.freeze(FAMILIES.flatMap(({ id, ...family }) => PRICES.map((price, index) =>
  Object.freeze({ ...family, family: id, id: `${id}-${index + 1}`, price, grade: index + 1 }))));
export const GEAR_BY_ID = Object.freeze(Object.fromEntries(GEAR.map(item => [item.id, item])));
export const emptyGear = () => ({ weapon: null, head: null, body: null });
export const hasGear = (save, id) => save.ownedGear.includes(id);

export function purchaseGear(save, id) {
  if (!save.starterSubject || !Object.hasOwn(GEAR_BY_ID, id)) return false;
  const { price } = GEAR_BY_ID[id];
  if (hasGear(save, id) || save.gold < price) return false;
  save.gold -= price;
  save.ownedGear.push(id);
  return true;
}

export function setGear(save, slot, id) {
  if (!Object.hasOwn(GEAR_SLOTS, slot) || (id !== null && (!hasGear(save, id) || GEAR_BY_ID[id]?.slot !== slot))) return false;
  save.equipped[slot] = id;
  return true;
}

export function gearEffects(save, effect, element) {
  return Object.values(save?.equipped ?? {}).map(id => GEAR_BY_ID[id]).filter(item => item &&
    (item.effect === effect || (item.effect === `element${effect[0].toUpperCase()}${effect.slice(1)}` && item.element === element)));
}

export function equipmentValue(value, effects, decrease = false) {
  const base = Math.round(value);
  if (!effects.length || value <= 0) return base;
  const rate = effects.reduce((total, item) => total + item.grade, 0) / 100;
  const minimum = Math.max(...effects.map(item => item.grade));
  const adjusted = Math.round(value * (decrease ? 1 - rate : 1 + rate));
  // 割合は合算し、整数の最低補正は一番高い段階を一度だけ適用する。
  return decrease ? Math.max(1, Math.min(adjusted, base - minimum)) : Math.max(adjusted, base + minimum);
}

const ELEMENT_NAMES = { fire: 'ひ', water: 'みず', grass: 'くさ' };
export function gearDescription(item) {
  const how = GRADES[item.grade - 1];
  const element = ELEMENT_NAMES[item.element];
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
