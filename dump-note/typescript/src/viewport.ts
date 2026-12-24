export interface ViewportControllerOptions {
  appShellEl: HTMLElement;
  timelineScrollEl: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: () => void;
}

export interface ViewportController {
  capturePinState: () => void;
  setPinnedToBottom: (pinned: boolean) => void;
  scrollTimelineToBottom: () => void;
  isAtBottom: () => boolean;
  destroy: () => void;
}

const BOTTOM_THRESHOLD_PX = 80;
const KEYBOARD_OPEN_THRESHOLD_PX = 80;
const DRAG_DISMISS_THRESHOLD_PX = 12;
const KEYBOARD_TRACK_WINDOW_MS = 380;

export function setupViewport(options: ViewportControllerOptions): ViewportController {
  const { appShellEl, timelineScrollEl, isEditing, ensureEditVisible } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let lastScreenWidth = window.innerWidth;
  let maxObservedHeight = vv ? vv.height : window.innerHeight;
  let prevHeight = maxObservedHeight;
  let pinnedToBottom = true;
  let isSyncing = false;

  let touchStartY = 0;
  let trackingDragDismiss = false;
  let trackRaf = 0;
  let trackUntil = 0;

  const isAtBottom = (): boolean => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 1) return true;
    return timelineScrollEl.scrollTop >= maxScroll - BOTTOM_THRESHOLD_PX;
  };

  const snapTimelineToBottomSync = (): void => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 0) return;
    if (timelineScrollEl.scrollTop >= maxScroll - 1) return;
    timelineScrollEl.scrollTop = maxScroll;
  };

  const scrollTimelineToBottom = (): void => {
    pinnedToBottom = true;
    window.requestAnimationFrame(() => {
      isSyncing = true;
      snapTimelineToBottomSync();
      isSyncing = false;
    });
  };

  const setPinnedToBottom = (pinned: boolean): void => {
    pinnedToBottom = pinned;
  };

  const capturePinState = (): void => {
    pinnedToBottom = isAtBottom();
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

  // ユーザー自身のスクロールでのみ最下部固定フラグを更新する
  const onTimelineScroll = (): void => {
    if (isSyncing) return;
    pinnedToBottom = isAtBottom();
  };

  const syncViewport = (): void => {
    isSyncing = true;
    try {
      // offsetTop を読む前にドキュメント側のスクロールずれを必ず 0 に戻し、二重ジャンプを防ぐ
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

      const keyboardHeight = Math.max(0, maxObservedHeight - height);
      const keyboardOpen = keyboardHeight > KEYBOARD_OPEN_THRESHOLD_PX;
      const heightChanged = Math.abs(height - prevHeight) >= 1;

      root.style.setProperty('--vp-h', `${Math.round(height)}px`);
      // 静止時 (offsetTop === 0) は transform を外し Windows Chrome の文字鮮明度を保つ
      appShellEl.style.transform =
        offsetTop > 0.5 ? `translate3d(0, ${Math.round(offsetTop)}px, 0)` : '';

      if (keyboardOpen) {
        root.dataset['keyboard'] = 'open';
      } else {
        delete root.dataset['keyboard'];
      }

      // ビューポート縮小中・キーボード表示中は同一フレーム内で同期的に最下部/編集行を追従させる
      if (heightChanged || keyboardOpen) {
        if (isEditing() && keyboardOpen) {
          ensureEditVisible();
        } else if (pinnedToBottom) {
          snapTimelineToBottomSync();
        }
      }

      prevHeight = height;
    } finally {
      isSyncing = false;
    }
  };

  // iOS キーボード開閉アニメ中は visualViewport.resize の発火が遅れるため短時間 rAF で追従する
  const startKeyboardTrackWindow = (): void => {
    trackUntil = performance.now() + KEYBOARD_TRACK_WINDOW_MS;
    if (trackRaf) return;
    const tick = (): void => {
      syncViewport();
      if (performance.now() < trackUntil) {
        trackRaf = window.requestAnimationFrame(tick);
      } else {
        trackRaf = 0;
      }
    };
    trackRaf = window.requestAnimationFrame(tick);
  };

  const onFocusIn = (e: FocusEvent): void => {
    if (e.target instanceof HTMLTextAreaElement) {
      capturePinState();
      startKeyboardTrackWindow();
    }
  };

  const onFocusOut = (e: FocusEvent): void => {
    if (e.target instanceof HTMLTextAreaElement) {
      startKeyboardTrackWindow();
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
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);

  timelineScrollEl.addEventListener('scroll', onTimelineScroll, { passive: true });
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
    setPinnedToBottom,
    scrollTimelineToBottom,
    isAtBottom,
    destroy: () => {
      if (trackRaf) window.cancelAnimationFrame(trackRaf);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('touchstart', preventMultiTouch);
      document.removeEventListener('contextmenu', preventContextMenu);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);

      timelineScrollEl.removeEventListener('scroll', onTimelineScroll);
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
