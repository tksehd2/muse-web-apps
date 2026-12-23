import type { RefObject } from "react";
import { WEEKDAYS, pad, parseDateStr, type MonthRef } from "../lib/date";

export function Header({
  calendarOpen,
  selectedDate,
  entryCount,
  cal,
  monthCount,
  settingsRef,
  onToggleCalendar,
  onGoThisMonth,
  onBackup,
  onRestore,
}: {
  calendarOpen: boolean;
  selectedDate: string;
  entryCount: number | null;
  cal: MonthRef;
  monthCount: number | null;
  settingsRef: RefObject<HTMLDialogElement | null>;
  onToggleCalendar: () => void;
  onGoThisMonth: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
}) {
  const selected = parseDateStr(selectedDate);
  return (
    <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between bg-[var(--bg)] pt-[max(1rem,env(safe-area-inset-top))] pb-2">
      {!calendarOpen ? (
        <span className="text-sm text-[var(--dim)]">
          <span className="font-mono tracking-wide">
            {selectedDate.replaceAll("-", ".")}
          </span>{" "}
          {WEEKDAYS[selected.getDay()] ?? ""}요일
          {entryCount !== null && ` · ${entryCount}건`}
        </span>
      ) : (
        <button
          type="button"
          aria-label="이번 달로 돌아가기"
          onClick={onGoThisMonth}
          className="py-1 text-left text-sm text-[var(--dim)]"
        >
          <span className="font-mono tracking-wide">
            {cal.year}.{pad(cal.month)}
          </span>
          {monthCount !== null && ` · ${monthCount}건`}
        </button>
      )}

      <div className="flex items-center gap-2">
        <button
          aria-label="백업 및 복원"
          className="w-9 h-10"
          onClick={() => settingsRef.current?.showModal()}
        >
          <svg
            aria-hidden="true"
            className="mx-auto"
            width="18"
            height="16"
            viewBox="0 0 18 16"
            fill="currentColor"
          >
            <circle cx="4" cy="8" r="1.7" />
            <circle cx="9" cy="8" r="1.7" />
            <circle cx="14" cy="8" r="1.7" />
          </svg>
        </button>
        <dialog
          ref={settingsRef}
          className="m-auto w-80 rounded-2xl bg-[var(--surface)] text-[var(--text)] p-6 backdrop:bg-black/40"
        >
          <div className="flex justify-between items-center">
            <strong>여백</strong>
            <button
              className="outline-none"
              onClick={() => settingsRef.current?.close()}
            >
              닫기
            </button>
          </div>
          <p className="text-sm my-4">
            기록은 이 기기에만 저장됩니다. 앱이나 사이트 데이터를 삭제하기
            전에 백업해 주세요. JSON 파일은 암호화되지 않습니다.
          </p>
          <button className="block py-2" onClick={onBackup}>
            JSON 백업
          </button>
          <label className="block py-2 cursor-pointer">
            JSON 복원
            <input
              type="file"
              className="sr-only"
              accept=".json,application/json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onRestore(file);
              }}
            />
          </label>
        </dialog>
        <button
          type="button"
          aria-expanded={calendarOpen}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm aria-expanded:bg-[var(--text)] aria-expanded:text-[var(--bg)]"
          onClick={onToggleCalendar}
        >
          캘린더
        </button>
      </div>
    </div>
  );
}
