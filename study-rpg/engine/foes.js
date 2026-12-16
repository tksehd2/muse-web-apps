// フィールドと戦闘で同じ個体を使う。外側の位置・向きはシーン、内側の姿勢はここで管理する。
function createFoeSprite(scene, foe, emit) {
  if (foe.rig.clips) return createClipFoe(scene, foe, emit);
  const [cw, chh] = foe.rig.canvas;
  const spr = scene.add.container(0, 0).setDepth(2);
  // 2枚構成の敵も含め、原画の解像度ではなく定義上の表示寸法にそろえる。
  const base = scene.add.image(0, 0, foe.texBase).setOrigin(0.5, 1).setDisplaySize(cw, chh);
  const parts = foe.rig.parts ? {} : null;
  let arm;
  if (parts) {
    // 2倍解像度の素材を同じ表示座標系にそろえ、付け根を本体の裏に隠す。
    const front = [];
    for (const { role, tex, hinge: [hx, hy], front: foreground } of foe.rig.parts) {
      const x = hx - cw / 2, y = hy - chh;
      const img = scene.add.image(x, y, tex).setOrigin(hx / cw, hy / chh).setDisplaySize(cw, chh);
      parts[role] = { img, x, y, front: foreground, scale: img.scaleX };
      if (role === 'armR') {
        // 攻撃の回転と待機時の揺れを別の階層で合成する。
        arm = scene.add.container(x, y, [img.setPosition(0, 0)]);
      }
      const layer = role === 'armR' ? arm : img;
      if (foreground) front.push(layer);
      else spr.add(layer);
    }
    spr.add(base);
    if (front.length) spr.add(front);
  } else {
    const [hx, hy] = foe.rig.hinge;
    arm = scene.add.image(hx - cw / 2, hy - chh, foe.texArm).setOrigin(hx / cw, hy / chh).setDisplaySize(cw, chh);
    spr.add([base, arm]);
  }
  // ふたを開いたときも名前と体力ゲージが重ならないようにする。
  const h = chh + (parts?.lid ? 50 : 0);
  return { foe, spr, base, arm, parts, h, emit, clickRad: foe.rig.clickRad, click: Math.random(), prevPh: 0 };
}

function updateFoeSprite(o, dt, walking, inBattle = false) {
  if (o.motion) return o.motion.update(dt, walking);
  if (o.parts) return animateWalkingFoe(o, dt, walking);
  if (inBattle) return;
  // 机の2枚構成だけは、移動していないときも一定のリズムで開閉する。
  o.click += dt * (walking ? 1.5 : .7);
  const ph = o.click % 1, angle = o.clickRad;
  o.arm.setRotation(ph < .72 ? (ph / .72) * angle * .4
    : ph < .8 ? angle * .4 + ((ph - .72) / .08) * angle * .6
    : (1 - (ph - .8) / .2) * angle);
  if (o.foe.sparks && o.prevPh < .8 && ph >= .8) o.emit?.('click');
  o.prevPh = ph;
}

// 従来の開閉・右腕の演出をここに閉じ込める。戦闘側は部品名を知らなくてよい。
function playFoeAction(o, action) {
  if (!o) return;
  if (o.motion) return o.motion.play(action);
  const { arm, clickRad, spr: { scene } } = o;
  if (action === 'windup') {
    scene.tweens.killTweensOf(arm);
    scene.tweens.add({ targets: arm, rotation: -clickRad * (o.parts ? .32 : .9), duration: 260, ease: 'Sine.easeOut' });
  } else if (action === 'attack') {
    o.emit?.('attackSound');
    scene.tweens.killTweensOf(arm);
    scene.tweens.add({ targets: arm, rotation: clickRad, duration: 110, ease: 'Quad.easeIn' });
    scene.tweens.add({ targets: arm, rotation: 0, delay: 110, duration: 150, ease: 'Quad.easeOut' });
  } else if (action === 'victory') {
    arm.setRotation(0);
    return scene.tweens.add({ targets: arm, rotation: clickRad, duration: 130, yoyo: true,
      repeat: -1, repeatDelay: 430, ease: 'Quad.easeIn' });
  } else if (action === 'reset') {
    scene.tweens.killTweensOf(arm);
    arm.setRotation(0);
  }
}

function animateWalkingFoe(o, dt, walking) {
  const { stride, pace, lift, motion } = o.foe.rig;
  const { armL, armR, legL, legR } = o.parts;
  o.click = (o.click + dt * (walking ? pace : 0.68)) % 1;
  const phase = o.click * Math.PI * 2;
  const swing = Math.sin(phase), step = walking ? Math.cos(phase) : 0;
  const angle = walking ? stride * swing : 0;
  // 接地側の脚の長さを回転分だけ補正し、前に運ぶ脚だけを持ち上げる。
  const drop = -legL.y * (1 - Math.cos(angle));
  legL.img.setRotation(angle).setY(legL.y + drop - Math.max(0, -step) * lift);
  legR.img.setRotation(-angle).setY(legR.y + drop - Math.max(0, step) * lift);
  // 肩は本体と一緒に上下し、右腕の攻撃用コンテナとは独立して揺れる。
  const bob = walking ? -step * step * lift * 0.48 : (swing - 1) * 0.52;
  o.base.setY(bob);
  armL.img.setY(armL.y + bob).setRotation(-swing * (walking ? 0.25 : 0.09));
  o.arm.setY(armR.y + bob);
  armR.img.setRotation(Math.sin(phase + 0.4) * (walking ? 0.24 : 0.1));
  if (!motion) return;
  // 攻撃の溜めは負、振り切った瞬間は1。防御時にも同じ動きを使う。
  const stroke = o.arm.rotation / o.clickRad;
  const strike = Math.max(0, stroke);
  if (motion === 'tilt') {
    const tilt = swing * (walking ? .063 : .023) + stroke * .16;
    o.base.setRotation(tilt);
    armL.img.setX(armL.x - armL.y * Math.sin(tilt));
    o.arm.setX(armR.x - armR.y * Math.sin(tilt));
  } else if (motion === 'open') {
    const canopy = o.parts.canopy;
    const hop = walking ? -Math.abs(step) * 6 : 0;
    o.base.y += hop;
    legL.img.y += hop;
    legR.img.y += hop;
    // 縁の裏に手が隠れないように、柄の左右で下向きに振る。
    armL.img.setRotation(-.6 - swing * .18);
    armL.img.y += hop;
    o.arm.y += hop;
    const width = .95 + .05 * swing + Math.min(0, stroke) * 1.38 + strike * .12;
    canopy.img.setY(canopy.y + bob + hop).setScale(canopy.scale * width, canopy.scale);
  } else if (motion === 'lid') {
    const lid = o.parts.lid;
    lid.img.setY(lid.y + bob).setRotation(-.045 * (1 + swing) - .95 * strike);
  } else if (motion === 'flag') {
    armR.img.setRotation(.22 * Math.sin(phase * 2) * (1 - strike));
  } else if (motion === 'whistle') {
    armR.img.setRotation(.13 * swing * (1 - strike));
  }
}
