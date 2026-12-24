import { addedLabel, canEditEntry, formatTime, splitFirstChar } from './date';
import { findKeyNoun, formatNoteText } from './text';
import type { NoteEntry } from './types';

export interface TimelineControllerOptions {
  scrollEl: HTMLElement;
  listEl: HTMLElement;
  getToday: () => string;
  isCalendarOpen: () => boolean;
  onEditStateChange: (editingId: number | null) => void;
  onEditExitComplete?: (prevScrollTop: number) => void;
  onSaveEdit: (id: number, text: string) => Promise<NoteEntry | null>;
  onDeleteEdit?: (entry: NoteEntry) => Promise<boolean>;
}

const EDIT_MIN_HEIGHT_PX = 84; // 3行 (16px * 1.75 * 3)
const EDIT_MAX_HEIGHT_PX = 168; // 6行 (16px * 1.75 * 6)
const EDIT_EXIT_FALLBACK_MS = 145;
const SCROLL_IDLE_DELAY_MS = 140;

export class TimelineController {
  private readonly scrollEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly options: TimelineControllerOptions;

  private entries: NoteEntry[] = [];
  private editingId: number | null = null;
  private editRowEl: HTMLLIElement | null = null;
  private editTextareaEl: HTMLTextAreaElement | null = null;
  private editWasVisible = false;
  private userScrolling = false;
  private scrollIdleTimer = 0;
  private pulsePaused = false;
  private savingEdit = false;
  private swipingEdit = false;
  private pendingExitFlush: (() => void) | null = null;

  constructor(options: TimelineControllerOptions) {
    this.options = options;
    this.scrollEl = options.scrollEl;
    this.listEl = options.listEl;

    const markUserScroll = (): void => {
      this.userScrolling = true;
    };

    this.scrollEl.addEventListener('touchstart', markUserScroll, { passive: true });
    this.scrollEl.addEventListener('wheel', markUserScroll, { passive: true });
    this.scrollEl.addEventListener('pointerdown', markUserScroll, { passive: true });

    this.scrollEl.addEventListener(
      'scroll',
      () => {
        if (this.userScrolling) {
          this.pauseDotPulse(true);
          window.clearTimeout(this.scrollIdleTimer);
          this.scrollIdleTimer = window.setTimeout(() => {
            this.userScrolling = false;
            if (!this.options.isCalendarOpen()) {
              this.pauseDotPulse(false);
            }
          }, SCROLL_IDLE_DELAY_MS);
        }

        this.checkEditVisibilityOnScroll();
      },
      { passive: true },
    );
  }

  getEditingId(): number | null {
    return this.editingId;
  }

  getEntries(): readonly NoteEntry[] {
    return this.entries;
  }

  setCalendarPaused(paused: boolean): void {
    this.pauseDotPulse(paused);
  }

  private pauseDotPulse(paused: boolean): void {
    if (this.pulsePaused === paused) return;
    this.pulsePaused = paused;
    this.listEl.classList.toggle('is-pulse-paused', paused);
  }

  private flushPendingExit(): void {
    const flush = this.pendingExitFlush;
    this.pendingExitFlush = null;
    flush?.();
  }

  setEntries(rows: NoteEntry[]): void {
    this.flushPendingExit();
    this.cancelEditInternal(false, false);
    this.entries = [...rows];
    this.renderAll();
  }

  // 全件再描画せず末尾の 1 行だけ差し込んでフォーカスとスクロール位置を守る
  appendEntry(entry: NoteEntry): void {
    const wasEmpty = this.entries.length === 0;
    this.entries.push(entry);

    if (wasEmpty) {
      this.renderAll();
      return;
    }

    const filler = this.listEl.querySelector(':scope > .tl-filler');
    const prevLast = filler?.previousElementSibling;
    if (prevLast instanceof HTMLLIElement) {
      const lowerLine = prevLast.querySelector('.tl-line-lower');
      if (lowerLine) {
        lowerLine.classList.remove('is-dotted');
        lowerLine.classList.add('is-solid');
      }
      const dot = prevLast.querySelector('.tl-dot');
      if (dot) {
        dot.classList.remove('is-pulsing');
      }
    }

    const row = this.createEntryRow(entry, false, true);
    if (filler) {
      this.listEl.insertBefore(row, filler);
    } else {
      this.listEl.append(row);
    }
  }

