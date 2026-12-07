import Phaser from 'phaser';
import { WIDTH, HEIGHT, OUTDOOR_AREAS, OUTDOOR_LIMITS, TILE, terrain, roomFor } from './world.js';
import { arenaLayout, clampFocus, LOOK_DELAY_MS, nextFocus, projectionFor } from './view.js';

const ACTORS = ['hero', 'guide', 'rival', 'droplet', 'leaf'];
const PROPS = ['tree', 'tree-gold', 'flowers', 'bench', 'lamp', 'sign', 'chest', 'chest-open', 'bed', 'shelf', 'table', 'plant', 'planter-pink', 'shrub-bed'];
const PROP_FILES = { tree: 'tree-detail', 'tree-gold': 'tree-gold-detail' };
const MOTIONS = ['idle', 'move', 'attack', 'cast'];
const DIRECTIONS = ['up', 'down', 'left', 'right'];
const COLORS = { math: 0xffaa59, english: 0x68d9ff, japanese: 0xf399de, hit: 0xff806f, guard: 0x8bffe1 };
const base = import.meta.env.BASE_URL + 'art/';
const center = v => v * TILE + TILE / 2;
const foot = y => y * TILE + 14;
const shadow = (scene, x, y, width = 14) => scene.add.ellipse(x, y - 1, width, width / 4, 0x283941, .27);
const keyFor = (actor, facing, motion) => `${actor}-${facing}-${motion}`;
const position = (sprite, x, y) => sprite.setPosition(center(x), foot(y));
const OVERDRAW = 256;
const pixelsOf = bounds => Object.fromEntries(['left', 'top', 'right', 'bottom'].map(edge => [edge, bounds[edge] * TILE]));
const STREET_LIMIT = pixelsOf(OUTDOOR_LIMITS);
const FOLLOW_ZONE = { x: 2 * TILE, y: 1.5 * TILE };
const townPattern = (x, y) => {
  const hash = Math.imul(x ^ (y << 4), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) % 13;
};

function groundFrame(kind, pattern) {
  if (kind === 'water') return 6 + pattern % 4;
  const first = kind === 'grass' ? 0 : kind === 'quay' ? 13 : 3;
  return first + (pattern < 2 ? 2 : pattern >= 6 ? 1 : 0);
}

