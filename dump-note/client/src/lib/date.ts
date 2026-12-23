import type { Entry } from "../api";

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export const pad = (n: number) => String(n).padStart(2, "0");

export function toDateStr(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDateStr(value: string): Date {
  const [y = 1970, m = 1, d = 1] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Asia/Tokyo 기준 달력 날짜(YYYY-MM-DD). 수정 가능 범위를 정한다. */
export function dayInTokyo(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "12월 23일 16:06에 추가" — 기록 날짜와 해가 다르면 해까지 붙인다. */
export function addedLabel(entry: Entry): string {
  const added = new Date(entry.createdAt);
  const forYear = parseDateStr(entry.forDate).getFullYear();
  const yearPart =
    added.getFullYear() !== forYear ? `${added.getFullYear()}년 ` : "";
  return `${yearPart}${added.getMonth() + 1}월 ${added.getDate()}일 ${formatTime(entry.createdAt)}에 추가`;
}

export type MonthRef = { year: number; month: number };

export const addMonths = (m: MonthRef, delta: number): MonthRef => {
  const d = new Date(m.year, m.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

export const diffMonths = (a: MonthRef, b: MonthRef) =>
  (a.year - b.year) * 12 + (a.month - b.month);

export const monthKey = (m: MonthRef) => `${m.year}-${pad(m.month)}`;
