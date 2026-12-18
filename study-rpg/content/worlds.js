// 表示順はデバッグメニューの番号。進行経路は connections.js で決める。
// tiles は地面の繰り返し数。left と saveY は保存用の座標。entry はこの世界にある到着テープ。
const START_WORLD = 'ichichome';
const PAPER_SKY = { background: 'paper-bg-crumpled' };
const CLOUD_LAYERS = { near: 'cloud', far: 'cloud-far' };
const TEMP_SKY = { ...PAPER_SKY, ...CLOUD_LAYERS };
const DRAWER_BAND = { tex: 'band-variant1-drawer', fill: 0x6e5036 };
const TOWN_BGM = { field: 'bgm-town-field', battle: 'bgm-town-battle', boss: 'bgm-town-boss' };

const WORLD_DEFS = [
  {
    id: 'ichichome', name: 'つくえのなかのせかい', tiles: 4, left: -6, saveY: 8, spawnX: 34,
    sky: PAPER_SKY, band: DRAWER_BAND, gacha: 'desk',
    bgm: { field: 'bgm-desk-field', battle: 'bgm-desk-battle', boss: 'bgm-desk-boss' },
  },
  {
    id: 'north-bank', name: 'がっこう', tiles: 6, left: 9, saveY: -9, entry: 'tape-south',
    sky: { background: 'bg-school-grid', cover: true }, gacha: 'school',
    band: { tex: 'band-school', fill: 0x4a3423, revision: 168 },
    bgm: { field: 'bgm-school-field', battle: 'bgm-school-battle', boss: 'bgm-school-boss' },
  },
  {
    id: 'village', name: 'まち', tiles: 8, left: 9, saveY: -20, entry: 'tape-school',
    sky: { background: 'bg-town-grid', cover: true },
    band: { tex: 'band-town', fill: 0x874827, revision: 170 },
    bgm: TOWN_BGM, gacha: 'town',
  },
  {
    id: 'clouds', name: 'そら', tiles: 6, left: 0, saveY: -30, entry: 'tape-from-clouds',
    sky: { background: 'bg-sky-grid', cover: true, revision: 182, ...CLOUD_LAYERS }, gacha: 'sky',
    band: { tex: 'band-sky', fill: 0x4da815 },
    bgm: { field: 'bgm-sky-field', battle: 'bgm-sky-battle', boss: 'bgm-sky-boss' },
  },
  {
    id: 'sea', name: 'うみ', tiles: 6, left: 0, saveY: -40, entry: 'tape-from-sea',
    sky: { background: 'bg-sea-grid', cover: true, revision: 184 },
    band: { tex: 'band-sea', fill: 0xfff0ab, revision: 184 }, gacha: 'sea',
    bgm: { field:'bgm-sea-field', battle:'bgm-sea-battle', boss:'bgm-sea-boss' },
  },
  // 接続確認用。帰りのテープだけを置き、専用曲はまだ作らない。
  {
    id: 'plane', name: 'ひこうき（仮）', tiles: 4, left: 0, saveY: -50, entry: 'tape-from-plane',
    sky: TEMP_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
  {
    id: 'rocket', name: 'ロケット（仮）', tiles: 4, left: 0, saveY: -60, entry: 'tape-from-rocket',
    sky: TEMP_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
  {
    id:'palace', name:'りゅうぐうじょう（仮）', tiles:4, left:0, saveY:-70, entry:'tape-from-palace',
    sky: TEMP_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
  {
    id:'submarine', name:'せんすいかん（仮）', tiles:4, left:0, saveY:-80, entry:'tape-from-submarine',
    sky: TEMP_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
];
