export interface ViewportControllerOptions {
  appShellEl: HTMLElement;
  timelineScrollEl: HTMLElement;
  timelineListEl?: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: (smooth?: boolean) => void;
  onKeyboardClose?: () => void;
}

export interface ViewportController {
  scrollTimelineToBottom: (smooth?: boolean) => void;
  scrollTimelineToTop: () => void;
  destroy: () => void;
}

const BOTTOM_THRESHOLD_PX = 80;
const KEYBOARD_OPEN_THRESHOLD_PX = 80;
const DRAG_DISMISS_THRESHOLD_PX = 12;

export function setupViewport(options: ViewportControllerOptions): ViewportController {
  const { appShellEl, timelineScrollEl, timelineListEl, isEditing, ensureEditVisible, onKeyboardClose } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let lastScreenWidth = window.innerWidth;
  let maxObservedHeight = vv ? vv.height : window.innerHeight;
  let prevKeyboardOpen = false;
  let pinnedToBottom = true;
  let isSyncing = false;
  let scrollIdleTimer = 0;
  let touchStartY = 0;
  let trackingDragDismiss = false;
  let listAnimRaf = 0;
  let listAnimTimer = 0;

  const cancelListAnim = (): void => {
    if (listAnimRaf) {
      window.cancelAnimationFrame(listAnimRaf);
      listAnimRaf = 0;
    }
    window.clearTimeout(listAnimTimer);
    listAnimTimer = 0;
    if (timelineListEl) {
      timelineListEl.style.transition = '';
      timelineListEl.style.transform = '';
    }
  };

  // scrollTop の更新と同一同期ターンで style.transform を即座に当て、
  // 1 フレームの跳ね・ちらつきを完全に防いだ上で 220ms で 0 へ戻す
  const animateListDelta = (dy: number): void => {
    if (!timelineListEl || Math.abs(dy) < 2) {
      return;
    }
    cancelListAnim();
    timelineListEl.style.transition = 'none';
    timelineListEl.style.transform = `translate3d(0, ${Math.round(dy)}px, 0)`;

    listAnimRaf = window.requestAnimationFrame(() => {
      listAnimRaf = 0;
      void timelineListEl.offsetHeight;
      timelineListEl.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      timelineListEl.style.transform = 'translate3d(0, 0, 0)';
      listAnimTimer = window.setTimeout(() => {
        listAnimTimer = 0;
        timelineListEl.style.transition = '';
        timelineListEl.style.transform = '';
      }, 240);
    });
  };

  const isAtBottom = (): boolean => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 1) return true;
    return timelineScrollEl.scrollTop >= maxScroll - BOTTOM_THRESHOLD_PX;
  };

  const snapTimelineToBottom = (smooth = false): void => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 0) return;
    if (timelineScrollEl.scrollTop >= maxScroll - 1) return;
    isSyncing = true;
    if (smooth && typeof timelineScrollEl.scrollTo === 'function') {
      timelineScrollEl.scrollTo({ top: maxScroll, behavior: 'smooth' });
    } else {
      timelineScrollEl.scrollTop = maxScroll;
    }
    isSyncing = false;
  };

  const scrollTimelineToBottom = (smooth = false): void => {
    pinnedToBottom = true;
    window.requestAnimationFrame(() => {
      snapTimelineToBottom(smooth);
    });
  };

  const scrollTimelineToTop = (): void => {
    isSyncing = true;
    timelineScrollEl.scrollTop = 0;
    isSyncing = false;
    pinnedToBottom = isAtBottom();
  };

  // iOS Safari のズーム操作（ピンチ・非入力領域の長押しメニュー）を抑止する
  // ※ touchstart に passive:false を付けると WebKit の 120Hz 非同期スクロールが阻害されるため gesture* のみ使う
  const preventGesture = (e: Event): void => {
    e.preventDefault();
  };

  const preventContextMenu = (e: MouseEvent): void => {
    const target = e.target;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
      return;
    }
    e.preventDefault();
  };

  // タイムラインのドラッグでキーボードを閉じる（編集中およびアクティブな textarea 内スクロールは除外）
  const onTimelineTouchStart = (e: TouchEvent): void => {
    cancelListAnim();
    if (isEditing()) {
      trackingDragDismiss = false;
      return;
    }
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

  // スクロール中は毎フレーム scrollHeight を読まず、停止時と入力フォーカス時にのみ判定する
  const onTimelineScroll = (): void => {
    if (isSyncing) return;
    window.clearTimeout(scrollIdleTimer);
    scrollIdleTimer = window.setTimeout(() => {
      if (!isSyncing) {
        pinnedToBottom = isAtBottom();
      }
    }, 100);
  };

  const onFocusIn = (e: FocusEvent): void => {
    if (e.target instanceof HTMLTextAreaElement) {
      pinnedToBottom = isAtBottom();
    }
  };

  // app-shell は top:0 に固定し、実測の visualViewport.height を --vp-h へ直接反映する
  const syncViewport = (): void => {
    if (window.innerWidth !== lastScreenWidth) {
      lastScreenWidth = window.innerWidth;
      maxObservedHeight = Math.max(
        document.documentElement.clientHeight || 0,
        vv ? vv.height : window.innerHeight,
      );
    }

    const visualHeight = vv ? vv.height : window.innerHeight;
    if (visualHeight > maxObservedHeight) {
      maxObservedHeight = visualHeight;
    }

    const keyboardOpen = maxObservedHeight - visualHeight > KEYBOARD_OPEN_THRESHOLD_PX;
    const wasKeyboardOpen = prevKeyboardOpen;
    const keyboardToggled = wasKeyboardOpen !== keyboardOpen;
    prevKeyboardOpen = keyboardOpen;

    const prevScrollTop = timelineScrollEl.scrollTop;

    root.style.setProperty('--vp-h', `${Math.round(visualHeight)}px`);
    appShellEl.style.transform = '';

    if (keyboardOpen) {
      root.dataset['keyboard'] = 'open';
    } else {
      delete root.dataset['keyboard'];
    }

    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }

    if (wasKeyboardOpen && !keyboardOpen) {
      onKeyboardClose?.();
    }

    if (isEditing() && keyboardOpen) {
      ensureEditVisible(false);
    } else if (pinnedToBottom) {
      snapTimelineToBottom(false);
    }

    // キーボード開閉による scrollTop の変化分だけ CoreAnimation 120Hz (220ms) で滑らかに繋ぐ
    if (keyboardToggled) {
      const maxScroll = Math.max(0, timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight);
      const nextScrollTop = Math.min(timelineScrollEl.scrollTop, maxScroll);
      if (timelineScrollEl.scrollTop !== nextScrollTop) {
        isSyncing = true;
        timelineScrollEl.scrollTop = nextScrollTop;
        isSyncing = false;
      }
      const dy = nextScrollTop - prevScrollTop;
      animateListDelta(dy);
    }
  };

  // ポーリングなしで、タイムライン領域の実際の高さ変化時だけ最下部追従を 1 回実行する
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (isEditing()) {
            ensureEditVisible(false);
          } else if (pinnedToBottom) {
            snapTimelineToBottom(false);
          }
        })
      : null;
  resizeObserver?.observe(timelineScrollEl);

  const onWindowScroll = (): void => {
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
  };

  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  document.addEventListener('contextmenu', preventContextMenu);
  document.addEventListener('focusin', onFocusIn);

  timelineScrollEl.addEventListener('scroll', onTimelineScroll, { passive: true });
  timelineScrollEl.addEventListener('touchstart', onTimelineTouchStart, { passive: true });
  timelineScrollEl.addEventListener('touchmove', onTimelineTouchMove, { passive: true });
  timelineScrollEl.addEventListener('touchend', onTimelineTouchEnd, { passive: true });
  timelineScrollEl.addEventListener('touchcancel', onTimelineTouchEnd, { passive: true });

  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('resize', syncViewport);
  vv?.addEventListener('resize', syncViewport);

  syncViewport();

  return {
    scrollTimelineToBottom,
    scrollTimelineToTop,
    destroy: () => {
      cancelListAnim();
      window.clearTimeout(scrollIdleTimer);
      resizeObserver?.disconnect();
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('contextmenu', preventContextMenu);
      document.removeEventListener('focusin', onFocusIn);

      timelineScrollEl.removeEventListener('scroll', onTimelineScroll);
      timelineScrollEl.removeEventListener('touchstart', onTimelineTouchStart);
      timelineScrollEl.removeEventListener('touchmove', onTimelineTouchMove);
      timelineScrollEl.removeEventListener('touchend', onTimelineTouchEnd);
      timelineScrollEl.removeEventListener('touchcancel', onTimelineTouchEnd);

      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('resize', syncViewport);
    },
  };
}
