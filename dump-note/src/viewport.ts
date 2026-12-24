export interface ViewportControllerOptions {
  appShellEl: HTMLElement;
  timelineScrollEl: HTMLElement;
  timelineListEl: HTMLElement;
  isEditing: () => boolean;
  ensureEditVisible: (smooth?: boolean) => void;
  onKeyboardClose?: () => void;
}

export interface ViewportController {
  scrollTimelineToBottom: (smooth?: boolean) => void;
  scrollTimelineToTop: () => void;
  adjustAfterContentShrink: (prevScrollTop: number) => void;
  runProgrammaticScroll: (fn: () => void) => void;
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
    isEditing,
    ensureEditVisible,
    onKeyboardClose,
  } = options;
  const root = document.documentElement;
  const vv = window.visualViewport;

  let lastScreenWidth = window.innerWidth;
  let maxObservedHeight = vv ? vv.height : window.innerHeight;
  let prevKeyboardOpen = false;
  let pinnedToBottom = true;
  let isSyncing = false;
  let suppressScrollUntil = 0;
  let smoothScrollingUntil = 0;
  let scrollIdleTimer = 0;
  let closeAnimCleanupTimer = 0;
  let closeAnimTargetTop: number | null = null;
  let touchActive = false;
  let touchStartY = 0;
  let trackingDragDismiss = false;

  const clearClosePad = (): void => {
    window.clearTimeout(closeAnimCleanupTimer);
    closeAnimCleanupTimer = 0;
    closeAnimTargetTop = null;
    if (timelineListEl.style.minHeight) {
      timelineListEl.style.minHeight = '';
    }
  };

  const scheduleClosePadCleanup = (delayMs: number): void => {
    window.clearTimeout(closeAnimCleanupTimer);
    closeAnimCleanupTimer = window.setTimeout(() => {
      if (!touchActive) {
        clearClosePad();
        pinnedToBottom = isAtBottom();
      }
    }, delayMs);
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
    clearClosePad();
    pinnedToBottom = true;
    window.requestAnimationFrame(() => {
      snapTimelineToBottom(smooth);
    });
  };

  const scrollTimelineToTop = (): void => {
    clearClosePad();
    isSyncing = true;
    timelineScrollEl.scrollTop = 0;
    isSyncing = false;
    pinnedToBottom = isAtBottom();
  };

  // 編集ボックス終了などでコンテンツ高さが縮んだ際、最下部付近での急なクランプ落ちを 120Hz smooth scroll で吸収する
  const adjustAfterContentShrink = (prevScrollTop: number): void => {
    if (typeof timelineScrollEl.scrollTo !== 'function') return;
    if (timelineListEl.style.minHeight) {
      timelineListEl.style.minHeight = '';
    }
    const clientHeight = timelineScrollEl.clientHeight;
    const baseScrollHeight = timelineScrollEl.scrollHeight;
    const baseMaxScroll = Math.max(0, baseScrollHeight - clientHeight);
    const clampedBy = prevScrollTop - baseMaxScroll;

    if (clampedBy <= 2) {
      if (closeAnimTargetTop !== null) {
        clearClosePad();
      }
      return;
    }

    timelineListEl.style.minHeight = `${Math.ceil(clientHeight + prevScrollTop)}px`;
    isSyncing = true;
    timelineScrollEl.scrollTop = prevScrollTop;
    void timelineScrollEl.scrollTop;
    closeAnimTargetTop = baseMaxScroll;
    smoothScrollingUntil = performance.now() + 500;
    timelineScrollEl.scrollTo({ top: baseMaxScroll, behavior: 'smooth' });
    isSyncing = false;
    scheduleClosePadCleanup(650);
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

  // カレンダー開閉等のプログラム的なスクロール補正で pinnedToBottom が誤書き換えされないよう保護する
  const runProgrammaticScroll = (fn: () => void): void => {
    isSyncing = true;
    suppressScrollUntil = performance.now() + 80;
    fn();
    isSyncing = false;
  };

  // タイムラインのドラッグでキーボードを閉じる（編集中およびアクティブな textarea 内スクロールは除外）
  const onTimelineTouchStart = (e: TouchEvent): void => {
    touchActive = true;
    suppressScrollUntil = 0;
    if (closeAnimTargetTop !== null) {
      window.clearTimeout(closeAnimCleanupTimer);
      closeAnimCleanupTimer = 0;
      if (timelineScrollEl.scrollTop <= closeAnimTargetTop + 1) {
        clearClosePad();
      } else {
        // 閉じるアニメーション中に触れた場合は現在位置で下端を止め、空白へのスクロールと跳ねを防ぐ
        timelineListEl.style.minHeight = `${Math.ceil(timelineScrollEl.clientHeight + timelineScrollEl.scrollTop)}px`;
      }
    }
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
    touchActive = false;
    trackingDragDismiss = false;
    if (closeAnimTargetTop !== null) {
      if (timelineScrollEl.scrollTop <= closeAnimTargetTop + 1) {
        clearClosePad();
      } else {
        scheduleClosePadCleanup(350);
      }
    }
  };

  // スクロール中は毎フレーム scrollHeight を読まず、停止時と入力フォーカス時にのみ判定する
  const onTimelineScroll = (): void => {
    if (isSyncing || performance.now() < suppressScrollUntil) return;
    if (closeAnimTargetTop !== null && timelineScrollEl.scrollTop <= closeAnimTargetTop + 1) {
      clearClosePad();
    }
    window.clearTimeout(scrollIdleTimer);
    scrollIdleTimer = window.setTimeout(() => {
      if (!isSyncing) {
        if (closeAnimTargetTop !== null && !touchActive) {
          clearClosePad();
        }
        pinnedToBottom = isAtBottom();
      }
    }, 120);
  };

  const onTimelineScrollEnd = (): void => {
    if (closeAnimTargetTop !== null && !touchActive) {
      clearClosePad();
      pinnedToBottom = isAtBottom();
    }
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
    const justOpened = !wasKeyboardOpen && keyboardOpen;
    const justClosed = wasKeyboardOpen && !keyboardOpen;
    prevKeyboardOpen = keyboardOpen;

    // レイアウト拡張前のスクロール位置を保持し、キーボード閉鎖時のクランプ落ちを補間可能にする
    const prevScrollTop = timelineScrollEl.scrollTop;

    if (justOpened) {
      clearClosePad();
    }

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

    let animatedClose = false;
    if (justClosed) {
      onKeyboardClose?.();
      clearClosePad();
      const newClientHeight = timelineScrollEl.clientHeight;
      const newBaseScrollHeight = timelineScrollEl.scrollHeight;
      const newBaseMaxScroll = Math.max(0, newBaseScrollHeight - newClientHeight);
      const clampedBy = prevScrollTop - newBaseMaxScroll;
      if (clampedBy > 2 && typeof timelineScrollEl.scrollTo === 'function') {
        // 一時的に下端余白を確保して scrollTop の即時クランプを防ぎ、120Hz ネイティブ smooth scroll で滑らかに戻す
        timelineListEl.style.minHeight = `${Math.ceil(newClientHeight + prevScrollTop)}px`;
        isSyncing = true;
        timelineScrollEl.scrollTop = prevScrollTop;
        void timelineScrollEl.scrollTop;
        closeAnimTargetTop = newBaseMaxScroll;
        smoothScrollingUntil = performance.now() + 500;
        timelineScrollEl.scrollTo({ top: newBaseMaxScroll, behavior: 'smooth' });
        isSyncing = false;
        scheduleClosePadCleanup(650);
        animatedClose = true;
      }
    }

    if (justOpened) {
      // ネイティブ smooth scroll が直後の ResizeObserver 即時スナップで打ち消されないよう保護する
      smoothScrollingUntil = performance.now() + 360;
    }
    if (isEditing() && keyboardOpen) {
      ensureEditVisible(justOpened);
    } else if (pinnedToBottom && !animatedClose && closeAnimTargetTop === null) {
      // キーボード展開直後はネイティブ UIScrollView の 120Hz smooth scroll で滑らかに追従する
      snapTimelineToBottom(justOpened);
    }
  };

  // ポーリングなしで、タイムライン領域の実際の高さ変化時だけ最下部追従を 1 回実行する
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (performance.now() < smoothScrollingUntil || closeAnimTargetTop !== null) return;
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
  timelineScrollEl.addEventListener('scrollend', onTimelineScrollEnd, { passive: true });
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
    adjustAfterContentShrink,
    runProgrammaticScroll,
    destroy: () => {
      clearClosePad();
      window.clearTimeout(scrollIdleTimer);
      resizeObserver?.disconnect();
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('contextmenu', preventContextMenu);
      document.removeEventListener('focusin', onFocusIn);

      timelineScrollEl.removeEventListener('scroll', onTimelineScroll);
      timelineScrollEl.removeEventListener('scrollend', onTimelineScrollEnd);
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
