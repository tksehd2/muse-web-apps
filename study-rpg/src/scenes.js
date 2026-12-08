import Phaser from 'phaser';
import { WIDTH, HEIGHT, OUTDOOR_AREAS, OUTDOOR_LIMITS, TILE, terrain, roomFor } from './world.js';
import { arenaEnemyHud, arenaLayout, arenaSurfaces, clampFocus, LOOK_DELAY_MS, nextFocus, projectionFor } from './view.js';
import { ACTOR_ART, ACTOR_FRAME, GEAR_ART, GEAR_FRAME, GROUND_ART, HOUSE_ART, PROP_ART,
  SHOP_MERCHANT_IDLE, SHOP_MERCHANT_BLINK, WORLD_ART, PAINTED_ART, FX_ART, ACTOR_DENSITY } from './content/art.js';
import { fieldPresentation, fieldVisual } from './field/interactions.js';
import { FIELD_MAP_CHANGING } from './field/effects.js';
import { chasesIntoBattle } from './field/movement.js';
import { actorLayersAt, fieldDepth } from './field/render-order.js';
import { attachHeroEquipment } from './hero-equipment.js';
import { DECOR, DECOR_BY_ID, furnitureAt, placementsFor } from './housing.js';
import { SHOP_ROLES } from './content/shops.js';
import { heroActor } from './hero-identity.js';
import { SKILLS, TUNING } from './rules.js';

const MOTIONS = ['idle', 'move', 'attack', 'cast'];
const DIRECTIONS = ['up', 'down', 'left', 'right'];
const COLORS = { math: 0xff9764, english: 0x68d9ff, japanese: 0xa0e078, hit: 0xff806f, guard: 0x8bffe1 };
const base = import.meta.env.BASE_URL + 'art/';
const worldArt = base + WORLD_ART.directory;
const painted = base + PAINTED_ART;
const tilePixels = TILE * WORLD_ART.density;
const worldDetailScale = 1 / WORLD_ART.density;
const center = v => v * TILE + TILE / 2;
const foot = y => y * TILE + 14;
// 絵はPNGから表示し、コードは置く大きさだけを指定する。
const fxSprite = (scene, art, x, y, w, h) =>
  scene.add.image(x, y, 'fx-' + art).setDisplaySize(w, h);
const shadow = (scene, x, y, width = 14) => fxSprite(scene, 'shadow', x, y - 1, width, width / 4).setAlpha(.38);
const keyFor = (actor, facing, motion) => `${actor}-${facing}-${motion}`;
const merchantIdleKey = frame => `merchant-idle-${frame}`;
const merchantBlinkKey = frame => `merchant-blink-${frame}`;
const position = (sprite, x, y) => sprite.setPosition(center(x), foot(y));
function syncCosmetic(sprite, equipped) {
  const active = equipped === 'magic-circle';
  sprite.setVisible(active);
  if (active) sprite.play('magic-circle-loop', true);
  else sprite.anims.stop();
}
const OVERDRAW = 256;
const pixelsOf = bounds => Object.fromEntries(['left', 'top', 'right', 'bottom'].map(edge => [edge, bounds[edge] * TILE]));
const STREET_LIMIT = pixelsOf(OUTDOOR_LIMITS);
const FOLLOW_ZONE = { x: 2 * TILE, y: 1.5 * TILE };
const townPattern = (x, y) => {
  const hash = Math.imul(x ^ (y << 4), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) % 13;
};

function groundFrame(kind, x, y) {
  const { firstFrame, animation, patternSize } = GROUND_ART[kind];
  if (patternSize) {
    // 区画内の相対座標ではなく、町全体の座標で石や草の模様をつなぐ。
    const offset = n => (n % patternSize + patternSize) % patternSize;
    return firstFrame + offset(y) * patternSize + offset(x);
  }
  return firstFrame + (animation ? townPattern(x, y) % animation.frames : 0);
}

class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    for (const key of ['street-surround', 'room-surround', 'window', 'threshold', 'shop-counter', 'shop-shelf']) {
      this.load.image(key, worldArt + key + '.png');
    }
    for (const role of Object.keys(SHOP_ROLES)) this.load.image(`shop-mat-${role}`, worldArt + `shop-mat-${role}.png`);
    for (let wall = 0; wall <= WORLD_ART.shopWall; wall++) this.load.image(`wall-${wall}`, worldArt + `wall-${wall}.png`);
    this.load.spritesheet('tiles', worldArt + 'tiles.png', { frameWidth: tilePixels, frameHeight: tilePixels });
    for (const key of FX_ART) this.load.image('fx-' + key, painted + 'fx-' + key + '.png');
    for (const [actor, file] of Object.entries(ACTOR_ART)) {
      this.load.spritesheet(actor, painted + file + '.png', { frameWidth: ACTOR_FRAME, frameHeight: ACTOR_FRAME });
    }
    for (const key of GEAR_ART) {
      this.load.spritesheet(key, painted + key + '.png', { frameWidth: GEAR_FRAME.width, frameHeight: GEAR_FRAME.height });
    }
    for (const { id } of SKILLS) this.load.image(`skill-${id}-icon`, painted + `skill-${id}-icon.png`);
    for (const id of ['fire', 'water', 'grass']) this.load.image(`element-${id}`, painted + `element-${id}-icon.png`);
    for (const id of ['talk', 'alert', 'shield']) this.load.image(`ui-${id}`, painted + `ui-${id}.png`);
    const shopIdle = SHOP_MERCHANT_IDLE.atlas;
    this.load.atlas(shopIdle, base + shopIdle + '.png', base + shopIdle + '.json');
    this.load.spritesheet(SHOP_MERCHANT_BLINK.texture, base + SHOP_MERCHANT_BLINK.texture + '.png', {
      frameWidth: SHOP_MERCHANT_BLINK.width, frameHeight: SHOP_MERCHANT_BLINK.height,
    });
    for (const key of new Set(Object.values(SHOP_ROLES).flatMap(role => role.wares).filter(key => key.startsWith('gear-')))) {
      this.load.image(`${key}-icon`, painted + `${key}-icon.png`);
    }
    for (const item of DECOR) if (!item.cosmetic) this.load.image(`decor-${item.id}`, worldArt + `decor-${item.id}.png`);
    this.load.spritesheet('magic-circle', painted + 'magic-circle.png', { frameWidth: 40, frameHeight: 24 });
    for (const [name, { file }] of Object.entries(PROP_ART)) this.load.image(name, worldArt + file + '.png');
    for (const [i, file] of HOUSE_ART.entries()) this.load.image('house-' + i, worldArt + file + '.png');
    for (const name of ['hit', 'hit-weak', 'hit-critical', 'cast', 'guard-ready', 'guard-tick', 'guard', 'coin', 'win']) {
      this.load.audio(name, base + name + '.wav');
    }
  }

  create() {
    for (const actor of Object.keys(ACTOR_ART)) {
      for (const [motionIndex, motion] of MOTIONS.entries()) {
        for (const [facingIndex, facing] of DIRECTIONS.entries()) {
          const start = (motionIndex * 4 + facingIndex) * 8;
          this.anims.create({
            key: keyFor(actor, facing, motion),
            frames: this.anims.generateFrameNumbers(actor, { start, end: start + 7 }),
            frameRate: motion === 'idle' ? 6 : motion === 'move' ? 60 : motion === 'cast' ? 32 : 23,
            repeat: motion === 'idle' || motion === 'move' ? -1 : 0,
          });
        }
      }
    }
    for (const { firstFrame, animation } of Object.values(GROUND_ART)) {
      if (!animation) continue;
      this.anims.create({
        key: animation.key,
        frames: this.anims.generateFrameNumbers('tiles', { start: firstFrame, end: firstFrame + animation.frames - 1 }),
        frameRate: animation.rate, repeat: -1, yoyo: true,
      });
    }
    for (const [row, [name, { rate }]] of Object.entries(SHOP_MERCHANT_IDLE.motions).entries()) {
      const frames = Array.from({ length: SHOP_MERCHANT_IDLE.count }, (_, index) => ({
        key: SHOP_MERCHANT_IDLE.atlas, frame: `${name}-${index}`,
      }));
      this.anims.create({ key: merchantIdleKey(name), frames, frameRate: rate, repeat: 0 });
      const blink = SHOP_MERCHANT_BLINK;
      const closedEyes = blink.order.map(index => ({ key: blink.texture, frame: row * 2 + index }));
      this.anims.create({ key: merchantBlinkKey(name), frameRate: blink.rate, repeat: 0,
        frames: [frames[0], ...closedEyes, frames[0]] });
    }
    this.anims.create({ key: 'magic-circle-loop', frames: this.anims.generateFrameNumbers('magic-circle', { start: 0, end: 7 }),
      frameRate: 9, repeat: -1 });
    this.scene.start('World');
  }
}

