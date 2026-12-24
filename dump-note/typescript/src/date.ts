import type { MonthRef, NoteEntry } from './types';

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(now: Date = new Date()): string {
  return toDateStr(now);
}

export function parseDateStr(s: string): Date {
  const parts = s.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  return new Date(y, m - 1, d);
}

export function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDateStr(s);
  return !Number.isNaN(d.getTime()) && toDateStr(d) === s;
}

// Flutter のマイクロ秒付き ISO 文字列と JS のミリ秒 ISO 文字列の両方を許容する
export function isValidIsoTimestamp(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(s) && !Number.isNaN(Date.parse(s));
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localDateOfIso(iso: string): string {
  return toDateStr(new Date(iso));
}

export function canEditEntry(entry: NoteEntry, today: string): boolean {
  return localDateOfIso(entry.createdAt) === today;
}

export function addedLabel(entry: NoteEntry): string | null {
  if (localDateOfIso(entry.createdAt) === entry.forDate) return null;
  const added = new Date(entry.createdAt);
  const forYear = parseDateStr(entry.forDate).getFullYear();
  const yearPart = added.getFullYear() !== forYear ? `${added.getFullYear()}년 ` : '';
  return `${yearPart}${added.getMonth() + 1}월 ${added.getDate()}일 ${formatTime(entry.createdAt)}에 추가`;
}

export function addMonths(m: MonthRef, delta: number): MonthRef {
  const d = new Date(m.year, m.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function diffMonths(a: MonthRef, b: MonthRef): number {
  return (a.year - b.year) * 12 + (a.month - b.month);
}

export function monthPrefix(m: MonthRef): string {
  return `${m.year}-${pad(m.month)}-`;
}

export function monthDateBounds(m: MonthRef): { from: string; to: string } {
  const lastDay = new Date(m.year, m.month, 0).getDate();
  return {
    from: `${m.year}-${pad(m.month)}-01`,
    to: `${m.year}-${pad(m.month)}-${pad(lastDay)}`,
  };
}

export function weeksInMonth(m: MonthRef): number {
  const firstWeekday = new Date(m.year, m.month - 1, 1).getDay();
  const daysInMonth = new Date(m.year, m.month, 0).getDate();
  return Math.ceil((firstWeekday + daysInMonth) / 7);
}

// 絵文字や結合文字が先頭に来ても途中で分断されないよう書記素単位で分割する
const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
    : null;

export function splitFirstChar(text: string): [string, string] {
  if (!text) return ['', ''];
  if (graphemeSegmenter) {
    const iter = graphemeSegmenter.segment(text)[Symbol.iterator]();
    const first = iter.next();
    if (!first.done) {
      const head = first.value.segment;
      return [head, text.slice(head.length)];
    }
  }
  const chars = Array.from(text);
  const head = chars[0] ?? '';
  return [head, text.slice(head.length)];
}
