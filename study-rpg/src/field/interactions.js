import { closedChestDialogue } from '../dialogue.js';
import { openChest } from '../rules.js';
import { playFishFeed } from './fish-feed.js';
import { SHOP_ROLES } from '../content/shops.js';

// 一種類の表示・状態・操作をここで共有し、各区画には配置だけを書く。
export const FIELD_TYPES = Object.freeze({
  door: {
    label: target => target.house?.sign ? `${target.house.title}に入る` : '家に入る', icon: 'door', markerHeight: 27,
    adjacent: (target, state) => state.y === target.y + 1,
    run: (target, context) => context.enterHouse(target.house),
  },
  exit: {
    label: '外に出る', icon: 'door',
    run: (target, context) => context.exitHouse(target.house),
  },
  talk: {
    label: '話す・読む', icon: 'talk',
    run: (target, context) => context.showDialogue({ name: target.name, lines: target.lines, cursor: 0 }),
  },
  foe: {
    label: target => target.duel ? '対戦する' : '戦う', icon: 'battle',
    run: (target, context) => context.startBattle(target),
  },
  fishFeed: {
    label: 'えさを投げる', icon: 'fish-feed',
    run: (target, context) => context.worldEffect(playFishFeed, target),
  },
  merchant: {
    label: target => `${SHOP_ROLES[target.role].label}を みる`,
    icon: 'merchant', blocks: true, markerHeight: 27,
    run: (target, context) => context.openShop(target.role),
  },
  decorate: {
    label: 'かぐを かざる', icon: 'decorate', blocks: true,
    run: (target, context) => context.openDecoration(),
  },
  chest: {
    label: '宝箱を調べる', icon: 'chest', blocks: true, originY: .86,
    texture: (target, state, now) => (state.chests[target.id] ?? 0) > now
      ? target.openAsset ?? 'chest-open' : target.asset ?? 'chest',
    refreshAt: (target, state) => state.chests[target.id],
    run(target, context) {
      const reward = openChest(context.state, target, context.now());
      if (!reward.gold) return context.showDialogue(closedChestDialogue(reward.remaining));
      context.playSound('coin');
      context.floatAt(target.x, target.y, `+${reward.gold}G`);
      return context.fieldChanged();
    },
  },
});

const typeOf = (target, types) => target && Object.hasOwn(types, target.kind) ? types[target.kind] : undefined;

export function fieldPresentation(target, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  if (!type) return { label: 'アクション', icon: 'idle', markerHeight: 26 };
  const label = typeof type.label === 'function' ? type.label(target) : type.label;
  return { label, icon: type.icon ?? target.kind, markerHeight: target.markerHeight ?? type.markerHeight ?? 26 };
}

export function fieldBlocks(target, state, types = FIELD_TYPES) {
  const rule = target.blocks ?? typeOf(target, types)?.blocks;
  return typeof rule === 'function' ? rule(target, state) : rule === true;
}

export function fieldVisual(target, state, now, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  const texture = type?.texture?.(target, state, now) ?? target.asset;
  return texture ? { texture, ...(target.frame === undefined ? {} : { frame: target.frame }),
    originY: target.originY ?? type?.originY ?? .88 } : null;
}

export function nextFieldRefresh(targets, state, now, types = FIELD_TYPES) {
  let soonest = Infinity;
  for (const target of targets) {
    const at = typeOf(target, types)?.refreshAt?.(target, state);
    if (at > now && at < soonest) soonest = at;
  }
  return soonest;
}

export function chooseFieldTarget(state, targets, direction, types = FIELD_TYPES) {
  const ready = targets.filter(target => {
    const type = typeOf(target, types);
    return type && (!target.requiresFacing || state.facing === target.requiresFacing) &&
      (!type.available || type.available(target, state));
  });
  const same = (target, x, y) => target.x === x && target.y === y;
  const frontX = state.x + direction.dx, frontY = state.y + direction.dy;
  return ready.find(target => target.trigger !== 'tile' && (same(target, frontX, frontY) ||
    (target.frontWidth && direction.dx === 0 && target.y === frontY && Math.abs(target.x - frontX) <= (target.frontWidth - 1) / 2))) ??
    ready.find(target => target.trigger === 'tile' && same(target, state.x, state.y)) ??
    ready.find(target => target.trigger !== 'tile' && target.trigger !== 'front' &&
      Math.abs(target.x - state.x) + Math.abs(target.y - state.y) === 1 &&
      (typeOf(target, types).adjacent?.(target, state) ?? true));
}

export function makeFieldRunner(types = FIELD_TYPES) {
  const active = new Set();
  return (target, context) => {
    const run = typeOf(target, types)?.run;
    if (!run) return false;
    const key = JSON.stringify([context.state.map, target.kind, target.id ?? [target.x, target.y]]);
    if (active.has(key)) return false;
    active.add(key);
    try {
      const result = run(target, context);
      if (result && typeof result.then === 'function') {
        return Promise.resolve(result).finally(() => active.delete(key));
      }
      active.delete(key);
      return true;
    } catch (error) {
      active.delete(key);
      throw error;
    }
  };
}
