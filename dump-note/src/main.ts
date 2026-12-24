import './styles.css';

import { buildBackupJson, parseBackupJson, shareOrDownloadBackup } from './backup';
import { CalendarController } from './calendar';
import { WEEKDAYS, pad, parseDateStr, todayStr } from './date';
import { NoteDatabase, requestPersistentStorage } from './db';
import { attachElasticScroll } from './elastic';
import { setupButtonFeedback } from './feedback';
import { SettingsSheet, ToastPresenter } from './sheet';
import { formatNoteText } from './text';
import { TimelineController } from './timeline';
import type { MonthRef } from './types';
import { setupViewport } from './viewport';

const ICON_CALENDAR_OUTLINE = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="17" rx="2"/>
    <line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
    <circle cx="8" cy="14" r="0.9" fill="currentColor" stroke="none"/>
    <circle cx="12" cy="14" r="0.9" fill="currentColor" stroke="none"/>
    <circle cx="16" cy="14" r="0.9" fill="currentColor" stroke="none"/>
    <circle cx="8" cy="17.5" r="0.9" fill="currentColor" stroke="none"/>
    <circle cx="12" cy="17.5" r="0.9" fill="currentColor" stroke="none"/>
  </svg>
`;

const ICON_CALENDAR_FILLED = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 0 1 1-1Zm12 8H5v10h14V10ZM8 12.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm-8 3.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 0a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z"/>
  </svg>
`;

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function syncThemeAppearance(statusBarFillEl: HTMLElement, appHeaderEl: HTMLElement): void {
  if (typeof window.matchMedia !== 'function') return;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  let lastDark = mq.matches;
  let needsResumeNudge = false;
  let nudgeRaf = 0;
  let settleTimer = 0;

  const setColors = (bg: string): void => {
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    statusBarFillEl.style.backgroundColor = bg;
    appHeaderEl.style.backgroundColor = bg;
  };

  // iOS Safari / PWA はコントロールセンターでのテーマ切替直後に上部色サンプリングが遅延することがあるため、
  // 視覚的に判別不能な 1/255 差分で 1 フレームだけ再評価を促し正確なテーマ色へ戻す
  const applyWithNudge = (): void => {
    const dark = mq.matches;
    lastDark = dark;
    const target = dark ? '#161615' : '#FAFAFA';
    const nudge = dark ? '#161616' : '#FAFAFB';
    window.cancelAnimationFrame(nudgeRaf);
    setColors(nudge);
    nudgeRaf = window.requestAnimationFrame(() => {
      nudgeRaf = 0;
      setColors(target);
    });
  };

  setColors(lastDark ? '#161615' : '#FAFAFA');

  mq.addEventListener('change', () => {
    applyWithNudge();
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(applyWithNudge, 350);
    if (document.visibilityState !== 'visible' || !document.hasFocus()) {
      needsResumeNudge = true;
    }
  });

  const onResume = (): void => {
    if (document.visibilityState !== 'visible') return;
    if (!needsResumeNudge && mq.matches === lastDark) return;
    needsResumeNudge = false;
    window.clearTimeout(settleTimer);
    applyWithNudge();
  };

  document.addEventListener('visibilitychange', onResume);
  window.addEventListener('focus', onResume);
  window.addEventListener('pageshow', onResume);
}

