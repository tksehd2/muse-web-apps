import { runFieldEffect } from './effects.js';

const EFFECT_DEPTH = 510;
const lerp = (from, to, ratio) => from + (to - from) * ratio;

function ripple(scene, scope, x, y, wide) {
  const ring = scope.keep(scene.add.image(x, y, 'fx-ripple').setDisplaySize(11, 5).setDepth(EFFECT_DEPTH));
  scope.animate({ targets: ring, scaleX: ring.scaleX * (wide ? 3.25 : 2.3), scaleY: ring.scaleY * 2.1,
    alpha: 0, duration: 370, ease: 'Quad.Out' });
}

function droplets(scene, scope, x, y) {
  for (const [dx, height] of [[-9, 9], [-4, 13], [3, 11], [8, 7]]) {
    const drop = scope.keep(scene.add.image(x, y, 'fx-droplet').setDisplaySize(2, 3).setDepth(EFFECT_DEPTH + 1));
    const progress = { value: 0 };
    scope.animate({
      targets: progress, value: 1, duration: 360,
      onUpdate() {
        const t = progress.value;
        drop.setPosition(x + dx * t, y - Math.sin(Math.PI * t) * height).setAlpha(1 - t);
      },
    });
  }
}

export function playFishFeed(scene, target) {
  const shore = scene.tileAnchor(target.x, target.y);
  const water = scene.tileAnchor(target.splash.x, target.splash.y);
  const startX = shore.x + 5, startY = shore.y - 11, surface = water.y - 2;

  return runFieldEffect(scene, scope => {
    const feed = scope.keep(scene.add.image(startX, startY, 'fx-feed').setDisplaySize(4, 3).setDepth(EFFECT_DEPTH + 1));
    const toss = { value: 0 };
    scope.animate({
      targets: toss, value: 1, duration: 285,
      onUpdate() {
        const t = toss.value;
        feed.setPosition(lerp(startX, water.x, t), lerp(startY, surface, t) - Math.sin(Math.PI * t) * 14);
      },
    }, () => {
      feed.setVisible(false);
      ripple(scene, scope, water.x, surface, false);
      scope.delay(90, () => {
        droplets(scene, scope, water.x, surface);
        const fish = scope.keep(scene.add.image(water.x, surface, 'river-fish').setDepth(EFFECT_DEPTH + 2));
        const jump = { value: 0 };
        scope.animate({
          targets: jump, value: 1, duration: 570,
          onUpdate() {
            const t = jump.value;
            fish.setPosition(water.x + t * 12, surface - Math.sin(Math.PI * t) * 29)
              .setRotation(lerp(-.72, .56, t));
          },
        }, () => {
          fish.setVisible(false);
          ripple(scene, scope, water.x + 12, surface, true);
          droplets(scene, scope, water.x + 12, surface);
          scope.delay(380, scope.finish);
        });
      });
    });
  });
}
