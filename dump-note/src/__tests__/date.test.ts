import { describe, expect, it } from 'vitest';
import {
  addedLabel,
  canEditEntry,
  isValidDateStr,
  isValidIsoTimestamp,
  splitFirstChar,
  weeksInMonth,
} from '../date';
import { formatNoteText } from '../text';

describe('date utilities', () => {
  it('validates YYYY-MM-DD calendar dates strictly', () => {
    expect(isValidDateStr('2026-12-24')).toBe(true);
    expect(isValidDateStr('2024-02-29')).toBe(true);
    expect(isValidDateStr('2026-02-29')).toBe(false);
    expect(isValidDateStr('2026-13-01')).toBe(false);
    expect(isValidDateStr('2026/12/24')).toBe(false);
  });

  it('accepts both JS millisecond and Flutter microsecond ISO timestamps', () => {
    expect(isValidIsoTimestamp('2026-12-24T01:23:45.678Z')).toBe(true);
    expect(isValidIsoTimestamp('2026-12-24T01:23:45.678901Z')).toBe(true);
    expect(isValidIsoTimestamp('not-a-date')).toBe(false);
  });

  it('determines editability by local date of createdAt', () => {
    const localNoon = new Date(2026, 11, 24, 12, 0, 0).toISOString();
    expect(
      canEditEntry({ id: 1, text: 'a', forDate: '2026-12-20', createdAt: localNoon }, '2026-12-24'),
    ).toBe(true);
    expect(
      canEditEntry({ id: 1, text: 'a', forDate: '2026-12-24', createdAt: localNoon }, '2026-12-25'),
    ).toBe(false);
  });

  it('formats addedLabel only when createdAt local date differs from forDate', () => {
    const sameDay = new Date(2026, 11, 24, 7, 5, 0).toISOString();
    expect(
      addedLabel({ id: 1, text: 'a', forDate: '2026-12-24', createdAt: sameDay }),
    ).toBeNull();

    expect(
      addedLabel({ id: 2, text: 'a', forDate: '2026-12-20', createdAt: sameDay }),
    ).toBe('12월 24일 07:05에 추가');

    expect(
      addedLabel({ id: 3, text: 'a', forDate: '2025-12-20', createdAt: sameDay }),
    ).toBe('2026년 12월 24일 07:05에 추가');
  });

  it('calculates exact week row counts for 4, 5, and 6 week months', () => {
    // 2026年2月: 日曜始まり 28日 → 4週
    expect(weeksInMonth({ year: 2026, month: 2 })).toBe(4);
    // 2026年12月: 火曜始まり 31日 → 5週
    expect(weeksInMonth({ year: 2026, month: 12 })).toBe(5);
    // 2026年8月: 土曜始まり 31日 → 6週
    expect(weeksInMonth({ year: 2026, month: 8 })).toBe(6);
  });

  it('splits first grapheme safely for Hangul and surrogate-pair emoji', () => {
    expect(splitFirstChar('여백 메모')).toEqual(['여', '백 메모']);
    expect(splitFirstChar('📝메모')).toEqual(['📝', '메모']);
    expect(splitFirstChar('')).toEqual(['', '']);
  });
});

describe('formatNoteText (period line breaks)', () => {
  it('breaks lines on periods except the trailing period and strips following spaces', () => {
    expect(formatNoteText('오늘 커피를 마셨다. 맛있다.')).toBe('오늘 커피를 마셨다.\n맛있다.');
    expect(formatNoteText('첫 문장.둘째 문장.셋째 문장.')).toBe('첫 문장.\n둘째 문장.\n셋째 문장.');
    expect(formatNoteText('첫 문장. 둘째 문장')).toBe('첫 문장.\n둘째 문장');
    expect(formatNoteText('오늘 좋았다.')).toBe('오늘 좋았다.');
    expect(formatNoteText('   ')).toBe('');
  });

  it('is idempotent on edit re-save and preserves ellipsis, decimals, and dates', () => {
    expect(formatNoteText('첫 문장.\n둘째 문장.')).toBe('첫 문장.\n둘째 문장.');
    expect(formatNoteText('첫 문장.\n\n둘째 문장.')).toBe('첫 문장.\n\n둘째 문장.');
    expect(formatNoteText('음... 모르겠다. 내일 보자...')).toBe('음...\n모르겠다.\n내일 보자...');
    expect(formatNoteText('오늘 3.5km 뛰었다. 2026.12.24 기록.')).toBe(
      '오늘 3.5km 뛰었다.\n2026.12.24 기록.',
    );
  });
});
