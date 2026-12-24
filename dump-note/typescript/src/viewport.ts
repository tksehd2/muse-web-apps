export interface ViewportControllerOptions {
  timelineScrollEl: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: () => void;
}

export interface ViewportController {
  capturePinState: () => void;
  scrollTimelineToBottom: () => void;
  isAtBottom: () => boolean;
  destroy: () => void;
}

const BOTTOM_THRESHOLD_PX = 80;
const KEYBOARD_OPEN_THRESHOLD_PX = 100;
const DRAG_DISMISS_THRESHOLD_PX = 12;

export function setupViewport(options: ViewportControllerOptions): ViewportController {
  const { timelineScrollEl, isEditing, ensureEditVisible } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let prevKeyboardOpen = false;
  let pinToBottomOnKeyboard = false;
  let touchStartY = 0;
  let trackingDragDismiss = false;

  const isAtBottom = (): boolean => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 1) return true;
    return timelineScrollEl.scrollTop >= maxScroll - BOTTOM_THRESHOLD_PX;
  };

  const scrollTimelineToBottom = (): void => {
    window.requestAnimationFrame(() => {
      const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
      if (maxScroll <= 0) return;
      if (timelineScrollEl.scrollTop >= maxScroll - 1) return;
      timelineScrollEl.scrollTop = maxScroll;
    });
  };

  const capturePinState = (): void => {
    if (!prevKeyboardOpen) {
      pinToBottomOnKeyboard = isAtBottom();
    }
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

  const syncViewport = (): void => {
    const height = vv ? vv.height : window.innerHeight;
    const offsetTop = vv ? vv.offsetTop : 0;
    const keyboardHeight = Math.max(0, window.innerHeight - height);
    const keyboardOpen = keyboardHeight > KEYBOARD_OPEN_THRESHOLD_PX;

    if (!prevKeyboardOpen && keyboardOpen) {
      // フォーカス直前に取得済みでなければここで最下部付近かを判定する
      if (!pinToBottomOnKeyboard) {
        pinToBottomOnKeyboard = isAtBottom();
      }
    }
    if (!keyboardOpen) {
      pinToBottomOnKeyboard = false;
    }

    root.style.setProperty('--vp-h', `${Math.round(height)}px`);
    root.style.setProperty('--vp-top', `${Math.round(offsetTop)}px`);
    if (keyboardOpen) {
      root.dataset['keyboard'] = 'open';
    } else {
      delete root.dataset['keyboard'];
    }

    if (window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }

    if (keyboardOpen) {
      if (isEditing()) {
        window.requestAnimationFrame(() => ensureEditVisible());
      } else if (pinToBottomOnKeyboard) {
        scrollTimelineToBottom();
      }
    }

    prevKeyboardOpen = keyboardOpen;
  };

  const onWindowScroll = (): void => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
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
    capturePinState,
    scrollTimelineToBottom,
    isAtBottom,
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
