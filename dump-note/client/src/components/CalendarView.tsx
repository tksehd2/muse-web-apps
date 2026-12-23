import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import {
  WEEKDAYS,
  addMonths,
  diffMonths,
  monthKey,
  pad,
  type MonthRef,
} from "../lib/date";

// 양쪽으로 렌더링하는 달 수. 가장자리에 닿기 전에 창을 다시 맞춰
// 캘린더가 끝없이 이어지는 것처럼 보이게 한다.
const WINDOW_RADIUS = 12;

/**
 * 옆 달이 나란히 렌더링되는 가로 스크롤 캘린더.
 * 드래그하면 두 달이 같이 보이고, 놓으면 가장 가까운 달에 붙는다.
 * 헤더의 년월은 스크롤 위치를 따라간다.
 */
export function CalendarView({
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

  // 처음 열릴 때 현재 달에 맞춘다.
  const didInitRef = useRef(false);
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || didInitRef.current) return;
    didInitRef.current = true;
    el.scrollLeft = indexOf(cal) * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 창을 다시 맞춘 뒤에는 보이는 달이 움직이지 않도록
  // 스크롤 위치를 같은 패널 수만큼 옮긴다.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || pendingAdjustRef.current === 0) return;
    el.scrollLeft += pendingAdjustRef.current * el.clientWidth;
    pendingAdjustRef.current = 0;
  }, [windowCenter]);

  // 헤더를 누르면 요청한 달로 부드럽게 돌아간다.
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
      // 렌더링된 창의 가장자리에 닿기 전에 다시 맞춘다.
      if (idx <= 2 || idx >= months.length - 3) {
        pendingAdjustRef.current = -diffMonths(month, windowCenter);
        setWindowCenter(month);
      }
    });
  };

  const selectDay = (dateStr: string) => {
    // 드래그가 날짜 위에서 끝나도 그 날짜를 열면 안 된다.
    // 손가락을 댄 뒤 스크롤이 움직였으면 탭이 아니라 드래그다.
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
  // 스크롤 중 높이가 변하지 않도록 항상 6주로 맞춘다.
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
