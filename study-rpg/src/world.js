import { groundBlocks, propBlocks } from './content/art.js';
import { OUTDOOR_AREAS } from './content/regions/index.js';
import { ROOM_LAYOUTS } from './content/room-layouts.js';
import { chooseFieldTarget, fieldBlocks } from './field/interactions.js';
import { chasesIntoBattle, chooseResidentMove, DIRECTIONS, facing, neighbors, samePos } from './field/movement.js';
import { DECOR_BY_ID, furnitureAt, nearestHome } from './housing.js';

export { STREET } from './content/regions/ichichome.js';
export { DIRECTIONS, OUTDOOR_AREAS };
export const TILE = 16, COLS = 22, ROWS = 15, WIDTH = COLS * TILE, HEIGHT = ROWS * TILE;
export const HOUSES = OUTDOOR_AREAS.flatMap(area => area.houses);
export const RESIDENTS = OUTDOOR_AREAS.flatMap(area => area.residents);
const OUTDOOR_INTERACTABLES = OUTDOOR_AREAS.flatMap(area => area.interactables ?? []);
const HOUSE_BY_ID = new Map(HOUSES.map(house => [house.id, house]));
const EMPTY = Object.freeze([]);
const EMPTY_FIELD = { field: {} };

export const OUTDOOR_LIMITS = Object.fromEntries(['left', 'top', 'right', 'bottom'].map(edge => [
  edge, (edge === 'left' || edge === 'top' ? Math.min : Math.max)(...OUTDOOR_AREAS.map(area => area.bounds[edge])),
]));

export function outdoorAreaAt(x, y) {
  return OUTDOOR_AREAS.find(({ bounds: area }) => x >= area.left && x < area.right && y >= area.top && y < area.bottom);
}

export function fieldObjectsFor(map) {
  return map === 'street' ? OUTDOOR_INTERACTABLES : HOUSE_BY_ID.get(map)?.interactables ?? EMPTY;
}

export function roomFor(id) {
  const house = HOUSE_BY_ID.get(id);
  if (!house) return null;
  const layout = ROOM_LAYOUTS[house.layout];
  return {
    house, furniture: [...layout.furniture, ...(house.furniture ?? [])].map(item => ({ ...item, x: house.mirror ? 22 - item.x : item.x })),
    theme: layout.theme, bounds: layout.bounds ?? { left: 5, top: 5, right: 18, bottom: 13 },
    walls: layout.walls, interactables: fieldObjectsFor(id),
    entry: { x: 11, y: 12 },
    exit: { id, kind: 'exit', x: 11, y: 13, house },
  };
}

export function homeRespawn(save) {
  const current = roomFor(save.map);
  const point = current ? { x: current.house.x + 2, y: current.house.y + 4 } : save;
  const home = nearestHome(HOUSES.filter(h => h.placement), save.housing.homes, point);
  return home ? { map: home.id, ...roomFor(home.id).entry, facing: 'up' } : null;
}

export const streetDoor = house => ({ id: house.id, kind: 'door', x: house.x + 2, y: house.y + 3, house });
const OUTDOOR_DOORS = HOUSES.map(streetDoor);
export const terrain = (x, y) => outdoorAreaAt(x, y)?.ground(x, y);

function placedBlocker(objects, point, state) {
  return objects.some(object => samePos(object, point) && fieldBlocks(object, state));
}

export function isBlocked(map, x, y, state = EMPTY_FIELD) {
  const point = { x, y };
  if (map === 'street') {
    const area = outdoorAreaAt(x, y);
    if (!area || groundBlocks(area.ground(x, y))) return true;
    if (area.houses.some(h => x >= h.x && x <= h.x + 4 && y >= h.y && y <= h.y + 3)) return true;
    return placedBlocker(area.interactables ?? EMPTY, point, state) ||
      area.objects.some(obj => propBlocks(obj.type) && samePos(obj, point));
  }
  const room = roomFor(map);
  if (!room) return true;
  const { left, top, right, bottom } = room.bounds;
  if (x < left || x >= right || y < top || y >= bottom) return true;
  return room.walls.some(tile => samePos(tile, point)) ||
    room.furniture.some(obj => propBlocks(obj.type) && obj.y === y && Math.abs(obj.x - x) <= ((obj.width ?? 1) - 1) / 2) ||
    placedBlocker(room.interactables, point, state) || DECOR_BY_ID[furnitureAt(state.housing, map, x, y)?.id]?.blocks === true;
}

