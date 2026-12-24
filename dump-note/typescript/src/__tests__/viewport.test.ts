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

describe('setupViewport (CSS column-reverse + event-only visualViewport)', () => {
  const origVV = Object.getOwnPropertyDescriptor(window, 'visualViewport');

  afterEach(() => {
    if (origVV) {
      Object.defineProperty(window, 'visualViewport', origVV);
    } else {
      delete (window as unknown as { visualViewport?: unknown }).visualViewport;
    }
    delete document.documentElement.dataset['keyboard'];
  });

  it('updates viewport height and keyboard flag without touching scrollTop on resize', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    Object.defineProperty(timelineScrollEl, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(timelineScrollEl, 'clientHeight', { value: 700, configurable: true });

    const ensureEditVisible = vi.fn();
    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => false,
      ensureEditVisible,
    });

    // column-reverse の原点(0)が最下部、-maxScroll が最上部
    ctrl.scrollTimelineToBottom();
    expect(timelineScrollEl.scrollTop).toBe(0);

    ctrl.scrollTimelineToTop();
    expect(timelineScrollEl.scrollTop).toBe(-500);

    // キーボード表示で高さが縮んでも JS で scrollTop を無理に書き換えない（CSS に委譲）
    vv.height = 510;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('510px');
    expect(document.documentElement.dataset['keyboard']).toBe('open');
    expect(timelineScrollEl.scrollTop).toBe(-500);
    expect(ensureEditVisible).not.toHaveBeenCalled();

    ctrl.destroy();
  });

  it('calls ensureEditVisible when keyboard opens during editing', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const ensureEditVisible = vi.fn();

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => true,
      ensureEditVisible,
    });

    vv.height = 510;
    vv.dispatchEvent(new Event('resize'));
    expect(ensureEditVisible).toHaveBeenCalledTimes(1);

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
