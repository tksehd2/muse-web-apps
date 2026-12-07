import { HEIGHT, TILE, WIDTH } from './world.js';

// 画面が変わっても一マスは CSS 上の32px。表示する世界の範囲だけを変える。
export const TILE_DISPLAY_PX = 32;
export const LOOK_DELAY_MS = 235;

export function projectionFor(frame) {
  const zoom = TILE_DISPLAY_PX / TILE;
  return { zoom, width: frame.width / zoom, height: frame.height / zoom };
}

export function arenaLayout(view) {
  const x = WIDTH / 2, y = HEIGHT / 2;
  const spread = Math.min(88, Math.max(20, view.width / 2 - 40));
  const height = view.height / 2;
  return {
    player: { x: x - spread, y: y + Math.min(62, height - 13) },
    enemy: { x: x + spread, y: y + Math.min(21, height - 16) },
  };
}

function clampAxis(center, visible, min, max) {
  if (visible >= max - min) return (min + max) / 2;
  const half = visible / 2;
  return Math.max(min + half, Math.min(max - half, center));
}

export function clampFocus(point, view, bounds) {
  return {
    x: clampAxis(point.x, view.width, bounds.left, bounds.right),
    y: clampAxis(point.y, view.height, bounds.top, bounds.bottom),
  };
}

function withDeadZone(center, actor, radius) {
  return Math.max(actor - radius, Math.min(actor + radius, center));
}

export function nextFocus(target, actor, view, bounds, deadZone) {
  return clampFocus({
    x: withDeadZone(target.x, actor.x, deadZone.x),
    y: withDeadZone(target.y, actor.y, deadZone.y),
  }, view, bounds);
}
