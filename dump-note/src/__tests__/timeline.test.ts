import { describe, expect, it, vi } from 'vitest';
import { TimelineController } from '../timeline';
import type { NoteEntry } from '../types';

function createTimelineFixture(options?: { calendarOpen?: boolean }) {
  document.body.innerHTML = `
    <main id="scroll" style="height:400px;overflow-y:auto">
      <ol id="list"></ol>
    </main>
  `;
  const scrollEl = document.getElementById('scroll')!;
  const listEl = document.getElementById('list')!;
  let calendarOpen = options?.calendarOpen ?? false;
  const onEditStateChange = vi.fn();
  const onSaveEdit = vi.fn(async (id: number, text: string): Promise<NoteEntry> => ({
    id,
    text,
    forDate: '2026-12-24',
    createdAt: new Date(2026, 11, 24, 9, 0, 0).toISOString(),
  }));
  const onDeleteEdit = vi.fn(async () => true);

  const timeline = new TimelineController({
    scrollEl,
    listEl,
    getToday: () => '2026-12-24',
    isCalendarOpen: () => calendarOpen,
    onEditStateChange,
    onSaveEdit,
    onDeleteEdit,
  });

  return {
    scrollEl,
    listEl,
    timeline,
    onEditStateChange,
    onSaveEdit,
    onDeleteEdit,
    setCalendarOpen: (open: boolean) => {
      calendarOpen = open;
    },
  };
}

