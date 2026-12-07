// 座標と出入口は描画から独立させ、部屋のひな形は複数の家で共有する。
export const TILE = 16, COLS = 22, ROWS = 15, WIDTH = COLS * TILE, HEIGHT = ROWS * TILE;
// 保存済みの家や住人の座標を保ったまま、北・南・西へ探索範囲を広げる。
export const STREET = Object.freeze({ left: -6, top: -5, right: 26, bottom: 19, canal: 20 });
export const DIRECTIONS = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};

const FIRST_HOUSES = [
  { id: 'asa', title: '朝日の家', x: 2, y: 1, roof: 0, layout: 0, wall: 0, chest: { id: 'asa', x: 15, y: 6, gold: 5 } },
  { id: 'aoi', title: '青い屋根の家', x: 13, y: 1, roof: 1, layout: 1, wall: 1 },
  { id: 'hanami', title: '花だなの家', x: 2, y: 10, roof: 2, layout: 2, wall: 2, chest: { id: 'hanami', x: 7, y: 6, gold: 7 } },
  { id: 'minato', title: '運河のそばの家', x: 13, y: 10, roof: 3, layout: 0, wall: 1, mirror: true, chest: { id: 'minato', x: 7, y: 6, gold: 6 } },
];
const OBJECTS = [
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
  { type: 'flowers', x: 4, y: -3 }, { type: 'flowers', x: 14, y: -3 }, { type: 'flowers', x: 16, y: 17 },
  { type: 'bench', x: 8, y: -3 }, { type: 'bench', x: 17, y: 16 },
  { type: 'lamp', x: 19, y: -3 }, { type: 'lamp', x: 19, y: 17 }, { type: 'lamp', x: -4, y: 8 },
];
const FIRST_RESIDENTS = [
  { id: 'guide', kind: 'talk', name: 'みちこさん', actor: 'guide', x: 10, y: 6, facing: 'down',
    interval: 1750, patrol: [{ x: 10, y: 6 }, { x: 10, y: 5 }, { x: 11, y: 5 }, { x: 11, y: 6 }],
    lines: ['豊洲一丁目へようこそ！ 近くの人や家は、まんなかのボタンで調べられるよ。', 'この町ではクイズでわざを出すんだ。まずは運河の水の子と勝負してみたら？'] },
  { id: 'sign', kind: 'talk', name: '一丁目の立て札', actor: 'sign', x: 11, y: 11,
    lines: ['ここは豊洲一丁目。北と南に二軒ずつ、家がならんでいるよ。', '家の中の宝箱は、時間がたつとまた開けられるよ。'] },
  { id: 'park-sign', kind: 'talk', name: '西の小さな公園', actor: 'sign', x: -3, y: 4,
    lines: ['西の公園から北へまわると、運河の遊歩道まで歩けるよ。'] },
  { id: 'riku', kind: 'foe', name: 'リク', actor: 'rival', x: 13, y: 7, facing: 'left', weakness: 'japanese',
    subject: 'math', level: 2, hp: 44, power: 7, gold: 10, exp: 9, backdrop: 'park', duel: true,
    interval: 1350, patrol: [{ x: 13, y: 7 }, { x: 14, y: 7 }, { x: 14, y: 8 }, { x: 13, y: 8 }] },
  { id: 'drop', kind: 'foe', name: 'しずくん', actor: 'droplet', x: 17, y: 6, facing: 'left', weakness: 'math',
    subject: 'english', level: 1, hp: 34, power: 5, gold: 6, exp: 5, backdrop: 'canal',
    interval: 760, reaction: 'chase', notice: 4,
    patrol: [{ x: 17, y: 6 }, { x: 18, y: 6 }, { x: 19, y: 6 }, { x: 19, y: 7 }, { x: 18, y: 7 }, { x: 17, y: 7 }] },
  { id: 'leaf', kind: 'foe', name: 'はっぱまる', actor: 'leaf', x: 6, y: 7, facing: 'right', weakness: 'english',
    subject: 'japanese', level: 1, hp: 36, power: 5, gold: 7, exp: 6, backdrop: 'park',
    interval: 930, reaction: 'flee', notice: 3,
    patrol: [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 5, y: 8 }, { x: 6, y: 8 }] },
];

