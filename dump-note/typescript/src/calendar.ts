import {
  WEEKDAYS,
  addMonths,
  diffMonths,
  monthPrefix,
  pad,
  weeksInMonth,
} from './date';
import type { MonthRef } from './types';

export interface CalendarControllerOptions {
  containerEl: HTMLElement;
  getSelectedDate: () => string;
  getToday: () => string;
  loadCountsRange: (from: string, toInclusive: string) => Promise<Map<string, number>>;
  onSelectDate: (date: string) => void;
  onMonthChange: (month: MonthRef, monthCount: number) => void;
  onHeightChange?: (heightPx: number) => void;
  onRequestClose?: () => void;
}

const WINDOW_RADIUS = 12;
const WEEK_ROW_HEIGHT_PX = 48;

export class CalendarController {
  private readonly containerEl: HTMLElement;
  private readonly scrollerEl: HTMLElement;
  private readonly options: CalendarControllerOptions;

  private currentMonth: MonthRef;
  private windowCenter: MonthRef;
  private counts: Map<string, number> = new Map();
  private loadedRangeKey: string | null = null;
  private downScrollLeft = 0;
  private scrollRaf = 0;
  private animIdleTimer = 0;
  private animSafetyTimer = 0;
  private closeTimer = 0;
  private isAnimatingScroll = false;
  private open = false;

  constructor(options: CalendarControllerOptions) {
    this.options = options;
    this.containerEl = options.containerEl;

    const now = new Date();
    this.currentMonth = { year: now.getFullYear(), month: now.getMonth() + 1 };
    this.windowCenter = { ...this.currentMonth };

    const innerEl = document.createElement('div');
    innerEl.className = 'cal-inner';

    const weekdaysEl = document.createElement('div');
    weekdaysEl.className = 'cal-weekdays';
    for (const day of WEEKDAYS) {
      const span = document.createElement('span');
      span.textContent = day;
      weekdaysEl.append(span);
    }

    this.scrollerEl = document.createElement('div');
    this.scrollerEl.className = 'cal-scroller';
    this.scrollerEl.setAttribute('aria-label', '캘린더');

    innerEl.append(weekdaysEl, this.scrollerEl);
    this.containerEl.replaceChildren(innerEl);

    this.scrollerEl.addEventListener(
      'pointerdown',
      () => {
        this.downScrollLeft = this.scrollerEl.scrollLeft;
      },
      true,
    );

    this.scrollerEl.addEventListener(
      'click',
      (e) => {
        if (Math.abs(this.scrollerEl.scrollLeft - this.downScrollLeft) > 8) return;
        const target = e.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('button[data-date]');
        if (!btn) return;
        const date = btn.dataset['date'];
        if (!date || date === this.options.getSelectedDate()) return;
        this.options.onSelectDate(date);
      },
    );

    this.scrollerEl.addEventListener(
      'scroll',
      () => {
        if (!this.open || this.isAnimatingScroll) return;
        window.cancelAnimationFrame(this.scrollRaf);
        this.scrollRaf = window.requestAnimationFrame(() => {
          void this.handleScrollEndFrame();
        });
      },
      { passive: true },
    );

    this.attachSwipeUpToClose();
  }

