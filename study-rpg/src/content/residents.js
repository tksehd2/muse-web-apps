// 種類に共通する外見・移動・強さ。座標・個体ID・個別の台詞は区画側に記す。
export const RESIDENT_TEMPLATES = Object.freeze({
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

export function placeResident(template, placement) {
  if (!Object.hasOwn(RESIDENT_TEMPLATES, template)) throw new Error(`住人の種類が見つかりません: ${template}`);
  return { ...RESIDENT_TEMPLATES[template], ...placement };
}