describe('TimelineController', () => {
  it('focuses edit textarea synchronously inside click handler for iOS 1-tap keyboard', () => {
    const { listEl, timeline, onEditStateChange } = createTimelineFixture();
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    timeline.setEntries([{ id: 1, text: '오늘 기록', forDate: '2026-12-24', createdAt: todayIso }]);

    const btn = listEl.querySelector<HTMLButtonElement>('button.is-editable');
    expect(btn).not.toBeNull();

    // 同期クリック直後に待機なしでフォーカスが移っていることを検証する
    btn!.click();
    const ta = listEl.querySelector<HTMLTextAreaElement>('textarea.edit-textarea')!;
    const shield = listEl.querySelector<HTMLButtonElement>('.focus-shield')!;
    expect(ta).not.toBeNull();
    expect(document.activeElement).toBe(ta);
    expect(shield.hidden).toBe(true);
    expect(onEditStateChange).toHaveBeenCalledWith(1);

    // キーボードを閉じた(blur)後はフォーカスシールドが再有効化され、再タップで preventScroll 付きフォーカスされる
    ta.blur();
    expect(shield.hidden).toBe(false);
    const focusSpy = vi.spyOn(ta, 'focus');
    shield.click();
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(shield.hidden).toBe(true);
  });

  it('prevents editing for entries written on previous days or when calendar is open', () => {
    const { listEl, timeline } = createTimelineFixture({ calendarOpen: false });
    const yesterdayIso = new Date(2026, 11, 23, 9, 0, 0).toISOString();
    timeline.setEntries([
      { id: 1, text: '어제 기록', forDate: '2026-12-23', createdAt: yesterdayIso },
    ]);
    expect(listEl.querySelector('button.is-editable')).toBeNull();

    const calOpenFixture = createTimelineFixture({ calendarOpen: true });
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    calOpenFixture.timeline.setEntries([
      { id: 2, text: '오늘 기록', forDate: '2026-12-24', createdAt: todayIso },
    ]);
    expect(calOpenFixture.listEl.querySelector('button.is-editable')).toBeNull();
  });

  it('appends new entry via partial DOM update without recreating prior rows', () => {
    const { listEl, timeline } = createTimelineFixture();
    const iso1 = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    const iso2 = new Date(2026, 11, 24, 9, 5, 0).toISOString();
    timeline.setEntries([{ id: 1, text: '첫 기록', forDate: '2026-12-24', createdAt: iso1 }]);

    const firstRowBefore = listEl.querySelector('li[data-id="1"]');
    expect(firstRowBefore?.querySelector('.tl-dot.is-pulsing')).not.toBeNull();

    timeline.appendEntry({ id: 2, text: '둘째 기록', forDate: '2026-12-24', createdAt: iso2 });

    const firstRowAfter = listEl.querySelector('li[data-id="1"]');
    expect(firstRowAfter).toBe(firstRowBefore);
    expect(firstRowAfter?.querySelector('.tl-dot.is-pulsing')).toBeNull();
    expect(firstRowAfter?.querySelector('.tl-line-lower.is-solid')).not.toBeNull();
    expect(listEl.querySelector('li[data-id="2"] .tl-dot.is-pulsing')).not.toBeNull();
  });

  it('cancels editing when user scrolls the edit row outside viewport', () => {
    const { scrollEl, listEl, timeline, onEditStateChange } = createTimelineFixture();
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    timeline.setEntries([{ id: 1, text: '편집중', forDate: '2026-12-24', createdAt: todayIso }]);

    listEl.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    const editRow = listEl.querySelector<HTMLLIElement>('li[data-id="1"]')!;

    vi.spyOn(scrollEl, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 100, 390, 400),
    );
    const editRectSpy = vi
      .spyOn(editRow, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 200, 390, 120));

    // 1回目: 表示範囲内（editWasVisible = true）
    scrollEl.dispatchEvent(new Event('touchstart'));
    scrollEl.dispatchEvent(new Event('scroll'));
    expect(timeline.getEditingId()).toBe(1);

    // 2回目: ビューポート外へスクロール → 編集キャンセル
    editRectSpy.mockReturnValue(new DOMRect(0, -150, 390, 120));
    scrollEl.dispatchEvent(new Event('scroll'));
    expect(timeline.getEditingId()).toBeNull();
    expect(onEditStateChange).toHaveBeenLastCalledWith(null);
  });

  it('scrolls edit box fully into viewport when opening near bottom edge', () => {
    const { scrollEl, listEl, timeline } = createTimelineFixture();
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    timeline.setEntries([{ id: 1, text: '하단 항목', forDate: '2026-12-24', createdAt: todayIso }]);

    const scrollToSpy = vi.fn(({ top }: { top: number }) => {
      scrollEl.scrollTop = top;
    });
    scrollEl.scrollTo = scrollToSpy as unknown as typeof scrollEl.scrollTo;
    scrollEl.scrollTop = 100;

    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    listEl.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    const editRow = listEl.querySelector<HTMLLIElement>('li[data-id="1"]')!;
    vi.spyOn(scrollEl, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 50, 390, 400));
    // 編集ボックスの下端(480)がスクロール領域の下端(450)からはみ出している状態
    vi.spyOn(editRow, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 320, 390, 160));

    rafCallbacks.forEach((cb) => cb(16));
    // 480 - (450 - 16) = 46px だけ下にスクロールして全体を表示する
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 146, behavior: 'smooth' });
    expect(timeline.getEditingId()).toBe(1);

    rafSpy.mockRestore();
  });

  it('deletes editing row only when swiped left past threshold, unwraps on cancel, and repairs connectors', async () => {
    vi.useFakeTimers();
    const { listEl, timeline, onDeleteEdit } = createTimelineFixture();
    const iso1 = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    const iso2 = new Date(2026, 11, 24, 9, 5, 0).toISOString();
    const entry2: NoteEntry = { id: 2, text: '둘째 기록', forDate: '2026-12-24', createdAt: iso2 };
    timeline.setEntries([
      { id: 1, text: '첫 기록', forDate: '2026-12-24', createdAt: iso1 },
      entry2,
    ]);

    const row2 = listEl.querySelector<HTMLLIElement>('li[data-id="2"]')!;
    row2.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    expect(row2.classList.contains('is-editing-row')).toBe(true);

    // キャンセル時に退場アニメーション(is-exiting)を経て元のフラットな行構造へ復元されること
    row2.querySelector<HTMLButtonElement>('.btn-outlined')!.click();
    expect(row2.querySelector('.edit-box')?.classList.contains('is-exiting')).toBe(true);
    vi.advanceTimersByTime(150);
    expect(row2.classList.contains('is-editing-row')).toBe(false);
    expect(row2.querySelector('.row-swipe-bg')).toBeNull();
    expect(row2.querySelector('.tl-row-fg')).toBeNull();

    // 再度編集に入り全幅左スワイプを検証する
    row2.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    const fg = row2.querySelector<HTMLElement>('.tl-row-fg')!;
    const bg = row2.querySelector<HTMLElement>('.row-swipe-bg')!;
    vi.spyOn(fg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 140));

    const makePointer = (type: string, clientX: number, clientY = 100): PointerEvent => {
      const ev = new MouseEvent(type, { bubbles: true, clientX, clientY }) as PointerEvent;
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      return ev;
    };

    // 閾値未満の左スワイプ → 元に戻り削除されない (threshold = 390 * 0.38 = 148.2)
    fg.dispatchEvent(makePointer('pointerdown', 300));
    fg.dispatchEvent(makePointer('pointermove', 220)); // dx = -80
    expect(bg.classList.contains('is-armed')).toBe(false);
    fg.dispatchEvent(makePointer('pointerup', 220));
    expect(onDeleteEdit).not.toHaveBeenCalled();

    // スワイプ解放直後にブラウザが click を出さなくても、次のキャンセルボタン 1 回目タップが無視されないこと
    vi.advanceTimersByTime(10);
    row2.querySelector<HTMLButtonElement>('.btn-outlined')!.click();
    expect(timeline.getEditingId()).toBeNull();
    vi.advanceTimersByTime(150);

    // 再度編集に入って閾値以上の左スワイプ → armed → 離すと削除＆接続線修復
    row2.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    const fg2 = row2.querySelector<HTMLElement>('.tl-row-fg')!;
    const bg2 = row2.querySelector<HTMLElement>('.row-swipe-bg')!;
    vi.spyOn(fg2, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 140));

    fg2.dispatchEvent(makePointer('pointerdown', 340));
    fg2.dispatchEvent(makePointer('pointermove', 160)); // dx = -180
    expect(bg2.classList.contains('is-armed')).toBe(true);
    fg2.dispatchEvent(makePointer('pointerup', 160));

    await vi.advanceTimersByTimeAsync(200);
    expect(onDeleteEdit).toHaveBeenCalledWith(entry2);
    expect(listEl.querySelector('li[data-id="2"]')).toBeNull();

    const remaining = listEl.querySelector('li[data-id="1"]')!;
    expect(remaining.querySelector('.tl-line-lower.is-dotted')).not.toBeNull();
    expect(remaining.querySelector('.tl-dot.is-pulsing')).not.toBeNull();
    vi.useRealTimers();
  });

  it('ends editing on handleKeyboardClosed unless actively swiping to delete', () => {
    const { listEl, timeline, onEditStateChange } = createTimelineFixture();
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    timeline.setEntries([{ id: 1, text: '메모', forDate: '2026-12-24', createdAt: todayIso }]);

    listEl.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    expect(timeline.getEditingId()).toBe(1);

    // スワイプ中にキーボードが閉じても編集は中断されず、textarea 上からのスワイプ開始でもフォーカスが維持される
    const ta = listEl.querySelector<HTMLTextAreaElement>('textarea.edit-textarea')!;
    const mkPtr = (type: string, x: number): PointerEvent => {
      const ev = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 80 }) as PointerEvent;
      Object.defineProperty(ev, 'pointerId', { value: 1 });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      return ev;
    };
    ta.dispatchEvent(mkPtr('pointerdown', 300));
    ta.dispatchEvent(mkPtr('pointermove', 250));
    expect(document.activeElement).toBe(ta);
    timeline.handleKeyboardClosed();
    expect(timeline.getEditingId()).toBe(1);

    // 通常状態でキーボードを直接閉じると編集終了する
    timeline.cancelEdit();
    listEl.querySelector<HTMLButtonElement>('button.is-editable')!.click();
    expect(timeline.getEditingId()).toBe(1);
    timeline.handleKeyboardClosed();
    expect(timeline.getEditingId()).toBeNull();
    expect(onEditStateChange).toHaveBeenLastCalledWith(null);
  });

  it('applies period line-break formatting on edit save and renders existing newlines verbatim', async () => {
    vi.useFakeTimers();
    const { listEl, timeline, onSaveEdit } = createTimelineFixture();
    const todayIso = new Date(2026, 11, 24, 9, 0, 0).toISOString();
    // インポート済みのデータにピリオドが含まれていても表示時に再加工せず、既存改行をそのまま描画する
    timeline.setEntries([
      { id: 1, text: '원래 문장. 그대로\n둘째 줄.', forDate: '2026-12-24', createdAt: todayIso },
    ]);
    const btn = listEl.querySelector<HTMLButtonElement>('button.is-editable')!;
    expect(btn.textContent).toBe('원래 문장. 그대로\n둘째 줄.');

    // 編集保存時はピリオド基準で改行を挿入し、退場アニメーション完了後にテキスト表示へ戻る
    btn.click();
    const ta = listEl.querySelector<HTMLTextAreaElement>('textarea.edit-textarea')!;
    ta.value = '수정 첫째. 수정 둘째.';
    listEl.querySelector<HTMLButtonElement>('.btn-filled')!.click();
    await Promise.resolve();

    expect(onSaveEdit).toHaveBeenCalledWith(1, '수정 첫째.\n수정 둘째.');
    expect(listEl.querySelector('.edit-box')?.classList.contains('is-exiting')).toBe(true);
    vi.advanceTimersByTime(150);
    expect(listEl.querySelector<HTMLElement>('.tl-text')?.textContent).toBe('수정 첫째.\n수정 둘째.');
    vi.useRealTimers();
  });
});
