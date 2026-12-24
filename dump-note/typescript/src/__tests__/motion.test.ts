import { describe, expect, it, vi } from 'vitest';
import { CalendarController } from '../calendar';
import { attachElasticScroll, rubberBand } from '../elastic';
import { setupButtonFeedback } from '../feedback';
import { SettingsSheet } from '../sheet';

describe('elastic scroll physics', () => {
  it('applies symmetric monotonic iOS rubber-band damping', () => {
    expect(rubberBand(0, 600)).toBe(0);
    const small = rubberBand(50, 600);
    const large = rubberBand(300, 600);
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(50);
    expect(large).toBeGreaterThan(small);
    expect(large).toBeLessThan(200);
    expect(rubberBand(-100, 600)).toBeCloseTo(-rubberBand(100, 600), 5);
  });

  it('applies rubber-band transform on wheel overscroll at top and springs back after idle', () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="scroll"><div id="content"></div></div>`;
    const scrollEl = document.getElementById('scroll')!;
    const contentEl = document.getElementById('content')!;
    Object.defineProperty(scrollEl, 'clientHeight', { value: 600, configurable: true });
    Object.defineProperty(scrollEl, 'scrollHeight', { value: 600, configurable: true });

    const onBounce = vi.fn();
    const ctrl = attachElasticScroll({ scrollEl, contentEl, onBounceStateChange: onBounce });

    scrollEl.dispatchEvent(new WheelEvent('wheel', { deltaY: -80, cancelable: true }));
    expect(contentEl.style.transform).toMatch(/^translate3d\(0(?:px)?, [0-9.]+px, 0(?:px)?\)$/);
    expect(onBounce).toHaveBeenCalledWith(true);

    // アイドル経過でバネ復帰し、完了後にスタイルがクリーンアップされる
    vi.advanceTimersByTime(100);
    expect(contentEl.style.transform).toMatch(/^translate3d\(0(?:px)?, 0(?:px)?, 0(?:px)?\)$/);
    expect(contentEl.style.transition).toContain('cubic-bezier');

    vi.advanceTimersByTime(450);
    expect(contentEl.style.transform).toBe('');
    expect(onBounce).toHaveBeenCalledWith(false);

    ctrl.destroy();
    vi.useRealTimers();
  });
});

describe('SettingsSheet slide animation', () => {
  it('adds is-open class on open, renders build version, and hides overlay after close transition', () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="overlay" hidden></div>`;
    const overlayEl = document.getElementById('overlay')!;
    const sheet = new SettingsSheet({
      overlayEl,
      onBackup: vi.fn(),
      onRestoreFile: vi.fn(),
    });

    const versionEl = overlayEl.querySelector('.sheet-version');
    expect(versionEl?.textContent).toMatch(/^v\d+\.\d+\.\d+/);

    sheet.open();
    expect(overlayEl.hidden).toBe(false);
    expect(overlayEl.classList.contains('is-open')).toBe(true);

    sheet.close();
    expect(overlayEl.classList.contains('is-open')).toBe(false);
    // 閉じるアニメーション中はまだ hidden にならない
    expect(overlayEl.hidden).toBe(false);

    vi.advanceTimersByTime(250);
    expect(overlayEl.hidden).toBe(true);
    vi.useRealTimers();
  });
});

