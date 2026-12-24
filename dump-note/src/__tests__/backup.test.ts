import { describe, expect, it } from 'vitest';
import { buildBackupJson, parseBackupJson } from '../backup';

describe('backup yeobaek-v1 format compatibility', () => {
  it('round-trips backup JSON and accepts Flutter microsecond timestamps', () => {
    const flutterBackup = JSON.stringify({
      format: 'yeobaek-v1',
      entries: [
        {
          id: 42,
          text: '플러터에서 내보낸 기록',
          forDate: '2026-12-23',
          createdAt: '2026-12-23T14:05:12.123456Z',
        },
      ],
    });

    const parsed = parseBackupJson(flutterBackup);
    expect(parsed).toEqual([
      {
        text: '플러터에서 내보낸 기록',
        forDate: '2026-12-23',
        createdAt: '2026-12-23T14:05:12.123456Z',
      },
    ]);

    const exported = buildBackupJson([{ id: 1, ...parsed[0]! }]);
    const reparsed = parseBackupJson(exported);
    expect(reparsed).toEqual(parsed);
  });

  it('rejects malformed backup payloads', () => {
    expect(() => parseBackupJson('{}')).toThrow();
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          format: 'yeobaek-v1',
          entries: [{ text: '   ', forDate: '2026-12-24', createdAt: '2026-12-24T00:00:00Z' }],
        }),
      ),
    ).toThrow();
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          format: 'yeobaek-v1',
          entries: [{ text: 'ok', forDate: '2026-02-30', createdAt: '2026-12-24T00:00:00Z' }],
        }),
      ),
    ).toThrow();
  });
});
