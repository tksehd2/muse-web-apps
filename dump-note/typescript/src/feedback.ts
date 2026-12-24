const INTERACTIVE_SELECTOR =
  '.icon-btn, .cal-day, .sheet-item, .btn-outlined, .btn-filled, .toast-action, .send-btn, button.header-title';
const CENTERED_SELECTOR = '.icon-btn, .send-btn';
const MIN_PRESS_MS = 120;

// 素早いタップでも視覚的に認識できるよう、最小保持時間付きプレス状態とモノクロリップルを委譲管理する
export function setupButtonFeedback(): () => void {
  const activeTimers = new WeakMap<HTMLElement, number>();
  const pressStartAt = new WeakMap<HTMLElement, number>();
  let pressedTarget: HTMLElement | null = null;

  const releasePressed = (el: HTMLElement): void => {
    const started = pressStartAt.get(el) ?? 0;
    const remaining = Math.max(0, MIN_PRESS_MS - (performance.now() - started));
    const prev = activeTimers.get(el);
    if (prev !== undefined) window.clearTimeout(prev);

    const timer = window.setTimeout(() => {
      el.classList.remove('is-pressed');
      activeTimers.delete(el);
    }, remaining);
    activeTimers.set(el, timer);
  };

  const spawnRipple = (el: HTMLElement, e: PointerEvent): void => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const centered = el.matches(CENTERED_SELECTOR);
    const x = centered ? rect.width / 2 : e.clientX - rect.left;
    const y = centered ? rect.height / 2 : e.clientY - rect.top;
    const maxDx = Math.max(x, rect.width - x);
    const maxDy = Math.max(y, rect.height - y);
    const diameter = Math.ceil(Math.hypot(maxDx, maxDy) * 2);

    const ripple = document.createElement('span');
    ripple.className = 'ink-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.width = `${diameter}px`;
    ripple.style.height = `${diameter}px`;
    ripple.style.left = `${x - diameter / 2}px`;
    ripple.style.top = `${y - diameter / 2}px`;

    const cleanup = (): void => {
      ripple.remove();
    };
    ripple.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 460);
    el.append(ripple);
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const raw = e.target;
    if (!(raw instanceof Element)) return;
    const el = raw.closest<HTMLElement>(INTERACTIVE_SELECTOR);
    if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;

    const prevTimer = activeTimers.get(el);
    if (prevTimer !== undefined) window.clearTimeout(prevTimer);

    pressedTarget = el;
    pressStartAt.set(el, performance.now());
    el.classList.add('is-pressed');
    spawnRipple(el, e);
  };

  const onPointerRelease = (): void => {
    if (!pressedTarget) return;
    const target = pressedTarget;
    pressedTarget = null;
    releasePressed(target);
  };

  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerRelease, { passive: true });
  window.addEventListener('pointercancel', onPointerRelease, { passive: true });

  return () => {
    document.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerRelease);
    window.removeEventListener('pointercancel', onPointerRelease);
  };
}