export function bootResidents(save) {
  const residents = RESIDENTS.map(item => ({
    ...item, home: item.patrol?.[0] ?? { x: item.x, y: item.y }, patrolIndex: 0,
    nextStepAt: Infinity, hidden: (save.defeated[item.id] ?? -1) > save.steps, alerted: false,
  }));
  if (save.map === 'street') separateResidents(save, residents);
  return residents;
}

export function chaseContactAt(save, residents, x, y) {
  if (save.map !== 'street') return undefined;
  const foe = residents.find(npc => !npc.hidden && chasesIntoBattle(npc) && npc.x === x && npc.y === y);
  return foe && !isBlocked(save.map, x, y, save) ? foe : undefined;
}

export function canStep(save, residents, x, y) {
  return !isBlocked(save.map, x, y, save) && (save.map !== 'street' ||
    !residents.some(npc => !npc.hidden && npc.x === x && npc.y === y));
}

function freeForResident(npc, point, save, residents) {
  return !samePos(point, save) && !isBlocked('street', point.x, point.y, save) &&
    !residents.some(other => other !== npc && !other.hidden && samePos(other, point));
}

function separateResidents(save, residents) {
  for (const npc of residents) {
    if (!npc.movement || npc.hidden || !samePos(save, npc)) continue;
    const clear = neighbors(npc).find(point => freeForResident(npc, point, save, residents));
    if (clear) Object.assign(npc, clear);
  }
}

export function armResidents(save, residents, now) {
  if (save.map === 'street') separateResidents(save, residents);
  for (const npc of residents) if (npc.movement) npc.nextStepAt = now + npc.interval;
}

// 探索の実時間で一度だけ進める。休止中にたまった歩数は適用しない。
export function advanceResidents(save, residents, now) {
  const changed = [];
  if (save.map !== 'street') return { changed };
  for (const npc of residents) {
    if (!npc.movement || now < npc.nextStepAt) continue;
    npc.nextStepAt = now + npc.interval;
    if (npc.hidden) {
      if ((save.defeated[npc.id] ?? Infinity) > save.steps || !freeForResident(npc, npc.home, save, residents)) continue;
      Object.assign(npc, npc.home, { hidden: false, patrolIndex: 0, alerted: false });
      changed.push(npc);
      continue;
    }
    const { step, face, alerted, contact } = chooseResidentMove(npc, save, point => freeForResident(npc, point, save, residents));
    const alertChanged = alerted !== undefined && alerted !== npc.alerted;
    const faceChanged = face && face !== npc.facing;
    if (alertChanged) npc.alerted = alerted;
    if (step) {
      Object.assign(npc, step, { facing: facing(npc, step) });
    } else if (faceChanged) npc.facing = face;
    if (step || faceChanged || alertChanged) changed.push(npc);
    if (contact && chasesIntoBattle(npc)) return { changed, contact: npc };
  }
  return { changed };
}

export function targetAt(save, residents) {
  const room = roomFor(save.map);
  const targets = save.map === 'street'
    ? [...OUTDOOR_DOORS, ...residents.filter(npc => !npc.hidden && !chasesIntoBattle(npc)), ...OUTDOOR_INTERACTABLES]
    : room ? [room.exit, ...room.interactables] : EMPTY;
  return chooseFieldTarget(save, targets, DIRECTIONS[save.facing] ?? DIRECTIONS.up);
}
