import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupViewport } from '../viewport';

class FakeVisualViewport extends EventTarget {
  height: number;
  offsetTop = 0;
  constructor(height: number) {
    super();
    this.height = height;
  }
}

describe('setupViewport keyboard tracking', () => {
  const origVV = Object.getOwnPropertyDescriptor(window, 'visualViewport');

  afterEach(() => {
    if (origVV) {
      Object.defineProperty(window, 'visualViewport', origVV);
    } else {
      delete (window as unknown as { visualViewport?: unknown }).visualViewport;
    }
    delete document.documentElement.dataset['keyboard'];
  });

  it('keeps timeline pinned to bottom synchronously across multi-step keyboard resize', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;

    let timelineHeight = 700;
    Object.defineProperty(timelineScrollEl, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(timelineScrollEl, 'clientHeight', {
      get: () => timelineHeight,
      configurable: true,
    });
    timelineScrollEl.scrollTop = 500; // 最下部 (1200 - 700)

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });
    ctrl.capturePinState();

    // ステップ1: キーボードが途中(60px < 80px)まで開く → 最下部維持が解除されないこと
    vv.height = 784;
    timelineHeight = 640;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineScrollEl.scrollTop).toBe(560); // 1200 - 640

    // ステップ2: キーボードが完全に開く(334px) → 同一フレームで同期追従
    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineScrollEl.scrollTop).toBe(834); // 1200 - 366
    expect(document.documentElement.dataset['keyboard']).toBe('open');

    ctrl.destroy();
  });

  it('does not move scroll position when user scrolled up to read earlier entries', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;

    let timelineHeight = 700;
    Object.defineProperty(timelineScrollEl, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(timelineScrollEl, 'clientHeight', {
      get: () => timelineHeight,
      configurable: true,
    });

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    // 上へスクロールして古い記録を閲覧中
    timelineScrollEl.scrollTop = 120;
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    ctrl.capturePinState();

    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineScrollEl.scrollTop).toBe(120);

    ctrl.destroy();
  });

  it('resets window scroll before reading offsetTop to avoid bottom-up jump', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });

    let simScrollY = 0;
    Object.defineProperty(window, 'scrollY', { get: () => simScrollY, configurable: true });
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {
      simScrollY = 0;
      vv.offsetTop = 0;
    });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    // iOS がフォーカス時にページを 300px 押し上げた直後を模擬
    simScrollY = 300;
    vv.offsetTop = 300;
    vv.height = 510;
    vv.dispatchEvent(new Event('resize'));

    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);
    // リセット後の offsetTop (0) を使うため transform で下に飛ばない
    expect(appShellEl.style.transform).toBe('');

    ctrl.destroy();
    scrollToSpy.mockRestore();
  });
});