class World extends Phaser.Scene {
  constructor(bridge) {
    super('World');
    this.bridge = bridge;
  }

  create() {
    this.bridge.world = this;
    this.map = null;
    this.motion = new Map();
    this.fieldSprites = new Map();
    this.refresh(false);
    this.bridge.onReady();
  }

  decorateStreet(put) {
    put(this.add.image(-OVERDRAW, -OVERDRAW, 'street-surround').setOrigin(0));
    // 地面を先に作り、隣の区画にかかる木などが地面に隠れない順で配置する。
    this.chunkViews = OUTDOOR_AREAS.map(area => {
      const bounds = pixelsOf(area.bounds);
      const ground = put(this.add.container(0, 0));
      this.drawOutdoorGround(area, bounds, ground);
      return { area, bounds, ground, depthObjects: [] };
    });
    for (const chunk of this.chunkViews) {
      const props = put(this.add.container(0, 0));
      chunk.props = props;
      const putProp = sprite => props.add(sprite);
      const { area } = chunk;
      this.drawOutdoorEdges(area, props);
      for (const house of area.houses) {
        props.add(fxSprite(this, 'shadow', house.x * TILE + 42, house.y * TILE + 60, 70, 8).setAlpha(.32));
        const image = this.add.image(house.x * TILE, house.y * TILE, 'house-' + house.roof)
          .setOrigin(0).setScale(worldDetailScale);
        this.placeDrawable(image, foot(house.y + 3), house.sortOrder, true, putProp, chunk);
        if (house.sign) {
          const sign = this.add.image(center(house.x + 2), house.y * TILE + 21, house.sign).setScale(worldDetailScale);
          this.placeDrawable(sign, foot(house.y + 3), (house.sortOrder ?? 0) + .1, true, putProp, chunk);
        }
      }
      for (const prop of area.objects) {
        const isTree = PROP_ART[prop.type]?.canopy;
        const x = center(prop.x), y = foot(prop.y);
        if (isTree) {
          props.add(fxSprite(this, 'shadow', x + 4, y + 1, 29, 8).setAlpha(.33));
        }
        this.drawProp(prop, x, y, isTree ? .92 : .88, putProp, chunk);
      }
      for (const plant of area.plantings ?? []) {
        this.drawProp(plant, plant.x, plant.y, .9, putProp, chunk);
      }
      for (const target of area.interactables ?? []) this.drawFieldObject(target, putProp, chunk);
    }
  }

