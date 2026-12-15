// 敵の行動と表示。2枚構成は hinge、5枚構成は parts に表示座標で支点を指定する。
// 支点は表示座標。傘とふた、笛を持つ右腕は本体の手前に描く。
function townRig(id, canvas, motion, clickRad, stride, pace, lift, hinges) {
  const parts = Object.entries(hinges).map(([role, hinge]) => ({
    role, tex: 'foe-' + id + '-' + role, hinge,
    front: role === 'lid' || role === 'canopy' || (role === 'armR' && motion === 'whistle'),
  }));
  return { canvas, motion, clickRad, stride, pace, lift, parts };
}
const OFFICER = {
  kind: 'foe', name: 'おまわりさん', boss: true, sizeClass: '大', guardOffset: 45,
  skillGrade: 3, level: 8, hp: 180, power: 11, gold: 120, exp: 90, interval: 1600,
};
// 腕の付け根と足元は笛・旗の両方で共通の表示座標を使う。
const officerHinges = { armL: [79.5,128], armR: [168,128], legL: [102,182], legR: [146.5,182] };

const FOE_TYPES = Object.freeze({
  cone: {
    kind: 'foe', name: 'コーンくん', element: 'fire', subject: 'math', sizeClass: '小',
    battlePlan: { cycle: ['cone-dash', 'charge', 'guard', 'town-rest'] }, skillGrade: 3,
    level: 5, hp: 70, power: 8, gold: 22, exp: 22, interval: 1050,
    texBase: 'foe-cone-base',
    rig: townRig('cone', [136,120], 'tilt', -.48, .31, 1.58, 3,
      { armL: [41.5,70], armR: [96,66.5], legL: [57.5,96], legR: [80,96] }),
  },
  umbrella: {
    kind: 'foe', name: 'かさちゃん', element: 'water', subject: 'english', sizeClass: '中',
    battlePlan: { cycle: ['rain-drop', 'guard', 'charge', 'town-rest'] }, skillGrade: 3,
    level: 6, hp: 80, power: 9, gold: 25, exp: 25, interval: 1150,
    texBase: 'foe-umbrella-base', attackSound: 'town-umbrella',
    rig: townRig('umbrella', [180,150], 'open', -.7, .14, 1.34, 3,
      { armL: [92,102], armR: [91.5,102], legL: [77,126], legR: [92,125], canopy: [92,92] }),
  },
  bin: {
    kind: 'foe', name: 'ごみばこくん', element: 'grass', subject: 'japanese', sizeClass: '中',
    battlePlan: { cycle: ['green-spin', 'charge', 'green-spin', 'town-rest', 'guard'] }, skillGrade: 3,
    level: 6, hp: 90, power: 9, gold: 28, exp: 28, interval: 1280,
    texBase: 'foe-bin-base', attackSound: 'town-lid',
    rig: townRig('bin', [150,150], 'lid', -.66, .26, 1.2, 3,
      { armL: [37,83.5], armR: [113.5,81.5], legL: [59.5,123.5], legR: [89,123.5], lid: [30,37] }),
  },
  whistle: {
    ...OFFICER, element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['patrol-wind', 'patrol-fire', 'patrol-wave', 'patrol-rest'] },
    texBase: 'foe-whistle-base', attackSound: 'town-whistle',
    rig: townRig('whistle', [246,225], 'whistle', -1.59, .14, .84, 3, officerHinges),
  },
  flag: {
    ...OFFICER, element: 'water', subject: 'english',
    battlePlan: { cycle: ['patrol-wave', 'patrol-wind', 'patrol-fire', 'patrol-rest'] },
    texBase: 'foe-flag-base', attackSound: 'town-flag',
    rig: townRig('flag', [246,225], 'flag', .88, .14, .84, 3, officerHinges),
  },
  stapler: {
    sparks: [70, 17],
    kind: 'foe', name: 'ホチくん', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 7, exp: 6, interval: 1100,
    sizeClass: '小', texBase: 'foe-stapler-base', texArm: 'foe-stapler-arm',
    rig: Object.freeze({ canvas: [180, 87], hinge: [9.8, 68.0], clickRad: 0.09 }),
  },
  triangle: {
    suffix: '-2',
    kind: 'foe', name: 'さんかくじくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 1,
    level: 2, hp: 40, power: 5, gold: 12, exp: 11, interval: 1300,
    sizeClass: '中', texBase: 'foe-triangle-base', texArm: 'foe-triangle-arm',
    rig: Object.freeze({ canvas: [158, 150], hinge: [79, 100], clickRad: 0.07 }),
  },
  scotch: {
    suffix: '-2',
    kind: 'foe', name: 'テープくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 9, exp: 8, interval: 1000,
    sizeClass: '小', texBase: 'foe-scotch-base', texArm: 'foe-scotch-arm',
    rig: Object.freeze({ canvas: [224, 120], hinge: [106, 45], clickRad: 0.06 }),
  },
  magnet: {
    kind: 'foe', name: 'じしゃくおう', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['magnet-fire', 'magnet-water', 'magnet-grass', 'magnet-renew'] }, skillGrade: 1,
    level: 3, hp: 100, power: 7, gold: 40, exp: 30, interval: 1600,
    sizeClass: '大', boss: true, guardOffset: 45,
    // この原画だけは左向き。フィールドの向きには影響させない。
    battleFacesLeft: true,
    texBase: 'foe-magnet-base', texArm: 'foe-magnet-arm',
    rig: Object.freeze({ canvas: [211, 225], hinge: [105.5, 123.8], clickRad: 0.05 }),
  },
  drawing: {
    revision: 170,
    kind: 'foe', name: 'えのこ', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 2,
    level: 3, hp: 45, power: 6, gold: 14, exp: 14, interval: 1100,
    sizeClass: '小', texBase: 'foe-drawing-base',
    rig: Object.freeze({ canvas: [119, 120], clickRad: -0.74, stride: 0.32, pace: 1.45, lift: 3, parts: Object.freeze([
      { role: 'armL', tex: 'foe-drawing-armL', hinge: [23.5, 55] },
      { role: 'armR', tex: 'foe-drawing-armR', hinge: [96.5, 54] },
      { role: 'legL', tex: 'foe-drawing-legL', hinge: [48, 98.5] },
      { role: 'legR', tex: 'foe-drawing-legR', hinge: [74.5, 98.5] },
    ]) }),
  },
  textbook: {
    revision: 170,
    kind: 'foe', name: 'きょうかしょくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '中', texBase: 'foe-textbook-base',
    rig: Object.freeze({ canvas: [233, 150], clickRad: -0.92, stride: 0.23, pace: 1.15, lift: 3.5, parts: Object.freeze([
      { role: 'armL', tex: 'foe-textbook-armL', hinge: [36, 81] },
      { role: 'armR', tex: 'foe-textbook-armR', hinge: [199.5, 75] },
      { role: 'legL', tex: 'foe-textbook-legL', hinge: [98.5, 117] },
      { role: 'legR', tex: 'foe-textbook-legR', hinge: [138, 119] },
    ]) }),
  },
  eraser: {
    revision: 170,
    kind: 'foe', name: 'こくばんけしくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '中', texBase: 'foe-eraser-base',
    rig: Object.freeze({ canvas: [116, 150], clickRad: -0.98, stride: 0.38, pace: 1.8, lift: 2.4, parts: Object.freeze([
      { role: 'armL', tex: 'foe-eraser-armL', hinge: [17.5, 80] },
      { role: 'armR', tex: 'foe-eraser-armR', hinge: [95.5, 79.5] },
      { role: 'legL', tex: 'foe-eraser-legL', hinge: [39, 134.5] },
      { role: 'legR', tex: 'foe-eraser-legR', hinge: [71, 134.5] },
    ]) }),
  },
  teacher: {
    revision: 170,
    kind: 'foe', name: 'せんせい', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['teacher-fire', 'teacher-water', 'teacher-grass', 'teacher-renew'] }, skillGrade: 2,
    level: 6, hp: 140, power: 9, gold: 80, exp: 60, interval: 1500,
    sizeClass: '大', boss: true, guardOffset: 45,
    texBase: 'foe-teacher-base',
    rig: Object.freeze({ canvas: [180, 225], clickRad: 0.68, stride: 0.15, pace: 0.9, lift: 4, parts: Object.freeze([
      { role: 'armL', tex: 'foe-teacher-armL', hinge: [54.5, 95] },
      { role: 'armR', tex: 'foe-teacher-armR', hinge: [136, 91.5] },
      { role: 'legL', tex: 'foe-teacher-legL', hinge: [73.5, 171] },
      { role: 'legR', tex: 'foe-teacher-legR', hinge: [116, 171] },
    ]) }),
  },
});

