import { ACTOR_FRAME, GEAR_FRAME } from './content/art.js';
import { GEAR_BY_ID } from './equipment.js';

const SLOTS = ['body', 'head', 'weapon'];

export function attachHeroEquipment(hero, createLayer, equipped) {
  const layers = SLOTS.map(slot => ({ slot, sprite: createLayer() }));
  // シートに足した余白を除いて、人物と同じ足元を基準にする。
  for (const { sprite } of layers) {
    sprite.setOrigin(.5, (GEAR_FRAME.top + hero.originY * ACTOR_FRAME) / GEAR_FRAME.height).setVisible(false);
  }

  function syncDepth(layer, frame) {
    const facesAway = Math.floor(frame / 8) % 4 === 0;
    const offset = layer.slot === 'weapon' ? (facesAway ? -.03 : .03) : layer.slot === 'head' ? .02 : .01;
    const depth = hero.depth + offset;
    if (layer.sprite.depth !== depth) layer.sprite.setDepth(depth);
  }

  function syncFrame() {
    const frame = Number(hero.frame.name);
    if (!Number.isInteger(frame)) return;
    for (const layer of layers) {
      if (!layer.key) continue;
      const { sprite, key } = layer;
      if (sprite.texture.key !== key) sprite.setTexture(key, frame);
      else if (sprite.frame.name !== frame) sprite.setFrame(frame);
      syncDepth(layer, frame);
    }
  }

  function follow() {
    for (const layer of layers) {
      if (!layer.key) continue;
      layer.sprite.setPosition(hero.x, hero.y).setScale(hero.scaleX, hero.scaleY)
        .setAlpha(hero.alpha).setVisible(hero.visible);
      syncDepth(layer, Number(hero.frame.name));
    }
  }

  function equip(items) {
    for (const layer of layers) {
      const family = GEAR_BY_ID[items[layer.slot]]?.family;
      layer.key = family ? `gear-${family}` : null;
      if (!family) layer.sprite.setVisible(false);
    }
    syncFrame();
    follow();
  }

  // 装備側に再生時計は持たせない。人物が確定したコマだけを同期する。
  hero.on('animationstart', syncFrame).on('animationupdate', syncFrame);
  hero.once('destroy', () => {
    for (const { sprite } of layers) if (sprite.scene) sprite.destroy();
  });
  equip(equipped);
  return { equip, follow };
}
