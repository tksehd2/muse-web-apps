export const STARTER_HOME = 'home-start';
export const RARITIES = ['N', 'R', 'SR', 'SSR', 'SSSR'];
const HIGH_FIRST = [...RARITIES].reverse();
// 率は勝利一回に対する値。店やそうびの能力には影響しない。
export const LOOT = Object.freeze({ N: [.08, 12], R: [.03, 24], SR: [.01, 40], SSR: [.003, 75], SSSR: [.001, 120] });
export const DECOR = Object.freeze([
  { id: 'flower-pot', name: 'こばなの はち', rarity: 'N', width: 1, height: 1, blocks: true },
  { id: 'patch-rug', name: 'つぎはぎマット', rarity: 'R', width: 2, height: 1, blocks: false },
  { id: 'map-desk', name: 'ぼうけんの つくえ', rarity: 'SR', width: 2, height: 2, blocks: true },
  { id: 'glass-shelf', name: 'ひかる たな', rarity: 'SSR', width: 2, height: 1, blocks: true },
  { id: 'star-fountain', name: 'ほしぞらの いずみ', rarity: 'SSSR', width: 2, height: 2, blocks: true },
  { id: 'magic-circle', name: 'ほしの まほうじん', rarity: 'SR', cosmetic: true },
]);
export const DECOR_BY_ID = Object.freeze(Object.fromEntries(DECOR.map(item => [item.id, item])));
const GIFT = ['N', 'SR', 'SSSR'];
const zeros = () => Object.fromEntries(RARITIES.map(rank => [rank, 0]));

export function newHousing() {
  return { homes: [STARTER_HOME], items: {}, placed: {}, cosmetic: null, wins: 0, tutorial: 0, due: 5, pity: zeros(), found: [] };
}

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const homeKey = key => typeof key === 'string' && /^[a-z][a-z0-9-]*$/.test(key) && !Object.hasOwn(Object.prototype, key);
const known = id => typeof id === 'string' && Object.hasOwn(DECOR_BY_ID, id);
const coordinate = value => Number.isSafeInteger(value);

export function housingFrom(value) {
  const state = newHousing();
  state.homes = [...new Set([STARTER_HOME, ...(Array.isArray(value?.homes) ? value.homes.filter(homeKey) : [])])];
  for (const item of DECOR) {
    const amount = count(value?.items?.[item.id]);
    if (amount) state.items[item.id] = item.cosmetic ? 1 : amount;
  }
  for (const home of state.homes) if (Array.isArray(value?.placed?.[home])) {
    state.placed[home] = value.placed[home].filter(item => known(item?.id) && !DECOR_BY_ID[item.id].cosmetic &&
      coordinate(item.x) && coordinate(item.y)).map(({ id, x, y }) => ({ id, x, y }));
  }
  if (known(value?.cosmetic) && DECOR_BY_ID[value.cosmetic].cosmetic && state.items[value.cosmetic]) state.cosmetic = value.cosmetic;
  state.wins = count(value?.wins);
  state.tutorial = Math.min(GIFT.length, count(value?.tutorial));
  state.due = count(value?.due) || 5;
  state.found = Array.isArray(value?.found) ? RARITIES.filter(rank => value.found.includes(rank)) : [];
  for (const rank of RARITIES) state.pity[rank] = Math.min(LOOT[rank][1], count(value?.pity?.[rank]));
  return state;
}

function randomRank(rng) {
  let roll = rng();
  for (const rank of HIGH_FIRST) {
    if (roll < LOOT[rank][0]) return rank;
    roll -= LOOT[rank][0];
  }
}

function give(housing, item, houseLoot) {
  if (item.cosmetic && housing.items[item.id]) return false;
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  if (!item.cosmetic && !housing.found.includes(item.rarity)) housing.found.push(item.rarity);
  houseLoot.push(item.id);
  return true;
}

export function awardDecor(housing, rng = Math.random) {
  housing.wins++;
  const houseLoot = [];
  const natural = randomRank(rng);
  const teaching = housing.tutorial < GIFT.length;
  if (!teaching) for (const rank of RARITIES) housing.pity[rank] = Math.min(LOOT[rank][1], housing.pity[rank] + 1);
  const highest = HIGH_FIRST.find(rank => rank === natural || housing.pity[rank] >= LOOT[rank][1]);
  if (highest) {
    const options = DECOR.filter(item => item.rarity === highest && (!item.cosmetic || !housing.items[item.id]));
    const picked = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    if (give(housing, picked, houseLoot) && !teaching) housing.pity[highest] = 0;
  }
  if (teaching) {
    const rank = GIFT[housing.tutorial];
    const appeared = houseLoot.some(id => DECOR_BY_ID[id].rarity === rank && !DECOR_BY_ID[id].cosmetic);
    // 通常抽選は初戦から有効。期限までに同じ家具が出なかった段階だけ補う。
    if (housing.wins >= housing.due || (appeared && (housing.tutorial > 0 || housing.wins >= 3))) {
      if (!housing.found.includes(rank)) give(housing, DECOR.find(item => item.rarity === rank && !item.cosmetic), houseLoot);
      housing.tutorial++;
      housing.due = housing.wins + 10;
    }
  }
  return houseLoot;
}

export const placementsFor = (housing, home) => housing?.placed?.[home] ?? [];
export const inPlacement = (area, x, y) => !!area && coordinate(x) && coordinate(y) &&
  x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;

export function furnitureAt(housing, home, x, y) {
  return placementsFor(housing, home).find(item => inPlacement({ ...DECOR_BY_ID[item.id], x: item.x, y: item.y }, x, y));
}

export function placeFurniture(housing, home, area, id, x, y) {
  if (!housing.homes.includes(home) || !known(id) || !housing.items[id] || DECOR_BY_ID[id].cosmetic) return false;
  const { width, height } = DECOR_BY_ID[id];
  if (!inPlacement(area, x, y) || !inPlacement(area, x + width - 1, y + height - 1)) return false;
  for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
    if (furnitureAt(housing, home, x + dx, y + dy)) return false;
  }
  (housing.placed[home] ??= []).push({ id, x, y });
  if (--housing.items[id] === 0) delete housing.items[id];
  return true;
}

export function storeFurniture(housing, home, x, y) {
  if (!housing.homes.includes(home)) return false;
  const item = furnitureAt(housing, home, x, y);
  if (!item) return false;
  housing.placed[home].splice(housing.placed[home].indexOf(item), 1);
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  return true;
}

export function wearCosmetic(housing, id) {
  if (id !== null && (!known(id) || !DECOR_BY_ID[id].cosmetic || !housing.items[id])) return false;
  housing.cosmetic = id;
  return true;
}

export function nearestHome(homes, owned, point) {
  let nearest, distance = Infinity;
  for (const home of homes) {
    if (!owned.includes(home.id)) continue;
    const gap = Math.abs(home.x + 2 - point.x) + Math.abs(home.y + 4 - point.y);
    if (gap < distance) { nearest = home; distance = gap; }
  }
  return nearest;
}
