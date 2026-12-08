import { GEAR_BY_ID } from './equipment.js';
import { heroActor } from './hero-identity.js';
import { PAINTED_ART, ACTOR_DENSITY, ACTOR_FRAME, GEAR_FRAME } from './content/art.js';

const base = import.meta.env.BASE_URL + 'art/';
const cache = new Map();

function texture(key) {
  if (!cache.has(key)) {
    const img = new Image();
    img.src = base + key + '.png';
    cache.set(key, img);
  }
  return cache.get(key);
}

export function titleRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

export function animateTitleHero(canvas, state) {
  const logicalWidth = canvas.width, logicalHeight = canvas.height;
  canvas.width = logicalWidth * ACTOR_DENSITY;
  canvas.height = logicalHeight * ACTOR_DENSITY;
  const g = canvas.getContext('2d');
  g.scale(ACTOR_DENSITY, ACTOR_DENSITY);
  g.imageSmoothingEnabled = false;
  const main = texture(PAINTED_ART + heroActor(state));
  const gear = ['body', 'head', 'weapon'].map(slot => GEAR_BY_ID[state.equipped?.[slot]])
    .filter(Boolean).map(item => texture(PAINTED_ART + `gear-${item.family}`));
  const circle = state.housing?.cosmetic === 'magic-circle' ? texture(PAINTED_ART + 'magic-circle') : null;
  const pad = texture(PAINTED_ART + 'fx-title-pad');
  const shadow = texture(PAINTED_ART + 'fx-shadow');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const foot = 52;
  let handle, last, target = 72, x = 72, direction = 1, changed = 0, idleUntil = 0;

  function picture(img, sx, sy, w, h, dx, dy, screenW = w, screenH = h) {
    if (img?.complete && img.naturalWidth) g.drawImage(img, sx, sy, w, h, dx, dy, screenW, screenH);
  }

  function tick(now) {
    if (!last) {
      last = now;
      changed = now;
      idleUntil = now + 1100 + titleRandom() * 1700;
    }
    const speed = Math.min(40, now - last) * .043;
    last = now;
    if (!reduced && x === target && now >= idleUntil) {
      direction = titleRandom() < .5 ? -1 : 1;
      if (x < 48) direction = 1;
      if (x > 96) direction = -1;
      target = Math.max(37, Math.min(107, x + direction * (15 + titleRandom() * 14)));
      changed = now;
      idleUntil = now + 1900 + titleRandom() * 2100;
    }
    const moving = x !== target;
    if (moving) x += Math.sign(target - x) * Math.min(speed, Math.abs(target - x));
    const frame = reduced ? 0 : Math.floor((now - changed) / (moving ? 78 : 165)) % 8;
    const row = (moving ? 4 : 0) + (direction < 0 ? 2 : 3);
    g.clearRect(0, 0, logicalWidth, logicalHeight);
    picture(pad, 0, 0, pad.naturalWidth, pad.naturalHeight, 13, 48, 118, 14);
    picture(shadow, 0, 0, shadow.naturalWidth, shadow.naturalHeight, Math.round(x) - 8, foot - 2, 16, 4);
    picture(circle, (Math.floor(now / 112) % 8) * 40, 0, 40, 24, Math.round(x) - 20, foot - 13);
    picture(main, frame * ACTOR_FRAME, row * ACTOR_FRAME, ACTOR_FRAME, ACTOR_FRAME, Math.round(x) - 16, foot - 29, 32, 32);
    for (const img of gear) picture(img, frame * GEAR_FRAME.width, row * GEAR_FRAME.height, GEAR_FRAME.width,
      GEAR_FRAME.height, Math.round(x) - 28, foot - 33, 56, 40);
    handle = requestAnimationFrame(tick);
  }
  handle = requestAnimationFrame(tick);
  return {
    point() {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      return { x: left + x * width / logicalWidth, y: top + (foot - 13) * height / logicalHeight };
    },
    stop: () => cancelAnimationFrame(handle),
  };
}
