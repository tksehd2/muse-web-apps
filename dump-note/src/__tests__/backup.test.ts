import { describe, expect, it, vi } from 'vitest';
import {
  BACKUP_FILENAME,
  buildBackupJson,
  parseBackupJson,
  shareOrDownloadBackup,
} from '../backup';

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

  it('exports newlines intact and imports without rewriting periods', () => {
    const exported = buildBackupJson([
      {
        id: 1,
        text: '첫 문장.\n둘째 문장.',
        forDate: '2026-12-24',
        createdAt: '2026-12-24T09:00:00.000Z',
      },
    ]);
    expect(JSON.parse(exported).entries[0].text).toBe('첫 문장.\n둘째 문장.');

    const imported = parseBackupJson(
      JSON.stringify({
        format: 'yeobaek-v1',
        entries: [
          {
            id: 2,
            text: '임포트 문장. 개행 안 넣음.\n원래 개행은 유지.',
            forDate: '2026-12-24',
            createdAt: '2026-12-24T10:00:00.000Z',
          },
        ],
      }),
    );
    expect(imported[0]!.text).toBe('임포트 문장. 개행 안 넣음.\n원래 개행은 유지.');
  });

  it('uses fixed filename yeobaek-backup.json on export for overwrite-friendly backups', async () => {
    const shareMock = vi.fn(async () => {});
    const canShareMock = vi.fn(() => true);
    const origShare = Object.getOwnPropertyDescriptor(navigator, 'share');
    const origCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: canShareMock, configurable: true });

    try {
      await shareOrDownloadBackup('{"format":"yeobaek-v1","entries":[]}');
      expect(shareMock).toHaveBeenCalledTimes(1);
      const arg = (shareMock.mock.calls[0] as unknown[] | undefined)?.[0] as { files: File[] };
      expect(arg.files[0]?.name).toBe(BACKUP_FILENAME);
      expect(BACKUP_FILENAME).toBe('yeobaek-backup.json');
    } finally {
      if (origShare) Object.defineProperty(navigator, 'share', origShare);
      else delete (navigator as unknown as { share?: unknown }).share;
      if (origCanShare) Object.defineProperty(navigator, 'canShare', origCanShare);
      else delete (navigator as unknown as { canShare?: unknown }).canShare;
    }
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
