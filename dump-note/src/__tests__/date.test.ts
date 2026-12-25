import { describe, expect, it } from 'vitest';
import {
  addedLabel,
  canEditEntry,
  isValidDateStr,
  isValidIsoTimestamp,
  splitFirstChar,
  weeksInMonth,
} from '../date';
import { findKeyNoun, formatNoteText } from '../text';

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

describe('findKeyNoun', () => {
  it('validates batchim phonology and separates compound or contracted josa cleanly', () => {
    expect(findKeyNoun('카페에서는 집중이 잘 된다')?.word).toBe('집중');
    expect(findKeyNoun('회의에만 집중했다')?.word).toBe('회의');
    expect(findKeyNoun('날짜경계선에선 어떻게 동작하지?')?.word).toBe('날짜경계선');
    expect(findKeyNoun('내일은 라멘이나 먹으러 갈까')?.word).toBe('라멘');
    expect(findKeyNoun('배부르다 파티라고 너무 많이 먹었다')?.word).toBe('파티');
    expect(findKeyNoun('사과 먹었다')?.word).toBe('사과');
    expect(findKeyNoun('치과 예약')?.word).toBe('치과');
    expect(findKeyNoun('고양이 귀엽다')?.word).toBe('고양이');
  });

  it('preserves everyday nouns previously blocked by 1-char verb-stem endings', () => {
    expect(findKeyNoun('피자를 먹었다')?.word).toBe('피자');
    expect(findKeyNoun('맥주를 마셨다')?.word).toBe('맥주');
    expect(findKeyNoun('휴가를 갔다')?.word).toBe('휴가');
    expect(findKeyNoun('포트폴리오를 정리했다')?.word).toBe('포트폴리오');
    expect(findKeyNoun('정보를 정리했다')?.word).toBe('정보');
    expect(findKeyNoun('개발자와 미팅했다')?.word).toBe('개발자');
    expect(findKeyNoun('국가가 책임진다')?.word).toBe('국가');
    expect(findKeyNoun('100만원을 모았다')?.word).toBe('100만원');
  });

  it('rejects predicate endings, adverbs, and dependent nouns as false positives', () => {
    expect(findKeyNoun('읽는 중이다')).toBeNull();
    expect(findKeyNoun('하다가 멈췄다')).toBeNull();
    expect(findKeyNoun('하지만 괜찮다')).toBeNull();
    expect(findKeyNoun('그래도 해야지')).toBeNull();
    expect(findKeyNoun('할 일이 많다')).toBeNull();
    expect(findKeyNoun('할 수가 없다')).toBeNull();
    expect(findKeyNoun('바빠도 운동했다')?.word).toBe('운동');
    expect(findKeyNoun('바로 출발했다')?.word).toBe('출발');
    expect(findKeyNoun('좋은 책을 읽었다')?.word).toBe('책');
  });

  it('prioritizes syntactic hub nouns over routine background words and handles bare/glued memos', () => {
    expect(findKeyNoun('아침에 커피를 마셨다')?.word).toBe('커피');
    expect(findKeyNoun('회사에서 점심으로 파스타를 먹었다')?.word).toBe('파스타');
    expect(findKeyNoun('회사한테 크리스마스선물 받았다')?.word).toBe('크리스마스선물');
    expect(
      findKeyNoun('앱을 만드는 방법이 바뀌어간다.\n이전에는 코드를 이해하려고 했다')?.word,
    ).toBe('방법');
    expect(findKeyNoun('이걸로 완성판정을내려도될까')?.word).toBe('완성판정');
    expect(findKeyNoun('커피 마셨다')?.word).toBe('커피');
    expect(findKeyNoun('리팩토링했다')?.word).toBe('리팩토링');
  });

  it('returns exact slice indices matching text substrings', () => {
    const sample = '회사에서 점심으로 파스타를 먹었다';
    const found = findKeyNoun(sample);
    expect(found).not.toBeNull();
    expect(sample.slice(found!.index, found!.index + found!.word.length)).toBe(found!.word);
  });
});
