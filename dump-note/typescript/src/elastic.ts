export interface ElasticScrollOptions {
  scrollEl: HTMLElement;
  contentEl: HTMLElement;
  reversed?: boolean;
  onBounceStateChange?: (bouncing: boolean) => void;
}

export interface ElasticScrollController {
  reset: () => void;
  destroy: () => void;
}

// iOS UIScrollView 相当のラバーバンド減衰関数
export function rubberBand(distance: number, dimension: number, constant = 0.55): number {
  if (distance === 0 || dimension <= 0) return 0;
  const abs = Math.abs(distance);
  const damped = (abs * dimension * constant) / (dimension + constant * abs);
  return distance < 0 ? -damped : damped;
}

const SPRING_BACK_TRANSITION = 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)';
const IMPACT_OUT_TRANSITION = 'transform 110ms cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const WHEEL_IDLE_MS = 95;
const MAX_WHEEL_DELTA = 360;

export function attachElasticScroll(options: ElasticScrollOptions): ElasticScrollController {
  const { scrollEl, contentEl, reversed = false, onBounceStateChange } = options;

  let touchActive = false;
  let pulling = false;
  let pullSign = 0; // +1: 上端から下へ引き下げ, -1: 下端から上へ引き上げ
  let pullDelta = 0;
  let lastTouchY = 0;
  let touchMovedPx = 0;

  let wheelDelta = 0;
  let wheelIdleTimer = 0;

  let prevScrollTop = scrollEl.scrollTop;
  let prevScrollTime = performance.now();
  let scrollVelocity = 0; // px / ms
  let impactTimer = 0;
  let cleanupTimer = 0;
  let bouncing = false;

  const setBouncing = (next: boolean): void => {
    if (bouncing === next) return;
    bouncing = next;
    onBounceStateChange?.(next);
  };

  const getMaxScroll = (): number => Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);

  // column-reverse では上端が -maxScroll、下端が 0 になる
  const getBounds = (): { topBound: number; bottomBound: number; maxScroll: number } => {
    const maxScroll = getMaxScroll();
    return reversed
      ? { topBound: -maxScroll, bottomBound: 0, maxScroll }
      : { topBound: 0, bottomBound: maxScroll, maxScroll };
  };

  const isInsideScrollableTextarea = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLTextAreaElement)) return false;
    return target.scrollHeight > target.clientHeight + 1;
  };

  const applyOffset = (px: number, transition: string): void => {
    contentEl.style.transition = transition;
    contentEl.style.transform = px === 0 ? 'translate3d(0, 0, 0)' : `translate3d(0, ${px.toFixed(2)}px, 0)`;
  };

  const clearTransformImmediate = (): void => {
    window.clearTimeout(impactTimer);
    window.clearTimeout(cleanupTimer);
    window.clearTimeout(wheelIdleTimer);
    contentEl.style.transition = '';
    contentEl.style.transform = '';
    pulling = false;
    pullSign = 0;
    pullDelta = 0;
    wheelDelta = 0;
    setBouncing(false);
  };

  const springBack = (): void => {
    window.clearTimeout(impactTimer);
    window.clearTimeout(cleanupTimer);
    applyOffset(0, SPRING_BACK_TRANSITION);
    cleanupTimer = window.setTimeout(() => {
      if (!pulling && wheelDelta === 0) {
        contentEl.style.transition = '';
        contentEl.style.transform = '';
        setBouncing(false);
      }
    }, 420);
  };

  const onTouchStart = (e: TouchEvent): void => {
    if (e.touches.length !== 1) return;
    if (isInsideScrollableTextarea(e.target)) return;
    const touch = e.touches[0];
    if (!touch) return;

    window.clearTimeout(impactTimer);
    window.clearTimeout(cleanupTimer);
    touchActive = true;
    pulling = false;
    pullSign = 0;
    pullDelta = 0;
    touchMovedPx = 0;
    lastTouchY = touch.clientY;
    contentEl.style.transition = 'none';
  };

  const onTouchMove = (e: TouchEvent): void => {
    if (!touchActive || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;

    const stepY = touch.clientY - lastTouchY;
    lastTouchY = touch.clientY;
    touchMovedPx += Math.abs(stepY);

    const { topBound, bottomBound } = getBounds();
    const atTop = scrollEl.scrollTop <= topBound + 0.5;
    const atBottom = scrollEl.scrollTop >= bottomBound - 0.5;

    if (!pulling) {
      if (touchMovedPx < 3) return;
      if (atTop && stepY > 0) {
        pulling = true;
        pullSign = 1;
        pullDelta = 0;
      } else if (atBottom && stepY < 0) {
        pulling = true;
        pullSign = -1;
        pullDelta = 0;
      } else {
        return;
      }
    }

    pullDelta += stepY;

    // 元の方向へ押し戻して 0 を越えたらネイティブスクロールへ戻す
    if ((pullSign > 0 && pullDelta <= 0) || (pullSign < 0 && pullDelta >= 0)) {
      pulling = false;
      pullSign = 0;
      pullDelta = 0;
      contentEl.style.transition = '';
      contentEl.style.transform = '';
      setBouncing(false);
      return;
    }

    e.preventDefault();
    setBouncing(true);
    const dim = scrollEl.clientHeight || window.innerHeight || 600;
    applyOffset(rubberBand(pullDelta, dim, 0.55), 'none');
  };

  const onTouchEnd = (): void => {
    if (!touchActive) return;
    touchActive = false;
    if (pulling) {
      pulling = false;
      pullSign = 0;
      pullDelta = 0;
      springBack();
    }
  };

  const onWheel = (e: WheelEvent): void => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    if (isInsideScrollableTextarea(e.target)) return;

    const { topBound, bottomBound } = getBounds();
    const atTop = scrollEl.scrollTop <= topBound + 0.5;
    const atBottom = scrollEl.scrollTop >= bottomBound - 0.5;

    const pushingTop = atTop && e.deltaY < 0;
    const pushingBottom = atBottom && e.deltaY > 0;

    if (!pushingTop && !pushingBottom && wheelDelta === 0) {
      return;
    }

    const nextDelta = Math.max(
      -MAX_WHEEL_DELTA,
      Math.min(MAX_WHEEL_DELTA, wheelDelta - e.deltaY * 0.75),
    );

    // 逆方向スクロールで 0 をまたいだら通常スクロールへ解放する
    if ((wheelDelta > 0 && nextDelta <= 0) || (wheelDelta < 0 && nextDelta >= 0)) {
      wheelDelta = 0;
      clearTransformImmediate();
      return;
    }

    e.preventDefault();
    window.clearTimeout(impactTimer);
    window.clearTimeout(cleanupTimer);
    wheelDelta = nextDelta;
    setBouncing(true);

    const dim = scrollEl.clientHeight || window.innerHeight || 600;
    applyOffset(rubberBand(wheelDelta, dim, 0.45), 'none');

    window.clearTimeout(wheelIdleTimer);
    wheelIdleTimer = window.setTimeout(() => {
      wheelDelta = 0;
      springBack();
    }, WHEEL_IDLE_MS);
  };

  // 高速フリングが上端・下端に到達した際の慣性バウンスを演出する
  const onScroll = (): void => {
    const now = performance.now();
    const current = scrollEl.scrollTop;
    const dt = now - prevScrollTime;
    const { topBound, bottomBound, maxScroll } = getBounds();

    if (dt > 0 && dt < 120) {
      scrollVelocity = (current - prevScrollTop) / dt;
    } else {
      scrollVelocity = 0;
    }

    if (!touchActive && !pulling && wheelDelta === 0 && maxScroll > 20) {
      const hitTop = current <= topBound + 0.5 && prevScrollTop > topBound + 1 && scrollVelocity < -0.35;
      const hitBottom =
        current >= bottomBound - 0.5 && prevScrollTop < bottomBound - 1 && scrollVelocity > 0.35;

      if (hitTop || hitBottom) {
        const strength = Math.min(34, Math.max(10, Math.abs(scrollVelocity) * 20));
        const offset = hitTop ? strength : -strength;
        window.clearTimeout(impactTimer);
        window.clearTimeout(cleanupTimer);
        setBouncing(true);
        applyOffset(offset, IMPACT_OUT_TRANSITION);
        impactTimer = window.setTimeout(() => {
          springBack();
        }, 115);
      }
    }

    prevScrollTop = current;
    prevScrollTime = now;
  };

  scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
  scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
  scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
  scrollEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
  scrollEl.addEventListener('wheel', onWheel, { passive: false });
  scrollEl.addEventListener('scroll', onScroll, { passive: true });

  return {
    reset: clearTransformImmediate,
    destroy: () => {
      clearTransformImmediate();
      scrollEl.removeEventListener('touchstart', onTouchStart);
      scrollEl.removeEventListener('touchmove', onTouchMove);
      scrollEl.removeEventListener('touchend', onTouchEnd);
      scrollEl.removeEventListener('touchcancel', onTouchEnd);
      scrollEl.removeEventListener('wheel', onWheel);
      scrollEl.removeEventListener('scroll', onScroll);
    },
  };
}
