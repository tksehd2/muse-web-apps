export interface ViewportControllerOptions {
  appShellEl: HTMLElement;
  timelineScrollEl: HTMLElement;
  timelineListEl?: HTMLElement;
  composerWrapEl?: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: () => void;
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
  const {
    appShellEl,
    timelineScrollEl,
    timelineListEl,
    composerWrapEl,
    isEditing,
    ensureEditVisible,
    onKeyboardClose,
  } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let lastScreenWidth = window.innerWidth;
  let maxObservedHeight = vv ? vv.height : window.innerHeight;
  let prevVisualHeight = maxObservedHeight;
  let prevKeyboardOpen = false;
  let pinnedToBottom = true;
  let isSyncing = false;
  let scrollIdleTimer = 0;
  let flipTimer = 0;
  let touchStartY = 0;
  let trackingDragDismiss = false;

  const isAtBottom = (): boolean => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 1) return true;
    return timelineScrollEl.scrollTop >= maxScroll - BOTTOM_THRESHOLD_PX;
  };

  const snapTimelineToBottomSync = (): void => {
    const maxScroll = timelineScrollEl.scrollHeight - timelineScrollEl.clientHeight;
    if (maxScroll <= 0) return;
    if (timelineScrollEl.scrollTop >= maxScroll - 1) return;
    isSyncing = true;
    timelineScrollEl.scrollTop = maxScroll;
    isSyncing = false;
  };

  const scrollTimelineToBottom = (smooth = false): void => {
    pinnedToBottom = true;
    window.requestAnimationFrame(() => {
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

  const clearKeyboardFlip = (): void => {
    window.clearTimeout(flipTimer);
    flipTimer = 0;
    if (timelineListEl) {
      timelineListEl.style.transition = '';
      timelineListEl.style.transform = '';
    }
    if (composerWrapEl) {
      composerWrapEl.style.transition = '';
      composerWrapEl.style.transform = '';
    }
  };

  // app-shell の height は 1 回だけ即座に反映し、視覚移動は GPU translate3d (FLIP) のみで 200ms 補間する
  const syncViewport = (): void => {
    const orientationChanged = window.innerWidth !== lastScreenWidth;
    if (orientationChanged) {
      lastScreenWidth = window.innerWidth;
      maxObservedHeight = Math.max(
        document.documentElement.clientHeight || 0,
        vv ? vv.height : window.innerHeight,
      );
      prevVisualHeight = maxObservedHeight;
    }

    const visualHeight = vv ? vv.height : window.innerHeight;
    if (visualHeight > maxObservedHeight) {
      maxObservedHeight = visualHeight;
    }

    const keyboardOpen = maxObservedHeight - visualHeight > KEYBOARD_OPEN_THRESHOLD_PX;
    const wasKeyboardOpen = prevKeyboardOpen;
    const heightDelta = Math.round(prevVisualHeight - visualHeight);
    prevKeyboardOpen = keyboardOpen;
    prevVisualHeight = visualHeight;

    const shouldFlip = !orientationChanged && Math.abs(heightDelta) >= 40;
    const prevComposerTop =
      shouldFlip && composerWrapEl && !composerWrapEl.hidden
        ? composerWrapEl.getBoundingClientRect().top
        : null;
    const prevScrollTop = timelineScrollEl.scrollTop;

    clearKeyboardFlip();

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
      ensureEditVisible();
    } else if (pinnedToBottom) {
      snapTimelineToBottomSync();
    }

    if (shouldFlip) {
      const listDy = timelineScrollEl.scrollTop - prevScrollTop;
      const composerDy =
        prevComposerTop !== null && composerWrapEl && !composerWrapEl.hidden
          ? prevComposerTop - composerWrapEl.getBoundingClientRect().top
          : 0;

      const animateList = timelineListEl && Math.abs(listDy) >= 2;
      const animateComposer = composerWrapEl && Math.abs(composerDy) >= 2;

      if (animateList || animateComposer) {
        if (animateList) {
          timelineListEl.style.transition = 'none';
          timelineListEl.style.transform = `translate3d(0, ${listDy}px, 0)`;
        }
        if (animateComposer) {
          composerWrapEl.style.transition = 'none';
          composerWrapEl.style.transform = `translate3d(0, ${composerDy}px, 0)`;
        }

        void appShellEl.offsetHeight;

        const ease = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
        if (animateList) {
          timelineListEl.style.transition = ease;
          timelineListEl.style.transform = 'translate3d(0, 0, 0)';
        }
        if (animateComposer) {
          composerWrapEl.style.transition = ease;
          composerWrapEl.style.transform = 'translate3d(0, 0, 0)';
        }

        flipTimer = window.setTimeout(clearKeyboardFlip, 220);
      }
    }
  };

  // ポーリングなしで、タイムライン領域の実際の高さ変化時だけ最下部追従を 1 回実行する
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (isEditing()) {
            ensureEditVisible();
          } else if (pinnedToBottom) {
            snapTimelineToBottomSync();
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
      clearKeyboardFlip();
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
