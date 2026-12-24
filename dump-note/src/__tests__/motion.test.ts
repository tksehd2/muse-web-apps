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
    expect(versionEl?.textContent).toMatch(/^\d{4}\.\d{2}\.\d{2} \d{2}:\d{2}$/);
    const items = Array.from(overlayEl.querySelectorAll('.sheet-item')).map((el) => el.textContent);
    expect(items).toEqual(['기억을 보관', '기억을 가져오기']);
    expect(overlayEl.querySelector('.sheet-notice')?.textContent).toBe(
      '기억은 이 기기에만 저장됩니다.\n앱을 삭제하기 전에 기억을 보관해 주세요.',
    );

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

describe('CalendarController smooth jump and unfold animation', () => {
  it('unfolds with is-open class on show and hides after fold transition', async () => {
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

    await cal.showForMonth({ year: 2026, month: 12 });
    expect(containerEl.hidden).toBe(false);
    expect(containerEl.classList.contains('is-open')).toBe(true);

    cal.hide();
    expect(containerEl.classList.contains('is-open')).toBe(false);
    expect(containerEl.hidden).toBe(false);

    vi.advanceTimersByTime(250);
    expect(containerEl.hidden).toBe(true);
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

  it('animates scrollLeft via native scrollTo smooth scroll without cutting off early', async () => {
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

    // スクロール進行中は途中切断されず、scrollend 発火で確定する
    scrollerEl.scrollLeft = 13 * 390;
    scrollerEl.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(80);
    expect(scrollerEl.classList.contains('is-animating')).toBe(true);

    scrollerEl.scrollLeft = targetLeft;
    scrollerEl.dispatchEvent(new Event('scrollend'));
    await jumpPromise;
    expect(scrollerEl.scrollLeft).toBe(targetLeft);
    expect(scrollerEl.classList.contains('is-animating')).toBe(false);
    vi.useRealTimers();
  });

  it('continuously syncs calendar bottom height 1:1 with horizontal drag across 5-week (2026.12) and 6-week (2027.01) months without resizing scroller', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<section id="cal" hidden></section>`;
    const containerEl = document.getElementById('cal')!;
    const onMonthChange = vi.fn();

    const cal = new CalendarController({
      containerEl,
      getSelectedDate: () => '2026-12-24',
      getToday: () => '2026-12-24',
      loadCountsRange: async () => new Map(),
      onSelectDate: vi.fn(),
      onMonthChange,
    });

    const frameEl = containerEl.querySelector<HTMLElement>('.cal-frame')!;
    const innerEl = containerEl.querySelector<HTMLElement>('.cal-inner')!;
    const scrollerEl = containerEl.querySelector<HTMLElement>('.cal-scroller')!;
    Object.defineProperty(scrollerEl, 'clientWidth', { value: 400, configurable: true });

    await cal.showForMonth({ year: 2026, month: 12 });
    // 2026.12 (5週): crop = 48px、scroller 自体のインライン高さは一切変更しない
    expect(scrollerEl.style.height).toBe('');
    expect(frameEl.style.transform).toBe('translate3d(0px, -48px, 0px)');
    expect(innerEl.style.transform).toBe('translate3d(0px, 48px, 0px)');

    // 25% ドラッグ (2026.12 -> 2027.01): crop = 36px (+12px 伸長)
    scrollerEl.dispatchEvent(new Event('touchstart'));
    scrollerEl.scrollLeft = 12 * 400 + 100;
    scrollerEl.dispatchEvent(new Event('scroll'));
    expect(frameEl.style.transform).toBe('translate3d(0px, -36px, 0px)');
    expect(innerEl.style.transform).toBe('translate3d(0px, 36px, 0px)');

    // 50% ドラッグ: crop = 24px (+24px 伸長)
    scrollerEl.scrollLeft = 12 * 400 + 200;
    scrollerEl.dispatchEvent(new Event('scroll'));
    expect(frameEl.style.transform).toBe('translate3d(0px, -24px, 0px)');
    expect(innerEl.style.transform).toBe('translate3d(0px, 24px, 0px)');

    // 100% 到達 (2027.01, 6週): crop = 0px
    scrollerEl.scrollLeft = 13 * 400;
    scrollerEl.dispatchEvent(new Event('scroll'));
    scrollerEl.dispatchEvent(new Event('touchend'));
    scrollerEl.dispatchEvent(new Event('scrollend'));
    await Promise.resolve();
    expect(frameEl.style.transform).toBe('translate3d(0px, 0px, 0px)');
    expect(innerEl.style.transform).toBe('translate3d(0px, 0px, 0px)');
    expect(scrollerEl.style.height).toBe('');
    expect(onMonthChange).toHaveBeenLastCalledWith({ year: 2027, month: 1 }, 0);

    // 逆方向 50% ドラッグ (2027.01 -> 2026.12): crop = 24px (-24px 縮小)
    scrollerEl.dispatchEvent(new Event('touchstart'));
    scrollerEl.scrollLeft = 12 * 400 + 200;
    scrollerEl.dispatchEvent(new Event('scroll'));
    expect(frameEl.style.transform).toBe('translate3d(0px, -24px, 0px)');
    expect(innerEl.style.transform).toBe('translate3d(0px, 24px, 0px)');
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