  drawOutdoorGround(area, bounds, group) {
    const key = 'ground-' + area.id;
    const { left, top, right, bottom } = area.bounds;
    if (!this.textures.exists(key)) {
      const floor = this.textures.createCanvas(key, (right - left) * tilePixels, (bottom - top) * tilePixels);
      const atlas = this.textures.get('tiles').getSourceImage();
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const tile = groundFrame(area.ground(x, y), x, y);
          floor.context.drawImage(atlas, tile * tilePixels, 0, tilePixels, tilePixels,
            (x - left) * tilePixels, (y - top) * tilePixels, tilePixels, tilePixels);
        }
      }
      floor.refresh();
    }
    group.add(this.add.image(bounds.left, bounds.top, key).setOrigin(0).setScale(worldDetailScale));
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const { firstFrame, animation } = GROUND_ART[area.ground(x, y)];
        if (!animation || townPattern(x, y) !== 5) continue;
        const ground = this.add.sprite(x * TILE, y * TILE, 'tiles', firstFrame + 1).setOrigin(0).setScale(worldDetailScale);
        group.add(ground);
        ground.play(animation.key).anims.setProgress(((y % 4 + 4) % 4) / 4);
      }
    }
  }

  drawOutdoorEdges(area, group) {
    const { left, top, right, bottom } = area.bounds;
    const edge = (art, x, y, w, h, alpha = 1) =>
      group.add(fxSprite(this, art, x, y, w, h).setOrigin(0).setAlpha(alpha));
    // 登録済みの地面が続く区画の境や、水の中には敷石を置かない。
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const tile = area.ground(x, y);
        if (GROUND_ART[tile].shore) continue;
        const wx = x * TILE, wy = y * TILE;
        const north = terrain(x, y - 1), south = terrain(x, y + 1);
        if (GROUND_ART[tile].verge && GROUND_ART[south]?.path) edge('edge-verge', wx, wy + TILE - 3, TILE, 3, .68);
        if (GROUND_ART[tile].verge && GROUND_ART[north]?.path) edge('edge-verge', wx, wy, TILE, 3, .62);
        if (!north) edge('edge-horizontal', wx, wy - 4, TILE, 8);
        if (!south) edge('edge-horizontal', wx, wy + TILE - 4, TILE, 8);
        const west = terrain(x - 1, y), east = terrain(x + 1, y);
        if (!west) edge('edge-vertical', wx - 4, wy, 5, TILE);
        if (!east) edge('edge-vertical', wx + TILE - 2, wy, 5, TILE);
        if (GROUND_ART[east]?.shore) edge('edge-quay', wx + TILE - 9, wy, 11, TILE);
      }
    }
  }

  decorateRoom(room, put) {
    put(this.add.image(-OVERDRAW, -OVERDRAW, 'room-surround').setOrigin(0));
    const shop = room.theme === 'shop';
    const { left, right, top, bottom } = room.bounds;
    const wallX = left * TILE, width = (right - left) * TILE;
    put(fxSprite(this, 'room-shadow', wallX - 24, 44, width + 47, 182).setOrigin(0).setAlpha(.66));
    put(fxSprite(this, 'room-trim', wallX - 8, 51, width + 16, 164).setOrigin(0));
    const wallKey = `wall-${shop ? WORLD_ART.shopWall : room.house.wall}`;
    for (let x = wallX - 4; x < wallX + width + 4; x += TILE) {
      const plank = this.add.image(x, 54, wallKey).setOrigin(0).setScale(worldDetailScale);
      const remaining = wallX + width + 4 - x;
      if (remaining < TILE) plank.setCrop(0, 0, remaining * WORLD_ART.density, plank.height);
      put(plank);
    }
    for (const x of room.theme === 'home' ? [wallX + 74] : [wallX + 38, wallX + width - 46]) {
      put(this.add.image(x, 54, 'window').setOrigin(0).setScale(worldDetailScale));
    }
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const floorTile = shop ? WORLD_ART.shopFloor + townPattern(x, y) % 3 : 10 + room.house.wall;
        put(this.add.image(x * TILE, y * TILE, 'tiles', floorTile).setOrigin(0).setScale(worldDetailScale));
      }
    }
    if (!shop && room.theme !== 'home') {
      const x = room.house.layout === 2 ? 103 : room.house.mirror ? 190 : 145;
      const y = room.house.layout === 1 ? 151 : 126;
      put(this.add.image(x, y, 'decor-patch-rug').setOrigin(0).setDisplaySize(54, 27));
    }
    if (shop) {
      for (const prop of room.furniture.filter(item => item.type === 'shop-stand')) {
        const x = center(prop.x) - 22, y = (prop.y + 1) * TILE + 1;
        put(this.add.image(x, y, `shop-mat-${prop.role}`).setOrigin(0).setScale(worldDetailScale));
      }
    }
    if (room.theme === 'home') {
      const { x, y, width, height } = room.house.placement;
      put(fxSprite(this, 'home-grid', x * TILE, y * TILE, width * TILE, height * TILE).setOrigin(0).setAlpha(.44));
    }
    put(this.add.image(173, 205, 'threshold').setOrigin(0).setScale(worldDetailScale));
    for (const wallTile of room.walls) {
      put(fxSprite(this, 'partition', wallTile.x * TILE, wallTile.y * TILE + 2, TILE, 13).setOrigin(0));
    }
    for (const prop of room.furniture) this.drawProp(prop, center(prop.x), foot(prop.y), .88, put);
    for (const target of room.interactables) this.drawFieldObject(target, put);
  }

  tileAnchor(x, y) {
    return { x: center(x), y: foot(y) };
  }

  // キャラクターと遮蔽物だけを同じレイヤーに入れ、足元順で描く。
  placeDrawable(sprite, footY, sortOrder, sortByY, put, chunk) {
    const item = { sprite, chunk, active: true };
    if (!sortByY && sortOrder === undefined) put(sprite);
    else {
      this.depthLayer.add(sprite.setDepth(fieldDepth(footY, sortOrder)));
      if (chunk) chunk.depthObjects.push(item);
    }
    return item;
  }

  drawProp(prop, x, y, originY, put, chunk) {
    if (prop.type === 'shop-stand') {
      this.drawShopStand(prop, x, y, put);
      return;
    }
    if (prop.type === 'shop-merchant') {
      this.drawShopMerchant(prop, x, y, put);
      return;
    }
    const sprite = this.add.image(x, y, prop.type).setOrigin(.5, originY).setScale(worldDetailScale);
    this.placeDrawable(sprite, y, prop.sortOrder, PROP_ART[prop.type]?.sortByY, put, chunk);
  }

  /** 装備・技能のどちらの商人も同じ待機ルールで、足元を固定して描く。 */
  drawShopMerchant(prop, x, y, put) {
    const idle = SHOP_MERCHANT_IDLE;
    const blink = SHOP_MERCHANT_BLINK;
    const restFrame = `${prop.frame}-0`;
    const sprite = this.add.sprite(x, y, idle.atlas, restFrame).setOrigin(.5, 1);
    sprite.setScale(idle.displayHeight / idle.sourceHeight);
    this.placeDrawable(sprite, y, 0, true, put);
    const idleKey = merchantIdleKey(prop.frame);
    const blinkKey = merchantBlinkKey(prop.frame);
    const completed = Phaser.Animations.Events.ANIMATION_COMPLETE_KEY;
    const pauseThenPlay = () => {
      // 一周ごとに基本姿勢で止まり、次の待ち時間を商人ごとに引き直す。
      sprite.setFrame(restFrame);
      const rest = Phaser.Math.Between(idle.rest.min, idle.rest.max);
      if (Math.random() >= blink.chance) {
        sprite.playAfterDelay(idleKey, rest);
        return;
      }
      // まばたきは休止時間の内側に収め、次の上下動の開始は伸ばさない。
      const duration = (blink.order.length + 2) * 1000 / blink.rate;
      const before = Phaser.Math.Between(300, rest - duration - 300);
      sprite.once(completed + blinkKey, () => sprite.playAfterDelay(idleKey, rest - before - duration));
      sprite.playAfterDelay(blinkKey, before);
    };
    sprite.on(completed + idleKey, pauseThenPlay);
    pauseThenPlay();
  }

  drawShopStand(prop, x, y, put) {
    const { wares, type } = SHOP_ROLES[prop.role];
    const wallShelf = type === 'gear' && prop.y === 7;
    const shade = fxSprite(this, 'shadow', x, y + 1, 49, 6).setAlpha(.25);
    this.placeDrawable(shade, y, -.1, true, put);
    const counter = this.add.image(x, y, 'shop-counter').setOrigin(.5, .92).setScale(worldDetailScale);
    this.placeDrawable(counter, y, 0, true, put);
    const plaque = fxSprite(this, 'counter-tag', x, y - 6, 19, 12);
    this.placeDrawable(plaque, y, .01, true, put);

    // 一点を正面の絵に、商品は棚かカウンターに並べる。文字の看板は使わない。
    const mark = this.add.image(x, y - 6, `${wares[0]}-icon`).setDisplaySize(12, 12);
    this.placeDrawable(mark, y, .05, true, put);
    if (wallShelf) {
      put(this.add.image(x, y - 61, 'shop-shelf').setOrigin(.5, .55).setScale(worldDetailScale));
    }
    wares.forEach((id, index) => {
      const dx = (index - (wares.length - 1) / 2) * 14;
      const sale = this.add.image(x + dx, y - (wallShelf ? 63 : 17), `${id}-icon`).setDisplaySize(13, 13);
      if (wallShelf) put(sale);
      else this.placeDrawable(sale, y, .06, true, put);
    });
  }

  drawFieldObject(target, put, chunk) {
    const visual = fieldVisual(target, this.bridge.state, Date.now());
    if (!visual) return;
    const { x, y } = this.tileAnchor(target.x, target.y);
    const sprite = this.add.image(x, y, visual.texture, visual.frame).setOrigin(.5, visual.originY);
    if (Object.hasOwn(PROP_ART, visual.texture)) sprite.setScale(worldDetailScale);
    const item = this.placeDrawable(sprite, y, target.sortOrder, PROP_ART[visual.texture]?.sortByY || visual.frame !== undefined, put, chunk);
    this.fieldSprites.set(target, item);
  }

  refreshFieldObjects() {
    const now = Date.now();
    for (const [target, item] of this.fieldSprites) {
      const visual = fieldVisual(target, this.bridge.state, now);
      const { sprite, chunk } = item;
      item.active = !!visual;
      sprite.setVisible(item.active && chunk?.visible !== false);
      if (visual && sprite.texture.key !== visual.texture) sprite.setTexture(visual.texture, visual.frame).setOrigin(.5, visual.originY);
    }
  }

  rebuild() {
    this.events.emit(FIELD_MAP_CHANGING);
    this.panTween?.stop();
    this.panTween = this.focus = this.focusTarget = null;
    this.children.removeAll(true);
    this.map = this.bridge.state.map;
    this.motion.clear();
    this.fieldSprites.clear();
    this.chunkViews = [];
    const floor = this.add.container(0, 0);
    this.depthLayer = this.add.layer().setDepth(1);
    const put = object => floor.add(object) && object;
    const room = roomFor(this.map);
    if (room) this.decorateRoom(room, put);
    else this.decorateStreet(put);
    this.placedDecor = [];
    this.decorationGrid = this.add.container(0, 0).setDepth(470).setVisible(false);
    this.refreshHousing();
    this.heroSkin = heroActor(this.bridge.state);
    this.createActor({ ...this.bridge.state, id: 'hero', actor: this.heroSkin });
    if (!room) for (const npc of this.bridge.residents) this.createActor(npc);
    this.marker = this.add.image(0, 0, 'ui-talk').setDisplaySize(17, 17).setOrigin(.5, .35).setDepth(450);
  }

  createActor(actor) {
    const animated = Object.hasOwn(ACTOR_ART, actor.actor);
    const object = animated ? this.add.sprite(0, 0, actor.actor) : this.add.image(0, 0, actor.actor);
    if (animated) object.setScale(1 / ACTOR_DENSITY);
    else if (Object.hasOwn(PROP_ART, actor.actor)) object.setScale(worldDetailScale);
    const baseShadow = animated && shadow(this, 0, 0);
    object.setOrigin(.5, animated ? .91 : .88);
    position(object, actor.x, actor.y);
    if (baseShadow) position(baseShadow, actor.x, actor.y);
    if (baseShadow) this.depthLayer.add(baseShadow);
    this.depthLayer.add(object);
    const gear = actor.id === 'hero' ? attachHeroEquipment(object, () => {
      const piece = this.add.image(0, 0, '__DEFAULT');
      this.depthLayer.add(piece);
      return piece;
    }, this.bridge.state.equipped) : null;
    const alertMark = chasesIntoBattle(actor) ? this.makeAlertMark(object) : null;
    const cosmetic = actor.id === 'hero' ? this.add.sprite(object.x, object.y - 2, 'magic-circle').setScale(.74) : null;
    if (cosmetic) {
      this.depthLayer.add(cosmetic);
      syncCosmetic(cosmetic, this.bridge.state.housing.cosmetic);
    }
    this.motion.set(actor.id, { object, baseShadow, gear, alertMark, cosmetic, generation: 0, x: actor.x, y: actor.y });
  }

  makeAlertMark(object) {
    return this.add.image(object.x, object.y - 27, 'ui-alert')
      .setDisplaySize(17, 19).setOrigin(.5, .8).setDepth(451).setVisible(false);
  }

  syncActorDepth({ object, baseShadow, gear, alertMark, cosmetic }) {
    const depths = actorLayersAt(object.y);
    if (object.depth !== depths.body) object.setDepth(depths.body);
    if (baseShadow && baseShadow.depth !== depths.shadow) baseShadow.setDepth(depths.shadow);
    gear?.follow();
    alertMark?.setPosition(object.x, object.y - 27);
    if (cosmetic) {
      if (cosmetic.depth !== depths.shadow - .05) cosmetic.setDepth(depths.shadow - .05);
      cosmetic.setPosition(object.x, object.y - 2);
    }
  }

  updateEquipment() {
    this.motion.get('hero')?.gear?.equip(this.bridge.state.equipped);
  }

  updateCosmetic() {
    const sprite = this.motion.get('hero')?.cosmetic;
    if (sprite) syncCosmetic(sprite, this.bridge.state.housing.cosmetic);
  }

  refreshHousing() {
    for (const sprite of this.placedDecor) sprite.destroy();
    this.placedDecor.length = 0;
    for (const { id, x, y } of placementsFor(this.bridge.state.housing, this.map)) {
      const { width, height, blocks } = DECOR_BY_ID[id];
      const image = this.add.image((x + width / 2) * TILE, foot(y + height - 1), `decor-${id}`)
        .setOrigin(.5, .88).setScale(worldDetailScale);
      // マットは家具と人物の足元よりも奥に描く。
      this.depthLayer.add(image.setDepth(blocks ? foot(y + height - 1) : -4));
      this.placedDecor.push(image);
    }
  }

  showDecoration(area) {
    const grid = this.decorationGrid.setVisible(!!area);
    grid.removeAll(true);
    if (!area) { this.refreshMarker(); return; }
    this.marker.setVisible(false);
    for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
      const taken = furnitureAt(this.bridge.state.housing, this.map, x, y);
      grid.add(fxSprite(this, taken ? 'grid-taken' : 'grid-free', x * TILE, y * TILE, TILE, TILE)
        .setOrigin(0).setAlpha(.6));
    }
  }

  tileAtClient(clientX, clientY) {
    const rect = this.game.canvas.getBoundingClientRect();
    const point = this.cameras.main.getWorldPoint(clientX - rect.left, clientY - rect.top);
    return { x: Math.floor(point.x / TILE), y: Math.floor(point.y / TILE) };
  }

  heroClientPoint() {
    const { object } = this.motion.get('hero');
    const rect = this.game.canvas.getBoundingClientRect();
    const camera = this.cameras.main;
    const origin = camera.getWorldPoint(0, 0);
    return { x: rect.left + (object.x - origin.x) * camera.zoom,
      y: rect.top + (object.y - 13 - origin.y) * camera.zoom };
  }

  syncActor(actor, animate) {
    const entry = this.motion.get(actor.id);
    if (!entry) return;
    const { object, baseShadow, alertMark } = entry;
    const face = actor.facing ?? 'down';
    const newTile = entry.x !== actor.x || entry.y !== actor.y;
    alertMark?.setVisible(!actor.hidden && !!actor.alerted);
    if (!newTile && entry.face === face && entry.hidden === !!actor.hidden) return;
    object.setVisible(!actor.hidden);
    if (baseShadow) baseShadow.setVisible(!actor.hidden);
    const moving = animate && newTile && !actor.hidden && !entry.hidden;
    entry.x = actor.x; entry.y = actor.y;
    entry.face = face; entry.hidden = !!actor.hidden;
    if (!baseShadow) {
      position(object, actor.x, actor.y);
      this.syncActorDepth(entry);
      return;
    }
    const generation = ++entry.generation;
    this.tweens.killTweensOf([object, baseShadow]);
    if (!moving) {
      position(object, actor.x, actor.y);
      position(baseShadow, actor.x, actor.y);
      this.syncActorDepth(entry);
      object.play(keyFor(actor.actor, face, 'idle'), true);
      return;
    }
    object.play(keyFor(actor.actor, face, 'move'), true);
    this.syncActorDepth(entry);
    this.tweens.add({
      targets: [object, baseShadow], x: center(actor.x), y: foot(actor.y), duration: 130, ease: 'Sine.Out',
      onUpdate: () => this.syncActorDepth(entry),
      onComplete: () => {
        this.syncActorDepth(entry);
        if (generation === entry.generation) object.play(keyFor(actor.actor, face, 'idle'), true);
      },
    });
  }

  refresh(animate) {
    const { state, residents } = this.bridge;
    if (state.map !== this.map || this.heroSkin !== heroActor(state)) {
      this.rebuild();
      this.bridge.fit(this);
    }
    const hero = this.motion.get('hero');
    const changedTile = hero.x !== state.x || hero.y !== state.y;
    this.syncActor({ ...state, id: 'hero', actor: this.heroSkin }, animate);
    if (changedTile) {
      if (animate) this.followStep();
      else this.fitView(this.viewArea(), this.projection, true);
    }
    if (this.map === 'street') for (const actor of residents) this.syncActor(actor, animate);
    this.refreshFieldObjects();
    this.refreshMarker();
  }

  refreshResidents(residents, animate = true) {
    if (this.map !== 'street') return;
    for (const actor of residents) this.syncActor(actor, animate);
    this.refreshMarker();
  }

  stopResidentWalks() {
    if (this.map !== 'street') return;
    for (const actor of this.bridge.residents) {
      const item = this.motion.get(actor.id);
      if (!item?.baseShadow || actor.hidden) continue;
      const { object, baseShadow } = item;
      if (object.x === center(actor.x) && object.y === foot(actor.y)) continue;
      item.generation++;
      this.tweens.killTweensOf([object, baseShadow]);
      position(object, actor.x, actor.y);
      position(baseShadow, actor.x, actor.y);
      this.syncActorDepth(item);
      object.play(keyFor(actor.actor, actor.facing ?? 'down', 'idle'), true);
    }
  }

  refreshMarker() {
    const target = this.bridge.target();
    this.marker.setVisible(!!target);
    if (target) {
      const point = target.markerAt ?? target;
      this.marker.setPosition(center(point.x), foot(point.y) - fieldPresentation(target).markerHeight);
    }
  }

  viewArea() {
    if (this.map === 'street') return { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    const room = roomFor(this.map);
    if (room?.theme === 'shop') {
      const { left, right } = room.bounds;
      return { x: left * TILE - 20, y: 40, width: (right - left) * TILE + 40, height: 185 };
    }
    return { x: 60, y: 40, width: 244, height: 185 };
  }

  heroFocus() {
    const { x, y } = this.bridge.state;
    return { x: center(x), y: foot(y) - 8 };
  }

  fitView(area, projection, recenter = false) {
    this.projection = projection;
    this.panTween?.stop();
    this.panTween = null;
    this.cameraLimits = this.map === 'street' ? STREET_LIMIT : {
      left: area.x, right: area.x + area.width, top: area.y, bottom: area.y + area.height,
    };
    const preferred = recenter ? this.heroFocus() : this.focusTarget ?? this.heroFocus();
    this.focus = clampFocus(preferred, projection, this.cameraLimits);
    // 回転後にプレイヤーが追従範囲の外に残らないよう、現在の位置で再計算する。
    this.focus = nextFocus(this.focus, this.heroFocus(), projection, this.cameraLimits, FOLLOW_ZONE);
    this.focusTarget = { ...this.focus };
    this.applyFocus();
  }

  applyFocus() {
    const { x, y } = this.focus;
    this.cameras.main.centerOn(x, y);
    const halfWidth = this.projection.width / 2 + 48, halfHeight = this.projection.height / 2 + 48;
    for (const chunk of this.chunkViews) {
      const { bounds, ground, props, depthObjects } = chunk;
      const visible = x + halfWidth >= bounds.left && x - halfWidth <= bounds.right &&
        y + halfHeight >= bounds.top && y - halfHeight <= bounds.bottom;
      chunk.visible = visible;
      ground.setVisible(visible);
      props.setVisible(visible);
      for (const item of depthObjects) item.sprite.setVisible(visible && item.active);
    }
  }

  followStep() {
    const goal = nextFocus(this.focusTarget, this.heroFocus(), this.projection, this.cameraLimits, FOLLOW_ZONE);
    if (goal.x === this.focusTarget.x && goal.y === this.focusTarget.y) return;
    this.focusTarget = goal;
    this.panTween?.stop();
    this.panTween = this.tweens.add({
      targets: this.focus, ...goal, duration: LOOK_DELAY_MS, ease: 'Sine.InOut',
      onUpdate: () => this.applyFocus(),
      onComplete: () => { this.panTween = null; },
    });
  }

  float(x, y, text, color = '#fff0a0') {
    const label = this.add.text(center(x), foot(y) - 14, text, {
      fontFamily: 'sans-serif', color, fontSize: '11px', fontStyle: 'bold', stroke: '#25333c', strokeThickness: 3,
    }).setOrigin(.5).setDepth(550);
    this.tweens.add({ targets: label, y: label.y - 23, alpha: 0, delay: 300, duration: 650, onComplete: () => label.destroy() });
  }
}

