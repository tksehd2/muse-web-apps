// 2枚構成と四肢付きの敵に共通の表示・動作。描画本体はゲームのシーンが所有する。
function createFoeSprite(scene, foe) {
  const [cw, chh] = foe.rig.canvas;
  const spr = scene.add.container(0, 0).setDepth(2);
  const base = scene.add.image(0, 0, foe.texBase).setOrigin(0.5, 1);
  const parts = foe.rig.parts ? {} : null;
  let arm;
  if (parts) {
    // 2倍解像度の素材を同じ表示座標系にそろえ、付け根を本体の裏に隠す。
    base.setDisplaySize(cw, chh);
    for (const { role, tex, hinge: [hx, hy] } of foe.rig.parts) {
      const x = hx - cw / 2, y = hy - chh;
      const img = scene.add.image(x, y, tex).setOrigin(hx / cw, hy / chh).setDisplaySize(cw, chh);
      parts[role] = { img, y };
      if (role === 'armR') {
        // 攻撃の回転と待機時の揺れを別の階層で合成する。
        arm = scene.add.container(x, y, [img.setPosition(0, 0)]);
        spr.add(arm);
      } else spr.add(img);
    }
    spr.add(base);
  } else {
    const [hx, hy] = foe.rig.hinge;
    arm = scene.add.image(hx - cw / 2, hy - chh, foe.texArm).setOrigin(hx / cw, hy / chh);
    spr.add([base, arm]);
  }
  return { foe, spr, base, arm, parts, h: chh, clickRad: foe.rig.clickRad, click: Math.random(), prevPh: 0 };
}

function animateWalkingFoe(o, dt, walking) {
  const { stride, pace, lift } = o.foe.rig;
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
}
