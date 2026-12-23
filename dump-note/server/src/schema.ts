import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One dumped thought. `forDate` is the local calendar day (YYYY-MM-DD) the
// entry belongs to; `createdAt` is when it was actually written. When the
// two differ, the entry was added to another day after the fact and the UI
// shows the added date/time. Entries are editable only on the day written.
export const entries = sqliteTable("entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  forDate: text("for_date").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
