// study-rpg reboot: doodle circular-planet side view (Phaser WEBGL)
// One planet loaded at a time. Travel = load destination, then travel animation.
const W = 960, H = 540, AX = 480, AY = 428, BUFFER = 150, SPEED = 265;

const PLANETS = {
  drawer: {
    name: '서랍 속 행성', R: 2600, disc: 'disc-drawer',
    spawn: 0,
    props: [
      { key: 'house', s: -520, w: 250 },
      { key: 'shop', s: 470, w: 235 },
      { key: 'signpost', s: 130, w: 74 },
    ],
    npcs: [{ key: 'npc-eraser', s: -330, w: 92, name: '지우개짱', line: '연필군! 오늘도 공부하러 왔구나? 테이프 길을 따라가면 다른 행성에도 갈 수 있대!' }],
    monsters: [{ s: 980, range: 150, hp: 2 }],
    tapes: [{ s: 1560, to: 'mint', label: '별무늬 테이프' }],
    sign: '← 내 집 · 문구점 →   숲 입구(공사중) · 테이프 길 → 다음 행성',
  },
  mint: {
    name: '민트 행성', R: 1450, disc: 'disc-mint',
    spawn: 0,
    props: [{ key: 'signpost', s: 170, w: 74 }],
    npcs: [],
    monsters: [],
    tapes: [{ s: -140, to: 'drawer', label: '별무늬 테이프' }],
    sign: '공사 중인 행성이야. 다음에 풍성해질 거야! 테이프 길 → 서랍 속 행성',
  },
};

// pencil parts: centers measured in the 700x900 design crop, anchor (337,850)
const PARTS = {
  body:  { key: 'pbody',  x: 0,    y: -79,  ox: 0.5, oy: 1.0 },
  handL: { key: 'phandL', x: -242, y: -401, ox: 0.5, oy: 0.5 },
  handR: { key: 'phandR', x: 239,  y: -401, ox: 0.5, oy: 0.5 },
  footL: { key: 'pfootL', x: -96,  y: -50,  ox: 0.5, oy: 0.5 },
  footR: { key: 'pfootR', x: 131,  y: -48,  ox: 0.5, oy: 0.5 },
};
const CK = 0.21; // character scale (crop units -> screen via container scale)

