export interface ElasticScrollOptions {
  scrollEl: HTMLElement;
  contentEl: HTMLElement;
  onBounceStateChange?: (bouncing: boolean) => void;
}

export interface ElasticScrollController {
  reset: () => void;
  destroy: () => void;
}

// iOS UIScrollView 相当のラバーバンド減衰関数（デスクトップのホイール弾性用）
export function rubberBand(distance: number, dimension: number, constant = 0.55): number {
  if (distance === 0 || dimension <= 0) return 0;
  const abs = Math.abs(distance);
  const damped = (abs * dimension * constant) / (dimension + constant * abs);
  return distance < 0 ? -damped : damped;
}

const SPRING_BACK_TRANSITION = 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)';
const WHEEL_IDLE_MS = 95;
const MAX_WHEEL_DELTA = 360;

// iOS Safari はネイティブ UIScrollView のハードウェア弾性スクロールを持つため、
// 非パッシブ touchmove でコンポジタ非同期スクロールを阻害せず、デスクトップのホイールのみ補完する
export function attachElasticScroll(options: ElasticScrollOptions): ElasticScrollController {
  const { scrollEl, contentEl, onBounceStateChange } = options;

  let wheelDelta = 0;
  let wheelIdleTimer = 0;
  let cleanupTimer = 0;
  let bouncing = false;

  const setBouncing = (next: boolean): void => {
    if (bouncing === next) return;
    bouncing = next;
    onBounceStateChange?.(next);
  };

  const isInsideScrollableTextarea = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLTextAreaElement)) return false;
    return target.scrollHeight > target.clientHeight + 1;
  };

  const applyOffset = (px: number, transition: string): void => {
    contentEl.style.transition = transition;
    contentEl.style.transform =
      px === 0 ? 'translate3d(0, 0, 0)' : `translate3d(0, ${px.toFixed(2)}px, 0)`;
  };

  const clearTransformImmediate = (): void => {
    window.clearTimeout(cleanupTimer);
    window.clearTimeout(wheelIdleTimer);
    contentEl.style.transition = '';
    contentEl.style.transform = '';
    wheelDelta = 0;
    setBouncing(false);
  };

  const springBack = (): void => {
    window.clearTimeout(cleanupTimer);
    applyOffset(0, SPRING_BACK_TRANSITION);
    cleanupTimer = window.setTimeout(() => {
      if (wheelDelta === 0) {
        contentEl.style.transition = '';
        contentEl.style.transform = '';
        setBouncing(false);
      }
    }, 420);
  };

  const onWheel = (e: WheelEvent): void => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    if (isInsideScrollableTextarea(e.target)) return;

    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    const atTop = scrollEl.scrollTop <= 0.5;
    const atBottom = scrollEl.scrollTop >= maxScroll - 0.5;

    const pushingTop = atTop && e.deltaY < 0;
    const pushingBottom = atBottom && e.deltaY > 0;

    if (!pushingTop && !pushingBottom && wheelDelta === 0) {
      return;
    }

    const nextDelta = Math.max(
      -MAX_WHEEL_DELTA,
      Math.min(MAX_WHEEL_DELTA, wheelDelta - e.deltaY * 0.75),
    );

    if ((wheelDelta > 0 && nextDelta <= 0) || (wheelDelta < 0 && nextDelta >= 0)) {
      wheelDelta = 0;
      clearTransformImmediate();
      return;
    }

    e.preventDefault();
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

  scrollEl.addEventListener('wheel', onWheel, { passive: false });

  return {
    reset: clearTransformImmediate,
    destroy: () => {
      clearTransformImmediate();
      scrollEl.removeEventListener('wheel', onWheel);
    },
  };
}