  // カレンダー領域の上スワイプ（およびホイール下方向）で閉じる（横スワイプの月移動とは競合させない）
  private attachSwipeUpToClose(): void {
    let tracking = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;

    const begin = (x: number, y: number): void => {
      if (!this.open || !this.options.onRequestClose) return;
      tracking = true;
      startX = x;
      startY = y;
      startScrollLeft = this.scrollerEl.scrollLeft;
    };

    const move = (x: number, y: number): void => {
      if (!tracking || !this.open) return;
      const dx = x - startX;
      const dy = y - startY;
      if (
        Math.abs(this.scrollerEl.scrollLeft - startScrollLeft) > 8 ||
        (Math.abs(dx) > 16 && Math.abs(dx) >= Math.abs(dy))
      ) {
        tracking = false;
        return;
      }
      if (dy <= -36 && Math.abs(dy) > Math.abs(dx) * 1.4) {
        tracking = false;
        this.options.onRequestClose?.();
      }
    };

    const end = (): void => {
      tracking = false;
    };

    this.containerEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (t) begin(t.clientX, t.clientY);
      },
      { passive: true },
    );
    this.containerEl.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        if (t) move(t.clientX, t.clientY);
      },
      { passive: true },
    );
    this.containerEl.addEventListener('touchend', end, { passive: true });
    this.containerEl.addEventListener('touchcancel', end, { passive: true });

    this.containerEl.addEventListener(
      'wheel',
      (e) => {
        if (!this.open || !this.options.onRequestClose) return;
        if (e.deltaY >= 24 && Math.abs(e.deltaY) > Math.abs(e.deltaX) * 1.5) {
          this.options.onRequestClose();
        }
      },
      { passive: true },
    );
  }

  getMonth(): MonthRef {
    return this.currentMonth;
  }

  getMonthCount(month: MonthRef = this.currentMonth): number {
    const prefix = monthPrefix(month);
    let total = 0;
    for (const [date, count] of this.counts) {
      if (date.startsWith(prefix)) total += count;
    }
    return total;
  }

  invalidateCounts(): void {
    this.loadedRangeKey = null;
  }

  incrementCount(date: string): void {
    this.counts.set(date, (this.counts.get(date) ?? 0) + 1);
    this.loadedRangeKey = null;
  }

  decrementCount(date: string): void {
    const next = (this.counts.get(date) ?? 0) - 1;
    if (next > 0) {
      this.counts.set(date, next);
    } else {
      this.counts.delete(date);
    }
    this.loadedRangeKey = null;
  }

  async showForMonth(month: MonthRef): Promise<void> {
    window.clearTimeout(this.closeTimer);
    const wasHidden = this.containerEl.hidden || !this.containerEl.classList.contains('is-open');
    this.open = true;
    this.currentMonth = { ...month };
    this.windowCenter = { ...month };
    this.containerEl.hidden = false;
    this.syncHeight();
    this.renderWindow(month);

    if (wasHidden) {
      this.containerEl.classList.remove('is-open');
      // 画面上外 (-100%) の初期状態を確定させてから CoreAnimation transform でスライドインさせる
      void this.containerEl.offsetHeight;
      this.containerEl.classList.add('is-open');
    }

    await this.ensureCountsLoaded();
    if (!this.open) return;
    this.renderWindow(this.currentMonth);
    this.options.onMonthChange(this.currentMonth, this.getMonthCount());
  }

  hide(): void {
    this.open = false;
    this.cancelScrollAnimation();
    this.containerEl.classList.remove('is-open');

    window.clearTimeout(this.closeTimer);
    const finish = (): void => {
      window.clearTimeout(this.closeTimer);
      this.containerEl.removeEventListener('transitionend', onEnd);
      if (!this.open) {
        this.containerEl.hidden = true;
        this.options.onHeightChange?.(0);
      }
    };
    const onEnd = (e: TransitionEvent): void => {
      if (e.target === this.containerEl && e.propertyName === 'transform') {
        finish();
      }
    };
    this.containerEl.addEventListener('transitionend', onEnd);
    this.closeTimer = window.setTimeout(finish, 240);
  }

  refreshSelection(): void {
    if (!this.open) return;
    this.updateSelectionClasses();
  }

  // スクロール位置を壊さず選択状態・今日ハイライトだけ DOM 上で直接更新する
  private updateSelectionClasses(): void {
    const selectedDate = this.options.getSelectedDate();
    const today = this.options.getToday();
    const cells = this.scrollerEl.querySelectorAll<HTMLButtonElement>('button.cal-day[data-date]');
    for (const cell of cells) {
      const date = cell.dataset['date'];
      if (!date) continue;
      const isSelected = date === selectedDate;
      const isToday = date === today;
      const isFuture = date > today;
      cell.classList.toggle('is-selected', isSelected);
      cell.classList.toggle('is-today', isToday && !isSelected);
      cell.classList.toggle('is-future', isFuture && !isSelected && !isToday);
    }
  }

  private cancelScrollAnimation(): void {
    window.clearTimeout(this.animIdleTimer);
    window.clearTimeout(this.animSafetyTimer);
    this.animIdleTimer = 0;
    this.animSafetyTimer = 0;
    if (this.isAnimatingScroll) {
      this.isAnimatingScroll = false;
      this.scrollerEl.classList.remove('is-animating');
    }
  }

  // ネイティブ UIScrollView の smooth scroll (120Hz) を完了まで途中切断せず待機する
  private animateScrollLeft(targetLeft: number): Promise<void> {
    this.cancelScrollAnimation();
    if (Math.abs(targetLeft - this.scrollerEl.scrollLeft) < 1) {
      this.scrollerEl.scrollLeft = targetLeft;
      return Promise.resolve();
    }

    this.isAnimatingScroll = true;
    this.scrollerEl.classList.add('is-animating');

    return new Promise<void>((resolve) => {
      const finish = (): void => {
        window.clearTimeout(this.animIdleTimer);
        window.clearTimeout(this.animSafetyTimer);
        this.animIdleTimer = 0;
        this.animSafetyTimer = 0;
        this.scrollerEl.removeEventListener('scroll', onScrollProgress);
        this.scrollerEl.removeEventListener('scrollend', finish);
        if (this.open) {
          this.scrollerEl.scrollLeft = targetLeft;
        }
        this.isAnimatingScroll = false;
        this.scrollerEl.classList.remove('is-animating');
        resolve();
      };

      const onScrollProgress = (): void => {
        window.clearTimeout(this.animIdleTimer);
        if (Math.abs(this.scrollerEl.scrollLeft - targetLeft) < 1.5) {
          finish();
          return;
        }
        this.animIdleTimer = window.setTimeout(finish, 130);
      };

      this.scrollerEl.addEventListener('scroll', onScrollProgress, { passive: true });
      this.scrollerEl.addEventListener('scrollend', finish, { once: true });
      this.animSafetyTimer = window.setTimeout(finish, 900);

      if (typeof this.scrollerEl.scrollTo === 'function') {
        this.scrollerEl.scrollTo({ left: targetLeft, behavior: 'smooth' });
      } else {
        this.scrollerEl.scrollLeft = targetLeft;
        finish();
      }
    });
  }

  async jumpToMonth(month: MonthRef, smooth: boolean): Promise<void> {
    const prevMonth = this.currentMonth;
    const monthDiff = diffMonths(month, prevMonth);
    this.currentMonth = { ...month };
    this.syncHeight();
    this.updateSelectionClasses();
    this.options.onMonthChange(this.currentMonth, this.getMonthCount());

    const width = this.scrollerEl.clientWidth;
    if (width <= 0 || monthDiff === 0) {
      return;
    }

    const offsetFromCenter = diffMonths(month, this.windowCenter);
    const inCurrentWindow = Math.abs(offsetFromCenter) <= WINDOW_RADIUS;

    if (inCurrentWindow) {
      const targetLeft = (offsetFromCenter + WINDOW_RADIUS) * width;
      if (smooth) {
        await this.animateScrollLeft(targetLeft);
      } else {
        this.scrollerEl.scrollLeft = targetLeft;
      }

      if (!this.open) return;
      if (Math.abs(offsetFromCenter) >= WINDOW_RADIUS - 2) {
        this.windowCenter = { ...month };
        this.loadedRangeKey = null;
        await this.ensureCountsLoaded();
        if (!this.open) return;
        this.renderWindow(month);
        this.options.onMonthChange(this.currentMonth, this.getMonthCount());
      }
      return;
    }

    // 大きく離れた月へ戻る場合も隣接月からネイティブ smooth scroll で戻す
    this.windowCenter = { ...month };
    this.loadedRangeKey = null;
    await this.ensureCountsLoaded();
    if (!this.open) return;

    const direction = monthDiff > 0 ? 1 : -1;
    const startOffset = WINDOW_RADIUS - direction;
    this.renderWindow(addMonths(month, -direction));
    this.scrollerEl.scrollLeft = startOffset * width;
    if (smooth) {
      await this.animateScrollLeft(WINDOW_RADIUS * width);
    } else {
      this.scrollerEl.scrollLeft = WINDOW_RADIUS * width;
    }
    this.options.onMonthChange(this.currentMonth, this.getMonthCount());
  }

  private syncHeight(): void {
    const scrollerHeight = weeksInMonth(this.currentMonth) * WEEK_ROW_HEIGHT_PX;
    this.scrollerEl.style.height = `${scrollerHeight}px`;
    if (this.open) {
      const totalHeight = Math.round(this.containerEl.getBoundingClientRect().height) || scrollerHeight + 28;
      this.options.onHeightChange?.(totalHeight);
    }
  }

  private async ensureCountsLoaded(): Promise<void> {
    const startMonth = addMonths(this.windowCenter, -WINDOW_RADIUS);
    const endMonth = addMonths(this.windowCenter, WINDOW_RADIUS);
    const lastDay = new Date(endMonth.year, endMonth.month, 0).getDate();
    const from = `${startMonth.year}-${pad(startMonth.month)}-01`;
    const to = `${endMonth.year}-${pad(endMonth.month)}-${pad(lastDay)}`;
    const rangeKey = `${from}..${to}`;
    if (this.loadedRangeKey === rangeKey) return;

    this.counts = await this.options.loadCountsRange(from, to);
    this.loadedRangeKey = rangeKey;
  }

  private async handleScrollEndFrame(): Promise<void> {
    const width = this.scrollerEl.clientWidth;
    if (width <= 0) return;
    const idx = Math.round(this.scrollerEl.scrollLeft / width);
    const clampedIdx = Math.max(0, Math.min(WINDOW_RADIUS * 2, idx));
    const month = addMonths(this.windowCenter, clampedIdx - WINDOW_RADIUS);

    if (diffMonths(month, this.currentMonth) !== 0) {
      this.currentMonth = month;
      this.syncHeight();
      this.options.onMonthChange(this.currentMonth, this.getMonthCount());
    }

    if (clampedIdx <= 2 || clampedIdx >= WINDOW_RADIUS * 2 - 2) {
      this.windowCenter = { ...month };
      this.loadedRangeKey = null;
      await this.ensureCountsLoaded();
      if (!this.open) return;
      this.renderWindow(month);
      this.options.onMonthChange(this.currentMonth, this.getMonthCount());
    }
  }

  private renderWindow(scrollTarget: MonthRef): void {
    const selectedDate = this.options.getSelectedDate();
    const today = this.options.getToday();
    const frag = document.createDocumentFragment();

    for (let offset = -WINDOW_RADIUS; offset <= WINDOW_RADIUS; offset++) {
      const m = addMonths(this.windowCenter, offset);
      frag.append(this.buildMonthPanel(m, selectedDate, today));
    }

    this.scrollerEl.replaceChildren(frag);
    const width = this.scrollerEl.clientWidth;
    if (width > 0) {
      this.scrollerEl.scrollLeft =
        (diffMonths(scrollTarget, this.windowCenter) + WINDOW_RADIUS) * width;
    }
  }

  private buildMonthPanel(month: MonthRef, selectedDate: string, today: string): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'cal-month';
    panel.setAttribute('aria-label', `${month.year}년 ${month.month}월`);

    const grid = document.createElement('div');
    grid.className = 'cal-grid';

    const firstWeekday = new Date(month.year, month.month - 1, 1).getDay();
    const daysInMonth = new Date(month.year, month.month, 0).getDate();
    const totalCells = weeksInMonth(month) * 7;

    for (let i = 0; i < totalCells; i++) {
      const day = i - firstWeekday + 1;
      if (day < 1 || day > daysInMonth) {
        const empty = document.createElement('span');
        empty.className = 'cal-empty';
        grid.append(empty);
        continue;
      }

      const dateStr = `${month.year}-${pad(month.month)}-${pad(day)}`;
      const count = this.counts.get(dateStr) ?? 0;
      const isSelected = dateStr === selectedDate;
      const isToday = dateStr === today;
      const isFuture = dateStr > today;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day';
      cell.dataset['date'] = dateStr;
      if (isSelected) cell.classList.add('is-selected');
      if (isToday && !isSelected) cell.classList.add('is-today');
      if (isFuture && !isSelected && !isToday) cell.classList.add('is-future');
      cell.setAttribute(
        'aria-label',
        `${month.month}월 ${day}일${count > 0 ? `, ${count}건` : ''}`,
      );

      const num = document.createElement('span');
      num.className = 'cal-day-num';
      num.textContent = String(day);
      cell.append(num);

      if (count > 0) {
        const divider = document.createElement('span');
        divider.className = 'cal-day-divider';
        const countEl = document.createElement('span');
        countEl.className = 'cal-day-count';
        countEl.textContent = String(Math.min(count, 999));
        cell.append(divider, countEl);
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'cal-day-spacer';
        cell.append(spacer);
      }

      grid.append(cell);
    }

    panel.append(grid);
    return panel;
  }
}
