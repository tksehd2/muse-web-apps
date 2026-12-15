// 抽選は現在の惑星の景品だけ。所持数と配置先は全惑星で共通。
const GACHA_SETS = {
  desk: {
    name: 'ほしの かざりガチャ',
    items: [
      { id: 'pin-mushroom', name: 'がびょうキノコ', rarity: 'N', img: 'assets/pin-mushroom2.png', sink: 3, scale: 0.5 },
      { id: 'pencil-pot', name: 'えんぴつばち', rarity: 'N', img: 'assets/pencil-pot3.png', sink: 4, scale: 0.5 },
      { id: 'button-rock', name: 'ボタンいわ', rarity: 'R', img: 'assets/button-rock3.png', sink: 5, scale: 0.5 },
      { id: 'memo-tree', name: 'メモのき', rarity: 'SR', img: 'assets/memo-tree.png', sink: 8 },
      { id: 'pencil-lamp', name: 'えんぴつとう', rarity: 'SSR', img: 'assets/pencil-lamp3.png', sink: 6 },
    ],
  },
  town: {
    name: 'まちの かざりガチャ',
    items: [
      { id: 'town-flowerbed', name: 'はなだん', rarity: 'N', sink: 4 },
      { id: 'town-road-sign', name: 'どうろひょうしき', rarity: 'N', sink: 4 },
      { id: 'town-avenue-tree', name: 'がいろじゅ', rarity: 'R', sink: 6 },
      { id: 'town-bench', name: 'こうえんのベンチ', rarity: 'R', sink: 4 },
      { id: 'town-traffic-light', name: 'しんごうき', rarity: 'SR', sink: 5 },
      { id: 'town-streetlight', name: 'がいとう', rarity: 'SR', sink: 5 },
      { id: 'town-fountain', name: 'ふんすい', rarity: 'SSR', sink: 8 },
      { id: 'town-ferris-wheel', name: 'だいかんらんしゃ', rarity: 'SSSR', sink: 8 },
    ].map(item => ({ ...item, img: 'assets/' + item.id + '.png' })),
  },
};
const PLANET_DECOR = Object.freeze(Object.values(GACHA_SETS).flatMap(set => set.items));
const GACHA_PRICE = 50;
const GACHA_ODDS = [['N', .60], ['R', .25], ['SR', .10], ['SSR', .04], ['SSSR', .01]];
function gachaFor(planet) {
  return GACHA_SETS[planet.gacha ?? 'desk'];
}

function rollGacha(planet, rng = Math.random) {
  const roll = rng();
  let rarity = 'SSSR', cumulative = 0;
  for (const [rank, odds] of GACHA_ODDS) {
    cumulative += odds;
    if (roll < cumulative) { rarity = rank; break; }
  }
  const { items } = gachaFor(planet);
  let pool = items.filter(item => item.rarity === rarity);
  // 従来の景品にはSSSRがないため、カプセルはSSSRのままSSRを出す。
  if (!pool.length && rarity === 'SSSR') pool = items.filter(item => item.rarity === 'SSR');
  const item = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  return { ...item, rolledRarity: rarity };
}
