import { useLayoutEffect, type RefObject } from "react";

/**
 * 키보드 높이를 --kb 변수로만 알려준다. 화면 컨테이너 자체는
 * 크기를 바꾸지 않으므로 헤더와 타임라인이 달그락거리지 않고,
 * 입력 박스만 margin 전환으로 부드럽게 슬라이딩한다.
 *
 * 캘린더는 토글로만 켜고 끈다. 키보드가 열리면 캘린더는
 * 스크롤 영역 위로 밀려나고, 닫히면 다시 제자리로 돌아온다.
 */
export function useViewportSync({
  screenRef,
  scrollRef,
  calendarRef,
  textareaRef,
  calendarOpenRef,
}: {
  screenRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  calendarRef: RefObject<HTMLDivElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  calendarOpenRef: RefObject<boolean>;
}) {
  useLayoutEffect(() => {
    const screen = screenRef.current!;
    const viewport = window.visualViewport;
    const sync = () => {
      if (viewport && viewport.scale !== 1) return;
      // 사파리가 입력 박스를 보여주려고 페이지를 스크롤하면
      // 고정 화면 전체가 밀려나므로 항상 원점으로 되돌린다.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const height = viewport?.height ?? window.innerHeight;
      // offsetTop을 빼면 안 된다. 홈 화면 앱에서는 키보드가 열릴 때
      // visualViewport가 그만큼 아래로 밀려 offsetTop이 키보드 높이가
      // 되는데, 빼버리면 키보드 높이가 0으로 계산돼 입력 박스가
      // 키보드 뒤에 숨는다.
      const keyboard = Math.max(0, window.innerHeight - height);
      const reduced = keyboard > 40;
      const opening = reduced && !screen.hasAttribute("data-reduced");
      const closing = !reduced && screen.hasAttribute("data-reduced");
      screen.style.setProperty("--kb", `${reduced ? keyboard : 0}px`);
      screen.toggleAttribute("data-reduced", reduced);
      showDebug(screen, height, viewport, reduced);
      if (opening && document.activeElement === textareaRef.current) {
        const list = scrollRef.current!;
        list.scrollTop = Math.max(
          list.scrollTop,
          calendarRef.current?.offsetHeight ?? 0,
        );
      }
      if (closing && calendarOpenRef.current) {
        scrollRef.current!.scrollTop = 0;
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
  }, [screenRef, scrollRef, calendarRef, textareaRef, calendarOpenRef]);
}

/** ?debug 로 열었을 때만 뷰포트 수치를 화면에 띄운다. */
function showDebug(
  screen: HTMLDivElement,
  height: number,
  viewport: VisualViewport | null,
  reduced: boolean,
) {
  if (!location.search.includes("debug")) return;
  let debug = document.getElementById("vp-debug");
  if (!debug) {
    debug = document.createElement("div");
    debug.id = "vp-debug";
    debug.style.cssText =
      "position:fixed;top:60px;left:8px;z-index:99;font:10px monospace;color:red;background:rgba(255,255,255,.8)";
    document.body.append(debug);
  }
  const rect = screen.getBoundingClientRect();
  const composer = screen.querySelector(".note-composer");
  debug.textContent =
    `in${window.innerHeight} vv${Math.round(height)}/${Math.round(viewport?.offsetTop ?? 0)} ` +
    `doc${document.documentElement.clientHeight} scr${Math.round(rect.top)}/${Math.round(rect.height)}/${Math.round(rect.bottom)} ` +
    `cmp${Math.round(composer?.getBoundingClientRect().bottom ?? 0)} ` +
    `pb${getComputedStyle(screen).paddingBottom} sh${window.screen.height} ` +
    `sy${Math.round(window.scrollY)} red${reduced ? 1 : 0}`;
}
