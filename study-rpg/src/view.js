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

/** 遠景の絵と対峙の座標は独立させ、両方の足場を常に共通の地面に載せる。 */
export function arenaSurfaces(area, view, layout = arenaLayout(view)) {
  const cx = area.x + area.width / 2, cy = area.y + area.height / 2;
  const width = Math.max(864, view.width);
  const groundY = Math.floor(Math.min(cy + 1, layout.player.y - 20, layout.enemy.y - 20));
  const distantHeight = Math.max(280, groundY - (cy - view.height / 2));
  const groundHeight = Math.max(480, cy + view.height / 2 - groundY);
  return { left: cx - width / 2, width, groundY, distantY: groundY - distantHeight, distantHeight, groundHeight };
}

function clampAxis(center, visible, min, max) {
  if (visible >= max - min) return (min + max) / 2;
  const half = visible / 2;
  return Math.max(min + half, Math.min(max - half, center));
}

export function arenaEnemyHud(enemy, area, view, label) {
  const left = area.x + (area.width - view.width) / 2;
  const top = area.y + (area.height - view.height) / 2;
  const x = enemy.x - 27;
  // 名前の分だけ上端に余白を取り、狭いときだけ体力ゲージを下げる。
  const y = Math.max(enemy.y - 69, top + Math.ceil(label.height) + 9);
  return {
    x, y,
    labelX: clampAxis(x + 29.5, label.width, left + 4, left + view.width - 4),
    labelY: y - 5,
  };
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