// 行動順は各モンスターの battlePlan.cycle で設定する。
const ENEMY_SKILLS = Object.freeze({
  'cone-dash': { name: 'あつあつダッシュ', style: 'math', element: 'fire', subject: 'math' },
  'rain-drop': { name: 'あめのしずく', style: 'english', element: 'water', subject: 'english' },
  'green-spin': { name: 'このはぐるぐる', style: 'japanese', element: 'grass', subject: 'japanese' },
  'town-rest': { name: 'ひとやすみ', heal: 8 },
  'patrol-wind': { name: 'かぜのあいず', style: 'japanese', element: 'grass', subject: 'japanese', extra: 2 },
  'patrol-fire': { name: 'あかしんごう', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'patrol-wave': { name: 'なみのあいず', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'patrol-rest': { name: 'こうばんで ひといき', heal: 26 },
  'water-shot': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english' },
  'water-renew': { name: 'わきみず', heal: 6 },
  'ember-strike': { name: 'ひのたま', style: 'math', element: 'fire', subject: 'math' },
  'ember-renew': { name: 'たきび', heal: 6 },
  'leaf-strike': { name: 'はなびら', style: 'japanese', element: 'grass', subject: 'japanese' },
  'leaf-renew': { name: 'もりのしずく', heal: 6 },
  'charge': { name: 'ちからを ためる', chargeAction: true },
  'guard': { name: 'まもる', guardAction: true },
  'magnet-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 1 },
  'magnet-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 1 },
  'magnet-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 1 },
  'magnet-renew': { name: 'じりょくかいふく', heal: 20 },
  'teacher-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'teacher-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'teacher-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 2 },
  'teacher-renew': { name: 'きゅうけい', heal: 24 },
});