const NORTH_BANK = { left: 9, top: -13, right: 26, bottom: -5 };
export const OUTDOOR_AREAS = Object.freeze([
  {
    id: 'ichichome', bounds: STREET, ground: firstTerrain, houses: FIRST_HOUSES, objects: OBJECTS, residents: FIRST_RESIDENTS,
    plantings: [
      { x: -72, y: 28, type: 'planter-pink' }, { x: -82, y: 50, type: 'shrub-bed' },
      { x: 126, y: 59, type: 'shrub-bed' }, { x: 196, y: 62, type: 'planter-pink' },
      { x: 289, y: 80, type: 'shrub-bed' }, { x: 202, y: 203, type: 'shrub-bed' },
      { x: 300, y: 237, type: 'planter-pink' },
    ],
  },
  {
    id: 'north-bank', bounds: NORTH_BANK, ground: northTerrain, houses: [],
    objects: [
      { type: 'tree-gold', x: 13, y: -10 }, { type: 'tree', x: 16, y: -11 },
      { type: 'bench', x: 15, y: -8 }, { type: 'lamp', x: 19, y: -10 },
      { type: 'flowers', x: 10, y: -12 }, { type: 'flowers', x: 14, y: -11 }, { type: 'flowers', x: 17, y: -7 },
    ],
    plantings: [{ x: 231, y: -191, type: 'planter-pink' }, { x: 271, y: -119, type: 'shrub-bed' }],
    residents: [
      { id: 'north-sign', kind: 'talk', name: '運河の北広場', actor: 'sign', x: 12, y: -9,
        lines: ['ここは運河の北広場。道を南にもどると、一丁目の家が見えてくるよ。'] },
    ],
  },
]);
export const HOUSES = OUTDOOR_AREAS.flatMap(area => area.houses);
export const RESIDENTS = OUTDOOR_AREAS.flatMap(area => area.residents);
const HOUSE_BY_ID = Object.fromEntries(HOUSES.map(house => [house.id, house]));
export const OUTDOOR_LIMITS = Object.fromEntries(['left', 'top', 'right', 'bottom'].map(edge => [
  edge, (edge === 'left' || edge === 'top' ? Math.min : Math.max)(...OUTDOOR_AREAS.map(area => area.bounds[edge])),
]));

export function outdoorAreaAt(x, y) {
  return OUTDOOR_AREAS.find(({ bounds: area }) => x >= area.left && x < area.right && y >= area.top && y < area.bottom);
}

const plots = [
  [{ type: 'bed', x: 6, y: 6 }, { type: 'shelf', x: 10, y: 5 }, { type: 'table', x: 10, y: 8 }, { type: 'plant', x: 16, y: 10 }],
  [{ type: 'bed', x: 15, y: 6 }, { type: 'shelf', x: 8, y: 5 }, { type: 'table', x: 14, y: 8 }, { type: 'plant', x: 6, y: 11 }, { type: 'bench', x: 8, y: 9 }],
  [{ type: 'bed', x: 14, y: 6 }, { type: 'shelf', x: 14, y: 5 }, { type: 'table', x: 8, y: 8 }, { type: 'plant', x: 15, y: 10 }, { type: 'shelf', x: 11, y: 5 }],
];
const partitions = [
  [],
  [{ x: 11, y: 5 }, { x: 11, y: 6 }, { x: 11, y: 7 }],
  [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 7, y: 7 }, { x: 12, y: 8 }, { x: 13, y: 8 }],
];

export function roomFor(id) {
  const house = HOUSE_BY_ID[id];
  if (!house) return null;
  const furniture = plots[house.layout].map(item => ({ ...item, x: house.mirror ? 22 - item.x : item.x }));
  const chest = house.chest && { ...house.chest, kind: 'chest', type: 'chest' };
  return {
    house, furniture, chest, walls: partitions[house.layout],
    entry: { x: 11, y: 12 },
    exit: { kind: 'exit', x: 11, y: 13, house },
  };
}

export const streetDoor = house => ({ kind: 'door', x: house.x + 2, y: house.y + 3, house });

function firstTerrain(x, y) {
  if (x >= STREET.canal) return 'water';
  if (x === 19 || (x === 18 && (y < 0 || y > 13))) return 'quay';
  if ((x >= 9 && x <= 12) || (y >= 6 && y <= 8) ||
      (y === 5 && (x === 4 || x >= 13 && x <= 17)) ||
      (y === 14 && (x === 4 || x >= 13 && x <= 17)) ||
      (x >= -4 && (y === -2 || y === 16)) ||
      (x === -4 && y >= -2 && y <= 16) || (x >= -4 && x < 1 && y === 3)) return 'paving';
  return 'grass';
}

function northTerrain(x, y) {
  if (x >= STREET.canal) return 'water';
  if (x >= 18) return 'quay';
  if (x <= 11 || y === -12 || y === -7) return 'paving';
  return 'grass';
}

export function terrain(x, y) {
  return outdoorAreaAt(x, y)?.ground(x, y);
}

