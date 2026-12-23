import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, backup, restore, type Entry } from "./api";
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const pad = (n: number) => String(n).padStart(2, "0");

function toDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateStr(value: string): Date {
  const [y = 1970, m = 1, d = 1] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Calendar day (YYYY-MM-DD) of an instant in Asia/Tokyo — the server's edit window. */
function dayInTokyo(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "12월 23일 16:06에 추가" — with the year when it differs from the entry's day. */
function addedLabel(entry: Entry): string {
  const added = new Date(entry.createdAt);
  const forYear = parseDateStr(entry.forDate).getFullYear();
  const yearPart =
    added.getFullYear() !== forYear ? `${added.getFullYear()}년 ` : "";
  return `${yearPart}${added.getMonth() + 1}월 ${added.getDate()}일 ${formatTime(entry.createdAt)}에 추가`;
}

export function App() {
  const queryClient = useQueryClient();
  const today = toDateStr(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const now = new Date();
  const [cal, setCal] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dayQuery = useQuery({
    queryKey: ["day", selectedDate],
    queryFn: () => api.getDay({ date: selectedDate }),
  });
  const monthQuery = useQuery({
    queryKey: ["month", cal.year, cal.month],
    queryFn: () => api.getMonthCounts({ year: cal.year, month: cal.month }),
    enabled: calendarOpen,
  });
  // Header tap asks the calendar scroller to glide back to this month.
  const [scrollRequest, setScrollRequest] = useState<{
    year: number;
    month: number;
    nonce: number;
  } | null>(null);

  // Grow the box with the thought, up to a point.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const add = useMutation({
    mutationFn: (value: string) =>
      api.addEntry({ text: value, forDate: selectedDate }),
    onSuccess: () => {
      setText("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["day", selectedDate] });
      void queryClient.invalidateQueries({ queryKey: ["month"] });
      void queryClient.invalidateQueries({ queryKey: ["countsRange"] });
      textareaRef.current?.focus({ preventScroll: true });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : "저장에 실패했습니다."),
  });

  const update = useMutation({
    mutationFn: (args: { id: number; text: string }) =>
      api.updateEntry({ id: args.id, text: args.text }),
    onSuccess: () => {
      setEditingId(null);
      setEditError(null);
      void queryClient.invalidateQueries({ queryKey: ["day", selectedDate] });
    },
    onError: (err) =>
      setEditError(err instanceof Error ? err.message : "수정에 실패했습니다."),
  });

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditText(entry.text);
    setEditError(null);
  };

  const saveEdit = () => {
    if (editingId === null || update.isPending) return;
    if (!editText.trim()) {
      setEditError("내용을 입력해 주세요.");
      return;
    }
    update.mutate({ id: editingId, text: editText.trim() });
  };

  const submit = () => {
    if (add.isPending) return;
    if (!text.trim()) {
      setError("내용을 입력해 주세요.");
      textareaRef.current?.focus({ preventScroll: true });
      return;
    }
    add.mutate(text.trim());
  };

  // 変換候補の確定では保存しない。
  const saveOnEnter = (
    event: KeyboardEvent<HTMLTextAreaElement>,
    save: () => void,
  ) => {
    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    event.preventDefault();
    if (!event.repeat) save();
  };

  const selectDate = (date: string) => {
    setEditingId(null);
    setEditError(null);
    if (date !== selectedDate) {
      setText("");
      setError(null);
    }
    setSelectedDate(date);
  };

  const selected = parseDateStr(selectedDate);
  const isToday = selectedDate === today;

  const entries = dayQuery.data?.entries ?? [];

  // Chat-style timeline: oldest at the top, newest at the bottom. Opening a
  // day lands on its newest entry, and saving scrolls the new one into view.
  // Editing an entry (same count) does not move the scroll position.
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSeenRef = useRef<{ date: string; count: number } | null>(null);

  const settings = useRef<HTMLDialogElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const calendarRef = useRef<HTMLDivElement>(null);
  const listHeight = useRef(0);

  // 키보드가 열렸을 때만 visualViewport 높이에 맞춰 화면을 줄인다.
  // 닫혔을 때는 CSS의 inset: 0이 화면 전체를 채우게 둔다.
  // visualViewport.height를 항상 쓰면 iOS에서 실제 화면보다
  // safe-area-top만큼 짧게 잡혀 입력 바 밑에 빈 여백이 생긴다.
  useLayoutEffect(() => {
    const screen = screenRef.current!;
    const viewport = window.visualViewport;
    const sync = () => {
      if (viewport && viewport.scale !== 1) return;
      const height = viewport?.height ?? window.innerHeight;
      const reduced = height < window.innerHeight;
      if (reduced) {
        screen.style.height = height + "px";
        screen.style.top = (viewport?.offsetTop ?? 0) + "px";
      } else {
        screen.style.height = "";
        screen.style.top = "";
      }
      const opening = reduced && !screen.hasAttribute("data-reduced");
      screen.toggleAttribute("data-reduced", reduced);
      const debug = document.getElementById("vp-debug");
      if (debug) {
        const rect = screen.getBoundingClientRect();
        const composer = screen.querySelector(".note-composer");
        const composerBottom = composer?.getBoundingClientRect().bottom ?? 0;
        const probe = (unit: string) => {
          const el = document.createElement("div");
          el.style.cssText = `position:fixed;height:100${unit};visibility:hidden`;
          document.body.append(el);
          const h = el.offsetHeight;
          el.remove();
          return h;
        };
        debug.textContent =
          `in${window.innerHeight} vv${Math.round(height)}/${Math.round(viewport?.offsetTop ?? 0)} ` +
          `doc${document.documentElement.clientHeight} scr${Math.round(rect.height)}/${Math.round(rect.bottom)} ` +
          `cmp${Math.round(composerBottom)} pb${getComputedStyle(screen).paddingBottom} ` +
          `sh${window.screen.height} lvh${probe("lvh")} dvh${probe("dvh")} ` +
          `sa${matchMedia("(display-mode: standalone)").matches ? 1 : 0}`;
      }
      if (opening && document.activeElement === textareaRef.current) {
        const list = scrollRef.current!;
        list.scrollTop = Math.max(
          list.scrollTop,
          calendarRef.current?.offsetHeight ?? 0,
        );
      }
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  // カレンダーを明示的に開いた時と日付を選んだ時は月表示を維持する。
  useLayoutEffect(() => {
    if (calendarOpen) {
      followLatest.current = false;
      scrollRef.current!.scrollTop = 0;
    }
  }, [calendarOpen, selectedDate]);

  // 最新行を読んでいる場合のみ、入力欄やカレンダーの高さ変更に追従する。
  useLayoutEffect(() => {
    const list = scrollRef.current!;
    const observer = new ResizeObserver(() => {
      listHeight.current = list.clientHeight;
      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement && list.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      } else if (followLatest.current) {
        list.scrollTop = list.scrollHeight;
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!dayQuery.data) return;
    const el = scrollRef.current;
    const last = lastSeenRef.current;
    const sameDay = last?.date === selectedDate;
    if (el && (sameDay ? entries.length > (last?.count ?? 0) : !calendarOpen)) {
      followLatest.current = true;
      el.scrollTo({
        top: el.scrollHeight,
        behavior: sameDay ? "smooth" : "auto",
      });
    }
    lastSeenRef.current = { date: selectedDate, count: entries.length };
  }, [selectedDate, entries.length, dayQuery.data, calendarOpen]);

  return (
    <div
      ref={screenRef}
      className="note-screen bg-[var(--bg)] px-4 text-[var(--text)]"
    >
      <div id="vp-debug" className="shrink-0 font-mono text-[10px] text-[var(--accent)]" />
      <div className="flex shrink-0 items-center justify-between pt-4">
        {!calendarOpen ? (
          <span className="text-sm text-[var(--dim)]">
            <span className="font-mono tracking-wide">
              {selectedDate.replaceAll("-", ".")}
            </span>{" "}
            {WEEKDAYS[selected.getDay()] ?? ""}요일
            {dayQuery.data && ` · ${entries.length}건`}
          </span>
        ) : (
          <button
            type="button"
            aria-label="이번 달로 돌아가기"
            onClick={() => {
              const current = {
                year: now.getFullYear(),
                month: now.getMonth() + 1,
              };
              setCal(current);
              setScrollRequest({ ...current, nonce: Date.now() });
            }}
            className="py-1 text-left text-sm text-[var(--dim)]"
          >
            <span className="font-mono tracking-wide">
              {cal.year}.{pad(cal.month)}
            </span>
            {monthQuery.data &&
              ` · ${monthQuery.data.counts.reduce((sum, row) => sum + row.count, 0)}건`}
          </button>
        )}

        <div className="flex items-center gap-2">
          <button
            aria-label="백업 및 복원"
            className="w-9 h-10"
            onClick={() => settings.current?.showModal()}
          >
            <svg aria-hidden="true" className="mx-auto" width="18" height="16" viewBox="0 0 18 16" fill="currentColor">
              <circle cx="4" cy="8" r="1.7" />
              <circle cx="9" cy="8" r="1.7" />
              <circle cx="14" cy="8" r="1.7" />
            </svg>
          </button>
          <dialog
            ref={settings}
            className="m-auto w-80 rounded-2xl bg-[var(--surface)] text-[var(--text)] p-6 backdrop:bg-black/40"
          >
            <div className="flex justify-between items-center">
              <strong>여백</strong>
              <button onClick={() => settings.current?.close()}>닫기</button>
            </div>
            <p className="text-sm my-4">
              기록은 이 기기에만 저장됩니다. 앱이나 사이트 데이터를 삭제하기
              전에 백업해 주세요. JSON 파일은 암호화되지 않습니다.
            </p>
            <button
              className="block py-2"
              onClick={() =>
                backup().catch(() => alert("백업에 실패했습니다."))
              }
            >
              JSON 백업
            </button>
            <label className="block py-2 cursor-pointer">
              JSON 복원
              <input
                type="file"
                className="sr-only"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    const count = await restore(file);
                    if (count !== undefined) {
                      await queryClient.invalidateQueries();
                      alert(count + "건을 추가했습니다.");
                    }
                  } catch {
                    alert(
                      "복원하지 못했습니다. 여백 백업 파일과 저장 공간을 확인해 주세요.",
                    );
                  }
                }}
              />
            </label>
          </dialog>
          <button
            type="button"
            aria-expanded={calendarOpen}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm aria-expanded:bg-[var(--text)] aria-expanded:text-[var(--bg)]"
            onClick={() => {
              if (!calendarOpen) {
                if (document.activeElement instanceof HTMLTextAreaElement)
                  document.activeElement.blur();
                setCal({
                  year: selected.getFullYear(),
                  month: selected.getMonth() + 1,
                });
                setScrollRequest(null);
              }
              setCalendarOpen(!calendarOpen);
            }}
          >
            캘린더
          </button>
        </div>
      </div>
      <div className="note-composer flex items-center gap-2 order-3 mt-2 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
        <textarea
          ref={textareaRef}
          aria-label="여백 입력"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(event) => saveOnEnter(event, submit)}
          enterKeyHint="send"
          rows={1}
          autoFocus
          placeholder={
            isToday
              ? "지금 떠오르는 생각을 적어 주세요."
              : `${selected.getMonth() + 1}월 ${selected.getDate()}일의 기록을 적어 주세요.`
          }
          className="w-full resize-none bg-transparent min-w-0 text-base leading-7 outline-none placeholder:text-[var(--dim)]"
        />
        <button
          type="button"
          aria-label={add.isPending ? "저장 중" : "저장"}
          onClick={submit}
          // Keep focus (and the keyboard) on the input box: tapping
          // the button must not blur the textarea.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          disabled={add.isPending}
          className={`grid size-11 shrink-0 place-items-center rounded-full transition-opacity ${
            text.trim()
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "bg-[var(--border)] text-[var(--dim)]"
          } ${add.isPending ? "opacity-60" : ""}`}
        >
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 5v7a2 2 0 0 1-2 2H4m5-5-5 5 5 5" />
          </svg>
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="order-3 text-left text-sm text-[var(--accent)]"
        >
          {error}
        </p>
      )}

      <div
        ref={scrollRef}
        onScroll={({ currentTarget: list }) => {
          // 高さ変更時に発生する自動スクロールは読み位置の変更とみなさない。
          if (list.clientHeight !== listHeight.current) return;
          followLatest.current =
            list.scrollHeight - list.clientHeight - list.scrollTop <= 2;
        }}
        aria-label="그날의 기록"
        className="order-2 min-h-0 flex-1 overflow-y-auto overscroll-contain mt-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {calendarOpen && (
          <div className="flow-root" ref={calendarRef}>
            <CalendarView
              cal={cal}
              setCal={setCal}
              today={today}
              selectedDate={selectedDate}
              scrollRequest={scrollRequest}
              onSelect={selectDate}
            />
          </div>
        )}
        <div className="relative min-h-full pb-4 pt-2 text-left">
          {entries.length > 0 && (
            <div
              aria-hidden
              className="absolute top-1 bottom-1 left-14 w-px bg-[var(--accent)] opacity-25"
            />
          )}
          {dayQuery.isPending ? (
            <p className="py-10 text-left text-[var(--dim)]">불러오는 중…</p>
          ) : dayQuery.isError ? (
            <div className="py-10 text-left">
              <p className="text-[var(--dim)]">기록을 불러오지 못했습니다.</p>
              <button
                type="button"
                onClick={() => void dayQuery.refetch()}
                className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-medium"
              >
                다시 시도
              </button>
            </div>
          ) : entries.length === 0 ? (
            <p className="pt-3 text-left text-[var(--dim)]">
              아직 기록이 없습니다.
            </p>
          ) : (
            <ol>
              {entries.map((entry) => {
                const writtenDay = toDateStr(new Date(entry.createdAt));
                const addedAnotherDay = writtenDay !== entry.forDate;
                // Only today's writing can be edited — including a
                // backfill added today. Older entries stay as dumped.
                // The server enforces the same Asia/Tokyo day window.
                const canEdit =
                  dayInTokyo(new Date(entry.createdAt)) ===
                  dayInTokyo(new Date());
                const isEditing = editingId === entry.id;
                return (
                  <li
                    key={entry.id}
                    className="grid grid-cols-[3rem_1rem_1fr] gap-x-0"
                  >
                    <span className="pt-1 pr-2 text-right font-mono text-xs text-[var(--dim)]">
                      {formatTime(entry.createdAt)}
                    </span>
                    <span
                      aria-hidden
                      className="relative z-10 mx-auto mt-[7px] h-[7px] w-[7px] rounded-full bg-[var(--accent)]"
                    />
                    <div className="min-w-0 pb-3 pl-2">
                      {isEditing ? (
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                          <textarea
                            aria-label="기록 수정"
                            value={editText}
                            onChange={(event) => {
                              setEditText(event.target.value);
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(event) => saveOnEnter(event, saveEdit)}
                            enterKeyHint="send"
                            rows={3}
                            autoFocus
                            className="w-full resize-none bg-transparent text-base leading-7 outline-none"
                          />
                          {editError && (
                            <p
                              role="alert"
                              className="mt-1 text-sm text-[var(--accent)]"
                            >
                              {editError}
                            </p>
                          )}
                          <div className="mt-2 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditError(null);
                              }}
                              className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm font-medium"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              onClick={saveEdit}
                              disabled={update.isPending}
                              className={`rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-[var(--on-accent)] ${
                                update.isPending ? "opacity-60" : ""
                              }`}
                            >
                              {update.isPending ? "저장 중…" : "저장"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {canEdit ? (
                            <button
                              type="button"
                              aria-label={`기록 수정: ${entry.text.slice(0, 30)}`}
                              onClick={() => startEdit(entry)}
                              className="block w-full text-left text-base leading-7 break-words whitespace-pre-wrap"
                            >
                              {entry.text}
                            </button>
                          ) : (
                            <p className="text-base leading-7 break-words whitespace-pre-wrap">
                              {entry.text}
                            </p>
                          )}
                          {addedAnotherDay && (
                            <span className="mt-1 inline-block rounded border border-[var(--accent)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] opacity-80">
                              {addedLabel(entry)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

type MonthRef = { year: number; month: number };

const addMonths = (m: MonthRef, delta: number): MonthRef => {
  const d = new Date(m.year, m.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};
const diffMonths = (a: MonthRef, b: MonthRef) =>
  (a.year - b.year) * 12 + (a.month - b.month);
const monthKey = (m: MonthRef) => `${m.year}-${pad(m.month)}`;

// How many months are rendered on each side of the window center. Scrolling
// near an edge recenters the window, so the calendar feels endless.
const WINDOW_RADIUS = 12;

/**
 * A continuous, horizontally scrolling calendar: neighbouring months are
 * rendered side by side, so dragging shows two months at once and releasing
 * snaps to the nearest one (scroll-snap). The header month follows the
 * scroll position.
 */
function CalendarView({
  cal,
  setCal,
  today,
  selectedDate,
  scrollRequest,
  onSelect,
}: {
  cal: MonthRef;
  setCal: (cal: MonthRef) => void;
  today: string;
  selectedDate: string;
  scrollRequest: { year: number; month: number; nonce: number } | null;
  onSelect: (date: string) => void;
}) {
  const [windowCenter, setWindowCenter] = useState<MonthRef>(cal);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const downScrollLeftRef = useRef(0);
  const pendingAdjustRef = useRef(0);

  const months = Array.from({ length: WINDOW_RADIUS * 2 + 1 }, (_, i) =>
    addMonths(windowCenter, i - WINDOW_RADIUS),
  );
  const rangeFrom = `${monthKey(months[0] ?? windowCenter)}-01`;
  const rangeTo = `${monthKey(addMonths(windowCenter, WINDOW_RADIUS + 1))}-01`;
  const rangeQuery = useQuery({
    queryKey: ["countsRange", rangeFrom, rangeTo],
    queryFn: () => api.getRangeCounts({ from: rangeFrom, to: rangeTo }),
  });
  const countByDate = new Map(
    (rangeQuery.data?.counts ?? []).map((row) => [row.date, row.count]),
  );

  const indexOf = (m: MonthRef) => diffMonths(m, windowCenter) + WINDOW_RADIUS;

  // Land on the current month when the calendar first opens.
  const didInitRef = useRef(false);
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || didInitRef.current) return;
    didInitRef.current = true;
    el.scrollLeft = indexOf(cal) * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a window recenter, shift the scroll position by the same number of
  // panels so the visible month does not move.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || pendingAdjustRef.current === 0) return;
    el.scrollLeft += pendingAdjustRef.current * el.clientWidth;
    pendingAdjustRef.current = 0;
  }, [windowCenter]);

  // Header tap: glide back to the requested month.
  useEffect(() => {
    if (!scrollRequest) return;
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({
      left: indexOf(scrollRequest) * el.clientWidth,
      behavior: "smooth",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollRequest]);

  const onScroll = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (!el || el.clientWidth === 0) return;
      const idx = Math.round(el.scrollLeft / el.clientWidth);
      const month = months[idx];
      if (!month) return;
      if (diffMonths(month, cal) !== 0) setCal(month);
      // Recenter before the user reaches the edge of the rendered window.
      if (idx <= 2 || idx >= months.length - 3) {
        pendingAdjustRef.current = -diffMonths(month, windowCenter);
        setWindowCenter(month);
      }
    });
  };

  const selectDay = (dateStr: string) => {
    // A drag that ends on a date must not open that date: if the scroller
    // actually moved since the finger went down, it was a drag, not a tap.
    const el = scrollerRef.current;
    if (el && Math.abs(el.scrollLeft - downScrollLeftRef.current) > 8) return;
    onSelect(dateStr);
  };

  return (
    <div className="flex flex-col">
      <div className="mt-4 grid shrink-0 grid-cols-7 text-center">
        {WEEKDAYS.map((day, i) => (
          <span
            key={day}
            className={`pb-2 text-xs font-semibold ${
              i === 0 ? "text-[var(--accent)]" : "text-[var(--dim)]"
            }`}
          >
            {day}
          </span>
        ))}
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        onPointerDownCapture={() => {
          downScrollLeftRef.current = scrollerRef.current?.scrollLeft ?? 0;
        }}
        aria-label="캘린더"
        className="flex shrink-0 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {months.map((month) => (
          <MonthPanel
            key={monthKey(month)}
            month={month}
            today={today}
            selectedDate={selectedDate}
            countByDate={countByDate}
            onSelect={selectDay}
          />
        ))}
      </div>

      {rangeQuery.isError ? (
        <div className="py-6 text-left">
          <p className="text-[var(--dim)]">건수를 불러오지 못했습니다.</p>
          <button
            type="button"
            onClick={() => void rangeQuery.refetch()}
            className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-medium"
          >
            다시 시도
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MonthPanel({
  month,
  today,
  selectedDate,
  countByDate,
  onSelect,
}: {
  month: MonthRef;
  today: string;
  selectedDate: string;
  countByDate: Map<string, number>;
  onSelect: (date: string) => void;
}) {
  const firstWeekday = new Date(month.year, month.month - 1, 1).getDay();
  const daysInMonth = new Date(month.year, month.month, 0).getDate();
  // Always six weeks so every panel is the same height while scrolling.
  const cells: (number | null)[] = Array.from({ length: 42 }, (_, i) => {
    const day = i - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  return (
    <div
      className="w-full shrink-0 snap-start"
      aria-label={`${month.year}년 ${month.month}월`}
    >
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day === null)
            return <span key={`empty-${i}`} aria-hidden className="h-11" />;
          const dateStr = `${month.year}-${pad(month.month)}-${pad(day)}`;
          const count = countByDate.get(dateStr) ?? 0;
          const isSelected = dateStr === selectedDate;
          const isTodayCell = dateStr === today;
          const isFuture = dateStr > today;
          return (
            <button
              key={dateStr}
              type="button"
              aria-label={`${month.month}월 ${day}일${count > 0 ? `, ${count}건` : ""}`}
              aria-current={isTodayCell ? "date" : undefined}
              onClick={() => onSelect(dateStr)}
              className={`flex h-11 flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                isSelected
                  ? "bg-[var(--text)] text-[var(--bg)]"
                  : isTodayCell
                    ? "ring-1 ring-[var(--accent)] ring-inset"
                    : ""
              }`}
            >
              <span
                className={`text-base leading-none ${
                  isTodayCell && !isSelected
                    ? "font-bold text-[var(--accent)]"
                    : isFuture && !isSelected
                      ? "text-[var(--dim)]"
                      : "font-medium"
                }`}
              >
                {day}
              </span>
              {count > 0 ? (
                <span className="rounded-full bg-[var(--accent)] px-1.5 py-px font-mono text-[11px] leading-tight font-semibold text-[var(--on-accent)]">
                  {count}
                </span>
              ) : (
                <span aria-hidden className="h-[17px]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
