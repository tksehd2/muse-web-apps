import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, backup, restore, type Entry } from "./api";
import { parseDateStr, toDateStr, type MonthRef } from "./lib/date";
import { CalendarView } from "./components/CalendarView";
import { Composer } from "./components/Composer";
import { Header } from "./components/Header";
import { Timeline } from "./components/Timeline";
import { useViewportSync } from "./hooks/useViewportSync";

export function App() {
  const queryClient = useQueryClient();
  const today = toDateStr(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);
  const now = new Date();
  const [cal, setCal] = useState<MonthRef>({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  // 헤더를 누르면 캘린더 스크롤러가 이번 달로 돌아간다.
  const [scrollRequest, setScrollRequest] = useState<{
    year: number;
    month: number;
    nonce: number;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDialogElement>(null);
  const followLatest = useRef(true);
  const listHeight = useRef(0);
  const lastSeenRef = useRef<{ date: string; count: number } | null>(null);
  const calendarOpenRef = useRef(calendarOpen);
  calendarOpenRef.current = calendarOpen;

  const dayQuery = useQuery({
    queryKey: ["day", selectedDate],
    queryFn: () => api.getDay({ date: selectedDate }),
  });
  const monthQuery = useQuery({
    queryKey: ["month", cal.year, cal.month],
    queryFn: () => api.getMonthCounts({ year: cal.year, month: cal.month }),
    enabled: calendarOpen,
  });
  const entries = dayQuery.data?.entries ?? [];
  const selected = parseDateStr(selectedDate);
  const isToday = selectedDate === today;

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

  const submit = () => {
    if (add.isPending) return;
    if (!text.trim()) {
      setError("내용을 입력해 주세요.");
      textareaRef.current?.focus({ preventScroll: true });
      return;
    }
    add.mutate(text.trim());
  };

  const saveEdit = () => {
    if (editingId === null || update.isPending) return;
    if (!editText.trim()) {
      setEditError("내용을 입력해 주세요.");
      return;
    }
    update.mutate({ id: editingId, text: editText.trim() });
  };

  // 변환 후보 확정(IME)에서는 저장하지 않는다.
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

  const toggleCalendar = () => {
    if (!calendarOpen) {
      setCal({
        year: selected.getFullYear(),
        month: selected.getMonth() + 1,
      });
      setScrollRequest(null);
    }
    setCalendarOpen(!calendarOpen);
  };

  useViewportSync({
    screenRef,
    scrollRef,
    calendarRef,
    textareaRef,
    calendarOpenRef,
  });

  // 캘린더를 켜거나 날짜를 고르면 캘린더가 보이게 맞춘다.
  // 키보드가 열려 있으면 캘린더는 화면 밖에 두고,
  // 키보드를 닫을 때 useViewportSync가 다시 끌어내린다.
  useLayoutEffect(() => {
    if (calendarOpen) {
      followLatest.current = false;
      if (screenRef.current!.hasAttribute("data-reduced")) {
        screenRef.current!.style.setProperty(
          "--shift",
          `${calendarRef.current?.offsetHeight ?? 0}px`,
        );
      } else {
        screenRef.current!.style.setProperty("--shift", "0px");
        scrollRef.current!.scrollTop = 0;
      }
    } else {
      screenRef.current!.style.setProperty("--shift", "0px");
    }
  }, [calendarOpen, selectedDate]);

  // 최신 기록을 보고 있을 때만 높이 변화에 따라간다.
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

  // 채팅식 타임라인: 오래된 게 위, 최신이 아래.
  // 날짜를 열면 최신 기록에, 저장하면 새 기록이 보이게 스크롤한다.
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
      <Header
        calendarOpen={calendarOpen}
        selectedDate={selectedDate}
        entryCount={dayQuery.data ? entries.length : null}
        cal={cal}
        monthCount={
          monthQuery.data
            ? monthQuery.data.counts.reduce((sum, row) => sum + row.count, 0)
            : null
        }
        settingsRef={settingsRef}
        onToggleCalendar={toggleCalendar}
        onGoThisMonth={() => {
          const current = {
            year: now.getFullYear(),
            month: now.getMonth() + 1,
          };
          setCal(current);
          setScrollRequest({ ...current, nonce: Date.now() });
        }}
        onBackup={() => backup().catch(() => alert("백업에 실패했습니다."))}
        onRestore={async (file) => {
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

      {/* 수정 중에는 새 기록 입력 박스를 숨긴다. */}
      {editingId === null && (
        <Composer
          textareaRef={textareaRef}
          text={text}
          setText={(value) => {
            setText(value);
            if (error) setError(null);
          }}
          placeholder={
            isToday
              ? "지금 떠오르는 생각을 적어 주세요."
              : `${selected.getMonth() + 1}월 ${selected.getDate()}일의 기록을 적어 주세요.`
          }
          pending={add.isPending}
          onSubmit={submit}
          onSaveOnEnter={saveOnEnter}
        />
      )}
      {error && (
        <p role="alert" className="order-3 text-left text-sm text-[var(--accent)]">
          {error}
        </p>
      )}

      <div
        ref={scrollRef}
        onScroll={({ currentTarget: list }) => {
          // 높이 변경으로 생긴 자동 스크롤은 읽는 위치 변경으로 보지 않는다.
          if (list.clientHeight !== listHeight.current) return;
          followLatest.current =
            list.scrollHeight - list.clientHeight - list.scrollTop <= 2;
        }}
        aria-label="그날의 기록"
        className="order-2 min-h-0 flex-1 overflow-y-auto overscroll-contain mt-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="note-scroll-inner">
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
        <div className="flex min-h-full flex-col pb-4 pt-2 text-left">
          <Timeline
            entries={entries}
            pending={dayQuery.isPending}
            error={dayQuery.isError}
            onRetry={() => void dayQuery.refetch()}
            editingId={editingId}
            editText={editText}
            setEditText={(value) => {
              setEditText(value);
              if (editError) setEditError(null);
            }}
            editError={editError}
            editPending={update.isPending}
            onStartEdit={(entry: Entry) => {
              setEditingId(entry.id);
              setEditText(entry.text);
              setEditError(null);
            }}
            onCancelEdit={() => {
              setEditingId(null);
              setEditError(null);
            }}
            onSaveEdit={saveEdit}
            onSaveOnEnter={saveOnEnter}
          />
        </div>
        </div>
      </div>
    </div>
  );
}
