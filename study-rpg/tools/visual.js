// ブラウザのゲームと同じスプライト・回転軸・歩行計算で、透明部分を除いた重なりを測る。
export function inspectMotion() {
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const report = [], sheets = {};
  for (const [id, foe] of Object.entries(FOE_TYPES)) {
    const o = createFoeSprite(SCENE, foe);
    const [w, h] = foe.rig.canvas;
    const layers = o.motion ? foe.rig.parts.map(p => o.parts[p.role].img)
      : o.parts ? Object.values(o.parts).map(p => p.img) : [o.arm];
    const parents = layers.map((_,i) => o.motion ? o.parts[foe.rig.parts[i].parent ?? 'base'].img : o.base);
    const mask = canvas(w*2 + 160, h*2 + 160);
    const sheet = canvas((w+90)*4, (h+80)*2);
    sheet.fillStyle = '#faf8ef';
    sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    const minimum = Array(layers.length).fill(Infinity);
    // ルートから支点をたどり、前後の並びも実際のコンテナから取得する。
    const transform = (c, img) => {
      if (img.parentContainer && img.parentContainer !== o.spr) transform(c,img.parentContainer);
      c.translate(img.x, img.y);
      c.rotate(img.rotation);
      c.scale(img.scaleX, img.scaleY);
      c.globalAlpha *= img.alpha;
    };
    const draw = (c, img) => {
      c.save();
      transform(c,img);
      c.drawImage(img.texture.getSourceImage(), -img.displayOriginX, -img.displayOriginY);
      c.restore();
    };
    const drawTree = obj => {
      if (obj.list) obj.list.forEach(drawTree);
      else draw(sheet,obj);
    };
    const pixels = img => {
      mask.clearRect(0, 0, mask.canvas.width, mask.canvas.height);
      mask.save();
      mask.translate(w+80, 2*h+80);
      mask.scale(2, 2);
      draw(mask, img);
      mask.restore();
      return mask.getImageData(0, 0, mask.canvas.width, mask.canvas.height).data;
    };
    // 巡回、待機、予備動作、攻撃、復帰。攻撃用コンテナには本編と同じ両端の角度を与える。
    const poses = [0, 6, 12, 18, 24, 35, o.motion ? 38 : 42, 47];
    for (let frame=0; frame<48; frame++) {
      if (o.motion) {
        if (frame === 30) playFoeAction(o,'windup');
        if (frame === 36) playFoeAction(o,'attack');
        updateFoeSprite(o,1/24,frame<24 && !foe.boss);
      } else {
        const windup = o.parts ? -0.32 : -0.9;
        const ratio = frame<24 ? (o.parts ? 0 : frame/23) : frame<30 ? 0 :
          frame<36 ? windup*(frame-30)/5 : frame<43 ? windup+(1-windup)*(frame-36)/6 : (47-frame)/5;
        o.arm.setRotation(ratio * o.clickRad);
        o.click = frame / 24;
        if (o.parts) animateWalkingFoe(o, 0, frame<24 && !foe.boss);
      }
      const body = pixels(o.base);
      layers.forEach((img, i) => {
        const limb = pixels(img);
        const parent = parents[i] === o.base ? body : pixels(parents[i]);
        let overlap = 0;
        for (let n=3; n<parent.length; n+=4) if (parent[n]>100 && limb[n]>65) overlap++;
        minimum[i] = Math.min(minimum[i], overlap);
      });
      const col = poses.indexOf(frame);
      if (col < 0) continue;
      sheet.save();
      sheet.translate((col%4+0.5)*(w+90), Math.floor(col/4)*(h+80)+h+40);
      // 前景の傘や小道具を含め、本編と同じ重なり順で出力する。
      drawTree(o.spr);
      sheet.restore();
    }
    report.push({ id, minimum, frames: 48 });
    sheets[id] = sheet.canvas.toDataURL().split(',')[1];
    o.spr.destroy();
  }
  return { report, sheets };
}

// 一周を重複ありで撮影。中央の画像だけで済ませず、短い区間も見落とさない。
export async function captureLap(page, id, save) {
  const count = await page.evaluate(id => {
    const p = PLANET_BY_ID[id];
    arriveAtPlanet(p, p.entryS);
    SCENE.scene.pause();
    return Math.ceil(2 * Math.PI * p.R / (SCENE.cameras.main.width * 0.8));
  }, id);
  const clip = await page.locator('#canvas-frame').boundingBox();
  const slides = [];
  for (let i=0; i<count; i++) {
    await page.evaluate(async ({i,count}) => {
      state.s = CIRC*i/count;
      SCENE.w_refresh();
      targetCache.t = -Infinity;
      SCENE.update(800, 0);
      await new Promise(done => SCENE.game.events.once('postrender', done));
    }, { i, count });
    const bytes = await page.screenshot({ clip });
    save(id + '-' + String(i).padStart(2, '0'), bytes);
    slides.push(bytes.toString('base64'));
  }
  const sheet = await page.evaluate(async slides => {
    const canvas = document.createElement('canvas');
    canvas.width = 4 * 336;
    canvas.height = Math.ceil(slides.length / 4) * 300;
    const c = canvas.getContext('2d');
    c.fillStyle = '#f8f6ed';
    c.fillRect(0,0,canvas.width,canvas.height);
    for (const [i, data] of slides.entries()) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      c.drawImage(img, (i%4)*336, Math.floor(i/4)*300, 334, 298);
    }
    return canvas.toDataURL().split(',')[1];
  }, slides);
  save(id + '-全周', Buffer.from(sheet, 'base64'));
  await page.evaluate(() => SCENE.scene.resume());
  return count;
}