class Arena extends Phaser.Scene {
  constructor(bridge) {
    super('Arena');
    this.bridge = bridge;
  }

  init(data) { this.foe = data.foe; }

  preload() {
    const key = 'arena-' + this.foe.backdrop;
    if (!this.textures.exists(key)) this.load.image(key, painted + key + '.png');
    if (!this.textures.exists('arena-ground')) this.load.image('arena-ground', painted + 'arena-ground.png');
  }

  create() {
    const { foe } = this;
    this.distant = this.add.image(0, 0, 'arena-' + foe.backdrop).setOrigin(0).setDepth(-1);
    this.ground = this.add.image(0, 0, 'arena-ground').setOrigin(0);
    this.pads = [0, 1].map(() => fxSprite(this, 'pad', 0, 0, 92, 22).setDepth(1));
    this.playerShadow = shadow(this, 0, 0, 50).setDepth(2);
    this.enemyShadow = shadow(this, 0, 0, 46).setDepth(2);
    this.playerActor = heroActor(this.bridge.state);
    this.player = this.add.sprite(0, 0, this.playerActor).setOrigin(.5, .91).setScale(2.2 / ACTOR_DENSITY).setDepth(3);
    this.playerCosmetic = this.add.sprite(0, 0, 'magic-circle').setScale(1.2).setDepth(1.9);
    syncCosmetic(this.playerCosmetic, this.bridge.state.housing.cosmetic);
    this.playerGear = attachHeroEquipment(this.player, () => this.add.image(0, 0, '__DEFAULT'), this.bridge.state.equipped);
    this.enemy = this.add.sprite(0, 0, foe.actor).setOrigin(.5, .90).setScale(2 / ACTOR_DENSITY).setDepth(3);
    this.idle(this.player, this.playerActor, 'right');
    this.idle(this.enemy, foe.actor, 'left');
    this.health = {
      track: fxSprite(this, 'health-track', 0, 0, 65, 12).setOrigin(0).setDepth(7),
      lag: fxSprite(this, 'health-lag', 0, 0, 46, 5).setOrigin(0).setDepth(7.1),
      fill: fxSprite(this, 'health-fill', 0, 0, 46, 5).setOrigin(0).setDepth(7.2),
    };
    this.enemyElement = this.add.image(0, 0, 'element-' + foe.element).setDisplaySize(10, 10).setDepth(8);
    this.enemyName = this.add.text(0, 0, `Lv.${foe.level}  ${foe.name}`, {
      fontFamily: 'sans-serif', fontSize: '8px', fontStyle: 'bold', color: '#fff1c9',
      stroke: '#243640', strokeThickness: 1, resolution: 3,
    }).setOrigin(.5, 1).setDepth(7);
    this.currentEnemyHp = foe.hp;
    this.enemyMeter = { fill: foe.hp, lag: foe.hp };
    this.foeCue = null;
    this.bridge.arena = this;
    this.bridge.fit(this);
  }

