// 表示順はデバッグメニューの番号。進行経路は connections.js で決める。
// tiles は地面の繰り返し数。left と saveY は保存用の座標。entry はこの世界にある到着テープ。
const START_WORLD = 'ichichome';
const PAPER_SKY = { background: 'paper-bg-crumpled', near: 'cloud', far: 'cloud-far' };
const DRAWER_BAND = { tex: 'band-variant1-drawer', fill: 0x6e5036 };
const TOWN_BGM = { field: 'bgm-town-field', battle: 'bgm-town-battle', boss: 'bgm-town-boss' };

const WORLD_DEFS = [
  {
    id: 'ichichome', name: 'つくえのなかのせかい', tiles: 4, left: -6, saveY: 8, spawnX: 34,
    sky: PAPER_SKY, band: DRAWER_BAND,
    bgm: { field: 'bgm-desk-field', battle: 'bgm-desk-battle', boss: 'bgm-desk-boss' },
  },
  {
    id: 'north-bank', name: 'がっこう', tiles: 6, left: 9, saveY: -9, entry: 'tape-south',
    sky: {
      background: PAPER_SKY.background,
      vista: {
        keys: ['vista-school-clock', 'vista-school-gym', 'vista-school-yard', 'vista-school-pool'],
        width: 680, startDeg: 62, alpha: .32, baseline: .65,
      },
    },
    band: { tex: 'band-school', fill: 0x4a3423, revision: 168 },
    bgm: { field: 'bgm-school-field', battle: 'bgm-school-battle', boss: 'bgm-school-boss' },
  },
  {
    id: 'village', name: 'まち', tiles: 8, left: 9, saveY: -20, entry: 'tape-school',
    sky: {
      background: PAPER_SKY.background,
      vista: {
        keys: ['vista-town-bridge', 'vista-town-shops', 'vista-town-homes', 'vista-town-office'],
        width: 720, startDeg: 56, alpha: .31, baseline: .62,
      },
    },
    band: { tex: 'band-town', fill: 0x874827, revision: 170 },
    bgm: TOWN_BGM, gacha: 'town',
  },
  // 接続確認用の仮ワールド。帰りのテープだけを置き、専用曲はまだ作らない。
  {
    id: 'clouds', name: 'くも（仮）', tiles: 4, left: 0, saveY: -30, entry: 'tape-from-clouds',
    sky: PAPER_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
  {
    id: 'sea', name: 'うみ（仮）', tiles: 4, left: 0, saveY: -40, entry: 'tape-from-sea',
    sky: PAPER_SKY, band: DRAWER_BAND, bgm: TOWN_BGM,
  },
];
