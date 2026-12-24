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

describe('setupViewport (top-locked shell + ResizeObserver bottom anchoring)', () => {
  const origVV = Object.getOwnPropertyDescriptor(window, 'visualViewport');

  afterEach(() => {
    if (origVV) {
      Object.defineProperty(window, 'visualViewport', origVV);
    } else {
      delete (window as unknown as { visualViewport?: unknown }).visualViewport;
    }
    delete document.documentElement.dataset['keyboard'];
  });

  it('keeps timeline pinned to bottom when shrinking viewport, and keeps position when scrolled up', async () => {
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

    // キーボードが開き高さが縮小 → --vp-h を更新し最下部閲覧中なので新しい maxScroll へ追従
    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('510px');
    expect(timelineScrollEl.scrollTop).toBe(834); // 1200 - 366
    expect(document.documentElement.dataset['keyboard']).toBe('open');
    expect(appShellEl.style.transform).toBe('');

    // キーボードを閉じ、上にスクロールして古い記録を閲覧中に再度開く → 位置が動かない
    vv.height = 844;
    timelineHeight = 700;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('844px');
    timelineScrollEl.scrollTop = 120;
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 130));

    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineScrollEl.scrollTop).toBe(120);

    ctrl.destroy();
  });

  it('never shifts appShell downward via transform even when visualViewport.offsetTop spikes', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    vv.offsetTop = 330;
    vv.height = 510;
    vv.dispatchEvent(new Event('resize'));

    expect(appShellEl.style.transform).toBe('');
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('510px');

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
});