  fitView(area, projection) {
    this.cameras.main.centerOn(area.x + area.width / 2, area.y + area.height / 2);
    this.layout = arenaLayout(projection);
    const surface = arenaSurfaces(area, projection, this.layout);
    this.distant.setPosition(surface.left, surface.distantY).setDisplaySize(surface.width, surface.distantHeight);
    this.ground.setPosition(surface.left, surface.groundY).setDisplaySize(surface.width, surface.groundHeight);
    this.enemyName.setWordWrapWidth(Math.max(24, projection.width - 12));
    this.enemyHud = arenaEnemyHud(this.layout.enemy, area, projection, this.enemyName);
    this.enemyName.setPosition(this.enemyHud.labelX, this.enemyHud.labelY);
    const { player, enemy } = this.layout;
    this.pads[0].setPosition(player.x, player.y);
    this.pads[1].setPosition(enemy.x, enemy.y);
    this.placeActors();
    this.drawEnemyHp();
  }

  placeActors() {
    const { player, enemy } = this.layout;
    this.player.setPosition(player.x, player.y);
    this.playerGear.follow();
    this.playerCosmetic.setPosition(player.x, player.y - 2);
    this.enemy.setPosition(enemy.x, enemy.y);
    this.foeCue?.setPosition(this.enemy.x, this.enemy.y - 11);
    this.playerShadow.setPosition(player.x, player.y - 1);
    this.enemyShadow.setPosition(enemy.x, enemy.y - 1);
  }

