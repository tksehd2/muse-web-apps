import { isValidDateStr, isValidIsoTimestamp } from './date';
import type { BackupPayload, NewNoteEntry, NoteEntry } from './types';

export function buildBackupJson(entries: NoteEntry[]): string {
  const payload: BackupPayload = {
    format: 'yeobaek-v1',
    entries: entries.map((e) => ({
      id: e.id,
      text: e.text,
      forDate: e.forDate,
      createdAt: e.createdAt,
    })),
  };
  return JSON.stringify(payload);
}

export function parseBackupJson(raw: string): NewNoteEntry[] {
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid backup root');
  }
  const obj = data as Record<string, unknown>;
  if (obj['format'] !== 'yeobaek-v1' || !Array.isArray(obj['entries'])) {
    throw new Error('Unsupported backup format');
  }

  const rows: NewNoteEntry[] = [];
  for (const item of obj['entries']) {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid entry');
    }
    const e = item as Record<string, unknown>;
    const text = e['text'];
    const forDate = e['forDate'];
    const createdAt = e['createdAt'];
    if (
      typeof text !== 'string' ||
      text.trim().length === 0 ||
      typeof forDate !== 'string' ||
      !isValidDateStr(forDate) ||
      typeof createdAt !== 'string' ||
      !isValidIsoTimestamp(createdAt)
    ) {
      throw new Error('Invalid entry field');
    }
    rows.push({ text, forDate, createdAt });
  }
  return rows;
}

export const BACKUP_FILENAME = 'yeobaek-backup.json';

export async function shareOrDownloadBackup(json: string): Promise<void> {
  const filename = BACKUP_FILENAME;
  const blob = new Blob([json], { type: 'application/json' });

  // iOS Safari / PWA ではネイティブ共有シートでファイルを渡せる
  if (typeof File !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'application/json' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
