export const DIRECTIONS = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};
const offsets = Object.values(DIRECTIONS);
export const samePos = (a, b) => a.x === b.x && a.y === b.y;
export const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const neighbors = point => offsets.map(({ dx, dy }) => ({ x: point.x + dx, y: point.y + dy }));
export const facing = (from, to) => to.x !== from.x ? (to.x > from.x ? 'right' : 'left') : (to.y > from.y ? 'down' : 'up');
export const chasesIntoBattle = npc => npc.kind === 'foe' && npc.movement === 'chase';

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

function patrol({ npc, free, stepToward }) {
  if (!npc.patrol?.length) return {};
  if (samePos(npc, npc.patrol[npc.patrolIndex])) npc.patrolIndex = (npc.patrolIndex + 1) % npc.patrol.length;
  const waypoint = npc.patrol[npc.patrolIndex];
  return free(waypoint) ? { step: stepToward(point => samePos(point, waypoint)) } : {};
}

export const MOVEMENT_TYPES = Object.freeze({
  patrol,
  chase(context) {
    const { npc, player, gap, stepToward } = context;
    const hostile = chasesIntoBattle(npc);
    if (gap > npc.notice) return hostile ? { ...patrol(context), alerted: false } : patrol(context);
    if (hostile && !npc.alerted) return { alerted: true, face: facing(npc, player) };
    // 接触は敵が次の一歩を出すときに判定し、プレイヤーと同じマスには置かない。
    if (hostile && gap === 1) return { face: facing(npc, player), contact: true };
    if (gap === 1) return { face: facing(npc, player) };
    // 相手のマスに重ならず、通れる隣のマスへ向かう。
    return { step: stepToward(point => distance(point, player) === 1) };
  },
  flee(context) {
    const { npc, player, gap, free } = context;
    if (gap <= npc.notice) return { step: neighbors(npc).find(point => distance(point, player) > gap && free(point)) };
    const intent = patrol(context);
    return intent.step && distance(intent.step, player) <= npc.notice ? {} : intent;
  },
});

export function chooseResidentMove(npc, player, free, types = MOVEMENT_TYPES) {
  if (!npc.movement || !Object.hasOwn(types, npc.movement)) return {};
  const intent = types[npc.movement]({
    npc, player, gap: distance(npc, player), free, neighbors,
    stepToward: predicate => firstTile(npc, free, predicate),
  });
  // どの移動型でも、最終的な一歩の衝突判定は共通にする。
  if (intent.step && (distance(npc, intent.step) !== 1 || !free(intent.step))) return {};
  return intent;
}
