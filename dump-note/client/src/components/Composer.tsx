import {
  useLayoutEffect,
  type KeyboardEvent,
  type RefObject,
} from "react";

/**
 * 두 줄짜리 둥근 입력 박스. 키보드가 열려도 모양은 그대로다.
 * 엔터 마크는 우측 하단에 배경 없이 떠 있고,
 * 눌렀을 때만 둥근 버튼처럼 반응한다.
 */
export function Composer({
  textareaRef,
  text,
  setText,
  placeholder,
  pending,
  onSubmit,
  onSaveOnEnter,
  onFocusChange,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  text: string;
  setText: (text: string) => void;
  placeholder: string;
  pending: boolean;
  onSubmit: () => void;
  onSaveOnEnter: (
    event: KeyboardEvent<HTMLTextAreaElement>,
    save: () => void,
  ) => void;
  onFocusChange: (focused: boolean) => void;
}) {
  // 열면 바로 입력할 수 있게 포커스한다. autoFocus 속성을 쓰면
  // 사파리가 페이지를 스크롤해 헤더가 화면 밖으로 밀려난다.
  useLayoutEffect(() => {
    textareaRef.current?.focus({ preventScroll: true });
  }, [textareaRef]);

  // 생각의 길이에 맞춰 박스를 키우되, 상한까지만.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text, textareaRef]);

  return (
    <div className="note-composer sticky bottom-[max(8px,env(safe-area-inset-bottom))] relative mt-2 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[0_2px_16px_rgba(0,0,0,0.06)]">
      <textarea
        ref={textareaRef}
        aria-label="여백 입력"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        onKeyDown={(event) => onSaveOnEnter(event, onSubmit)}
        enterKeyHint="send"
        rows={2}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent min-w-0 pr-10 text-base leading-7 outline-none placeholder:text-[var(--dim)]"
      />
      <button
        type="button"
        aria-label={pending ? "저장 중" : "저장"}
        onClick={onSubmit}
        // 버튼을 눌러도 입력 박스의 포커스(키보드)를 유지한다.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        disabled={pending}
        className={`absolute right-1.5 bottom-1.5 grid size-11 place-items-center rounded-full bg-transparent transition-colors active:bg-[var(--border)] ${
          text.trim() ? "text-[var(--accent)]" : "text-[var(--dim)]"
        } ${pending ? "opacity-60" : ""}`}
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
  );
}
