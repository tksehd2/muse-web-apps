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

    let timelineHeight = 700;
    Object.defineProperty(timelineScrollEl, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(timelineScrollEl, 'clientHeight', {
      get: () => timelineHeight,
      configurable: true,
    });
    timelineScrollEl.scrollTop = 500; // 最下部 (1200 - 700)

    const scrollToSpy = vi.fn(({ top }: { top?: number }) => {
      if (typeof top === 'number') {
        timelineScrollEl.scrollTop = top;
      }
    });
    timelineScrollEl.scrollTo = scrollToSpy as unknown as typeof timelineScrollEl.scrollTo;

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      timelineListEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    // キーボードが開き高さが縮小 → ネイティブ scrollTo({ behavior: 'smooth' }) で最下部(834)へ追従する
    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--vp-h')).toBe('510px');
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 834, behavior: 'smooth' });
    expect(timelineScrollEl.scrollTop).toBe(834);
    expect(timelineListEl.style.transform).toBe('');
    expect(document.documentElement.dataset['keyboard']).toBe('open');
    expect(appShellEl.style.transform).toBe('');

    // キーボードを閉じる → 一時的な minHeight でクランプ落ちを防ぎ、最下部(500)へ滑らかに戻る
    scrollToSpy.mockClear();
    vv.height = 844;
    timelineHeight = 700;
    vv.dispatchEvent(new Event('resize'));
    expect(timelineListEl.style.minHeight).toBe('1534px');
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 500, behavior: 'smooth' });
    // 到達後の scroll イベントで一時的な minHeight が即時回収される
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    expect(timelineListEl.style.minHeight).toBe('');

    // 上にスクロールして古い記録を閲覧中に再度開く → 位置が動かない
    timelineScrollEl.scrollTop = 120;
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 150));

    scrollToSpy.mockClear();
    vv.height = 510;
    timelineHeight = 366;
    vv.dispatchEvent(new Event('resize'));
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(timelineScrollEl.scrollTop).toBe(120);
    expect(timelineListEl.style.transform).toBe('');

    ctrl.destroy();
  });

  it('never shifts appShell downward via transform even when visualViewport.offsetTop spikes', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"><ol id="list"></ol></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const timelineListEl = document.getElementById('list')!;

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      timelineListEl,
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

    document.body.innerHTML = `<div id="shell"><main id="scroll"><ol id="list"></ol></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const timelineListEl = document.getElementById('list')!;
    const ensureEditVisible = vi.fn();

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      timelineListEl,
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

    document.body.innerHTML = `<div id="shell"><main id="scroll"><ol id="list"></ol><textarea id="ta"></textarea></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const timelineListEl = document.getElementById('list')!;
    const ta = document.getElementById('ta') as HTMLTextAreaElement;
    ta.focus();

    const onKeyboardClose = vi.fn();
    let editing = true;
    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      timelineListEl,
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

  it('smoothly glides scrollTop on adjustAfterContentShrink and preserves scroll during runProgrammaticScroll', () => {
    const vv = new FakeVisualViewport(844);
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });

    document.body.innerHTML = `<div id="shell"><main id="scroll"><ol id="list"></ol></main></div>`;
    const appShellEl = document.getElementById('shell')!;
    const timelineScrollEl = document.getElementById('scroll')!;
    const timelineListEl = document.getElementById('list')!;

    let contentHeight = 1000;
    Object.defineProperty(timelineScrollEl, 'scrollHeight', {
      get: () => contentHeight,
      configurable: true,
    });
    Object.defineProperty(timelineScrollEl, 'clientHeight', { value: 680, configurable: true });
    timelineScrollEl.scrollTop = 450; // 縮小前の最下部想定

    const scrollToSpy = vi.fn(({ top }: { top?: number }) => {
      if (typeof top === 'number') {
        timelineScrollEl.scrollTop = top;
      }
    });
    timelineScrollEl.scrollTo = scrollToSpy as unknown as typeof timelineScrollEl.scrollTo;

    const ctrl = setupViewport({
      appShellEl,
      timelineScrollEl,
      timelineListEl,
      isEditing: () => false,
      ensureEditVisible: vi.fn(),
    });

    // 編集ボックス退場で scrollHeight が縮んだとき、450 -> 320(1000-680) へ 120Hz smooth scroll で戻る
    ctrl.adjustAfterContentShrink(450);
    expect(timelineListEl.style.minHeight).toBe('1130px');
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 320, behavior: 'smooth' });
    timelineScrollEl.dispatchEvent(new Event('scroll'));
    expect(timelineListEl.style.minHeight).toBe('');

    // カレンダー開閉のプログラムスクロール補正はエラーなく実行され、位置を正確に維持できる
    contentHeight = 1270;
    ctrl.runProgrammaticScroll(() => {
      timelineScrollEl.scrollTop = 590;
    });
    expect(timelineScrollEl.scrollTop).toBe(590);

    ctrl.destroy();
  });
});