  idle(sprite, actor, facing) { sprite.play(keyFor(actor, facing, 'idle'), true); }

  showEnemyHp(hp) {
    const damaged = hp < this.currentEnemyHp;
    this.currentEnemyHp = hp;
    this.tweens.killTweensOf(this.enemyMeter);
    if (!damaged) this.enemyMeter.lag = hp;
    this.tweens.add({ targets: this.enemyMeter, fill: hp, duration: 178, ease: 'Quad.Out', onUpdate: () => this.drawEnemyHp() });
    if (damaged) this.tweens.add({ targets: this.enemyMeter, lag: hp, delay: 165, duration: 275,
      ease: 'Cubic.Out', onUpdate: () => this.drawEnemyHp() });
  }

  drawEnemyHp() {
    const { x, y } = this.enemyHud;
    const part = (image, value) => {
      image.setPosition(x, y).setDisplaySize(46, 5);
      image.setVisible(value > 0).setCrop(0, 0, image.width * Phaser.Math.Clamp(value / this.foe.hp, 0, 1), image.height);
    };
    this.health.track.setPosition(x - 3, y - 3);
    this.health.fill.setTexture(this.currentEnemyHp > this.foe.hp * .3 ? 'fx-health-fill' : 'fx-health-danger');
    part(this.health.lag, this.enemyMeter.lag > this.enemyMeter.fill ? this.enemyMeter.lag : 0);
    part(this.health.fill, this.enemyMeter.fill);
    this.enemyElement.setPosition(x + 54, y + 2);
  }

  t(config) {
    return new Promise(resolve => this.tweens.add({ ...config, onComplete: resolve }));
  }

  float(x, y, value, color = '#fff0ac', badge = false) {
    const label = this.add.text(x, y, value, {
      fontFamily: 'sans-serif', color, fontSize: '16px', fontStyle: 'bold', stroke: '#27313e', strokeThickness: 4,
    }).setOrigin(.5).setDepth(15);
    const effect = badge ? fxSprite(this, 'spark', x - label.width / 2 - 6, y, 8, 8).setDepth(15) : null;
    const pieces = effect ? [label, effect] : [label];
    this.t({ targets: pieces, y: y - 20, alpha: 0, delay: 340, duration: 490 })
      .then(() => pieces.forEach(item => item.destroy()));
  }

  showSkillIcon(id) {
    const x = this.player.x, y = this.player.y - this.player.displayHeight * .9 - 10;
    const icon = this.add.image(x, y, `skill-${id}-icon`).setDepth(16).setScale(.72).setAlpha(.75);
    this.t({ targets: icon, y: y - 4, scale: 1.15, alpha: 1, duration: 142, ease: 'Back.Out' })
      .then(() => this.t({ targets: icon, y: y - 12, alpha: 0, delay: 210, duration: 240, ease: 'Sine.In' }))
      .then(() => icon.destroy());
  }

