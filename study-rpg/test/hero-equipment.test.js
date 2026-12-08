import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attachHeroEquipment } from '../src/hero-equipment.js';

function makeLayer() {
  return {
    scene: {}, texture: { key: '__DEFAULT' }, frame: { name: 0 },
    setOrigin(x, y) { this.origin = [x, y]; return this; },
    setPosition(x, y) { this.position = [x, y]; return this; },
    setScale(x, y) { this.scale = [x, y]; return this; },
    setAlpha(value) { this.alpha = value; return this; },
    setVisible(value) { this.visible = value; return this; },
    setDepth(value) { this.depth = value; return this; },
    setFrame(name) { this.frame = { name }; return this; },
    setTexture(key, name) { this.texture = { key }; return this.setFrame(name); },
    destroy() { this.scene = null; },
  };
}

test('人物のコマ・基準位置・向きに装備を同期し、段階違いは同じ素材を使う', () => {
  const hero = Object.assign(new EventEmitter(), { originY: .91, frame: { name: 8 }, depth: 15, x: 13, y: 14,
    scaleX: 2.2, scaleY: 2.2, alpha: 1, visible: true });
  const layers = [];
  const gear = attachHeroEquipment(hero, () => {
    const layer = makeLayer();
    layers.push(layer);
    return layer;
  }, { body: 'vest-1', head: 'cap-2', weapon: 'sword-3' });
  const [torso, head, weapon] = layers;
  for (const layer of layers) {
    assert.deepEqual(layer.position, [13, 14]);
    assert.deepEqual(layer.scale, [2.2, 2.2]);
    assert.ok(Math.abs(layer.origin[1] * 40 - 4 - hero.originY * 32) < 1e-9);
    assert.equal(layer.frame.name, 8);
  }
  hero.frame.name = 12;
  hero.emit('animationupdate');
  assert.ok(layers.every(layer => layer.frame.name === 12));
  hero.frame.name = 0;
  hero.emit('animationstart');
  assert.ok(weapon.depth < hero.depth && hero.depth < torso.depth && torso.depth < head.depth);
  hero.frame.name = 91;
  hero.emit('animationupdate');
  assert.ok(layers.every(layer => layer.frame.name === 91));
  assert.ok(weapon.depth > hero.depth);
  hero.alpha = .35;
  hero.x = 8;
  gear.follow();
  assert.ok(layers.every(layer => layer.position[0] === 8 && layer.alpha === .35));
  gear.equip({ body: null, head: 'band-1', weapon: 'sword-5' });
  assert.equal(torso.visible, false);
  assert.equal(head.texture.key, 'gear-band');
  assert.equal(weapon.texture.key, 'gear-sword');
  hero.emit('destroy');
  assert.ok(layers.every(layer => layer.scene === null));
});
