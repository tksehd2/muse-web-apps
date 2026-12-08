// 一丁目のローカル試験版。描き済みPNGの表示と再生だけを担当する。
const sellerTexture = 'local-shop-sellers';
const counterTexture = 'local-shop-counters';
const matTexture = 'local-shop-mats';
const paletteForGear = Object.freeze({
  'head-male':0, 'body-male':1, 'weapon-male':2, 'head-female':3, 'body-female':4, 'weapon-female':5,
});
const defaultPalette = Object.freeze({head:3,body:1,weapon:5,math:6,english:7,japanese:8});
const order=[0,1,1,2,2,1,1,0];

export function loadLocalShop(scene, base) {
  const art = base + 'shop-idle-local/';
  scene.load.atlas(sellerTexture, art+'sellers.png', art+'sellers.json');
  scene.load.spritesheet(counterTexture, art+'counters.png',{frameWidth:48,frameHeight:19});
  scene.load.spritesheet(matTexture, art+'mats.png',{frameWidth:44,frameHeight:13});
}

export function setLocalShopPalette(scene, room) {
  const palette={...defaultPalette};
  for (const object of room.furniture) {
    if (object.type==='shop-merchant' && Object.hasOwn(paletteForGear,object.frame)) {
      palette[object.frame.split('-')[0]]=paletteForGear[object.frame];
    }
  }
  scene.localShopPalette=palette;
}

export function addLocalSeller(scene, prop, x, y, put) {
  const key='local-seller-idle-'+prop.frame;
  if (!scene.anims.exists(key)) {
    scene.anims.create({
      key, frames:order.map(phase=>({key:sellerTexture,frame:prop.frame+'-'+phase})),
      frameRate:8, repeat:-1, delay:0, repeatDelay:0,
    });
  }
  // 靴の描かれたコマの座標は作画時に固定し、スプライトも上下に動かさない。
  const merchant=scene.add.sprite(x,y,sellerTexture,prop.frame+'-0').setOrigin(.5,1);
  scene.placeDrawable(merchant,y,0,true,put);
  const phase=Math.abs(prop.x+3*prop.y)%order.length;
  merchant.play({key,startFrame:phase});
}

export function localShopCounter(scene, role,x,y) {
  return scene.add.image(x,y,counterTexture,scene.localShopPalette[role]).setOrigin(.5,18/19);
}

export function localShopMat(scene, role,x,y) {
  return scene.add.image(x,y,matTexture,scene.localShopPalette[role]).setOrigin(0).setAlpha(.88);
}