  burst(x, y, color, style, amount) {
    const art = { math: 'burst-fire', english: 'burst-water', japanese: 'burst-leaf', guard: 'burst-guard' }[style] ?? 'hit';
    const impact = fxSprite(this, art, x, y, 31, 31).setDepth(9);
    this.t({ targets: impact, scaleX: impact.scaleX * 2.1, scaleY: impact.scaleY * 2.1, alpha: 0,
      duration: 310, ease: 'Quad.Out' }).then(() => impact.destroy());
    for (let i = 0; i < amount; i++) {
      const angle = i * Math.PI * 2 / amount + Math.random() * .25;
      const distance = 13 + Math.random() * 39;
      const picture = style === 'english' ? 'droplet' : style === 'japanese' ? 'leaf' : 'spark';
      const size = 3 + (i % 3);
      const particle = fxSprite(this, picture, x, y, size, size).setDepth(9).setRotation(angle);
      this.t({ targets: particle, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance,
        angle: particle.angle + 60, alpha: 0, duration: 250 + i % 5 * 48, ease: 'Cubic.Out' })
        .then(() => particle.destroy());
    }
  }

  async projectile(from, x, y, style, fromEnemy, variant) {
    const wave = variant === 'wave';
    const art = wave ? 'water' : { math: 'fire', english: 'water', japanese: 'leaf' }[style] ?? 'hit';
    const size = wave ? 44 : fromEnemy ? 18 : 25;
    const orb = fxSprite(this, art, from.x, from.y - 30, size, wave ? 29 : size).setDepth(10).setFlipX(!fromEnemy);
    await this.t({ targets: orb, x, y, duration: 250, ease: 'Cubic.In' });
    orb.destroy();
  }

  async contactPause(duration) {
    const states = [this.player.anims, this.enemy.anims].filter(state => state.isPlaying && !state.isPaused);
    for (const state of states) state.pause();
    await new Promise(resolve => this.time.delayedCall(duration, resolve));
    for (const state of states) state.resume();
  }

  async prepareFoe(tint) {
    this.clearFoeCue();
    const { x, y } = this.enemy;
    // ためる演出は原画の輪と粒を置き、表示サイズだけを時間で変える。
    const ring = fxSprite(this, this.foe.element === 'water' ? 'ripple' : 'ring', 0, 2, 46, 21);
    const base = { x: ring.scaleX, y: ring.scaleY };
    const sparks = Array.from({ length: 8 }, () => fxSprite(this, 'spark', 0, 0, 5, 5));
    this.foeCue = this.add.container(x, y - 11, [ring, ...sparks]).setDepth(4);
    const pulse = { value: 0 };
    const repaint = () => {
      const step = pulse.value;
      ring.setScale(base.x * (1.05 - .22 * step), base.y * (1.05 - .22 * step)).setAlpha(.82 - .28 * step);
      sparks.forEach((spark, index) => {
        const angle = index * Math.PI / 4 + step * Math.PI / 2;
        spark.setPosition(Math.cos(angle) * (27 - 12 * step), Math.sin(angle) * (20 - 9 * step) - 14)
          .setRotation(angle).setAlpha(Math.sin(step * Math.PI) * .76 + .16);
      });
    };
    repaint();
    this.foeCueTween = this.tweens.add({ targets: pulse, value: 1, duration: 530, repeat: -1, onUpdate: repaint });
    this.enemy.play(keyFor(this.foe.actor, 'left', 'attack'));
    this.bridge.sound('cast');
    await new Promise(resolve => this.time.delayedCall(360, resolve));
    this.idle(this.enemy, this.foe.actor, 'left');
  }

  clearFoeCue() {
    if (this.foeCue) this.foeCueTween?.stop();
    this.foeCue?.destroy();
    this.foeCue = null;
    this.foeCueTween = null;
  }

  async recoverFoe(amount) {
    const { x, y } = this.enemy;
    this.enemy.play(keyFor(this.foe.actor, 'left', 'attack'));
    this.bridge.sound('guard');
    this.burst(x, y - 24, COLORS.japanese, 'japanese', 24);
    this.float(x, y - 41, `＋${amount}`, '#d8ffb2');
    await this.t({ targets: this.enemy, scale: 2.12 / ACTOR_DENSITY, yoyo: true, duration: 220, ease: 'Sine.InOut' });
    this.idle(this.enemy, this.foe.actor, 'left');
  }

  async strike({ fromEnemy = false, subject = 'math', amount, weak = false, critical = false, gearBonus = 0, instant = false,
    enemyStyle = 'hit', projectile, charged = false, quake = 0 }) {
    const from = fromEnemy ? this.enemy : this.player;
    const to = fromEnemy ? this.player : this.enemy;
    const face = fromEnemy ? 'left' : 'right';
    const actor = fromEnemy ? this.foe.actor : this.playerActor;
    const style = fromEnemy ? enemyStyle : subject;
    const color = COLORS[style];
    if (fromEnemy && charged) this.clearFoeCue();
    from.play(keyFor(actor, face, fromEnemy ? 'attack' : 'cast'));
    if (!fromEnemy) this.bridge.sound('cast');
    const fxY = from.y - 30;
    this.burst(from.x, fxY, color, style, fromEnemy ? 8 : 14);
    if (!fromEnemy) {
      const charge = fxSprite(this, style === 'english' ? 'ripple' : 'ring', from.x, fxY, 46, 34).setAlpha(.84).setDepth(8);
      await this.t({ targets: charge, scaleX: charge.scaleX * .35, scaleY: charge.scaleY * .35,
        alpha: .8, duration: 255, ease: 'Quad.In' });
      charge.destroy();
      from.play(keyFor(actor, face, 'attack'));
    }
    const impactY = to.y - 29;
    await this.projectile(from, to.x, impactY, style, fromEnemy, projectile);
    const major = instant || critical || quake > 0;
    if (fromEnemy && quake && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.cameras.main.shake(155, quake, true);
    }
    this.bridge.sound(instant || critical ? 'hit-critical' : weak ? 'hit-weak' : 'hit');
    this.burst(to.x, impactY, color, style, major ? 35 : weak ? 27 : 18);
    await this.contactPause(major ? 104 : weak ? 78 : 56);
    const recoil = major ? 9 : weak ? 7 : 5;
    const rebound = this.t({ targets: to, alpha: .4, x: to.x + (fromEnemy ? -recoil : recoil), yoyo: true, duration: 100,
      ...(fromEnemy ? { onUpdate: () => {
        this.playerGear.follow();
        this.playerCosmetic.setPosition(this.player.x, this.player.y - 2);
      } } : { onUpdate: () => this.foeCue?.setPosition(this.enemy.x, this.enemy.y - 11) }) });
    this.float(to.x, impactY - 16, instant ? 'いちげき！' : `−${amount}`,
      critical ? '#ffde91' : weak ? '#a8fff4' : gearBonus ? '#bcf4db' : fromEnemy ? '#ffc1a3' : '#fff0a0', !!(critical || gearBonus));
    await rebound;
    this.placeActors();
    this.idle(from, actor, face);
  }

