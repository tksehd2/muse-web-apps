export interface ViewportControllerOptions {
  appShellEl: HTMLElement;
  timelineScrollEl: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: () => void;
}

export interface ViewportController {
  scrollTimelineToBottom: () => void;
  scrollTimelineToTop: () => void;
  destroy: () => void;
}

const KEYBOARD_OPEN_THRESHOLD_PX = 80;
const DRAG_DISMISS_THRESHOLD_PX = 12;

export function setupViewport(options: ViewportControllerOptions): ViewportController {
  const { appShellEl, timelineScrollEl, isEditing, ensureEditVisible } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let lastScreenWidth = window.innerWidth;
  let maxObservedHeight = vv ? vv.height : window.innerHeight;
  let touchStartY = 0;
  let trackingDragDismiss = false;

  // column-reverse コンテナでは scrollTop = 0 が最下部、-maxScroll が最上部になる
  const scrollTimelineToBottom = (): void => {
    timelineScrollEl.scrollTop = 0;
  };

  const scrollTimelineToTop = (): void => {
    const maxScroll = Math.max(0, timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight);
    timelineScrollEl.scrollTop = -maxScroll;
  };

  // iOS Safari のズーム操作（ピンチ・マルチタッチ・非入力領域の長押しメニュー）を抑止する
  const preventGesture = (e: Event): void => {
    e.preventDefault();
  };

  const preventMultiTouch = (e: TouchEvent): void => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  };

  const preventContextMenu = (e: MouseEvent): void => {
    const target = e.target;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
      return;
    }
    e.preventDefault();
  };

  // タイムラインのドラッグでキーボードを閉じる（アクティブな textarea 内スクロールは除外）
  const onTimelineTouchStart = (e: TouchEvent): void => {
    const active = document.activeElement;
    if (!(active instanceof HTMLTextAreaElement)) {
      trackingDragDismiss = false;
      return;
    }
    if (e.target instanceof Node && active.contains(e.target)) {
      trackingDragDismiss = false;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    touchStartY = touch.clientY;
    trackingDragDismiss = true;
  };

  const onTimelineTouchMove = (e: TouchEvent): void => {
    if (!trackingDragDismiss) return;
    const touch = e.touches[0];
    if (!touch) return;
    if (Math.abs(touch.clientY - touchStartY) >= DRAG_DISMISS_THRESHOLD_PX) {
      trackingDragDismiss = false;
      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement) {
        active.blur();
      }
    }
  };

  const onTimelineTouchEnd = (): void => {
    trackingDragDismiss = false;
  };

  // 最下部の維持は CSS (column-reverse) に任せ、JS は visualViewport の高さ反映のみ行う
  const syncViewport = (): void => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }

    if (window.innerWidth !== lastScreenWidth) {
      lastScreenWidth = window.innerWidth;
      maxObservedHeight = vv ? vv.height : window.innerHeight;
    }

    const height = vv ? vv.height : window.innerHeight;
    const offsetTop = vv ? vv.offsetTop : 0;

    if (height > maxObservedHeight) {
      maxObservedHeight = height;
    }

    const keyboardOpen = maxObservedHeight - height > KEYBOARD_OPEN_THRESHOLD_PX;

    root.style.setProperty('--vp-h', `${Math.round(height)}px`);
    appShellEl.style.transform =
      offsetTop > 0.5 ? `translate3d(0, ${Math.round(offsetTop)}px, 0)` : '';

    if (keyboardOpen) {
      root.dataset['keyboard'] = 'open';
      if (isEditing()) {
        ensureEditVisible();
      }
    } else {
      delete root.dataset['keyboard'];
    }
  };

  const onWindowScroll = (): void => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
    syncViewport();
  };

  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  document.addEventListener('touchstart', preventMultiTouch, { passive: false });
  document.addEventListener('contextmenu', preventContextMenu);

  timelineScrollEl.addEventListener('touchstart', onTimelineTouchStart, { passive: true });
  timelineScrollEl.addEventListener('touchmove', onTimelineTouchMove, { passive: true });
  timelineScrollEl.addEventListener('touchend', onTimelineTouchEnd, { passive: true });
  timelineScrollEl.addEventListener('touchcancel', onTimelineTouchEnd, { passive: true });

  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('resize', syncViewport);
  vv?.addEventListener('resize', syncViewport);
  vv?.addEventListener('scroll', syncViewport);

  syncViewport();

  return {
    scrollTimelineToBottom,
    scrollTimelineToTop,
    destroy: () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('touchstart', preventMultiTouch);
      document.removeEventListener('contextmenu', preventContextMenu);

      timelineScrollEl.removeEventListener('touchstart', onTimelineTouchStart);
      timelineScrollEl.removeEventListener('touchmove', onTimelineTouchMove);
      timelineScrollEl.removeEventListener('touchend', onTimelineTouchEnd);
      timelineScrollEl.removeEventListener('touchcancel', onTimelineTouchEnd);

      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
    },
  };
}
