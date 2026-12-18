// 共通シールと惑星専用の飾りは、同じレア度なら必ず同じ売価にする。
const DECOR_PRICES = Object.freeze({ N: 50, R: 80, SR: 150, SSR: 350, SSSR: 800 });
const RARITIES = Object.freeze(Object.keys(DECOR_PRICES));
const GACHA_PRICE = 80;
const GACHA_ODDS = [['N', .60], ['R', .25], ['SR', .10], ['SSR', .04], ['SSSR', .01]];

// 戦闘報酬と空への配置は、引き続き共通シールだけを対象とする。
const DECOR = Object.freeze([
  { id: 'star', name: 'ほしシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'moon', name: 'つきシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'sun', name: 'たいようシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'rainbow', name: 'にじシール', rarity: 'R', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'cloud', name: 'くもシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'rocket', name: 'ロケットシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'cat', name: 'ねこシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'dog', name: 'いぬシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'rabbit', name: 'うさぎシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'bear', name: 'くまシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'penguin', name: 'ペンギンシール', rarity: 'SR', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'fish', name: 'さかなシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'cake', name: 'ケーキシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'icecream', name: 'アイスシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'strawberry', name: 'いちごシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'donut', name: 'ドーナツシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'candy', name: 'キャンディシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'pencil-pal', name: 'えんぴつくんシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'eraser-pal', name: 'けしごむちゃんシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'crayon', name: 'クレヨンシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'eraser', name: 'けしごむシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'scissors', name: 'はさみシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'car', name: 'くるまシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'airplane', name: 'ひこうきシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'boat', name: 'ふねシール', rarity: 'SSR', size: 'L', width: 2, height: 2, blocks: false, desc: '' },
  { id: 'crown', name: 'おうかんシール', rarity: 'SSSR', size: 'M', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'heart', name: 'ハートシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'lightning', name: 'かみなりシール', rarity: 'SR', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'flower', name: 'はなシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
  { id: 'butterfly', name: 'ちょうちょシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, desc: '' },
].map(item => ({ ...item, price: DECOR_PRICES[item.rarity] })));

// 専用の飾りは各レア度に1品。店頭での購入とガチャの両方が同じ商品一覧を使う。
function decorCatalog(name, byRank) {
  const exclusive = RARITIES.map(rarity => {
    const item = byRank[rarity];
    if (!item) throw new Error(name + '：専用の飾りがありません（' + rarity + '）');
    return { ...item, rarity, price: DECOR_PRICES[rarity], img: item.img ?? 'assets/' + item.id + '.png' };
  });
  return { name, exclusive, items: [...exclusive, ...DECOR] };
}

const GACHA_SETS = {
  sea: decorCatalog('うみのガチャ', {
    N: {id:'sea-ring',name:'うきわ',sink:5,scale:.5},
    R: {id:'sea-castle',name:'すなのしろ',sink:6,scale:.5},
    SR: {id:'sea-parasol',name:'ビーチパラソル',sink:7,scale:.5},
    SSR: {id:'sea-treasure',name:'たからばこ',sink:7,scale:.5},
    SSSR: {id:'sea-lighthouse',name:'しましまとうだい',sink:8,scale:.5},
  }),
  desk: decorCatalog('ほしの かざりガチャ', {
    N:    { id: 'pin-mushroom', name: 'がびょうキノコ', img: 'assets/pin-mushroom2.png', sink: 3, scale: 0.5 },
    R:    { id: 'pencil-pot', name: 'えんぴつばち', img: 'assets/pencil-pot3.png', sink: 4, scale: 0.5 },
    SR:   { id: 'button-rock', name: 'ボタンいわ', img: 'assets/button-rock3.png', sink: 5, scale: 0.5 },
    SSR:  { id: 'memo-tree', name: 'メモのき', sink: 8 },
    SSSR: { id: 'pencil-lamp', name: 'えんぴつとう', img: 'assets/pencil-lamp3.png', sink: 6 },
  }),
  school: decorCatalog('がっこうの かざりガチャ', {
    N:    { id: 'school-broom', name: 'ほうき', sink: 4, scale: 0.5 },
    R:    { id: 'school-desk', name: 'つくえ', sink: 7, scale: 0.5 },
    SR:   { id: 'school-globe', name: 'ちきゅうぎ', sink: 5, scale: 0.5 },
    SSR:  { id: 'school-blackboard', name: 'いどうしきこくばん', sink: 8, scale: 0.5 },
    SSSR: { id: 'school-piano', name: 'ピアノ', sink: 9, scale: 0.5 },
  }),
  town: decorCatalog('まちの かざりガチャ', {
    N:    { id: 'town-flowerbed', name: 'はなだん', sink: 4 },
    R:    { id: 'town-avenue-tree', name: 'がいろじゅ', sink: 6 },
    SR:   { id: 'town-traffic-light', name: 'しんごうき', sink: 5 },
    SSR:  { id: 'town-fountain', name: 'ふんすい', sink: 8 },
    SSSR: { id: 'town-ferris-wheel', name: 'だいかんらんしゃ', sink: 8 },
  }),
  sky: decorCatalog('そらのガチャ', {
    N:    { id: 'sky-windsock', name: 'ふきながし', sink: 6, scale: 0.5 },
    R:    { id: 'sky-bench', name: 'にじのベンチ', sink: 8, scale: 0.5 },
    SR:   { id: 'sky-cottage', name: 'くものおうち', sink: 7, scale: 0.5 },
    SSR:  { id: 'sky-tower', name: 'かんせいとう', sink: 7, scale: 0.5 },
    SSSR: { id: 'sky-balloon', name: 'にじいろききゅう', sink: 6, scale: 0.5 },
  }),
};

// 獲得した飾りは購入先や抽選先に関係なく、どの惑星にも置ける。
const PLANET_DECOR = Object.freeze(Object.values(GACHA_SETS).flatMap(set => set.exclusive));

function gachaFor(planet) {
  const catalog = GACHA_SETS[planet.gacha];
  if (!catalog) throw new Error(planet.id + '：シールショップの品ぞろえが未設定です');
  return catalog;
}

// 詳細を開くときと購入時の両方で、現在の惑星の商品に限定する。
function decorForSale(planet, id) {
  return gachaFor(planet).items.find(item => item.id === id);
}

function rollGacha(planet, rng = Math.random) {
  const roll = rng();
  let rarity = 'SSSR', cumulative = 0;
  for (const [rank, odds] of GACHA_ODDS) {
    cumulative += odds;
    if (roll < cumulative) { rarity = rank; break; }
  }
  // レア度を先に決め、同じレア度の全商品から均等に1品を選ぶ。
  const pool = gachaFor(planet).items.filter(item => item.rarity === rarity);
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}
