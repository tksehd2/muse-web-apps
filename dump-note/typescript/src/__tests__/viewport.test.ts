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

    document.body.innerHTML = `<div id="shell"><main id="scroll"><ol id="list"></ol></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const timelineListEl = document.getElementById('list')!;
    const animateSpy = vi.fn(() => ({ cancel: vi.fn(), onfinish: null, oncancel: null }));
    timelineListEl.animate = animateSpy as unknown as typeof timelineListEl.animate;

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
      timelineListEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    // キーボードが開き高さが縮小 → scrollTop を即時更新し差分(+334px)を 220ms WAAPI で補間
    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('510px');
    expect(timelineScrollEl.scrollTop).toBe(834); // 1200 - 366
    expect(animateSpy).toHaveBeenLastCalledWith(
      [{ transform: 'translate3d(0, 334px, 0)' }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    expect(document.documentElement.dataset['keyboard']).toBe('open');
    expect(appShellEl.style.transform).toBe('');

    // キーボードを閉じると高さ復帰に伴い scrollTop が 834 -> 500 へクランプ → 差分(-334px)も 220ms WAAPI で滑らかに補間
    vv.height = 844;
    timelineHeight = 700;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('844px');
    expect(timelineScrollEl.scrollTop).toBe(500);
    expect(animateSpy).toHaveBeenLastCalledWith(
      [{ transform: 'translate3d(0, -334px, 0)' }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );

    // 上にスクロールして古い記録を閲覧中に再度開く → 位置が動かずアニメも発火しない
    animateSpy.mockClear();
    timelineScrollEl.scrollTop = 120;
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 130));

    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineScrollEl.scrollTop).toBe(120);
    expect(animateSpy).not.toHaveBeenCalled();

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

  it('fires onKeyboardClose on open->close transition and keeps keyboard open when dragging timeline during editing', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"><textarea id="ta"></textarea></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const ta = document.getElementById('ta') as HTMLTextAreaElement;
    ta.focus();

    const onKeyboardClose = vi.fn();
    let editing = true;
    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      isEditing: () => editing,
      ensureEditVisible: vi.fn(),
      onKeyboardClose,
    });

    // 編集中にタイムラインをドラッグしてもキーボード(textarea フォーカス)は閉じない
    const mkTouch = (type: string, y: number): Event => {
      const ev = new Event(type, { bubbles: true });
      Object.defineProperty(ev, 'touches', { value: [{ clientX: 100, clientY: y }] });
      return ev;
    };
    timelineScrollEl.dispatchEvent(mkTouch('touchstart', 300));
    timelineScrollEl.dispatchEvent(mkTouch('touchmove', 250));
    expect(document.activeElement).toBe(ta);

    // キーボードが開く → 閉じる遷移で onKeyboardClose が 1 回だけ呼ばれる
    vv.height = 510;
    vv.dispatchEvent(new Event('resize'));
    expect(onKeyboardClose).not.toHaveBeenCalled();

    vv.height = 844;
    vv.dispatchEvent(new Event('resize'));
    expect(onKeyboardClose).toHaveBeenCalledTimes(1);

    // 既に閉じている状態でのリサイズでは再発火しない
    vv.height = 840;
    vv.dispatchEvent(new Event('resize'));
    expect(onKeyboardClose).toHaveBeenCalledTimes(1);

    // 非編集中はタイムラインドラッグでキーボードが閉じる
    editing = false;
    ta.focus();
    timelineScrollEl.dispatchEvent(mkTouch('touchstart', 300));
    timelineScrollEl.dispatchEvent(mkTouch('touchmove', 250));
    expect(document.activeElement).not.toBe(ta);

    ctrl.destroy();
  });
});
