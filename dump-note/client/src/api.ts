import { openDB } from "idb";

export type Entry = {
  id: number;
  text: string;
  forDate: string;
  createdAt: string;
};
const store = "entries";
const db = openDB("yeobaek", 1, {
  upgrade(database) {
    database
      .createObjectStore(store, { keyPath: "id", autoIncrement: true })
      .createIndex("date", "forDate");
  },
});

async function getRangeCounts({ from, to }: { from: string; to: string }) {
  const counts = new Map<string, number>();
  const index = (await db).transaction(store).store.index("date");
  let cursor = await index.openKeyCursor(
    IDBKeyRange.bound(from, to, false, true),
  );
  while (cursor) {
    const date = String(cursor.key);
    counts.set(date, (counts.get(date) ?? 0) + 1);
    cursor = await cursor.continue();
  }
  return { counts: Array.from(counts, ([date, count]) => ({ date, count })) };
}

export const api = {
  async getDay({ date }: { date: string }) {
    const entries: Entry[] = await (
      await db
    ).getAllFromIndex(store, "date", date);
    return {
      entries: entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    };
  },
  getRangeCounts,
  getMonthCounts({ year, month }: { year: number; month: number }) {
    const first = (m: number) =>
      new Date(Date.UTC(year, m - 1, 1)).toISOString().slice(0, 10);
    return getRangeCounts({ from: first(month), to: first(month + 1) });
  },
  async addEntry(data: Pick<Entry, "text" | "forDate">) {
    await (
      await db
    ).add(store, { ...data, createdAt: new Date().toISOString() });
  },
  async updateEntry({ id, text }: Pick<Entry, "id" | "text">) {
    const tx = (await db).transaction(store, "readwrite");
    const entry = await tx.store.get(id);
    if (!entry || tokyoDay(new Date(entry.createdAt)) !== tokyoDay(new Date()))
      throw Error("오늘 작성한 기록만 수정할 수 있습니다.");
    await tx.store.put({ ...entry, text });
    await tx.done;
  },
};
function tokyoDay(d: Date) {
  return d.toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
}

export async function backup() {
  const entries = await (await db).getAll(store);
  const blob = new Blob([JSON.stringify({ format: "yeobaek-v1", entries })], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "yeobaek-" + tokyoDay(new Date()) + ".json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function restore(file: File) {
  const data = JSON.parse(await file.text());
  if (data?.format !== "yeobaek-v1" || !Array.isArray(data.entries))
    throw Error();
  const rows = data.entries.map(({ forDate, text, createdAt }: Entry) => {
    if (
      typeof text !== "string" ||
      !text.trim() ||
      typeof forDate !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(forDate) ||
      new Date(forDate).toISOString().slice(0, 10) !== forDate ||
      new Date(createdAt).toISOString() !== createdAt
    )
      throw Error();
    return { forDate, text, createdAt };
  });
  if (
    !confirm(
      rows.length +
        "건을 확인했습니다. 기존 기록은 유지하고 중복을 제외한 기록을 추가하시겠습니까?",
    )
  )
    return;
  // 検証後に単一トランザクションで統合し、端末側の連番を再利用しない。
  const tx = (await db).transaction(store, "readwrite");
  const key = (e: Entry) => JSON.stringify([e.forDate, e.createdAt, e.text]);
  const seen = new Set((await tx.store.getAll()).map(key));
  let count = 0;
  for (const row of rows) {
    if (seen.has(key(row))) continue;
    seen.add(key(row));
    await tx.store.add(row);
    count++;
  }
  await tx.done;
  return count;
}
