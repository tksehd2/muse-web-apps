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

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    const A = 'assets/';
    ['house', 'shop', 'signpost', 'monster', 'npc-eraser', 'disc-drawer', 'disc-mint', 'sky', 'tape'].forEach(k => this.load.image(k, A + k + '.png'));
    Object.values(PARTS).forEach(p => this.load.image(p.key, A + 'part-pencil-' + p.key.slice(1) + '.png'));
  }

  create() {
    this.drawPaper();
    this.world = this.add.container(0, 0);
    this.makeChar();
    this.makeHud();
    this.makeDialogue();
    this.makeButtons();
    this.state = 'play';
    this.score = 0;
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
    this.add.image(0, 0, 'sky').setOrigin(0, 0).setDisplaySize(W, H);
  }

  // ---------- planet ----------
  loadPlanet(id, spawnS) {
    this.planetId = id;
    this.P = PLANETS[id];
    this.world.removeAll(true);
    const P = this.P, R = P.R;
    const disc = this.add.image(0, 0, P.disc).setDisplaySize(2 * R * 1.01, 2 * R * 1.01);
    this.world.add(disc);
    this.propObjs = [];
    P.props.forEach(p => {
      const spr = this.add.image(0, 0, p.key).setOrigin(0.5, 1);
      spr.setScale(p.w / spr.width);
      this.placeOnSurface(spr, p.s / R, R);
      this.world.add(spr); this.propObjs.push(spr);
    });
    this.npcObjs = P.npcs.map(n => {
      const spr = this.add.image(0, 0, n.key).setOrigin(0.5, 1);
      spr.setScale(n.w / spr.width);
      this.world.add(spr);
      const tag = this.add.text(0, 0, '···', { fontSize: '26px', color: '#5b4632', fontStyle: 'bold' }).setOrigin(0.5, 1).setVisible(false);
      this.world.add(tag);
      return { ...n, spr, tag, phase: Math.random() * 6 };
    });
    this.monObjs = P.monsters.map(m => {
      const spr = this.add.image(0, 0, 'monster').setOrigin(0.5, 1);
      spr.setScale(96 / spr.width);
      this.world.add(spr);
      const tag = this.add.text(0, 0, '⚔', { fontSize: '26px', color: '#c0392b', backgroundColor: '#fffdf4', padding: { x: 11, y: 6 } }).setOrigin(0.5, 1).setVisible(false);
      this.world.add(tag);
      return { ...m, spr, tag, home: m.s, dir: 1, hp: m.hp, alive: true };
    });
    this.tapeObjs = P.tapes.map(t => {
      const spr = this.add.image(0, 0, 'tape').setOrigin(0.5, 1);
      spr.setScale(560 / spr.height);
      this.placeOnSurface(spr, t.s / R, R - 2);
      this.world.add(spr);
      return { ...t, spr };
    });
    this.s = spawnS; this.phi = spawnS / R; this.phiD = this.phi;
    this.planetText.setText(P.name);
    this.updateWorldTransform();
  }

  placeOnSurface(spr, th, R) {
    spr.setPosition(R * Math.sin(th), -R * Math.cos(th));
    spr.setRotation(th);
  }

  updateWorldTransform() {
    this.world.setPosition(AX, AY + this.P.R);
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
      P.body.spr.setRotation(0.038 * Math.sin(ph));
      P.handL.spr.setPosition(P.handL.bx - 11 * Math.sin(ph), P.handL.by + 2.5 * Math.sin(2 * ph));
      P.handL.spr.setRotation(0.12 * Math.sin(ph));
      P.handR.spr.setPosition(P.handR.bx + 11 * Math.sin(ph), P.handR.by + 2.5 * Math.sin(2 * ph + Math.PI));
      P.handR.spr.setRotation(-0.12 * Math.sin(ph));
    } else {
      const ph = t / 380;
      P.footL.spr.setPosition(P.footL.bx, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx, P.footR.by);
      P.body.spr.setPosition(P.body.bx, P.body.by + 3.5 * Math.sin(ph));
      P.body.spr.setRotation(0.01 * Math.sin(ph));
      P.handL.spr.setPosition(P.handL.bx, P.handL.by + 3 * Math.sin(ph + 0.8));
      P.handL.spr.setRotation(0.09 * Math.sin(ph + 0.8));
      P.handR.spr.setPosition(P.handR.bx, P.handR.by + 3 * Math.sin(ph + 0.8 + Math.PI));
      P.handR.spr.setRotation(-0.09 * Math.sin(ph + 0.8));
    }
  }

  // ---------- HUD / dialogue / buttons ----------
  makeHud() {
    this.planetText = this.add.text(18, 12, '', { fontSize: '22px', color: '#4a3b28', fontStyle: 'bold', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" });
    this.scoreText = this.add.text(18, 40, '점수 0', { fontSize: '17px', color: '#4a3b28', fontFamily: "'Apple SD Gothic Neo','Malgun Gothic',sans-serif" });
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
    const npc = this.near(this.npcObjs, 170);
    if (npc) { this.state = 'dialogue'; this.showDialogue(npc.name, npc.line); return; }
    const mon = this.monObjs.find(m => m.alive && Math.abs(m.s - this.s) < 110);
    if (mon) { this.startBattle(mon); return; }
    const tape = this.near(this.tapeObjs, 170);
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
        this.score += 100; this.scoreText.setText('점수 ' + this.score);
        this.tweens.add({ targets: mon.spr, scaleX: 0.05, scaleY: 0.05, alpha: 0, duration: 350 });
        this.hideDialogue(); this.state = 'play';
        this.showDialogue('', '몬스터를 물리쳤다! +100점'); this.state = 'dialogue';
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
          targets: this.char, x: AX, y: AY + 2, duration: 950, ease: 'Quad.easeInOut',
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

    const moving = this.state === 'play' && dir !== 0;
    if (moving) {
      const R = this.P.R;
      this.s += dir * SPEED * dt;
      this.walkPhase = this.s / 34;
      const rawO = this.s - this.phi * R;
      if (rawO > BUFFER) this.phi = (this.s - BUFFER) / R;
      else if (rawO < -BUFFER) this.phi = (this.s + BUFFER) / R;
    }
    // eased world rotation (capped angular speed, anti-dizziness)
    const diff = this.phi - this.phiD;
    let step = diff * (1 - Math.exp(-7 * dt));
    const maxStep = 0.85 * dt;
    if (Math.abs(step) > maxStep) step = Math.sign(step) * maxStep;
    this.phiD += step;
    this.updateWorldTransform();
    if (this.state !== 'travel' && this.state !== 'battle') this.char.setPosition(AX + (this.s - this.phiD * this.P.R), AY + 2);
    this.rigUpdate(t, moving, dir);

    // npc idle + prompt
    this.npcObjs.forEach(n => {
      const rr = this.P.R + 3 * Math.sin(t / 480 + n.phase);
      n.spr.setPosition(rr * Math.sin(n.s / this.P.R), -rr * Math.cos(n.s / this.P.R));
      n.spr.setRotation(n.s / this.P.R);
      const inRange = Math.abs(n.s - this.s) < 170 && this.state === 'play';
      n.tag.setVisible(inRange);
      if (inRange) {
        const th = n.s / this.P.R;
        n.tag.setPosition((this.P.R + n.spr.displayHeight + 26) * Math.sin(th), -(this.P.R + n.spr.displayHeight + 26) * Math.cos(th));
        n.tag.setRotation(th);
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
      m.spr.setPosition(this.P.R * Math.sin(th), -this.P.R * Math.cos(th));
      m.spr.setRotation(th);
      m.spr.setScale((96 / m.spr.width) * (m.dir > 0 ? 1 : -1), 96 / m.spr.width);
      // old-game method: battle icon bubble over the monster's head when near; interact button starts the battle (no touch-to-battle)
      const inRange = this.state === 'play' && Math.abs(m.s - this.s) < 110;
      m.tag.setVisible(inRange);
      if (inRange) {
        m.tag.setPosition((this.P.R + m.spr.displayHeight + 26) * Math.sin(th), -(this.P.R + m.spr.displayHeight + 26) * Math.cos(th));
        m.tag.setRotation(th);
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