  // 編集完了後に 120Hz 退場アニメーションを経て該当行だけテキスト表示へ戻す
  replaceEntry(updated: NoteEntry): void {
    const prevTextarea = this.editTextareaEl;
    const idx = this.entries.findIndex((e) => e.id === updated.id);
    if (idx !== -1) {
      this.entries[idx] = updated;
    }
    const row = this.listEl.querySelector<HTMLLIElement>(`li[data-id="${updated.id}"]`);
    this.editingId = null;
    this.editRowEl = null;
    this.editTextareaEl = null;
    this.editWasVisible = false;
    this.swipingEdit = false;
    prevTextarea?.blur();
    this.options.onEditStateChange(null);

    if (row) {
      this.startRowExitAnimation(row, updated);
    }
  }

  private unwrapEditingRow(row: HTMLLIElement): void {
    const inner = row.querySelector<HTMLElement>(':scope > .tl-row-fg > .tl-row-inner');
    if (inner) {
      row.replaceChildren(...Array.from(inner.childNodes));
    }
    row.classList.remove('is-editing-row', 'is-swiping');
  }

  // 該当行だけ DOM から取り除き、先頭行・末尾行の接続線とパルス表示を整合させる
  removeEntry(id: number): void {
    this.flushPendingExit();
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    this.entries.splice(idx, 1);

    this.editingId = null;
    this.editRowEl = null;
    this.editTextareaEl = null;
    this.editWasVisible = false;
    this.options.onEditStateChange(null);

    if (this.entries.length === 0) {
      this.renderAll();
      return;
    }

    const row = this.listEl.querySelector<HTMLLIElement>(`li[data-id="${id}"]`);
    row?.remove();

    const firstRow = this.listEl.querySelector<HTMLLIElement>(':scope > li[data-id]');
    firstRow?.querySelector('.tl-line-upper')?.remove();

    const filler = this.listEl.querySelector(':scope > .tl-filler');
    const lastRow = filler?.previousElementSibling;
    if (lastRow instanceof HTMLLIElement && lastRow.dataset['id']) {
      const lower = lastRow.querySelector('.tl-line-lower');
      if (lower) {
        lower.classList.remove('is-solid');
        lower.classList.add('is-dotted');
      }
      const dot = lastRow.querySelector('.tl-dot');
      if (dot) {
        dot.classList.add('is-pulsing');
      }
    }
  }

  // ユーザーがキーボードを直接閉じたときに編集モードも滑らかに終了する（保存中・左スワイプ中は除外）
  handleKeyboardClosed(): void {
    if (this.editingId === null) return;
    if (this.savingEdit || this.swipingEdit) return;
    this.cancelEdit(true);
  }

  cancelEdit(animated = false): void {
    this.cancelEditInternal(true, animated);
  }

  private restoreReadBodyWithSettle(bodySlot: HTMLElement, entry: NoteEntry): void {
    bodySlot.replaceChildren(this.createReadBody(entry));
    bodySlot.classList.remove('is-settling');
    void bodySlot.offsetWidth;
    bodySlot.classList.add('is-settling');
    bodySlot.addEventListener(
      'animationend',
      () => {
        bodySlot.classList.remove('is-settling');
      },
      { once: true },
    );
  }

  private finishRowToRead(row: HTMLLIElement, entry: NoteEntry, settle: boolean): void {
    const prevScrollTop = this.scrollEl.scrollTop;
    this.unwrapEditingRow(row);
    const bodySlot = row.querySelector<HTMLElement>('.tl-body');
    if (bodySlot) {
      if (settle) {
        this.restoreReadBodyWithSettle(bodySlot, entry);
      } else {
        bodySlot.replaceChildren(this.createReadBody(entry));
      }
    }
    if (settle) {
      this.options.onEditExitComplete?.(prevScrollTop);
    }
  }

  private startRowExitAnimation(row: HTMLLIElement, entry: NoteEntry): void {
    this.flushPendingExit();
    const box = row.querySelector<HTMLElement>('.edit-box');
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!box || reducedMotion) {
      this.finishRowToRead(row, entry, true);
      return;
    }