  cueGuard() {
    this.bridge.sound('guard-ready');
  }

  async guardLabel(success) {
    const label = this.add.text(0, 0, success ? 'ガードせいこう！' : 'ガードしっぱい！', {
      fontFamily: 'sans-serif', fontSize: '12px', fontStyle: 'bold', color: success ? '#c7fbff' : '#ffca9f',
      stroke: success ? '#1d3547' : '#462638', strokeThickness: 3,
    }).setOrigin(.5, 1).setDepth(18);
    const motion = { rise: 0 };
    const place = () => {
      const view = this.cameras.main.worldView;
      const edge = Math.min(view.width / 2, label.width / 2 + 3);
      const x = Phaser.Math.Clamp(this.player.x, view.left + edge, view.right - edge);
      label.setPosition(x, this.player.y - this.player.displayHeight * .90 - 3 - motion.rise * 15)
        .setAlpha(Math.min(1, 4 * (1 - motion.rise)));
    };
    place();
    await this.t({ targets: motion, rise: 1, duration: TUNING.defenseResultMs, ease: 'Sine.Out', onUpdate: place });
    label.destroy();
  }

  async guard(onBlock, { style = 'hit', projectile, charged = false } = {}) {
    const caption = this.guardLabel(true);
    const x = this.player.x, y = this.player.y - 29, radius = 31;
    const barrier = fxSprite(this, 'barrier', x, y, radius * 2, radius * 2).setDepth(10);
    const scaleX = barrier.scaleX, scaleY = barrier.scaleY;
    barrier.setScale(scaleX * .45, scaleY * .45).setAlpha(.4);
    await this.t({ targets: barrier, scaleX, scaleY, alpha: .86, duration: 145, ease: 'Cubic.Out' });

    if (charged) this.clearFoeCue();
    this.enemy.play(keyFor(this.foe.actor, 'left', 'attack'));
    this.burst(this.enemy.x, this.enemy.y - 30, COLORS[style], style, 8);
    // 命中点はキャラクターの中心ではなく、敵に向いたバリアの外周。
    const dx = this.enemy.x - x, dy = this.enemy.y - 30 - y;
    const towardEnemy = radius / Math.max(radius, Math.hypot(dx, dy));
    const impactX = x + dx * towardEnemy, impactY = y + dy * towardEnemy;
    await this.projectile(this.enemy, impactX, impactY, style, true, projectile);

    this.bridge.sound('guard');
    this.burst(impactX, impactY, COLORS.guard, 'guard', 28);
    this.float(x, y - 17, '0', '#b7f9eb');
    onBlock();
    await Promise.all([
      this.t({ targets: barrier, scaleX: scaleX * 1.22, scaleY: scaleY * 1.22, alpha: 0, duration: 460, ease: 'Quad.Out' }),
      caption,
    ]);
    barrier.destroy();
    this.idle(this.enemy, this.foe.actor, 'left');
  }

  async heal(amount, critical = false, gearBonus = 0) {
    const { player } = this;
    player.play(keyFor(this.playerActor, 'right', 'cast'));
    this.bridge.sound('guard');
    this.burst(player.x, player.y - 30, 0x9feb90, 'guard', critical ? 34 : 20);
    this.float(player.x, player.y - 50, `＋${amount}`, '#d7ffab', !!(critical || gearBonus));
    await this.t({ targets: player, alpha: .72, yoyo: true, duration: 180, onUpdate: () => this.playerGear.follow() });
    this.playerGear.follow();
    this.idle(player, this.playerActor, 'right');
  }

  async victory({ gold, exp }) {
    this.clearFoeCue();
    this.bridge.sound('win');
    this.burst(this.enemy.x, this.enemy.y - 20, 0xffdc83, 'math', 24);
    this.float(this.enemy.x, this.enemy.y - 34, `+${gold}G`);
    if (exp) this.float(this.enemy.x - 46, this.enemy.y - 15, `+${exp} EXP`, '#bcf4db');
    await this.t({ targets: this.enemy, alpha: .03, y: this.enemy.y + 7, duration: 380 });
  }
}

export function createScenes(bridge) {
  const frame = document.getElementById('canvas-frame');
  const readSize = () => ({ width: Math.max(1, frame.clientWidth), height: Math.max(1, frame.clientHeight) });
  let size = readSize();
  bridge.fit = scene => {
    const area = scene.viewArea?.() ?? { x: 0, y: 0, width: WIDTH, height: HEIGHT };
    // 同じ倍率で両軸を投影し、余った領域にはマップの外縁を描く。
    const projection = projectionFor(size);
    const camera = scene.cameras.main.setSize(size.width, size.height).setZoom(projection.zoom);
    if (scene.fitView) scene.fitView(area, projection);
    else camera.centerOn(area.x + area.width / 2, area.y + area.height / 2);
  };
  const engine = new Phaser.Game({
    type: Phaser.CANVAS, parent: 'canvas', ...size, pixelArt: true, roundPixels: true,
    backgroundColor: '#345651',
    scale: { mode: Phaser.Scale.NONE },
    input: { keyboard: false, mouse: false, touch: false },
    scene: [new Boot(), new World(bridge), new Arena(bridge)],
  });
  engine.events.once(Phaser.Core.Events.READY, () => {
    const observer = new ResizeObserver(() => {
      const next = readSize();
      if (next.width === size.width && next.height === size.height) return;
      size = next;
      engine.scale.resize(size.width, size.height);
      if (bridge.world) bridge.fit(bridge.world);
      if (bridge.arena) bridge.fit(bridge.arena);
    });
    observer.observe(frame);
    engine.events.once(Phaser.Core.Events.DESTROY, () => observer.disconnect());
  });
  bridge.sound = name => {
    if (!bridge.muted && engine.cache.audio.exists(name) && !engine.sound.locked) engine.sound.play(name, { volume: .44 });
  };
  return {
    open: foe => new Promise(resolve => {
      // 背景がキャッシュ済みなら start の中で CREATE が発生する。
      engine.scene.getScene('Arena').events.once(Phaser.Scenes.Events.CREATE, resolve);
      engine.scene.getScene('World').scene.sleep();
      engine.scene.start('Arena', { foe });
    }),
    close: () => {
      engine.scene.stop('Arena');
      engine.scene.getScene('World').scene.wake();
      bridge.arena = null;
    },
  };
}