// terrain undulation: planet-local surface height, periodic in theta (gentle hills on the rim band)
function terrainH(th) {
  return 26 * Math.sin(3 * th + 1.7) + 15 * Math.sin(7 * th + 0.4) + 7 * Math.sin(13 * th + 4.1);
}
function terrainSlope(th, R) { // dh/ds at angle th
  return (78 * Math.cos(3 * th + 1.7) + 105 * Math.cos(7 * th + 0.4) + 91 * Math.cos(13 * th + 4.1)) / R;
}

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    const A = 'assets/';
    ['house', 'shop', 'signpost', 'monster', 'npc-eraser', 'disc-drawer', 'disc-mint', 'sky', 'tape', 'far'].forEach(k => this.load.image(k, A + k + '.png'));
    Object.values(PARTS).forEach(p => this.load.image(p.key, A + 'part-pencil-' + p.key.slice(1) + '.png'));
  }

  create() {
    this.drawPaper();
    this.makeSkyFx();
    this.world = this.add.container(0, 0);
    this.makeChar();
    this.makeParticles();
    this.makeHud();
    this.makeDialogue();
    this.makeButtons();
    this.state = 'play';
    this.vel = 0; this.stepAcc = 0; this.skidCd = 0; this.camLift = 0; this.lean = 0;
    this.inputState = { dir: 0 };
    this.bindKeys();
    this.loadPlanet('drawer', PLANETS.drawer.spawn);
    window.__game = {
      get s() { return Math.round(this_s.s); },
      get planet() { return this_s.planetId; },
      get phi() { return +this_s.phiD.toFixed(3); },
      get charX() { return Math.round(this_s.char.x); },
      travel: id => this_s.startTravel(id),
    };
    const this_s = this;
  }

  drawPaper() {
    this.add.image(0, 0, 'sky').setOrigin(0, 0).setDisplaySize(W, H).setDepth(-3);
  }

  // parallax sky layer + next-planet silhouette (presentation only)
  makeSkyFx() {
    this.farA = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farB = this.add.image(0, 26, 'far').setOrigin(0, 0).setDepth(-2);
    this.farW = this.farA.width;
    this.nextDisc = this.add.image(AX, 92, 'disc-mint').setDepth(-1).setAlpha(0).setScale(0.1).setTint(0x93a3b8);
  }

  updateSkyFx(t) {
    const span = this.farW;
    let off = (-(this.phiD * this.P.R) * 0.045 - t * 0.004) % span;
    if (off > 0) off -= span;
    this.farA.setX(off); this.farB.setX(off + span);
    const tape = this.tapeObjs && this.tapeObjs[0];
    if (tape && this.nextDisc) {
      const C = Math.PI * 2 * this.P.R;
      let d = (tape.s - this.s) % C;
      if (d > C / 2) d -= C; else if (d < -C / 2) d += C;
      const prox = Phaser.Math.Clamp(1 - Math.abs(d) / 1700, 0, 1);
      const targetA = prox * 0.5;
      this.nextDisc.setAlpha(this.nextDisc.alpha + (targetA - this.nextDisc.alpha) * 0.06);
      this.nextDisc.setPosition(Phaser.Math.Clamp(AX + d * 0.5, 100, W - 100), 92 + 8 * Math.sin(t / 900));
      this.nextDisc.setScale(0.07 + prox * 0.07);
    }
  }

  // footstep paper-scrap / dust particles (presentation only)
  makeParticles() {
    const pg = this.add.graphics();
    pg.fillStyle(0xfff6da, 1); pg.fillRect(0, 0, 7, 4); pg.generateTexture('scrap', 7, 4); pg.clear();
    pg.fillStyle(0xe9ddc2, 1); pg.fillCircle(4, 4, 4); pg.generateTexture('dust', 8, 8); pg.destroy();
    this.scrap = this.add.particles(0, 0, 'scrap', { speed: { min: 14, max: 58 }, angle: { min: 195, max: 345 }, scale: { start: 1, end: 0.35 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 280, max: 640 }, gravityY: 70, emitting: false }).setDepth(3);
    this.dust = this.add.particles(0, 0, 'dust', { speed: { min: 8, max: 32 }, angle: { min: 170, max: 370 }, scale: { start: 1, end: 2 }, alpha: { start: 0.5, end: 0 }, lifespan: { min: 300, max: 620 }, gravityY: -12, emitting: false }).setDepth(3);
  }

  // ---------- planet ----------
  loadPlanet(id, spawnS) {
    this.planetId = id;
    this.P = PLANETS[id];
    this.world.removeAll(true);
    if (this.tagObjs) this.tagObjs.forEach(tg => tg.destroy());
    this.tagObjs = [];
    const P = this.P, R = P.R;
    const disc = this.add.image(0, 0, P.disc).setDisplaySize(2 * R * 1.01, 2 * R * 1.01);
    this.world.add(disc);
    this.propObjs = [];
    P.props.forEach(p => {
      const spr = this.add.image(0, 0, p.key).setOrigin(0.5, 1);
      spr.setScale(p.w / spr.width);
      this.placeOnSurface(spr, p.s, 6);
      this.world.add(spr); this.propObjs.push(spr);
    });
    this.npcObjs = P.npcs.map(n => {
      const spr = this.add.image(0, 0, n.key).setOrigin(0.5, 1);
      spr.setScale(n.w / spr.width);
      this.world.add(spr);
      const tag = this.add.text(0, 0, '···', { fontSize: '26px', color: '#5b4632', fontStyle: 'bold' }).setOrigin(0.5, 1).setVisible(false).setDepth(15);
      this.tagObjs.push(tag);
      return { ...n, spr, tag, phase: Math.random() * 6 };
    });
    this.monObjs = P.monsters.map(m => {
      const spr = this.add.image(0, 0, 'monster').setOrigin(0.5, 1);
      spr.setScale(96 / spr.width);
      this.world.add(spr);
      const tag = this.add.text(0, 0, '⚔', { fontSize: '26px', color: '#c0392b', backgroundColor: '#fffdf4', padding: { x: 11, y: 6 } }).setOrigin(0.5, 1).setVisible(false).setDepth(15);
      this.tagObjs.push(tag);
      return { ...m, spr, tag, home: m.s, dir: 1, hp: m.hp, alive: true };
    });
    this.tapeObjs = P.tapes.map(t => {
      const spr = this.add.image(0, 0, 'tape').setOrigin(0.5, 1);
      spr.setScale(560 / spr.height);
      this.placeOnSurface(spr, t.s, 4);
      this.world.add(spr);
      return { ...t, spr };
    });
    this.s = spawnS; this.phi = spawnS / R; this.phiD = this.phi;
    this.planetText.setText(P.name);
    // old-game area tag: appears on entry, then fades out (not permanently displayed)
    this.planetText.setAlpha(1);
    if (this.planetTween) this.planetTween.stop();
    this.planetTween = this.tweens.add({ targets: this.planetText, alpha: 0, delay: 2100, duration: 450 });
    const dest = P.tapes && P.tapes[0];
    if (dest && this.nextDisc) this.nextDisc.setTexture(PLANETS[dest.to].disc);
    this.updateWorldTransform();
  }

  placeOnSurface(spr, s, sink = 0) {
    const R = this.P.R, th = s / R, r = R + terrainH(th) - sink;
    spr.setPosition(r * Math.sin(th), -r * Math.cos(th));
    spr.setRotation(th);
  }

  updateWorldTransform() {
    this.world.setPosition(AX, AY + this.P.R + (this.camLift || 0));
    this.world.setRotation(-this.phiD);
  }

  // ---------- character rig ----------
  makeChar() {
    this.char = this.add.container(AX, AY + 2);
    this.char.setScale(CK);
    this.parts = {};
    for (const [name, p] of Object.entries(PARTS)) {
      const spr = this.add.image(p.x, p.y, p.key).setOrigin(p.ox, p.oy);
      this.parts[name] = { spr, bx: p.x, by: p.y };
      this.char.add(spr);
    }
    // draw order: hands behind body? body first added = bottom; reorder: feet, hands, body on top
    this.char.bringToTop(this.parts.body.spr);
  }

  rigUpdate(t, moving, dir) {
    const P = this.parts;
    if (moving) {
      const ph = this.walkPhase;
      P.footL.spr.setPosition(P.footL.bx + 15 * Math.sin(ph), P.footL.by - 10 * Math.max(0, Math.sin(ph)));
      P.footR.spr.setPosition(P.footR.bx + 15 * Math.sin(ph + Math.PI), P.footR.by - 10 * Math.max(0, Math.sin(ph + Math.PI)));
      P.body.spr.setPosition(P.body.bx, P.body.by - 4 * Math.abs(Math.sin(ph)));
      P.body.spr.setRotation(0.038 * Math.sin(ph) + (this.lean || 0));
      P.handL.spr.setPosition(P.handL.bx - 11 * Math.sin(ph), P.handL.by + 2.5 * Math.sin(2 * ph));
      P.handL.spr.setRotation(0.12 * Math.sin(ph));
      P.handR.spr.setPosition(P.handR.bx + 11 * Math.sin(ph), P.handR.by + 2.5 * Math.sin(2 * ph + Math.PI));
      P.handR.spr.setRotation(-0.12 * Math.sin(ph));
    } else {
      const ph = t / 380;
      P.footL.spr.setPosition(P.footL.bx, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx, P.footR.by);
      P.body.spr.setPosition(P.body.bx, P.body.by + 3.5 * Math.sin(ph));
      P.body.spr.setRotation(0.01 * Math.sin(ph) + (this.lean || 0) * 0.4);
      P.handL.spr.setPosition(P.handL.bx, P.handL.by + 3 * Math.sin(ph + 0.8));
      P.handL.spr.setRotation(0.09 * Math.sin(ph + 0.8));
      P.handR.spr.setPosition(P.handR.bx, P.handR.by + 3 * Math.sin(ph + 0.8 + Math.PI));
      P.handR.spr.setRotation(-0.09 * Math.sin(ph + 0.8));
    }
  }

  // ---------- HUD / dialogue / buttons ----------
  makeHud() {
    this.planetText = this.add.text(18, 12, '', { fontSize: '22px', color: '#4a3b28', fontStyle: 'bold', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" });
  }

  makeDialogue() {
    const y = H - 206; // dialogue zone sits fully above the control buttons (no overlap)
    this.dlg = this.add.container(0, 0).setVisible(false).setDepth(20);
    const bg = this.add.graphics();
    bg.fillStyle(0xfffdf4, 0.97); bg.fillRoundedRect(16, y, W - 32, 90, 12);
    bg.lineStyle(3, 0x5b4632, 1); bg.strokeRoundedRect(16, y, W - 32, 90, 12);
    this.dlgName = this.add.text(36, y + 10, '', { fontSize: '17px', color: '#9c5a78', fontStyle: 'bold', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" });
    this.dlgText = this.add.text(36, y + 36, '', { fontSize: '20px', color: '#33302a', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif", wordWrap: { width: W - 90 } });
    this.dlg.add([bg, this.dlgName, this.dlgText]);
    this.numpad = this.add.container(0, 0).setVisible(false).setDepth(21);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'];
    keys.forEach((k, i) => {
      const kx = W - 268 + (i % 3) * 62, ky = y + 6 + Math.floor(i / 3) * 21;
      const kb = this.add.text(kx, ky, k, { fontSize: '17px', color: '#33302a', backgroundColor: '#f0e6cd', padding: { x: 10, y: 1 }, fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" })
        .setInteractive({ useHandCursor: true });
      kb.on('pointerdown', () => this.padInput(k));
      this.numpad.add(kb);
    });
  }

  showDialogue(name, text, battle) {
    this.dlgName.setText(name || '');
    this.dlgText.setText(text);
    this.dlgText.setWordWrapWidth(battle ? W - 330 : W - 90);
    this.dlg.setVisible(true);
    this.numpad.setVisible(!!battle);
  }
  hideDialogue() { this.dlg.setVisible(false); this.numpad.setVisible(false); }

  makeButtons() {
    const mk = (x, label, cb) => {
      const c = this.add.container(x, H - 44).setDepth(25);
      const g = this.add.graphics();
      g.fillStyle(0xfffdf4, 0.85); g.fillCircle(0, 0, 27);
      g.lineStyle(3, 0x5b4632, 0.9); g.strokeCircle(0, 0, 27);
      const t = this.add.text(0, 0, label, { fontSize: '22px', color: '#4a3b28' }).setOrigin(0.5);
      c.add([g, t]);
      g.setInteractive(new Phaser.Geom.Circle(0, 0, 27), Phaser.Geom.Circle.Contains);
      cb(g);
      return c;
    };
    mk(52, '◀', g => {
      g.on('pointerdown', () => this.btnDir = -1);
      g.on('pointerup', () => { if (this.btnDir === -1) this.btnDir = 0; });
      g.on('pointerout', () => { if (this.btnDir === -1) this.btnDir = 0; });
    });
    mk(122, '▶', g => {
      g.on('pointerdown', () => this.btnDir = 1);
      g.on('pointerup', () => { if (this.btnDir === 1) this.btnDir = 0; });
      g.on('pointerout', () => { if (this.btnDir === 1) this.btnDir = 0; });
    });
    mk(W - 52, 'A', g => g.on('pointerdown', () => this.onInteract()));
    this.btnDir = 0;
  }

  bindKeys() {
    this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,A,D,UP,SPACE,ENTER');
    this.input.keyboard.on('keydown', e => {
      if (this.state === 'battle') {
        if (/^[0-9]$/.test(e.key)) this.padInput(e.key);
        else if (e.key === 'Backspace') this.padInput('⌫');
        else if (e.key === 'Enter') this.padInput('OK');
      }
    });
  }

  // ---------- interaction ----------
  near(list, tol) { return list.find(o => Math.abs(o.s - this.s) < tol); }

  onInteract() {
    if (this.state === 'dialogue') { this.hideDialogue(); this.state = 'play'; return; }
    if (this.state !== 'play') return;
    const npc = this.near(this.npcObjs, 200);
    if (npc) { this.state = 'dialogue'; this.showDialogue(npc.name, npc.line); return; }
    const mon = this.monObjs.find(m => m.alive && Math.abs(m.s - this.s) < 150);
    if (mon) { this.startBattle(mon); return; }
    const tape = this.near(this.tapeObjs, 230);
    if (tape) { this.startTravel(tape.to); return; }
    if (Math.abs(130 - this.s) < 120 && this.planetId === 'drawer' || Math.abs(170 - this.s) < 120 && this.planetId === 'mint') {
      this.state = 'dialogue'; this.showDialogue('표지판', this.P.sign); return;
    }
  }

  // ---------- battle ----------
  startBattle(mon) {
    this.state = 'battle';
    this.battleMon = mon;
    this.answer = '';
    this.nextProblem();
  }
  nextProblem() {
    const a = 2 + Math.floor(Math.random() * 8), b = 1 + Math.floor(Math.random() * 9);
    this.problem = Math.random() < 0.5 ? { q: `${a} + ${b} = ?`, v: a + b } : { q: `${a + b} − ${b} = ?`, v: a };
    this.answer = '';
    this.showDialogue('몬스터', `${this.problem.q}   답: `, true);
  }
  padInput(k) {
    if (this.state !== 'battle') return;
    if (k === '⌫') this.answer = this.answer.slice(0, -1);
    else if (k === 'OK') return this.checkAnswer();
    else if (this.answer.length < 3) this.answer += k;
    this.dlgText.setText(`${this.problem.q}   답: ${this.answer}`);
  }
  checkAnswer() {
    if (parseInt(this.answer, 10) === this.problem.v) {
      const mon = this.battleMon;
      mon.hp -= 1;
      this.tweens.add({ targets: this.char, x: this.char.x + (mon.s > this.s ? 46 : -46), duration: 130, yoyo: true });
      this.parts.handR.spr.setRotation(-1.9);
      this.time.delayedCall(140, () => this.parts.handR.spr.setRotation(0));
      mon.spr.setTintFill(0xffffff);
      this.time.delayedCall(150, () => mon.spr.clearTint());
      if (mon.hp <= 0) {
        mon.alive = false;
        this.tweens.add({ targets: mon.spr, scaleX: 0.05, scaleY: 0.05, alpha: 0, duration: 350 });
        this.hideDialogue(); this.state = 'play';
        this.showDialogue('', '몬스터를 물리쳤다!'); this.state = 'dialogue';
      } else {
        this.showDialogue('몬스터', `맞혔다! 몬스터 체력 ${mon.hp} 남음. 다음 문제!`, true);
        this.time.delayedCall(700, () => this.nextProblem());
      }
    } else {
      this.tweens.add({ targets: this.dlg, x: 6, duration: 50, yoyo: true, repeat: 3 });
      this.answer = '';
      this.dlgText.setText(`${this.problem.q}   답: `);
    }
  }

  // ---------- travel: load first, then travel animation ----------
  startTravel(toId) {
    if (this.state !== 'play') return;
    this.state = 'travel';
    const veil = this.add.graphics().setDepth(30);
    veil.fillStyle(0xf7f3e7, 0);
    const lt = this.add.text(AX, H / 2, '다음 행성 로딩 중···', { fontSize: '24px', color: '#4a3b28', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" }).setOrigin(0.5).setDepth(31).setAlpha(0);
    this.tweens.add({
      targets: lt, alpha: 1, duration: 250,
      onUpdate: tw => { veil.clear(); veil.fillStyle(0xf7f3e7, tw.getValue()); veil.fillRect(0, 0, W, H); },
      onComplete: () => {
        // load the destination planet (only one planet exists at a time)
        this.loadPlanet(toId, PLANETS[toId].spawn);
        // travel animation: hero rides the tape in from the sky
        this.char.setPosition(AX + 260, 60);
        this.tweens.add({
          targets: this.char, x: AX, y: AY + 2 - terrainH(PLANETS[toId].spawn / PLANETS[toId].R), duration: 950, ease: 'Quad.easeInOut',
          onComplete: () => {
            veil.clear(); lt.destroy();
            this.state = 'play';
          },
        });
        this.tweens.add({ targets: lt, alpha: 0, duration: 300 });
      },
    });
  }

  // ---------- main loop ----------
  update(t, dtms) {
    const dt = Math.min(dtms, 50) / 1000;
    let dir = this.btnDir || 0;
    if (this.keys && (this.keys.LEFT.isDown || this.keys.A.isDown)) dir = -1;
    if (this.keys && (this.keys.RIGHT.isDown || this.keys.D.isDown)) dir = 1;
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.onInteract();
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.UP)) this.onInteract();

    const R = this.P.R;
    const slope = terrainSlope(this.s / R, R);
    const moveSign = dir !== 0 ? dir : (Math.sign(this.vel) || 1);
    const slopeFactor = Phaser.Math.Clamp(1 - slope * moveSign * 2.0, 0.78, 1.3);
    const target = this.state === 'play' && dir !== 0 ? dir * SPEED * slopeFactor : 0;
    const rate = target !== 0 ? 950 : 2100; // start-up acceleration kept gentle (user tuning)
    this.vel += Phaser.Math.Clamp(target - this.vel, -rate * dt, rate * dt);
    if (target === 0 && Math.abs(this.vel) < 2) this.vel = 0;
    const moving = Math.abs(this.vel) > 4;
    if (this.state === 'play' && moving) {
      if (dir !== 0 && Math.sign(dir) !== Math.sign(this.vel) && Math.abs(this.vel) > 95 && this.skidCd <= 0) {
        this.dust.explode(9, this.char.x, this.char.y - 2);
        this.scrap.explode(5, this.char.x, this.char.y - 2);
        this.skidCd = 0.28;
      }
      this.s += this.vel * dt;
      this.walkPhase = this.s / 34;
      this.stepAcc += Math.abs(this.vel) * dt;
      while (this.stepAcc > 30) {
        this.stepAcc -= 30;
        this.scrap.emitParticle(1, this.char.x + Phaser.Math.Between(-7, 7), this.char.y - 1);
        if (Math.random() < 0.55) this.dust.emitParticle(1, this.char.x + Phaser.Math.Between(-6, 6), this.char.y - 1);
      }
    }
    this.skidCd = Math.max(0, this.skidCd - dt);
    this.lean = Phaser.Math.Clamp(this.vel / SPEED, -1, 1) * 0.06;
    // camera: look-ahead offset target (continuous buffer), eased + capped (anti-dizziness)
    if (this.state === 'play') this.phi = (this.s - Phaser.Math.Clamp(this.vel * 0.42, -165, 165)) / R;
    const diff = this.phi - this.phiD;
    let step = diff * (1 - Math.exp(-7 * dt));
    const maxStep = 0.85 * dt;
    if (Math.abs(step) > maxStep) step = Math.sign(step) * maxStep;
    this.phiD += step;
    const liftT = this.state === 'play' ? Phaser.Math.Clamp(-slope * 80, -8, 9) : 0;
    this.camLift += (liftT - this.camLift) * (1 - Math.exp(-4 * dt));
    this.updateWorldTransform();
    if (this.state !== 'travel' && this.state !== 'battle') this.char.setPosition(AX + (this.s - this.phiD * R), AY + 2 - terrainH(this.s / R) + this.camLift);
    this.rigUpdate(t, moving, dir);
    this.updateSkyFx(t);

    // npc idle + prompt
    this.npcObjs.forEach(n => {
      const th = n.s / this.P.R;
      const rr = this.P.R + terrainH(th) + 3 * Math.sin(t / 480 + n.phase);
      n.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
      n.spr.setRotation(th);
      const inRange = Math.abs(n.s - this.s) < 200 && this.state === 'play';
      n.tag.setVisible(inRange);
      if (inRange) {
        const d = n.s - this.phiD * this.P.R;
        n.tag.setPosition(AX + d, AY + 2 - terrainH(th) - n.spr.displayHeight - 8 + this.camLift);
        n.tag.setRotation(d / this.P.R);
      }
    });
    // monster patrol + encounter
    this.monObjs.forEach(m => {
      if (!m.alive) return;
      if (this.state !== 'battle') {
        m.s += m.dir * 42 * dt;
        if (Math.abs(m.s - m.home) > m.range) m.dir *= -1;
      }
      const th = m.s / this.P.R;
      const rr = this.P.R + terrainH(th);
      m.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
      m.spr.setRotation(th);
      m.spr.setScale((96 / m.spr.width) * (m.dir > 0 ? 1 : -1), 96 / m.spr.width);
      // old-game method: battle icon bubble over the monster's head when near; interact button starts the battle (no touch-to-battle)
      const inRange = this.state === 'play' && Math.abs(m.s - this.s) < 150;
      m.tag.setVisible(inRange);
      if (inRange) {
        const d = m.s - this.phiD * this.P.R;
        m.tag.setPosition(AX + d, AY + 2 - terrainH(th) - m.spr.displayHeight - 8 + this.camLift);
        m.tag.setRotation(d / this.P.R);
      }
    });
  }
}

new Phaser.Game({
  type: Phaser.WEBGL,
  width: W, height: H,
  parent: 'game',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Game],
  backgroundColor: '#f7f3e7',
});