    let done = false;
    const finish = (settle: boolean): void => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      box.removeEventListener('animationend', onAnimEnd);
      if (this.pendingExitFlush === flushImmediate) {
        this.pendingExitFlush = null;
      }
      if (!row.isConnected) return;
      this.finishRowToRead(row, entry, settle);
    };

    const onAnimEnd = (e: AnimationEvent): void => {
      if (e.target === box) {
        finish(true);
      }
    };

    const flushImmediate = (): void => {
      finish(false);
    };

    this.pendingExitFlush = flushImmediate;
    box.addEventListener('animationend', onAnimEnd);
    box.classList.add('is-exiting');
    const timer = window.setTimeout(() => finish(true), EDIT_EXIT_FALLBACK_MS);
  }

  private cancelEditInternal(notify: boolean, animated: boolean): void {
    if (this.editingId === null) return;
    const prevId = this.editingId;
    const prevRow = this.editRowEl;
    const prevTextarea = this.editTextareaEl;

    this.editingId = null;
    this.editRowEl = null;
    this.editTextareaEl = null;
    this.editWasVisible = false;
    this.swipingEdit = false;
    prevTextarea?.blur();

    if (notify) {
      this.options.onEditStateChange(null);
    }

    if (prevRow) {
      const entry = this.entries.find((e) => e.id === prevId);
      if (entry) {
        if (animated) {
          this.startRowExitAnimation(prevRow, entry);
        } else {
          this.finishRowToRead(prevRow, entry, notify);
        }
      } else {
        this.unwrapEditingRow(prevRow);
      }
    }
  }

  // 日付跨ぎ・カレンダー切替時に各行のタップ可否を更新する
  refreshEditability(): void {
    this.flushPendingExit();
    if (this.entries.length === 0) return;
    for (const entry of this.entries) {
      if (entry.id === this.editingId) continue;
      const row = this.listEl.querySelector<HTMLLIElement>(`li[data-id="${entry.id}"]`);
      const bodySlot = row?.querySelector<HTMLElement>('.tl-body');
      if (bodySlot) {
        bodySlot.replaceChildren(this.createReadBody(entry));
      }
    }
  }

  ensureEditVisible(smooth = false): void {
    if (!this.editRowEl) return;
    const editRect = this.editRowEl.getBoundingClientRect();
    const scrollRect = this.scrollEl.getBoundingClientRect();
    const margin = 16;
    let delta = 0;

    if (editRect.bottom > scrollRect.bottom - margin) {
      delta = editRect.bottom - (scrollRect.bottom - margin);
    } else if (editRect.top < scrollRect.top + margin) {
      delta = -(scrollRect.top + margin - editRect.top);
    } else {
      return;
    }

    // プログラム的な位置補正で編集中キャンセルが誤発動しないようフラグを下ろす
    this.userScrolling = false;
    const targetTop = Math.max(0, this.scrollEl.scrollTop + delta);
    if (smooth && typeof this.scrollEl.scrollTo === 'function') {
      this.scrollEl.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      this.scrollEl.scrollTop = targetTop;
    }
  }

  private checkEditVisibilityOnScroll(): void {
    if (this.editingId === null || !this.editRowEl) return;
    const editRect = this.editRowEl.getBoundingClientRect();
    const scrollRect = this.scrollEl.getBoundingClientRect();
    const overlaps = editRect.bottom > scrollRect.top && editRect.top < scrollRect.bottom;

    if (overlaps) {
      this.editWasVisible = true;
    } else if (this.editWasVisible && this.userScrolling) {
      this.editTextareaEl?.blur();
      this.cancelEdit();
    }
  }

  private renderAll(): void {
    const frag = document.createDocumentFragment();
    if (this.entries.length === 0) {
      frag.append(this.createEmptyRow());
    } else {
      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i]!;
        frag.append(this.createEntryRow(entry, i === 0, i === this.entries.length - 1));
      }
    }
    frag.append(this.createFiller());
    this.listEl.replaceChildren(frag);
  }

  private createRowShell(timeText: string, first: boolean, dotted: boolean): {
    row: HTMLLIElement;
    bodySlot: HTMLDivElement;
  } {
    const row = document.createElement('li');
    row.className = 'tl-row';

    if (!first) {
      const upper = document.createElement('span');
      upper.className = 'tl-line-upper';
      upper.setAttribute('aria-hidden', 'true');
      row.append(upper);
    }

    const lower = document.createElement('span');
    lower.className = `tl-line-lower ${dotted ? 'is-dotted' : 'is-solid'}`;
    lower.setAttribute('aria-hidden', 'true');
    row.append(lower);

    const time = document.createElement('time');
    time.className = 'tl-time';
    time.textContent = timeText;
    row.append(time);

    const dot = document.createElement('span');
    dot.className = `tl-dot${dotted ? ' is-pulsing' : ''}`;
    dot.setAttribute('aria-hidden', 'true');
    row.append(dot);

    const bodySlot = document.createElement('div');
    bodySlot.className = 'tl-body';
    row.append(bodySlot);

    return { row, bodySlot };
  }

  private createEmptyRow(): HTMLLIElement {
    const { row, bodySlot } = this.createRowShell(formatTime(new Date().toISOString()), true, true);
    row.classList.add('is-empty');
    const p = document.createElement('p');
    p.className = 'tl-text is-dummy';
    this.appendRichText(p, '오늘의 기록을 남겨주세요');
    bodySlot.append(p);
    return row;
  }

  private createEntryRow(entry: NoteEntry, first: boolean, isLast: boolean): HTMLLIElement {
    const { row, bodySlot } = this.createRowShell(formatTime(entry.createdAt), first, isLast);
    row.dataset['id'] = String(entry.id);
    bodySlot.append(this.createReadBody(entry));
    return row;
  }

  private createReadBody(entry: NoteEntry): DocumentFragment {
    const frag = document.createDocumentFragment();
    const editable = canEditEntry(entry, this.options.getToday()) && !this.options.isCalendarOpen();

    if (editable) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tl-text is-editable';
      btn.setAttribute('aria-label', `기록 수정: ${entry.text.slice(0, 30)}`);
      this.appendRichText(btn, entry.text);
      // iOS Safari は click の同期コールスタック内で focus() した要素のみ
      // 1 回タップでキーボードを開くため、即座に DOM を差し替えて focus() する
      btn.addEventListener('click', () => {
        this.startEditSync(entry);
      });
      frag.append(btn);
    } else {
      const p = document.createElement('p');
      p.className = 'tl-text';
      this.appendRichText(p, entry.text);
      frag.append(p);
    }

    const badge = addedLabel(entry);
    if (badge) {
      const span = document.createElement('span');
      span.className = 'tl-added-badge';
      span.textContent = badge;
      frag.append(span);
    }

    return frag;
  }

  private startEditSync(entry: NoteEntry): void {
    if (this.options.isCalendarOpen()) return;
    this.flushPendingExit();
    if (this.editingId === entry.id) return;
    if (this.editingId !== null) {
      this.cancelEditInternal(false, false);
    }

    const row = this.listEl.querySelector<HTMLLIElement>(`li[data-id="${entry.id}"]`);
    const bodySlot = row?.querySelector<HTMLElement>('.tl-body');
    if (!row || !bodySlot) return;

    this.editingId = entry.id;
    this.editRowEl = row;
    this.editWasVisible = false;

    const box = document.createElement('div');
    box.className = 'edit-box';

    const taWrap = document.createElement('div');
    taWrap.className = 'edit-ta-wrap';

    const ta = document.createElement('textarea');
    ta.className = 'edit-textarea';
    ta.setAttribute('aria-label', '기록 수정');
    ta.setAttribute('enterkeyhint', 'send');
    ta.rows = 3;
    ta.value = entry.text;

    const editShield = document.createElement('button');
    editShield.type = 'button';
    editShield.className = 'focus-shield';
    editShield.tabIndex = -1;
    editShield.setAttribute('aria-hidden', 'true');
    editShield.hidden = true;
    editShield.addEventListener('click', () => {
      editShield.hidden = true;
      ta.focus({ preventScroll: true });
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
    });
    ta.addEventListener('focus', () => {
      editShield.hidden = true;
    });
    ta.addEventListener('blur', () => {
      editShield.hidden = false;
    });
    taWrap.append(ta, editShield);

    let prevHeight = EDIT_MIN_HEIGHT_PX;
    const resizeTextarea = (adjustScroll = false): void => {
      ta.style.height = 'auto';
      const next = Math.max(EDIT_MIN_HEIGHT_PX, Math.min(ta.scrollHeight, EDIT_MAX_HEIGHT_PX));
      ta.style.height = `${next}px`;
      ta.style.overflowY = ta.scrollHeight > EDIT_MAX_HEIGHT_PX ? 'auto' : 'hidden';
      if (adjustScroll && next !== prevHeight) {
        this.ensureEditVisible(false);
      }
      prevHeight = next;
    };

    const submitEdit = async (): Promise<void> => {
      if (this.savingEdit) return;
      const formatted = formatNoteText(ta.value);
      if (!formatted) return;
      this.savingEdit = true;
      saveBtn.disabled = true;
      try {
        const updated = await this.options.onSaveEdit(entry.id, formatted);
        if (updated) {
          this.replaceEntry(updated);
        }
      } finally {
        this.savingEdit = false;
        saveBtn.disabled = false;
      }
    };

    ta.addEventListener('input', () => resizeTextarea(true));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!e.repeat) void submitEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.cancelEdit(true);
      }
    });

    const actions = document.createElement('div');
    actions.className = 'edit-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-outlined';
    cancelBtn.textContent = '취소';
    cancelBtn.addEventListener('click', () => this.cancelEdit(true));

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-filled';
    saveBtn.textContent = '저장';
    // 保存ボタン押下直前の blur でキーボード閉じ判定が先走りしないようフォーカスを維持する
    saveBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
    });
    saveBtn.addEventListener('click', () => {
      void submitEdit();
    });

    actions.append(cancelBtn, saveBtn);
    box.append(taWrap, actions);
    bodySlot.replaceChildren(box);

    // 編集中の 1 行だけ画面全幅スワイプ層で一時ラップし、時刻・点・線・カードを一体でスライドさせる
    const swipeBg = document.createElement('div');
    swipeBg.className = 'row-swipe-bg';
    swipeBg.setAttribute('aria-hidden', 'true');
    const swipeLabel = document.createElement('span');
    swipeLabel.className = 'row-swipe-label';
    swipeLabel.textContent = '삭제';
    swipeBg.append(swipeLabel);

    const fg = document.createElement('div');
    fg.className = 'tl-row-fg';
    const inner = document.createElement('div');
    inner.className = 'tl-row-inner';
    inner.append(...Array.from(row.childNodes));
    fg.append(inner);

    row.classList.add('is-editing-row');
    row.replaceChildren(swipeBg, fg);

    if (this.options.onDeleteEdit) {
      this.attachLeftSwipeDelete(row, swipeBg, fg, ta, entry, this.options.onDeleteEdit);
    }

    this.editTextareaEl = ta;
    this.options.onEditStateChange(entry.id);

    resizeTextarea(false);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
    window.requestAnimationFrame(() => {
      if (this.editingId !== entry.id) return;
      this.ensureEditVisible(true);
      this.editWasVisible = true;
    });
  }

  // 編集行全体を左へ一定距離スワイプして削除する（iOS の左端→右スワイプ戻るジェスチャーと競合させない）
  private attachLeftSwipeDelete(
    row: HTMLLIElement,
    bg: HTMLElement,
    fg: HTMLElement,
    ta: HTMLTextAreaElement,
    entry: NoteEntry,
    onDeleteEdit: (entry: NoteEntry) => Promise<boolean>,
  ): void {
    let tracking = false;
    let locked = false;
    let activePointerId = -1;
    let startX = 0;
    let startY = 0;
    let currentDx = 0;
    let startedInTextarea = false;
    let suppressNextClick = false;
    let suppressClearTimer = 0;

    const getThreshold = (): number => {
      const w = fg.getBoundingClientRect().width;
      return w > 0 ? Math.max(100, w * 0.38) : 130;
    };

    const snapBack = (): void => {
      fg.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out';
      fg.style.transform = 'translate3d(0, 0, 0)';
      fg.style.opacity = '1';
      bg.classList.remove('is-armed');
      row.classList.remove('is-swiping');
      window.setTimeout(() => {
        if (!locked) {
          this.swipingEdit = false;
          fg.style.transition = '';
          fg.style.transform = '';
          fg.style.opacity = '';
        }
      }, 280);
    };

    fg.addEventListener('pointerdown', (e) => {
      if (this.savingEdit) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const inTextarea = e.target === ta;
      // デスクトップのマウス操作では textarea 内のテキスト選択を優先する
      if (inTextarea && e.pointerType === 'mouse') return;

      tracking = true;
      locked = false;
      suppressNextClick = false;
      window.clearTimeout(suppressClearTimer);
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      currentDx = 0;
      startedInTextarea = inTextarea;
    });

    fg.addEventListener('pointermove', (e) => {
      if (!tracking || e.pointerId !== activePointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!locked) {
        // 縦スクロール意図なら即座にトラッキング解除する
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          tracking = false;
          return;
        }
        // 右スワイプは iOS 戻るジェスチャーと競合させないため反応させない
        if (dx >= 0) return;

        const minStart = startedInTextarea ? 18 : 10;
        const slope = startedInTextarea ? 1.6 : 1.3;
        if (Math.abs(dx) < minStart || Math.abs(dx) <= Math.abs(dy) * slope) return;
        if (startedInTextarea && ta.selectionStart !== ta.selectionEnd) {
          tracking = false;
          return;
        }

        locked = true;
        this.swipingEdit = true;
        suppressNextClick = true;
        row.classList.add('is-swiping');
        fg.style.transition = 'none';
        try {
          fg.setPointerCapture(e.pointerId);
        } catch {
          // テスト環境等で未対応の場合は無視する
        }
      }

      currentDx = Math.min(0, dx);
      const threshold = getThreshold();
      fg.style.transform = `translate3d(${currentDx.toFixed(1)}px, 0, 0)`;
      bg.classList.toggle('is-armed', Math.abs(currentDx) >= threshold);
    });

    const finishSwipe = (e: PointerEvent): void => {
      if (!tracking || e.pointerId !== activePointerId) return;
      tracking = false;
      const wasLocked = locked;
      locked = false;
      try {
        if (fg.hasPointerCapture?.(e.pointerId)) {
          fg.releasePointerCapture(e.pointerId);
        }
      } catch {
        // 無視
      }

      if (!wasLocked) return;

      // pointerup 直後にクリックが発生しなかった場合でもフラグが残らないよう次ティックで解除する
      window.clearTimeout(suppressClearTimer);
      suppressClearTimer = window.setTimeout(() => {
        suppressNextClick = false;
      }, 0);

      const threshold = getThreshold();
      if (Math.abs(currentDx) >= threshold) {
        this.savingEdit = true;
        ta.blur();
        fg.style.transition = 'transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 180ms ease-in';
        fg.style.transform = 'translate3d(-105%, 0, 0)';
        fg.style.opacity = '0';

        void (async () => {
          try {
            const [ok] = await Promise.all([
              onDeleteEdit(entry),
              new Promise<void>((resolve) => window.setTimeout(resolve, 180)),
            ]);
            if (ok) {
              this.removeEntry(entry.id);
            } else {
              snapBack();
            }
          } finally {
            this.savingEdit = false;
            this.swipingEdit = false;
          }
        })();
      } else {
        snapBack();
      }
    };

    fg.addEventListener('pointerup', finishSwipe);
    fg.addEventListener('pointercancel', finishSwipe);
    fg.addEventListener(
      'click',
      (e) => {
        if (suppressNextClick) {
          suppressNextClick = false;
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
  }

  private createFiller(): HTMLLIElement {
    const filler = document.createElement('li');
    filler.className = 'tl-filler';
    filler.setAttribute('aria-hidden', 'true');
    const line = document.createElement('span');
    line.className = 'tl-filler-line';
    filler.append(line);
    return filler;
  }

  private appendRichText(parent: HTMLElement, text: string): void {
    // 核心名詞が見つかればそれを大きく表示し、なければ先頭文字を大きくする。
    // 行DOM生成時に一度だけ判定するのでスクロール中の再判定は起きない。
    const key = findKeyNoun(text);
    if (key) {
      const before = text.slice(0, key.index);
      const after = text.slice(key.index + key.word.length);
      if (before) parent.append(document.createTextNode(before));
      const keySpan = document.createElement('span');
      keySpan.className = 'tl-key-noun';
      keySpan.textContent = key.word;
      parent.append(keySpan);
      if (after) parent.append(document.createTextNode(after));
      return;
    }
    const [head, rest] = splitFirstChar(text);
    if (!head) return;
    const firstSpan = document.createElement('span');
    firstSpan.className = 'tl-first-char';
    firstSpan.textContent = head;
    parent.append(firstSpan);
    if (rest) {
      parent.append(document.createTextNode(rest));
    }
  }
}

