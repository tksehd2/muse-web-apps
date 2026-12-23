import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

part 'database.g.dart';

class NoteEntries extends Table {
  IntColumn get id => integer().autoIncrement()();
  TextColumn get body => text()();
  TextColumn get forDate => text()();
  TextColumn get createdAt => text()();
}

@DriftDatabase(tables: [NoteEntries])
class AppDatabase extends _$AppDatabase {
  AppDatabase()
      : super(driftDatabase(
          name: 'yeobaek',
          web: DriftWebOptions(
            sqlite3Wasm: Uri.parse('sqlite3-v2.wasm'),
            driftWorker: Uri.parse('drift_worker-v2.js'),
          ),
        ));

  AppDatabase.forTesting(super.executor);

  @override
  int get schemaVersion => 1;

  Future<List<NoteEntry>> dayEntries(String date) =>
      (select(noteEntries)
            ..where((e) => e.forDate.equals(date))
            ..orderBy([(e) => OrderingTerm.asc(e.createdAt)]))
          .get();

  Future<Map<String, int>> countsBetween(String from, String to) async {
    final rows = await (selectOnly(noteEntries)
          ..addColumns([noteEntries.forDate, noteEntries.id.count()])
          ..where(noteEntries.forDate.isBetweenValues(from, to))
          ..groupBy([noteEntries.forDate]))
        .get();
    return {
      for (final r in rows)
        r.read(noteEntries.forDate)!: r.read(noteEntries.id.count()) ?? 0,
    };
  }

  Future<int> addEntry(String text, String forDate, String createdAt) =>
      into(noteEntries).insert(NoteEntriesCompanion.insert(
        body: text,
        forDate: forDate,
        createdAt: createdAt,
      ));

  Future<void> updateEntryText(int id, String text) =>
      (update(noteEntries)..where((e) => e.id.equals(id)))
          .write(NoteEntriesCompanion(body: Value(text)));

  Future<List<NoteEntry>> allEntries() =>
      (select(noteEntries)..orderBy([(e) => OrderingTerm.asc(e.createdAt)])).get();

  Future<int> importEntries(List<NoteEntriesCompanion> rows) async {
    final existing = await allEntries();
    final seen = {
      for (final e in existing) '${e.forDate}|${e.createdAt}|${e.body}',
    };
    var count = 0;
    await transaction(() async {
      for (final row in rows) {
        final key =
            '${row.forDate.value}|${row.createdAt.value}|${row.body.value}';
        if (seen.contains(key)) continue;
        seen.add(key);
        await into(noteEntries).insert(row);
        count++;
      }
    });
    return count;
  }
}