async function bootstrap(): Promise<void> {
  setupButtonFeedback();
  const db = new NoteDatabase();
  void requestPersistentStorage();

  const statusBarFillEl = mustEl<HTMLElement>('statusBarFill');
  const appShellEl = mustEl<HTMLElement>('appShell');
  const appHeaderEl = mustEl<HTMLElement>('appHeader');
  syncThemeAppearance(statusBarFillEl, appHeaderEl);
  const headerTitleSlot = mustEl<HTMLElement>('headerTitleSlot');
  const menuBtn = mustEl<HTMLButtonElement>('menuBtn');
  const calToggleBtn = mustEl<HTMLButtonElement>('calToggleBtn');
  const calendarEl = mustEl<HTMLElement>('calendarSection');
  const timelineScrollEl = mustEl<HTMLElement>('timelineScroll');
  const timelineListEl = mustEl<HTMLOListElement>('timelineList');
  const composerWrapEl = mustEl<HTMLElement>('composerWrap');
  const composerInputEl = mustEl<HTMLTextAreaElement>('composerInput');
  const composerShieldEl = mustEl<HTMLButtonElement>('composerShield');
  const sendBtnEl = mustEl<HTMLButtonElement>('sendBtn');
  const sheetOverlayEl = mustEl<HTMLElement>('sheetOverlay');
  const toastEl = mustEl<HTMLElement>('toast');

  const toast = new ToastPresenter(toastEl);

  let lastKnownToday = todayStr();
  let selectedDate = lastKnownToday;
  let calendarOpen = false;
  let submitting = false;

  const getToday = (): string => todayStr();

  const updateComposerVisibility = (): void => {
    const shouldHide = calendarOpen || timeline.getEditingId() !== null;
    composerWrapEl.classList.toggle('is-hidden', shouldHide);
    composerWrapEl.setAttribute('aria-hidden', String(shouldHide));
    if ('inert' in composerWrapEl) {
      composerWrapEl.inert = shouldHide;
    }
  };

  const updateComposerUi = (): void => {
    const hasText = composerInputEl.value.trim().length > 0;
    sendBtnEl.classList.toggle('is-ready', hasText);
    const today = getToday();
    if (selectedDate === today) {
      composerInputEl.placeholder = '지금 떠오르는 생각을 적어 주세요.';
    } else {
      const d = parseDateStr(selectedDate);
      composerInputEl.placeholder = `${d.getMonth() + 1}월 ${d.getDate()}일의 기록을 적어 주세요.`;
    }
  };

  const setCalIcon = (filled: boolean): void => {
    let glyph = calToggleBtn.querySelector<HTMLElement>(':scope > .icon-glyph');
    if (!glyph) {
      glyph = document.createElement('span');
      glyph.className = 'icon-glyph';
      calToggleBtn.prepend(glyph);
    }
    glyph.innerHTML = filled ? ICON_CALENDAR_FILLED : ICON_CALENDAR_OUTLINE;
  };

  const renderHeader = (calMonth?: MonthRef, calMonthCount?: number): void => {
    setCalIcon(calendarOpen);
    calToggleBtn.setAttribute('aria-pressed', String(calendarOpen));

    if (calendarOpen) {
      const m = calMonth ?? calendar.getMonth();
      const count = calMonthCount ?? calendar.getMonthCount(m);
      const label = `${m.year}.${pad(m.month)} · ${count}건`;
      const existingBtn = headerTitleSlot.querySelector<HTMLButtonElement>(':scope > button.header-title');
      if (existingBtn) {
        let textEl = existingBtn.querySelector<HTMLElement>(':scope > .header-title-text');
        if (!textEl) {
          textEl = document.createElement('span');
          textEl.className = 'header-title-text';
          existingBtn.prepend(textEl);
        }
        textEl.textContent = label;
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'header-title';
      btn.setAttribute('aria-label', '이번 달 오늘로 돌아가기');
      const textEl = document.createElement('span');
      textEl.className = 'header-title-text';
      textEl.textContent = label;
      btn.append(textEl);
      btn.addEventListener('click', () => {
        void jumpToTodayFromHeader();
      });
      headerTitleSlot.replaceChildren(btn);
    } else {
      const d = parseDateStr(selectedDate);
      const span = document.createElement('span');
      span.className = 'header-title';
      span.textContent = `${selectedDate.replaceAll('-', '.')} ${WEEKDAYS[d.getDay()]!}요일 · ${timeline.getEntries().length}건`;
      headerTitleSlot.replaceChildren(span);
    }
  };

  const timeline = new TimelineController({
    scrollEl: timelineScrollEl,
    listEl: timelineListEl,
    getToday,
    isCalendarOpen: () => calendarOpen,
    onEditStateChange: () => {
      updateComposerVisibility();
      renderHeader();
    },
    onEditExitComplete: (prevScrollTop) => {
      viewport.adjustAfterContentShrink(prevScrollTop);
    },
    onSaveEdit: async (id, text) => {
      try {
        return await db.updateEntryText(id, text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.show(`수정 오류: ${msg}`);
        return null;
      }
    },
    onDeleteEdit: async (entry) => {
      try {
        await db.deleteEntry(entry.id);
        calendar.decrementCount(entry.forDate);
        toast.show('기록을 삭제했습니다.', {
          actionLabel: '실행 취소',
          durationMs: 4000,
          onAction: () => {
            void (async () => {
              try {
                await db.restoreEntry(entry);
                calendar.incrementCount(entry.forDate);
                if (selectedDate === entry.forDate) {
                  await loadDay('none');
                }
                if (calendarOpen) {
                  await calendar.showForMonth(calendar.getMonth());
                }
              } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                toast.show(`복구 오류: ${msg}`);
              }
            })();
          },
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.show(`삭제 오류: ${msg}`);
        return false;
      }
    },
  });

  const viewport = setupViewport({
    appShellEl,
    timelineScrollEl,
    timelineListEl,
    isEditing: () => timeline.getEditingId() !== null,
    ensureEditVisible: (smooth) => timeline.ensureEditVisible(smooth),
    onKeyboardClose: () => timeline.handleKeyboardClosed(),
  });

  const elastic = attachElasticScroll({
    scrollEl: timelineScrollEl,
    contentEl: timelineListEl,
    onBounceStateChange: (bouncing) => {
      if (!calendarOpen) {
        timeline.setCalendarPaused(bouncing);
      }
    },
  });

  // カレンダー開閉時の上部パディングを差分調整し、タイムラインの見た目位置を 1px も跳ねさせない
  // ※ パディング変更前に scrollTop を読むことで、縮小時のブラウザ自動クランプとの二重減算を防ぐ
  let currentCalPad = 0;
  const applyCalendarPad = (nextPad: number): void => {
    const delta = nextPad - currentCalPad;
    if (delta === 0) return;
    currentCalPad = nextPad;
    viewport.runProgrammaticScroll(() => {
      const prevScrollTop = timelineScrollEl.scrollTop;
      timelineListEl.style.setProperty('--cal-pad', `${nextPad}px`);
      if (prevScrollTop > 0 || delta > 0) {
        timelineScrollEl.scrollTop = Math.max(0, prevScrollTop + delta);
      }
    });
  };

  const calendar = new CalendarController({
    containerEl: calendarEl,
    getSelectedDate: () => selectedDate,
    getToday,
    loadCountsRange: (from, to) => db.countsBetween(from, to),
    onSelectDate: (date) => {
      void selectDateFromCalendar(date);
    },
    onMonthChange: (month, count) => {
      if (calendarOpen) {
        renderHeader(month, count);
      }
    },
    onHeightChange: (heightPx) => {
      applyCalendarPad(heightPx);
    },
    onRequestClose: () => {
      closeCalendar();
    },
  });

  const closeCalendar = (): void => {
    if (!calendarOpen) return;
    calendarOpen = false;
    calendar.hide();
    timeline.setCalendarPaused(false);
    timeline.refreshEditability();
    updateComposerVisibility();
    renderHeader();
  };

  const loadDay = async (scrollMode: 'bottom' | 'top' | 'none'): Promise<void> => {
    try {
      elastic.reset();
      const rows = await db.dayEntries(selectedDate);
      timeline.setEntries(rows);
      renderHeader();
      updateComposerUi();
      if (scrollMode === 'bottom') {
        viewport.scrollTimelineToBottom();
      } else if (scrollMode === 'top') {
        viewport.scrollTimelineToTop();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.show(`불러오기 오류: ${msg}`);
    }
  };

  const selectDateFromCalendar = async (date: string): Promise<void> => {
    if (date === selectedDate) return;
    timeline.cancelEdit();
    selectedDate = date;
    calendar.refreshSelection();
    await loadDay('top');
  };

  const jumpToTodayFromHeader = async (): Promise<void> => {
    const now = new Date();
    const today = todayStr(now);
    const targetMonth: MonthRef = { year: now.getFullYear(), month: now.getMonth() + 1 };
    if (selectedDate !== today) {
      timeline.cancelEdit();
      selectedDate = today;
      await calendar.jumpToMonth(targetMonth, true);
      await loadDay('bottom');
    } else {
      await calendar.jumpToMonth(targetMonth, true);
    }
  };

  const submit = async (): Promise<void> => {
    if (submitting) return;
    const text = formatNoteText(composerInputEl.value);
    if (!text) return;

    submitting = true;
    try {
      const created = await db.addEntry(text, selectedDate, new Date().toISOString());
      composerInputEl.value = '';
      updateComposerUi();
      timeline.appendEntry(created);
      calendar.incrementCount(selectedDate);
      renderHeader();
      viewport.scrollTimelineToBottom(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.show(`저장 오류: ${msg}`);
    } finally {
      submitting = false;
    }
  };

  // 送信ボタンは押下した瞬間に反応し、preventDefault で入力欄のフォーカス（キーボード）を維持する
  sendBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    void submit();
  });

  // キーボード操作のフォールバック（ポインタ以外のクリック時）
  sendBtnEl.addEventListener('click', (e) => {
    if (e.detail === 0) {
      void submit();
    }
  });

  // 非フォーカス時の直接タップを避け、click 内の focus({ preventScroll: true }) でキーボードのみ開く
  composerShieldEl.addEventListener('click', () => {
    composerShieldEl.hidden = true;
    composerInputEl.focus({ preventScroll: true });
    const len = composerInputEl.value.length;
    composerInputEl.setSelectionRange(len, len);
  });

  composerInputEl.addEventListener('focus', () => {
    composerShieldEl.hidden = true;
  });

  composerInputEl.addEventListener('blur', () => {
    composerShieldEl.hidden = false;
  });

  composerInputEl.addEventListener('input', () => {
    updateComposerUi();
  });

  composerInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!e.repeat) {
        void submit();
      }
    }
  });

  calToggleBtn.addEventListener('click', () => {
    if (!calendarOpen) {
      calendarOpen = true;
      if (document.activeElement instanceof HTMLTextAreaElement) {
        document.activeElement.blur();
      }
      timeline.cancelEdit();
      timeline.setCalendarPaused(true);
      timeline.refreshEditability();
      updateComposerVisibility();
      const d = parseDateStr(selectedDate);
      const month: MonthRef = { year: d.getFullYear(), month: d.getMonth() + 1 };
      renderHeader(month, calendar.getMonthCount(month));
      void calendar.showForMonth(month);
    } else {
      closeCalendar();
    }
  });

  const sheet = new SettingsSheet({
    overlayEl: sheetOverlayEl,
    onBackup: () => {
      void (async () => {
        try {
          const all = await db.allEntries();
          const json = buildBackupJson(all);
          await shareOrDownloadBackup(json);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          toast.show(`백업 오류: ${msg}`);
        }
      })();
    },
    onRestoreFile: (file) => {
      void (async () => {
        try {
          const raw = await file.text();
          const rows = parseBackupJson(raw);
          const count = await db.importEntries(rows);
          calendar.invalidateCounts();
          await loadDay('bottom');
          if (calendarOpen) {
            await calendar.showForMonth(calendar.getMonth());
          }
          toast.show(`${count}건을 추가했습니다.`);
        } catch {
          toast.show('복원하지 못했습니다. 여백 백업 파일인지 확인해 주세요.');
        }
      })();
    },
  });

  menuBtn.addEventListener('click', () => {
    timeline.cancelEdit();
    if (document.activeElement instanceof HTMLTextAreaElement) {
      document.activeElement.blur();
    }
    sheet.open();
  });

  // バックグラウンド復帰時に DB 接続の健全性確認と日付跨ぎの自動追従を行う
  const handleAppResume = async (): Promise<void> => {
    try {
      await db.verifyConnection();
    } catch {
      db.resetConnection();
    }

    const currentToday = getToday();
    if (currentToday !== lastKnownToday) {
      const wasViewingPreviousToday = selectedDate === lastKnownToday;
      lastKnownToday = currentToday;

      if (wasViewingPreviousToday) {
        selectedDate = currentToday;
        calendar.invalidateCounts();
        await loadDay('bottom');
        if (calendarOpen) {
          const now = new Date();
          await calendar.showForMonth({ year: now.getFullYear(), month: now.getMonth() + 1 });
        }
      } else {
        timeline.refreshEditability();
        updateComposerUi();
        if (calendarOpen) {
          calendar.refreshSelection();
        }
      }
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void handleAppResume();
    }
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      void handleAppResume();
    }
  });

  renderHeader();
  updateComposerVisibility();
  updateComposerUi();
  await loadDay('bottom');

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

void bootstrap();
