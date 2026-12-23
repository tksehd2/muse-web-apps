import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OneScreen, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Entry = ApiResponse<typeof api, "getDay">["entries"][number];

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
  const yearPart = added.getFullYear() !== forYear ? `${added.getFullYear()}년 ` : "";
  return `${yearPart}${added.getMonth() + 1}월 ${added.getDate()}일 ${formatTime(entry.createdAt)}에 추가`;
}

export function App() {
  const queryClient = useQueryClient();
  const today = toDateStr(new Date());
  const [view, setView] = useState<"day" | "calendar">("day");
  const [selectedDate, setSelectedDate] = useState(today);
  const now = new Date();
  const [cal, setCal] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Phones have no Shift+Enter: on a coarse (touch) pointer, Enter is a
  // newline and saving is the 던지기 button. Desktop keeps Enter-to-save.
  const [isTouch, setIsTouch] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)");
    const onChange = (event: MediaQueryListEvent) => setIsTouch(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const dayQuery = useQuery({
    queryKey: ["day", selectedDate],
    queryFn: () => api.getDay({ date: selectedDate }),
  });
  const monthQuery = useQuery({
    queryKey: ["month", cal.year, cal.month],
    queryFn: () => api.getMonthCounts({ year: cal.year, month: cal.month }),
    enabled: view === "calendar",
  });
  // Header tap asks the calendar scroller to glide back to this month.
  const [scrollRequest, setScrollRequest] = useState<{
    year: number;
    month: number;
    nonce: number;
  } | null>(null);

  // Open ready to type: focus the box on mount and whenever the day view
  // (re)appears, so the keyboard comes up with it.
  useEffect(() => {
    if (view !== "day") return;
    const timer = setTimeout(
      () => textareaRef.current?.focus({ preventScroll: true }),
      60,
    );
    return () => clearTimeout(timer);
  }, [view, selectedDate]);

  // Grow the box with the thought, up to a point.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text, view]);

  const add = useMutation({
    mutationFn: (value: string) => api.addEntry({ text: value, forDate: selectedDate }),
    onSuccess: () => {
      setText("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["day", selectedDate] });
      void queryClient.invalidateQueries({ queryKey: ["month"] });
      void queryClient.invalidateQueries({ queryKey: ["countsRange"] });
      textareaRef.current?.focus({ preventScroll: true });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "저장에 실패했어."),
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
      setEditError(err instanceof Error ? err.message : "수정에 실패했어."),
  });

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditText(entry.text);
    setEditError(null);
  };

  const saveEdit = () => {
    if (editingId === null || update.isPending) return;
    if (!editText.trim()) {
      setEditError("적은 게 없어. 지우려면 취소를 눌러.");
      return;
    }
    update.mutate({ id: editingId, text: editText.trim() });
  };

  const submit = () => {
    if (add.isPending) return;
    if (!text.trim()) {
      setError("적은 게 없어. 뭐든 던져봐.");
      textareaRef.current?.focus({ preventScroll: true });
      return;
    }
    add.mutate(text.trim());
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isTouch) return; // Enter inserts a newline; save with the button.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const selectDate = (date: string) => {
    setEditingId(null);
    setEditError(null);
    if (date !== selectedDate) {
      setText("");
      setError(null);
    }
    setSelectedDate(date);
    setView("day");
  };

  const selected = parseDateStr(selectedDate);
  const isToday = selectedDate === today;
  const isPast = selectedDate < today;
  const entries = dayQuery.data?.entries ?? [];

  // Chat-style timeline: oldest at the top, newest at the bottom. Opening a
  // day lands on its newest entry, and saving scrolls the new one into view.
  // Editing an entry (same count) does not move the scroll position.
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSeenRef = useRef<{ date: string; count: number } | null>(null);

  // The host shell reports its header and bottom bar (tab bar, and the
  // keyboard while it is up) through CSS variables, and OneScreen sizes the
  // column to end right above that bar. Manual viewport math double-counts
  // the header inside the shell's webview and leaves a gap, so the layout
  // defers to OneScreen; focus only toggles the composer's flush bar style.
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // How much of the layout viewport the keyboard covers, from visualViewport:
  // innerHeight - vv.height - vv.offsetTop. The composer is lifted by this
  // much so it sits right above the keyboard instead of hiding behind it.
  const [kbInset, setKbInset] = useState(0);
  useEffect(() => {
    if (!keyboardOpen) {
      setKbInset(0);
      return;
    }
    const measure = () => {
      const vv = window.visualViewport;
      if (vv) {
        // OneScreen already ends --bottom-padding above the layout bottom,
        // so subtract that or the composer floats that far above the keys.
        const bottomPadding = Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            "--bottom-padding",
          ),
        );
        setKbInset(
          Math.max(
            0,
            Math.round(
              window.innerHeight -
                vv.height -
                vv.offsetTop -
                (Number.isFinite(bottomPadding) ? bottomPadding : 0),
            ),
          ),
        );
      }
      const generated = document.querySelector("[data-generated-space-root]");
      // The webview pans/scrolls the page to the focused box, pushing the
      // header and timeline off the top. Pin the page back to the top; the
      // timeline has its own internal scroller.
      if (generated && generated.scrollTop > 0) generated.scrollTop = 0;
      if (window.scrollY > 0) window.scrollTo(0, 0);
    };
    measure();
    const timer = setInterval(measure, 400);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      clearInterval(timer);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [keyboardOpen]);

  // Keep the newest entry in view when the keyboard squeezes the timeline.
  useEffect(() => {
    if (!keyboardOpen) return;
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [keyboardOpen]);
  useEffect(() => {
    if (view !== "day" || !dayQuery.data) return;
    const el = scrollRef.current;
    const last = lastSeenRef.current;
    const sameDay = last?.date === selectedDate;
    if (el && (!sameDay || entries.length > (last?.count ?? 0))) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: sameDay ? "smooth" : "auto",
      });
    }
    lastSeenRef.current = { date: selectedDate, count: entries.length };
  }, [view, selectedDate, entries.length, dayQuery.data]);

  return (
    <>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <OneScreen className="bg-[var(--bg)] px-4 text-[var(--text)]">
        {/* Top row: where you are + view switch */}
        <div className="flex shrink-0 items-center justify-between pt-4">
          {view === "day" ? (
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
          <div
            className="flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
            role="group"
            aria-label="보기 전환"
          >
            {(
              [
                ["day", "타임라인"],
                ["calendar", "캘린더"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  view === value
                    ? "bg-[var(--text)] text-[var(--bg)]"
                    : "text-[var(--dim)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {view === "day" ? (
          <>
            {!isToday && (
              <div className="order-1 mt-3 flex shrink-0 items-center gap-3">
                <p className="text-sm text-[var(--accent)]">
                  {isPast ? "지난 날짜에 덧붙이는 중" : "앞 날짜에 미리 적어두는 중"} —
                  추가한 날짜와 시각이 같이 찍혀.
                </p>
                <button
                  type="button"
                  onClick={() => selectDate(today)}
                  className="ml-auto shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm font-medium"
                >
                  오늘로
                </button>
              </div>
            )}

            {/* Composer: pinned to the bottom, chat-style. With the keyboard
                open it becomes a full-bleed bar flush against the keyboard,
                no gap and no safe-area padding (the keyboard covers it). */}
            <div
              style={
                keyboardOpen && kbInset > 0
                  ? { marginBottom: kbInset }
                  : undefined
              }
              className={
                keyboardOpen
                  ? "order-3 -mx-4 mt-2 shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 pt-2 pb-1"
                  : "order-3 mt-2 mb-3 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_2px_16px_rgba(0,0,0,0.06)]"
              }
            >
              <textarea
                {...FIELDS.addEntry.text}
                ref={textareaRef}
                aria-label="덤프 입력"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={onKeyDown}
                onFocus={() => {
                  if (isTouch) setKeyboardOpen(true);
                }}
                onBlur={() => setKeyboardOpen(false)}
                enterKeyHint={isTouch ? "enter" : "send"}
                rows={2}
                autoFocus
                placeholder={
                  isToday
                    ? "머릿속에 있는 거, 그냥 던져"
                    : `${selected.getMonth() + 1}월 ${selected.getDate()}일에 덧붙이기`
                }
                className="w-full resize-none bg-transparent text-lg leading-7 outline-none placeholder:text-[var(--dim)]"
              />
              <div className="mt-1 flex items-center gap-3">
                {error ? (
                  <p role="alert" className="text-sm text-[var(--accent)]">
                    {error}
                  </p>
                ) : (
                  <p className="text-sm text-[var(--dim)]">
                    {isTouch
                      ? "Enter는 줄바꿈 · 저장은 던지기"
                      : "Enter 저장 · Shift+Enter 줄바꿈"}
                  </p>
                )}
                <button
                  type="button"
                  onClick={submit}
                  // Keep focus (and the keyboard) on the input box: tapping
                  // the button must not blur the textarea.
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  disabled={add.isPending}
                  className={`ml-auto shrink-0 rounded-full px-5 py-2 text-base font-semibold whitespace-nowrap transition-opacity ${
                    text.trim()
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "bg-[var(--border)] text-[var(--dim)]"
                  } ${add.isPending ? "opacity-60" : ""}`}
                >
                  {add.isPending ? "던지는 중…" : "던지기"}
                </button>
              </div>
            </div>

            {/* Timeline: scrolls between the heading and the composer */}
            <OneScreen.Fill
              scroll
              aria-label="그날의 기록"
              className="order-2 mt-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div
                ref={(el) => {
                  // The Fill is the scroller; keep a handle on it for
                  // scroll-to-newest.
                  scrollRef.current = el?.parentElement as HTMLDivElement | null;
                }}
                className="relative pb-4"
              >
                <div
                  aria-hidden
                  className="absolute top-1 bottom-1 left-14 w-px bg-[var(--accent)] opacity-25"
                />
              {dayQuery.isPending ? (
                <p className="py-10 text-center text-[var(--dim)]">불러오는 중…</p>
              ) : dayQuery.isError ? (
                <div className="py-10 text-center">
                  <p className="text-[var(--dim)]">기록을 불러오지 못했어.</p>
                  <button
                    type="button"
                    onClick={() => void dayQuery.refetch()}
                    className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-medium"
                  >
                    다시 시도
                  </button>
                </div>
              ) : entries.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-lg font-medium">아직 아무것도 없어.</p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    정리하지 말고, 아래에 그냥 던져봐.
                  </p>
                </div>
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
                                {...FIELDS.updateEntry.text}
                                aria-label="기록 수정"
                                value={editText}
                                onChange={(event) => {
                                  setEditText(event.target.value);
                                  if (editError) setEditError(null);
                                }}
                                onKeyDown={(event) => {
                                  if (
                                    event.key === "Enter" &&
                                    (event.metaKey || event.ctrlKey) &&
                                    !event.nativeEvent.isComposing
                                  ) {
                                    event.preventDefault();
                                    saveEdit();
                                  }
                                }}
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
            </OneScreen.Fill>
          </>
        ) : (
          <OneScreen.Fill className="pb-8">
            <CalendarView
              cal={cal}
              setCal={setCal}
              today={today}
              selectedDate={selectedDate}
              scrollRequest={scrollRequest}
              onSelect={selectDate}
            />
          </OneScreen.Fill>
        )}
      </OneScreen>
    </>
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
    <div className="flex h-full flex-col">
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
        <div className="py-6 text-center">
          <p className="text-[var(--dim)]">건수를 불러오지 못했어.</p>
          <button
            type="button"
            onClick={() => void rangeQuery.refetch()}
            className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-medium"
          >
            다시 시도
          </button>
        </div>
      ) : (
        <p className="mt-6 text-center text-sm text-[var(--dim)]">
          좌우로 밀면 달이 넘어가고, 날짜를 누르면 그날 기록이 열려.
        </p>
      )}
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
          if (day === null) return <span key={`empty-${i}`} aria-hidden className="h-14" />;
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
              className={`flex h-14 flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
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