class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.load.image('street-surround', base + 'street-surround.png');
    this.load.image('room-surround', base + 'room-surround.png');
    this.load.spritesheet('tiles', base + 'tiles.png', { frameWidth: TILE, frameHeight: TILE });
    for (const actor of ACTORS) this.load.spritesheet(actor, base + actor + '.png', { frameWidth: 32, frameHeight: 32 });
    for (const name of PROPS) this.load.image(name, base + (PROP_FILES[name] ?? name) + '.png');
    for (let i = 0; i < 4; i++) this.load.image('house-' + i, base + 'house-detail-' + i + '.png');
    for (const name of ['hit', 'cast', 'guard', 'coin', 'win']) this.load.audio(name, base + name + '.wav');
  }

  create() {
    for (const actor of ACTORS) {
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
    this.anims.create({ key: 'canal-flow', frames: this.anims.generateFrameNumbers('tiles', { start: 6, end: 9 }), frameRate: 3, repeat: -1, yoyo: true });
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
      return { area, bounds, ground };
    });
    for (const chunk of this.chunkViews) {
      const props = put(this.add.container(0, 0));
      chunk.props = props;
      const { area } = chunk;
      this.drawOutdoorEdges(area, props);
      const shadows = this.add.graphics();
      props.add(shadows);
      for (const house of area.houses) {
        shadows.fillStyle(0x4e6159, .26).fillRoundedRect(house.x * TILE + 7, house.y * TILE + 56, 70, 8, 3);
        props.add(this.add.image(house.x * TILE, house.y * TILE, 'house-' + house.roof).setOrigin(0));
      }
      for (const prop of area.objects) {
        const isTree = Object.hasOwn(PROP_FILES, prop.type);
        const x = center(prop.x), y = foot(prop.y);
        if (isTree) {
          shadows.fillStyle(0x365838, .26).fillEllipse(x + 4, y + 1, 29, 8);
          shadows.fillStyle(0x354d3d, .17).fillEllipse(x + 8, y, 29, 5);
        }
        props.add(this.add.image(x, y, prop.type).setOrigin(.5, isTree ? .92 : .88));
      }
      for (const plant of area.plantings ?? []) {
        props.add(this.add.image(plant.x, plant.y, plant.type).setOrigin(.5, .9));
      }
    }
  }

  drawOutdoorGround(area, bounds, group) {
    const key = 'ground-' + area.id;
    const { left, top, right, bottom } = area.bounds;
    if (!this.textures.exists(key)) {
      const floor = this.textures.createCanvas(key, bounds.right - bounds.left, bounds.bottom - bounds.top);
      const atlas = this.textures.get('tiles').getSourceImage();
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const tile = groundFrame(area.ground(x, y), townPattern(x, y));
          floor.context.drawImage(atlas, tile * TILE, 0, TILE, TILE, (x - left) * TILE, (y - top) * TILE, TILE, TILE);
        }
      }
      floor.refresh();
    }
    group.add(this.add.image(bounds.left, bounds.top, key).setOrigin(0));
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        if (area.ground(x, y) !== 'water' || townPattern(x, y) !== 5) continue;
        const water = this.add.sprite(x * TILE, y * TILE, 'tiles', 7).setOrigin(0);
        group.add(water);
        water.play('canal-flow').anims.setProgress(((y % 4 + 4) % 4) / 4);
      }
    }
  }

  drawOutdoorEdges(area, group) {
    const g = this.add.graphics();
    group.add(g);
    const { left, top, right, bottom } = area.bounds;
    // 登録済みの地面が続く境界には柵を描かない。
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const tile = area.ground(x, y);
        if (tile === 'water') continue;
        const wx = x * TILE, wy = y * TILE;
        const north = terrain(x, y - 1), south = terrain(x, y + 1);
        if (tile === 'grass' && (south === 'paving' || south === 'quay')) {
          g.fillStyle(0xb3a98e).fillRect(wx, wy + TILE - 2, TILE, 2)
            .fillStyle(0xe6d9bd).fillRect(wx, wy + TILE - 2, TILE, 1);
        }
        if (tile === 'grass' && (north === 'paving' || north === 'quay')) {
          g.fillStyle(0x888876, .5).fillRect(wx, wy, TILE, 2)
            .fillStyle(0xdfd3ae, .8).fillRect(wx, wy, TILE, 1);
        }
        for (const [edge, at] of [[north, wy - 3], [south, wy + TILE - 2]]) {
          if (edge) continue;
          g.fillStyle(0x8e9677).fillRect(wx, at + 3, TILE, 4)
            .fillStyle(0xdbd0b2).fillRect(wx, at, TILE, 3)
            .fillStyle(0xa29b7d).fillRect(wx, at - 3, 3, 8);
        }
        const west = terrain(x - 1, y), east = terrain(x + 1, y);
        for (const [edge, at] of [[west, wx - 3], [east, wx + TILE - 2]]) {
          if (edge) continue;
          g.fillStyle(0xd8ccab).fillRect(at, wy, 3, TILE)
            .fillStyle(0x98937a).fillRect(at - 1, wy, 5, 3);
        }
        if (east === 'water') {
          const shore = wx + TILE;
          g.fillStyle(0x46636b, .58).fillRect(shore, wy, 2, TILE)
            .fillStyle(0x566069).fillRect(shore - 2, wy, 2, TILE)
            .fillStyle(0x8f8a83).fillRect(shore - 5, wy, 3, TILE)
            .fillStyle(0xe5d8c6).fillRect(shore - 6, wy, 2, TILE)
            .fillStyle(0x555e65).fillRect(shore - 9, wy + 2, 9, 6)
            .fillStyle(0xc6c0b1).fillRect(shore - 9, wy + 2, 7, 4)
            .fillStyle(0xf1e9d6).fillRect(shore - 8, wy + 2, 5, 1);
        }
      }
    }
  }

  decorateRoom(room, put) {
    put(this.add.image(-OVERDRAW, -OVERDRAW, 'room-surround').setOrigin(0));
    const g = put(this.add.graphics());
    const palettes = [
      [0x876459, 0xefc29c, 0xc18b69, 0xffdfa9, 0xc17d64],
      [0x5d6f69, 0xbad5b2, 0x93ad8d, 0xdde8b9, 0x83a7a4],
      [0x795e70, 0xe0b0ae, 0xb98a87, 0xf1ccad, 0xaa7796],
    ];
    const [dark, wall, trim, details, rug] = palettes[room.house.wall];
    g.fillStyle(0x354e4e).fillRect(56, 44, 255, 182);
    g.fillStyle(dark).fillRect(72, 51, 224, 164);
    g.fillStyle(wall).fillRect(76, 54, 216, 24);
    g.fillStyle(trim).fillRect(76, 73, 216, 6);
    for (let x = 79; x < 290; x += 13) g.fillStyle(details, .63).fillRect(x, 57, 1, 14);
    for (const x of [118, 242]) {
      g.fillStyle(dark).fillRect(x, 54, 20, 14);
      g.fillStyle(0x8dc3c1).fillRect(x + 2, 56, 16, 9);
      g.fillStyle(0xdcebd2).fillRect(x + 9, 56, 1, 9);
    }
    for (let y = 5; y < 13; y++) {
      for (let x = 5; x <= 17; x++) put(this.add.image(x * TILE, y * TILE, 'tiles', 10 + room.house.wall).setOrigin(0));
    }
    const detailsLayer = put(this.add.graphics());
    let x = room.house.layout === 2 ? 103 : room.house.mirror ? 190 : 145;
    const y = room.house.layout === 1 ? 151 : 126;
    detailsLayer.fillStyle(dark, .5).fillRect(x, y, 54, 27);
    detailsLayer.fillStyle(rug).fillRect(x + 1, y + 1, 52, 23);
    detailsLayer.lineStyle(1, details, .9).strokeRect(x + 3, y + 3, 48, 19);
    for (let n = 7; n < 51; n += 8) detailsLayer.fillStyle(details, .5).fillRect(x + n, y + 12, 3, 2);
    detailsLayer.fillStyle(0x5f4d54).fillRect(173, 205, 22, 10);
    detailsLayer.fillStyle(details).fillRect(177, 208, 14, 5);
    for (const wallTile of room.walls) {
      const wallX = wallTile.x * TILE, wallY = wallTile.y * TILE;
      detailsLayer.fillStyle(dark).fillRect(wallX, wallY + 2, TILE, 13);
      detailsLayer.fillStyle(trim).fillRect(wallX, wallY + 3, TILE, 9);
      detailsLayer.fillStyle(wall).fillRect(wallX, wallY + 3, TILE, 3);
    }
    for (const prop of room.furniture) put(this.add.image(center(prop.x), foot(prop.y), prop.type).setOrigin(.5, .88));
    if (room.chest) this.chestSprite = put(this.add.image(center(room.chest.x), foot(room.chest.y), 'chest').setOrigin(.5, .86));
  }

  rebuild() {
    this.panTween?.stop();
    this.panTween = this.focus = this.focusTarget = null;
    this.children.removeAll(true);
    this.map = this.bridge.state.map;
    this.motion.clear();
    this.chunkViews = [];
    this.chestSprite = null;
    const floor = this.add.container(0, 0);
    const put = object => floor.add(object) && object;
    const room = roomFor(this.map);
    if (room) this.decorateRoom(room, put);
    else this.decorateStreet(put);
    this.createActor({ ...this.bridge.state, id: 'hero', actor: 'hero' });
    if (!room) for (const npc of this.bridge.residents) this.createActor(npc);
    this.marker = this.add.graphics().setDepth(450);
    this.marker.fillStyle(0x243b41).fillRoundedRect(-8, -5, 16, 11, 3).fillTriangle(-2, 5, 3, 5, 0, 9);
    this.marker.fillStyle(0xffdb91).fillRoundedRect(-7, -5, 14, 9, 3).fillTriangle(-2, 3, 3, 3, 0, 7);
    this.marker.fillStyle(0x645246).fillRect(-3, -2, 1, 2).fillRect(-.5, -2, 1, 2).fillRect(2, -2, 1, 2);
  }

  createActor(actor) {
    const isSign = actor.actor === 'sign';
    const object = isSign ? this.add.image(0, 0, 'sign') : this.add.sprite(0, 0, actor.actor);
    const baseShadow = !isSign && shadow(this, 0, 0);
    object.setOrigin(.5, isSign ? .88 : .91);
    position(object, actor.x, actor.y);
    if (baseShadow) position(baseShadow, actor.x, actor.y);
    this.motion.set(actor.id, { object, baseShadow, generation: 0, x: actor.x, y: actor.y });
  }

  syncActor(actor, animate) {
    const entry = this.motion.get(actor.id);
    if (!entry) return;
    const { object, baseShadow } = entry;
    const face = actor.facing ?? 'down';
    const newTile = entry.x !== actor.x || entry.y !== actor.y;
    if (!newTile && entry.face === face && entry.hidden === !!actor.hidden) return;
    object.setVisible(!actor.hidden).setDepth(30 + actor.y * 2 + 1);
    if (baseShadow) baseShadow.setVisible(!actor.hidden).setDepth(30 + actor.y * 2);
    const moving = animate && newTile && !actor.hidden && !entry.hidden;
    entry.x = actor.x; entry.y = actor.y;
    entry.face = face; entry.hidden = !!actor.hidden;
    if (actor.actor === 'sign') return;
    const generation = ++entry.generation;
    this.tweens.killTweensOf([object, baseShadow]);
    if (!moving) {
      position(object, actor.x, actor.y);
      position(baseShadow, actor.x, actor.y);
      object.play(keyFor(actor.actor, face, 'idle'), true);
      return;
    }
    object.play(keyFor(actor.actor, face, 'move'), true);
    this.tweens.add({
      targets: [object, baseShadow], x: center(actor.x), y: foot(actor.y), duration: 130, ease: 'Sine.Out',
      onComplete: () => {
        if (generation === entry.generation) object.play(keyFor(actor.actor, face, 'idle'), true);
      },
    });
  }

  refresh(animate) {
    const { state, residents } = this.bridge;
    if (state.map !== this.map) {
      this.rebuild();
      this.bridge.fit(this);
    }
    const hero = this.motion.get('hero');
    const changedTile = hero.x !== state.x || hero.y !== state.y;
    this.syncActor({ ...state, id: 'hero', actor: 'hero' }, animate);
    if (changedTile) {
      if (animate) this.followStep();
      else this.fitView(this.viewArea(), this.projection, true);
    }
    if (this.map === 'street') for (const actor of residents) this.syncActor(actor, animate);
    const { chest } = roomFor(this.map) ?? {};
    if (chest) this.chestSprite.setTexture((state.chests[chest.id] ?? 0) > Date.now() ? 'chest-open' : 'chest');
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
      object.play(keyFor(actor.actor, actor.facing ?? 'down', 'idle'), true);
    }
  }

  refreshMarker() {
    const target = this.bridge.target();
    this.marker.setVisible(!!target);
    if (target) this.marker.setPosition(center(target.x), foot(target.y) - (target.kind === 'door' ? 27 : 26));
  }

  viewArea() {
    return this.map === 'street'
      ? { x: 0, y: 0, width: WIDTH, height: HEIGHT }
      : { x: 60, y: 40, width: 244, height: 185 };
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
    for (const { bounds, ground, props } of this.chunkViews) {
      const visible = x + halfWidth >= bounds.left && x - halfWidth <= bounds.right &&
        y + halfHeight >= bounds.top && y - halfHeight <= bounds.bottom;
      ground.setVisible(visible);
      props.setVisible(visible);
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
    if (!this.textures.exists(key)) this.load.image(key, base + key + '.png');
  }

  create() {
    const { foe } = this;
    this.add.image(-OVERDRAW, -OVERDRAW, 'arena-' + foe.backdrop).setOrigin(0);
    this.pads = this.add.graphics().setDepth(1);
    this.playerShadow = shadow(this, 0, 0, 50).setDepth(2);
    this.enemyShadow = shadow(this, 0, 0, 46).setDepth(2);
    this.player = this.add.sprite(0, 0, 'hero').setOrigin(.5, .91).setScale(2.2).setDepth(3);
    this.enemy = this.add.sprite(0, 0, foe.actor).setOrigin(.5, .90).setScale(2).setDepth(3);
    this.idle(this.player, 'hero', 'right');
    this.idle(this.enemy, foe.actor, 'left');
    this.health = this.add.graphics().setDepth(7);
    this.currentEnemyHp = foe.hp;
    this.bridge.arena = this;
    this.bridge.fit(this);
    this.bridge.onArenaReady();
  }

  fitView(area, projection) {
    this.cameras.main.centerOn(area.x + area.width / 2, area.y + area.height / 2);
    this.layout = arenaLayout(projection);
    const g = this.pads.clear();
    for (const { x, y } of [this.layout.player, this.layout.enemy]) {
      g.fillStyle(0xb8a383).fillEllipse(x, y, 92, 22)
        .fillStyle(0xead4b7).fillEllipse(x, y - 2, 88, 19)
        .lineStyle(1, 0xf5dfc5).lineBetween(x - 23, y + 6, x + 19, y + 6);
    }
    this.placeActors();
    this.showEnemyHp(this.currentEnemyHp);
  }

  placeActors() {
    const { player, enemy } = this.layout;
    this.player.setPosition(player.x, player.y);
    this.enemy.setPosition(enemy.x, enemy.y);
    this.playerShadow.setPosition(player.x, player.y - 1);
    this.enemyShadow.setPosition(enemy.x, enemy.y - 1);
  }

  idle(sprite, actor, facing) { sprite.play(keyFor(actor, facing, 'idle'), true); }

  showEnemyHp(hp) {
    this.currentEnemyHp = hp;
    const g = this.health.clear(), x = this.layout.enemy.x - 27, y = this.layout.enemy.y - 69;
    g.fillStyle(0x273d3e).fillRoundedRect(x - 3, y - 3, 65, 12, 3);
    g.fillStyle(0x695d55).fillRect(x, y, 46, 5);
    g.fillStyle(hp > this.foe.hp * .3 ? 0x8de1a4 : 0xff9a80).fillRect(x, y, Math.round(46 * hp / this.foe.hp), 5);
    const accent = COLORS[this.foe.weakness];
    g.fillStyle(accent);
    if (this.foe.weakness === 'math') g.fillTriangle(x + 49, y + 5, x + 59, y + 5, x + 54, y - 2);
    else if (this.foe.weakness === 'english') g.fillCircle(x + 54, y + 2, 4);
    else g.fillRect(x + 51, y - 1, 7, 7);
  }

  t(config) {
    return new Promise(resolve => this.tweens.add({ ...config, onComplete: resolve }));
  }

  float(x, y, value, color = '#fff0ac') {
    const label = this.add.text(x, y, value, {
      fontFamily: 'sans-serif', color, fontSize: '16px', fontStyle: 'bold', stroke: '#27313e', strokeThickness: 4,
    }).setOrigin(.5).setDepth(15);
    this.t({ targets: label, y: y - 20, alpha: 0, delay: 340, duration: 490 }).then(() => label.destroy());
  }

  burst(x, y, color, style, amount = 18) {
    const ring = this.add.circle(x, y, 12, color, .24).setStrokeStyle(2, color, .9).setDepth(9);
    this.t({ targets: ring, scale: 3.2, alpha: 0, duration: 310, ease: 'Quad.Out' }).then(() => ring.destroy());
    if (style === 'english' || style === 'guard') {
      for (let n = 0; n < 3; n++) {
        const wave = this.add.ellipse(x, y + n * 5, 28, 14, color, .12).setStrokeStyle(2, 0xd7f9fc, .72).setDepth(8);
        this.t({ targets: wave, scale: 2.7 + n * .22, alpha: 0, duration: 365, delay: n * 65 }).then(() => wave.destroy());
      }
    }
    if (style === 'math' || style === 'hit') {
      const slash = this.add.star(x, y, style === 'math' ? 6 : 4, 3, 28, 0xfff1bd, .77).setDepth(10).setRotation(.32);
      this.t({ targets: slash, scale: 1.38, angle: 55, alpha: 0, duration: 290, ease: 'Quad.Out' }).then(() => slash.destroy());
    }
    for (let i = 0; i < amount; i++) {
      const angle = i * Math.PI * 2 / amount + Math.random() * .25;
      const distance = 13 + Math.random() * 39;
      const shade = i % 3 ? color : 0xfff3be;
      const particle = (style === 'japanese' ? this.add.ellipse(x, y, 4, 8, shade, .95) :
        this.add.rectangle(x, y, i % 3 ? 3 : 7, i % 3 ? 3 : 2, shade, .95)).setDepth(9);
      particle.rotation = angle;
      this.t({ targets: particle, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance,
        angle: particle.angle + (style === 'japanese' ? 170 : 30), alpha: 0, duration: 250 + i % 5 * 48,
        ease: 'Cubic.Out' }).then(() => particle.destroy());
    }
  }

  async strike({ fromEnemy = false, subject = 'math', amount, weak = false }) {
    const from = fromEnemy ? this.enemy : this.player;
    const to = fromEnemy ? this.player : this.enemy;
    const face = fromEnemy ? 'left' : 'right';
    const actor = fromEnemy ? this.foe.actor : 'hero';
    const style = fromEnemy ? 'hit' : subject;
    const color = COLORS[style];
    from.play(keyFor(actor, face, fromEnemy ? 'attack' : 'cast'));
    this.bridge.sound(fromEnemy ? 'hit' : 'cast');
    const fxY = from.y - 30, toY = to.y - 29;
    this.burst(from.x, fxY, color, style, fromEnemy ? 8 : 14);
    if (!fromEnemy) {
      const charge = this.add.circle(from.x, fxY, 23, color, .14).setStrokeStyle(2, color, .8).setDepth(8);
      await this.t({ targets: charge, scale: .35, alpha: .8, duration: 255, ease: 'Quad.In' });
      charge.destroy();
      from.play(keyFor(actor, face, 'attack'));
    }
    const orb = this.add.circle(from.x, fxY, fromEnemy ? 5 : 8, color, .94).setDepth(10);
    const rim = this.add.circle(from.x, fxY, fromEnemy ? 9 : 13, color, .24).setStrokeStyle(1, 0xfff5d5, .9).setDepth(9);
    const trail = this.add.graphics().setDepth(8);
    await this.t({
      targets: [orb, rim], x: to.x, y: toY, duration: 250, ease: 'Cubic.In',
      onUpdate: () => {
        trail.clear().lineStyle(style === 'english' ? 6 : 3, color, .6);
        trail.lineBetween(orb.x, orb.y, orb.x + (fromEnemy ? 25 : -25), orb.y + 8);
      },
    });
    orb.destroy(); rim.destroy(); trail.destroy();
    const impactY = to.y - 29;
    this.burst(to.x, impactY, color, style, weak ? 27 : 18);
    this.float(to.x, impactY - 16, `−${amount}`, fromEnemy ? '#ffc1a3' : '#fff0a0');
    await this.t({ targets: to, alpha: .35, x: to.x + (fromEnemy ? -5 : 5), yoyo: true, repeat: 1, duration: 80 });
    this.placeActors();
    this.idle(from, actor, face);
  }

  async guard() {
    const x = this.player.x, y = this.player.y - 29;
    const shield = this.add.circle(x, y, 23, COLORS.guard, .28).setStrokeStyle(3, COLORS.guard).setDepth(10);
    this.bridge.sound('guard');
    this.burst(x, y, COLORS.guard, 'guard', 22);
    this.float(x, y - 17, '0', '#b7f9eb');
    await this.t({ targets: shield, scale: 1.3, alpha: 0, duration: 450 });
    shield.destroy();
  }

  async heal(amount) {
    const { player } = this;
    player.play(keyFor('hero', 'right', 'cast'));
    this.bridge.sound('guard');
    this.burst(player.x, player.y - 30, 0x9feb90, 'guard', 20);
    this.float(player.x, player.y - 50, `＋${amount}`, '#d7ffab');
    await this.t({ targets: player, alpha: .72, yoyo: true, duration: 180 });
    this.idle(player, 'hero', 'right');
  }

  async victory({ gold, exp }) {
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
    open: foe => {
      engine.scene.getScene('World').scene.sleep();
      engine.scene.start('Arena', { foe });
      return new Promise(resolve => { bridge.onArenaReady = resolve; });
    },
    close: () => {
      engine.scene.stop('Arena');
      engine.scene.getScene('World').scene.wake();
      bridge.arena = null;
    },
  };
}
