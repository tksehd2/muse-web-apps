import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { NoteDatabase } from '../db';

function uniqueDbName(): string {
  return `yeobaek-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

describe('NoteDatabase persistence and recovery', () => {
  it('persists entries across connection close and reopen', async () => {
    const name = uniqueDbName();
    const db1 = new NoteDatabase(name);
    const saved = await db1.addEntry('아침 메모', '2026-12-24', '2026-12-23T22:00:00.000Z');
    expect(saved.id).toBeGreaterThan(0);
    db1.close();

    const db2 = new NoteDatabase(name);
    const rows = await db2.dayEntries('2026-12-24');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.text).toBe('아침 메모');
    db2.close();
  });

  it('returns day entries sorted ascending by createdAt and aggregates counts', async () => {
    const db = new NoteDatabase(uniqueDbName());
    await db.addEntry('둘째', '2026-12-24', '2026-12-24T02:00:00.000Z');
    await db.addEntry('첫째', '2026-12-24', '2026-12-24T01:00:00.000Z');
    await db.addEntry('어제', '2026-12-23', '2026-12-23T12:00:00.000Z');

    const rows = await db.dayEntries('2026-12-24');
    expect(rows.map((r) => r.text)).toEqual(['첫째', '둘째']);

    const counts = await db.countsBetween('2026-12-01', '2026-12-31');
    expect(counts.get('2026-12-24')).toBe(2);
    expect(counts.get('2026-12-23')).toBe(1);
    db.close();
  });

  it('updates entry text durably', async () => {
    const name = uniqueDbName();
    const db = new NoteDatabase(name);
    const created = await db.addEntry('원본', '2026-12-24', '2026-12-24T01:00:00.000Z');
    await db.updateEntryText(created.id, '수정됨');
    db.close();

    const reopened = new NoteDatabase(name);
    const rows = await reopened.dayEntries('2026-12-24');
    expect(rows[0]?.text).toBe('수정됨');
    reopened.close();
  });

  it('deletes and restores an entry durably across reopen', async () => {
    const name = uniqueDbName();
    const db = new NoteDatabase(name);
    const e1 = await db.addEntry('유지', '2026-12-24', '2026-12-24T01:00:00.000Z');
    const e2 = await db.addEntry('삭제대상', '2026-12-24', '2026-12-24T02:00:00.000Z');
    await db.deleteEntry(e2.id);
    db.close();

    const reopened = new NoteDatabase(name);
    expect((await reopened.dayEntries('2026-12-24')).map((r) => r.id)).toEqual([e1.id]);

    await reopened.restoreEntry(e2);
    reopened.close();

    const afterRestore = new NoteDatabase(name);
    const restoredRows = await afterRestore.dayEntries('2026-12-24');
    expect(restoredRows.map((r) => r.id)).toEqual([e1.id, e2.id]);
    expect(restoredRows[1]?.text).toBe('삭제대상');
    afterRestore.close();
  });

  it('imports entries while deduplicating existing rows', async () => {
    const db = new NoteDatabase(uniqueDbName());
    await db.addEntry('중복항목', '2026-12-24', '2026-12-24T01:00:00.000Z');

    const inserted = await db.importEntries([
      { text: '중복항목', forDate: '2026-12-24', createdAt: '2026-12-24T01:00:00.000Z' },
      { text: '신규항목', forDate: '2026-12-24', createdAt: '2026-12-24T02:00:00.000Z' },
      { text: '신규항목', forDate: '2026-12-24', createdAt: '2026-12-24T02:00:00.000Z' },
    ]);

    expect(inserted).toBe(1);
    expect(await db.allEntries()).toHaveLength(2);
    db.close();
  });

  it('recovers automatically when underlying IDBDatabase handle is closed externally', async () => {
    const db = new NoteDatabase(uniqueDbName());
    await db.addEntry('초기', '2026-12-24', '2026-12-24T00:00:00.000Z');

    // iOS バックグラウンド復帰時の強制切断を模擬するため内部接続を閉じる
    const internal = db as unknown as { db: IDBDatabase | null };
    internal.db?.close();

    await db.verifyConnection();
    const afterRecovery = await db.addEntry('복구후', '2026-12-24', '2026-12-24T01:00:00.000Z');
    expect(afterRecovery.text).toBe('복구후');
    expect(await db.dayEntries('2026-12-24')).toHaveLength(2);
    db.close();
  });
});