export function isBlocked(map, x, y) {
  if (map === 'street') {
    const area = outdoorAreaAt(x, y);
    if (!area || area.ground(x, y) === 'water') return true;
    if (area.houses.some(h => x >= h.x && x <= h.x + 4 && y >= h.y && y <= h.y + 3)) return true;
    return area.objects.some(obj => obj.type !== 'flowers' && obj.x === x && obj.y === y);
  }
  const room = roomFor(map);
  if (!room || x < 5 || x > 17 || y < 5 || y >= 13) return true;
  return [...room.walls, ...room.furniture, ...(room.chest ? [room.chest] : [])].some(o => o.x === x && o.y === y);
}

export function bootResidents(save) {
  const residents = RESIDENTS.map(item => ({
    ...item, patrolIndex: 0, nextStepAt: Infinity, hidden: (save.defeated[item.id] ?? -1) > save.steps,
  }));
  if (save.map === 'street') separateResidents(save, residents);
  return residents;
}

const samePos = (a, b) => a.x === b.x && a.y === b.y;
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const offsets = Object.values(DIRECTIONS);
const neighbors = point => offsets.map(({ dx, dy }) => ({ x: point.x + dx, y: point.y + dy }));
const facing = (from, to) => to.x !== from.x ? (to.x > from.x ? 'right' : 'left') : (to.y > from.y ? 'down' : 'up');

export function canStep(save, residents, x, y) {
  return !isBlocked(save.map, x, y) && (save.map !== 'street' ||
    !residents.some(npc => !npc.hidden && npc.x === x && npc.y === y));
}

function freeForResident(npc, point, save, residents) {
  return !samePos(point, save) && !isBlocked('street', point.x, point.y) &&
    !residents.some(other => other !== npc && !other.hidden && samePos(other, point));
}

function separateResidents(save, residents) {
  for (const npc of residents) {
    if (!npc.patrol || npc.hidden || !samePos(save, npc)) continue;
    const clear = neighbors(npc).find(point => freeForResident(npc, point, save, residents));
    if (clear) Object.assign(npc, clear);
  }
}

export function armResidents(save, residents, now) {
  if (save.map === 'street') separateResidents(save, residents);
  for (const npc of residents) if (npc.patrol) npc.nextStepAt = now + npc.interval;
}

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

function chooseResidentStep(npc, save, residents) {
  const free = point => freeForResident(npc, point, save, residents);
  const gap = distance(npc, save);
  if (gap <= npc.notice) {
    if (npc.reaction === 'chase') {
      if (gap === 1) return { face: facing(npc, save) };
      // 相手のいるマスではなく、障害物をよけて隣のマスまで向かう。
      return { step: firstTile(npc, free, point => distance(point, save) === 1) };
    }
    if (npc.reaction === 'flee') {
      const step = neighbors(npc).find(point => distance(point, save) > gap && free(point));
      return { step };
    }
  }
  if (samePos(npc, npc.patrol[npc.patrolIndex])) npc.patrolIndex = (npc.patrolIndex + 1) % npc.patrol.length;
  const waypoint = npc.patrol[npc.patrolIndex];
  if (!free(waypoint)) return {};
  const step = firstTile(npc, free, point => samePos(point, waypoint));
  if (npc.reaction === 'flee' && step && distance(step, save) <= npc.notice) return {};
  return { step };
}

// 探索の実時間で一度だけ進める。休止中にたまった歩数は適用しない。
export function advanceResidents(save, residents, now) {
  const changed = [];
  if (save.map !== 'street') return changed;
  for (const npc of residents) {
    if (!npc.patrol || now < npc.nextStepAt) continue;
    npc.nextStepAt = now + npc.interval;
    if (npc.hidden) {
      const home = npc.patrol[0];
      if ((save.defeated[npc.id] ?? Infinity) > save.steps || !freeForResident(npc, home, save, residents)) continue;
      Object.assign(npc, home, { hidden: false, patrolIndex: 0 });
      changed.push(npc);
      continue;
    }
    const { step, face } = chooseResidentStep(npc, save, residents);
    if (step) {
      Object.assign(npc, step, { facing: facing(npc, step) });
      changed.push(npc);
    } else if (face && face !== npc.facing) {
      npc.facing = face;
      changed.push(npc);
    }
  }
  return changed;
}

export function targetAt(save, residents) {
  const room = roomFor(save.map);
  const targets = save.map === 'street'
    ? [...HOUSES.map(streetDoor), ...residents.filter(npc => !npc.hidden)]
    : room ? [room.exit, ...(room.chest ? [room.chest] : [])] : [];
  const { dx, dy } = DIRECTIONS[save.facing] ?? DIRECTIONS.up;
  return targets.find(t => t.x === save.x + dx && t.y === save.y + dy) ??
    targets.find(t => Math.abs(t.x - save.x) + Math.abs(t.y - save.y) === 1 &&
      (t.kind !== 'door' || save.y === t.y + 1));
}
