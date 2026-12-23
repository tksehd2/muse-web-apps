import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import type { Entry } from "../api";
import { addedLabel, dayInTokyo, formatTime, toDateStr } from "../lib/date";

/** 첫 글자만 1.3배로 키워 기록의 시작을 눈에 띄게 한다. */
function EntryText({ text }: { text: string }) {
  const [first, ...rest] = [...text];
  if (!first) return null;
  return (
    <>
      <span className="text-[1.3em] leading-none">{first}</span>
      {rest.join("")}
    </>
  );
}

/**
 * 점 아래로 이어지는 선.
 * 다음 아이템이 있으면 실선, 마지막 아이템 아래는 점선이다.
 */
function TimelineLine({ dotted }: { dotted: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute top-[14px] bottom-0 left-14 w-px ${
        dotted ? "timeline-dotted" : "bg-[var(--accent)] opacity-25"
      }`}
    />
  );
}

function TimelineRow({
  time,
  dotted,
  children,
}: {
  time: string;
  dotted: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="relative grid grid-cols-[3rem_1rem_1fr]">
      <TimelineLine dotted={dotted} />
      <span className="pt-[7px] pr-2 text-right font-mono text-xs text-[var(--dim)]">
        {time}
      </span>
      <span
        aria-hidden
        className="relative z-10 mx-auto mt-[11px] h-[7px] w-[7px] rounded-full bg-[var(--accent)]"
      />
      <div className="min-w-0 pb-3 pl-2">{children}</div>
    </li>
  );
}

export function Timeline({
  entries,
  pending,
  error,
  onRetry,
  editingId,
  editText,
  setEditText,
  editError,
  editPending,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSaveOnEnter,
}: {
  entries: Entry[];
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  editingId: number | null;
  editText: string;
  setEditText: (text: string) => void;
  editError: string | null;
  editPending: boolean;
  onStartEdit: (entry: Entry) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onSaveOnEnter: (
    event: KeyboardEvent<HTMLTextAreaElement>,
    save: () => void,
  ) => void;
}) {
  if (pending) {
    return <p className="py-10 text-left text-[var(--dim)]">불러오는 중…</p>;
  }
  if (error) {
    return (
      <div className="py-10 text-left">
        <p className="text-[var(--dim)]">기록을 불러오지 못했습니다.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-medium"
        >
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <ol>
        {entries.length === 0 ? (
          <TimelineRow time={formatTime(new Date().toISOString())} dotted>
            <p className="text-base leading-7 text-[var(--dim)]">
              <EntryText text="오늘의 기록을 남겨주세요" />
            </p>
          </TimelineRow>
        ) : (
          entries.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              isLast={index === entries.length - 1}
              isEditing={editingId === entry.id}
              editText={editText}
              setEditText={setEditText}
              editError={editError}
              editPending={editPending}
              onStartEdit={onStartEdit}
              onCancelEdit={onCancelEdit}
              onSaveEdit={onSaveEdit}
              onSaveOnEnter={onSaveOnEnter}
            />
          ))
        )}
      </ol>
      {/* 마지막 아이템 아래 빈 공간은 점선으로만 이어진다. */}
      <div aria-hidden className="relative min-h-8 flex-1">
        <span className="timeline-dotted absolute top-0 bottom-1 left-14 w-px" />
      </div>
    </div>
  );
}

function EntryRow({
  entry,
  isLast,
  isEditing,
  editText,
  setEditText,
  editError,
  editPending,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSaveOnEnter,
}: {
  entry: Entry;
  isLast: boolean;
  isEditing: boolean;
  editText: string;
  setEditText: (text: string) => void;
  editError: string | null;
  editPending: boolean;
  onStartEdit: (entry: Entry) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onSaveOnEnter: (
    event: KeyboardEvent<HTMLTextAreaElement>,
    save: () => void,
  ) => void;
}) {
  const editRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (isEditing) editRef.current?.focus({ preventScroll: true });
  }, [isEditing]);

  const addedAnotherDay =
    toDateStr(new Date(entry.createdAt)) !== entry.forDate;
  // 오늘 쓴 기록만 수정할 수 있다. 지난 기록은 덤프한 그대로 둔다.
  const canEdit =
    dayInTokyo(new Date(entry.createdAt)) === dayInTokyo(new Date());

  return (
    <TimelineRow time={formatTime(entry.createdAt)} dotted={isLast}>
      {isEditing ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <textarea
            ref={editRef}
            aria-label="기록 수정"
            value={editText}
            onChange={(event) => setEditText(event.target.value)}
            onKeyDown={(event) => onSaveOnEnter(event, onSaveEdit)}
            enterKeyHint="send"
            rows={3}
            className="w-full resize-none bg-transparent text-base leading-7 outline-none"
          />
          {editError && (
            <p role="alert" className="mt-1 text-sm text-[var(--accent)]">
              {editError}
            </p>
          )}
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm font-medium"
            >
              취소
            </button>
            <button
              type="button"
              onClick={onSaveEdit}
              disabled={editPending}
              className={`rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-[var(--on-accent)] ${
                editPending ? "opacity-60" : ""
              }`}
            >
              {editPending ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {canEdit ? (
            <button
              type="button"
              aria-label={`기록 수정: ${entry.text.slice(0, 30)}`}
              onClick={() => onStartEdit(entry)}
              className="block w-full text-left text-base leading-7 break-words whitespace-pre-wrap"
            >
              <EntryText text={entry.text} />
            </button>
          ) : (
            <p className="text-base leading-7 break-words whitespace-pre-wrap">
              <EntryText text={entry.text} />
            </p>
          )}
          {addedAnotherDay && (
            <span className="mt-1 inline-block rounded border border-[var(--accent)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent)] opacity-80">
              {addedLabel(entry)}
            </span>
          )}
        </>
      )}
    </TimelineRow>
  );
}
