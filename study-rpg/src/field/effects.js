export const FIELD_MAP_CHANGING = 'field-map-changing';
const STOP_EVENTS = [FIELD_MAP_CHANGING, 'sleep', 'shutdown'];

// マップを離れたときも演出を片づけ、操作のロックを解放する。
export function runFieldEffect(scene, start) {
  return new Promise((resolve, reject) => {
    const images = [], tweens = new Set(), timers = new Set();
    let done = false;
    function cancel() { finish(); }
    function finish(error) {
      if (done) return;
      done = true;
      for (const event of STOP_EVENTS) scene.events.off(event, cancel);
      for (const move of tweens) move.stop();
      for (const timer of timers) timer.remove();
      for (const image of images) image.destroy();
      if (error) reject(error);
      else resolve();
    }
    function continueWith(next) {
      if (done || !next) return;
      try { next(); } catch (error) { finish(error); }
    }
    const scope = {
      keep(image) { images.push(image); return image; },
      animate(config, next) {
        const move = scene.tweens.add({ ...config, onComplete() { tweens.delete(move); continueWith(next); } });
        tweens.add(move);
      },
      delay(ms, next) {
        const timer = scene.time.delayedCall(ms, () => { timers.delete(timer); continueWith(next); });
        timers.add(timer);
      },
      finish: cancel,
    };
    for (const event of STOP_EVENTS) scene.events.once(event, cancel);
    continueWith(() => start(scope));
  });
}