describe('CalendarController GPU FLIP unfold and native smooth jump', () => {
  it('unfolds with GPU translate3d FLIP on show and hides after fold transition', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<section id="cal" hidden></section><main id="tl"></main>`;
    const containerEl = document.getElementById('cal')!;
    const timelineEl = document.getElementById('tl')!;
    vi.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 260));

    const cal = new CalendarController({
      containerEl,
      timelineEl,
      getSelectedDate: () => '2026-12-24',
      getToday: () => '2026-12-24',
      loadCountsRange: async () => new Map(),
      onSelectDate: vi.fn(),
      onMonthChange: vi.fn(),
    });

    await cal.showForMonth({ year: 2026, month: 12 });
    expect(containerEl.hidden).toBe(false);
    expect(containerEl.style.transition).toContain('transform');
    expect(timelineEl.style.transition).toContain('transform');

    vi.advanceTimersByTime(300);
    expect(containerEl.style.transform).toBe('');
    expect(timelineEl.style.transform).toBe('');

    cal.hide();
    expect(containerEl.hidden).toBe(false);
    expect(containerEl.style.transform).toMatch(/^translate3d\(0(?:px)?, -260px, 0(?:px)?\)$/);
    expect(timelineEl.style.transform).toMatch(/^translate3d\(0(?:px)?, -260px, 0(?:px)?\)$/);

    vi.advanceTimersByTime(250);
    expect(containerEl.hidden).toBe(true);
    expect(timelineEl.style.transform).toBe('');
    vi.useRealTimers();
  });

  it('calls onRequestClose on upward swipe but ignores horizontal month swipe', async () => {
    document.body.innerHTML = `<section id="cal" hidden></section>`;
    const containerEl = document.getElementById('cal')!;
    const onRequestClose = vi.fn();

    const cal = new CalendarController({
      containerEl,
      getSelectedDate: () => '2026-12-24',
      getToday: () => '2026-12-24',
      loadCountsRange: async () => new Map(),
      onSelectDate: vi.fn(),
      onMonthChange: vi.fn(),
      onRequestClose,
    });

    await cal.showForMonth({ year: 2026, month: 12 });

    const touchEvent = (type: string, x: number, y: number): Event => {
      const ev = new Event(type, { bubbles: true });
      Object.defineProperty(ev, 'touches', { value: [{ clientX: x, clientY: y }] });
      return ev;
    };

    // 横スワイプでは閉じない
    containerEl.dispatchEvent(touchEvent('touchstart', 200, 120));
    containerEl.dispatchEvent(touchEvent('touchmove', 130, 110));
    containerEl.dispatchEvent(new Event('touchend'));
    expect(onRequestClose).not.toHaveBeenCalled();

    // 明確な上スワイプで閉じる要求が発火する
    containerEl.dispatchEvent(touchEvent('touchstart', 200, 160));
    containerEl.dispatchEvent(touchEvent('touchmove', 205, 110));
    expect(onRequestClose).toHaveBeenCalledTimes(1);
  });

  it('delegates smooth month jump to native scrollTo while temporarily disabling scroll-snap', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<section id="cal" hidden></section>`;
    const containerEl = document.getElementById('cal')!;

    const cal = new CalendarController({
      containerEl,
      getSelectedDate: () => '2026-12-24',
      getToday: () => '2026-12-24',
      loadCountsRange: async () => new Map(),
      onSelectDate: vi.fn(),
      onMonthChange: vi.fn(),
    });

    const scrollerEl = containerEl.querySelector<HTMLElement>('.cal-scroller')!;
    Object.defineProperty(scrollerEl, 'clientWidth', { value: 390, configurable: true });
    const scrollToSpy = vi.fn();
    scrollerEl.scrollTo = scrollToSpy as unknown as typeof scrollerEl.scrollTo;

    await cal.showForMonth({ year: 2026, month: 10 });
    expect(scrollerEl.scrollLeft).toBe(12 * 390);

    const jumpPromise = cal.jumpToMonth({ year: 2026, month: 12 }, true);
    const targetLeft = 14 * 390;
    expect(scrollerEl.classList.contains('is-animating')).toBe(true);
    expect(scrollToSpy).toHaveBeenCalledWith({ left: targetLeft, behavior: 'smooth' });

    // scrollend 発火でスナップが復帰し目的地に確定する
    scrollerEl.dispatchEvent(new Event('scrollend'));
    await jumpPromise;
    expect(scrollerEl.scrollLeft).toBe(targetLeft);
    expect(scrollerEl.classList.contains('is-animating')).toBe(false);
    vi.useRealTimers();
  });
});

describe('setupButtonFeedback', () => {
  it('applies pressed state with minimum hold duration and spawns an ink ripple', () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<button type="button" class="icon-btn" id="btn">X</button>`;
    const btn = document.getElementById('btn')!;
    vi.spyOn(btn, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 44, 44));

    const cleanup = setupButtonFeedback();
    btn.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 22, clientY: 22 }));
    expect(btn.classList.contains('is-pressed')).toBe(true);
    expect(btn.querySelector('.ink-ripple')).not.toBeNull();

    // すぐ離しても最小保持時間の間はプレス表示が残る
    window.dispatchEvent(new Event('pointerup'));
    expect(btn.classList.contains('is-pressed')).toBe(true);

    vi.advanceTimersByTime(150);
    expect(btn.classList.contains('is-pressed')).toBe(false);

    vi.advanceTimersByTime(400);
    expect(btn.querySelector('.ink-ripple')).toBeNull();

    cleanup();
    vi.useRealTimers();
  });
});
