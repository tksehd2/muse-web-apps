import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, asc, count, eq, gte, lt } from "drizzle-orm";
import * as schema from "./schema";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "날짜 형식이 잘못됐어")
  .refine((value) => {
    const [y = 0, m = 0, d = 0] = value.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return (
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
    );
  }, "없는 날짜야");

const entrySchema = z.object({
  id: z.number(),
  text: z.string(),
  forDate: z.string(),
  createdAt: z.string(),
});

/** Calendar day (YYYY-MM-DD) of an instant in Asia/Tokyo, the user's timezone. */
function dayInTokyo(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function toEntry(row: typeof schema.entries.$inferSelect) {
  return {
    id: row.id,
    text: row.text,
    forDate: row.forDate,
    createdAt: row.createdAt.toISOString(),
  };
}

export const Actions = {
  getDay: defineAction({
    description:
      "Lists every dumped entry belonging to one calendar day (YYYY-MM-DD), oldest first, so the newest sits at the bottom of the timeline.",
    request: z.object({ date: dateString }),
    response: z.object({ entries: z.array(entrySchema) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.entries)
        .where(eq(schema.entries.forDate, args.date))
        .orderBy(asc(schema.entries.createdAt), asc(schema.entries.id));
      return { entries: rows.map(toEntry) };
    },
  }),

  addEntry: defineAction({
    description:
      "Saves one dumped thought onto the given calendar day; the server stamps the actual write time, so entries added to another day carry when they were added. Entries can be edited only on the day they were written.",
    request: z.object({
      text: z.string().trim().min(1, "적은 게 없어").max(10000),
      forDate: dateString,
    }),
    response: z.object({ entry: entrySchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.entries)
        .values({ text: args.text, forDate: args.forDate })
        .returning();
      if (!inserted) {
        throw new Error("저장에 실패했어. 다시 던져봐.");
      }
      ctx.invalidateQueries();
      return { entry: toEntry(inserted) };
    },
  }),

  updateEntry: defineAction({
    description:
      "Edits one entry's text, but only on the Asia/Tokyo calendar day it was written, as derived from server time; entries from earlier days (including backfills added on an earlier day) can never be edited.",
    request: z.object({
      id: z.number().int().positive(),
      text: z.string().trim().min(1, "적은 게 없어").max(10000),
    }),
    response: z.object({ entry: entrySchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.entries)
        .where(eq(schema.entries.id, args.id))
        .limit(1);
      if (!row) {
        throw new Error("그 기록을 찾을 수 없어.");
      }
      // The server derives "today" itself; a caller cannot claim another
      // day to unlock editing an older entry.
      if (dayInTokyo(row.createdAt) !== dayInTokyo(new Date())) {
        throw new Error("오늘 쓴 기록만 고칠 수 있어.");
      }
      const [updated] = await db
        .update(schema.entries)
        .set({ text: args.text })
        .where(eq(schema.entries.id, args.id))
        .returning();
      if (!updated) {
        throw new Error("수정에 실패했어. 다시 해봐.");
      }
      ctx.invalidateQueries();
      return { entry: toEntry(updated) };
    },
  }),

  getRangeCounts: defineAction({
    description:
      "Returns how many entries each day in a date range has, for the horizontally scrolling calendar that renders many months side by side.",
    request: z.object({ from: dateString, to: dateString }),
    response: z.object({
      counts: z.array(z.object({ date: z.string(), count: z.number() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ date: schema.entries.forDate, count: count() })
        .from(schema.entries)
        .where(
          and(gte(schema.entries.forDate, args.from), lt(schema.entries.forDate, args.to)),
        )
        .groupBy(schema.entries.forDate);
      return { counts: rows };
    },
  }),

  getMonthCounts: defineAction({
    description:
      "Returns how many entries each day of the given month has, for the calendar view.",
    request: z.object({
      year: z.number().int().min(1970).max(2100),
      month: z.number().int().min(1).max(12),
    }),
    response: z.object({
      counts: z.array(z.object({ date: z.string(), count: z.number() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const pad = (n: number) => String(n).padStart(2, "0");
      const start = `${args.year}-${pad(args.month)}-01`;
      const nextYear = args.month === 12 ? args.year + 1 : args.year;
      const nextMonth = args.month === 12 ? 1 : args.month + 1;
      const end = `${nextYear}-${pad(nextMonth)}-01`;
      const rows = await db
        .select({ date: schema.entries.forDate, count: count() })
        .from(schema.entries)
        .where(
          and(gte(schema.entries.forDate, start), lt(schema.entries.forDate, end)),
        )
        .groupBy(schema.entries.forDate);
      return { counts: rows };
    },
  }),
} satisfies ActionsModule;
