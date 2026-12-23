import 'dart:convert';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import 'database.dart';

void main() {
  ErrorWidget.builder = (details) => MaterialApp(
        home: Scaffold(
          body: Padding(
            padding: const EdgeInsets.all(24),
            child: Text('오류: ${details.exception}'),
          ),
        ),
      );
  runApp(const YeobaekApp());
}

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

String pad(int n) => n.toString().padLeft(2, '0');
String dateStr(DateTime d) => '${d.year}-${pad(d.month)}-${pad(d.day)}';
DateTime parseDate(String s) {
  final p = s.split('-').map(int.parse).toList();
  return DateTime(p[0], p[1], p[2]);
}

String timeStr(String iso) {
  final d = DateTime.parse(iso).toLocal();
  return '${pad(d.hour)}:${pad(d.minute)}';
}

class YeobaekApp extends StatelessWidget {
  const YeobaekApp({super.key});

  @override
  Widget build(BuildContext context) {
    final dark = MediaQuery.platformBrightnessOf(context) == Brightness.dark;
    final scheme = dark
        ? const ColorScheme.dark(
            primary: Colors.white,
            onPrimary: Colors.black,
            surface: Color(0xFF1C1C1E),
            onSurface: Color(0xFFF2F2F7),
            onSurfaceVariant: Color(0xFF98989F),
            outlineVariant: Color(0xFF2C2C2E),
          )
        : const ColorScheme.light(
            primary: Colors.black,
            onPrimary: Colors.white,
            surface: Colors.white,
            onSurface: Color(0xFF111111),
            onSurfaceVariant: Color(0xFF6E6E73),
            outlineVariant: Color(0xFFE5E5EA),
          );
    return MaterialApp(
      title: '여백',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: scheme,
        scaffoldBackgroundColor:
            dark ? const Color(0xFF000000) : const Color(0xFFFAFAFA),
        useMaterial3: true,
        chipTheme: const ChipThemeData(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(999)),
          ),
        ),
      ),
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final db = AppDatabase();
  final input = TextEditingController();
  final inputFocus = FocusNode();
  final scroll = ScrollController();
  static const monthBase = 1200;
  late final PageController monthPages =
      PageController(initialPage: monthBase);

  late String selectedDate = dateStr(DateTime.now());
  bool calendarOpen = false;
  int? editingId;
  List<NoteEntry> entries = [];
  Map<String, int> counts = {};
  late DateTime calMonth =
      DateTime(DateTime.now().year, DateTime.now().month);

  String get today => dateStr(DateTime.now());

  @override
  void initState() {
    super.initState();
    _loadDay(scrollBottom: true);
  }

  @override
  void dispose() {
    db.close();
    super.dispose();
  }

  Future<void> _loadDay({bool scrollBottom = false}) async {
    final rows = await db.dayEntries(selectedDate);
    if (!mounted) return;
    setState(() => entries = rows);
    if (scrollBottom) _scrollBottom();
  }

  void _scrollBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (scroll.hasClients) {
        scroll.jumpTo(scroll.position.maxScrollExtent);
      }
    });
  }

  Future<void> _loadCounts() async {
    final from = DateTime(calMonth.year, calMonth.month - 12, 1);
    final to = DateTime(calMonth.year, calMonth.month + 13, 0);
    final map = await db.countsBetween(dateStr(from), dateStr(to));
    if (mounted) setState(() => counts = map);
  }

  Future<void> _submit() async {
    final text = input.text.trim();
    if (text.isEmpty) return;
    await db.addEntry(text, selectedDate);
    input.clear();
    await _loadDay(scrollBottom: true);
    if (calendarOpen) _loadCounts();
    inputFocus.requestFocus();
  }

  Future<void> _backup() async {
    final rows = await db.allEntries();
    final json = jsonEncode({
      'format': 'yeobaek-v1',
      'entries': [
        for (final e in rows)
          {
            'id': e.id,
            'text': e.body,
            'forDate': e.forDate,
            'createdAt': e.createdAt,
          },
      ],
    });
    await SharePlus.instance.share(ShareParams(files: [
      XFile.fromData(Uint8List.fromList(utf8.encode(json)),
          name: 'yeobaek-$today.json', mimeType: 'application/json'),
    ]));
  }

  Future<void> _restore() async {
    final picked = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['json'],
    );
    final bytes = picked.isEmpty ? null : await picked.single.readAsBytes();
    if (bytes == null) return;
    try {
      final data = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
      if (data['format'] != 'yeobaek-v1') throw const FormatException();
      final rows = <NoteEntriesCompanion>[];
      for (final raw in data['entries'] as List) {
        final e = raw as Map<String, dynamic>;
        rows.add(NoteEntriesCompanion.insert(
          body: e['text'] as String,
          forDate: e['forDate'] as String,
          createdAt: e['createdAt'] as String,
        ));
      }
      final count = await db.importEntries(rows);
      await _loadDay(scrollBottom: true);
      if (calendarOpen) _loadCounts();
      _toast('$count건을 추가했습니다.');
    } catch (_) {
      _toast('복원하지 못했습니다. 여백 백업 파일인지 확인해 주세요.');
    }
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  void _showSettings() {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                '기록은 이 기기에만 저장됩니다. 앱을 삭제하기 전에 백업해 주세요. '
                'JSON 파일은 암호화되지 않습니다.',
              ),
            ),
            ListTile(
              title: const Text('JSON 백업'),
              onTap: () {
                Navigator.pop(context);
                _backup();
              },
            ),
            ListTile(
              title: const Text('JSON 복원'),
              onTap: () {
                Navigator.pop(context);
                _restore();
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    final dim = Theme.of(context).colorScheme.onSurfaceVariant;
    final selected = parseDate(selectedDate);
    final monthCount = counts.entries
        .where((e) => e.key.startsWith(
            '${calMonth.year}-${pad(calMonth.month)}-'))
        .fold(0, (sum, e) => sum + e.value);

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Row(
                children: [
                  Expanded(
                    child: calendarOpen
                        ? GestureDetector(
                            onTap: () {
                              final now = DateTime.now();
                              final target = monthBase +
                                  (now.year - calMonth.year) * 12 +
                                  now.month -
                                  calMonth.month;
                              monthPages.animateToPage(target,
                                  duration:
                                      const Duration(milliseconds: 300),
                                  curve: Curves.easeOut);
                            },
                            child: Text(
                              '${calMonth.year}.${pad(calMonth.month)} · $monthCount건',
                              style: TextStyle(color: dim, fontSize: 14),
                            ),
                          )
                        : Text(
                            '${selectedDate.replaceAll('-', '.')} '
                            '${weekdays[selected.weekday % 7]}요일 · ${entries.length}건',
                            style: TextStyle(color: dim, fontSize: 14),
                          ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.more_horiz),
                    onPressed: _showSettings,
                  ),
                  GestureDetector(
                    onTap: () {
                      final open = !calendarOpen;
                      setState(() => calendarOpen = open);
                      if (open) {
                        final d = parseDate(selectedDate);
                        calMonth = DateTime(d.year, d.month);
                        _loadCounts();
                        WidgetsBinding.instance.addPostFrameCallback((_) {
                          if (monthPages.hasClients) {
                            monthPages.jumpToPage(monthBase);
                          }
                        });
                      }
                    },
                    child: Container(
                      width: 96,
                      alignment: Alignment.center,
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      decoration: BoxDecoration(
                        color: calendarOpen
                            ? Theme.of(context).colorScheme.onSurface
                            : Colors.transparent,
                        border: Border.all(
                            color: Theme.of(context).colorScheme.outline),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '캘린더',
                        softWrap: false,
                        style: TextStyle(
                          fontSize: 14,
                          color: calendarOpen
                              ? Theme.of(context).colorScheme.surface
                              : null,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 250),
              curve: Curves.easeOut,
              alignment: Alignment.topCenter,
              child: calendarOpen && !keyboardOpen
                  ? _calendar()
                  : const SizedBox(width: double.infinity),
            ),
            Expanded(child: _timeline()),
            if (editingId == null) _composer(),
          ],
        ),
      ),
    );
  }

  Widget _calendar() {
    final dim = Theme.of(context).colorScheme.onSurfaceVariant;
    return Column(
      children: [
        Row(
          children: [
            for (var i = 0; i < 7; i++)
              Expanded(
                child: Center(
                  child: Text(
                    weekdays[i],
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: dim,
                    ),
                  ),
                ),
              ),
          ],
        ),
        SizedBox(
          height: 6 * 48,
          child: PageView.builder(
            controller: monthPages,
            onPageChanged: (page) {
              final base = parseDate(selectedDate);
              setState(() {
                calMonth = DateTime(
                    base.year, base.month + page - monthBase);
              });
              _loadCounts();
            },
            itemBuilder: (context, page) {
              final base = parseDate(selectedDate);
              final month =
                  DateTime(base.year, base.month + page - monthBase);
              return _monthGrid(month);
            },
          ),
        ),
      ],
    );
  }

  Widget _monthGrid(DateTime month) {
    final dim = Theme.of(context).colorScheme.onSurfaceVariant;
    final firstWeekday = DateTime(month.year, month.month, 1).weekday % 7;
    final daysInMonth = DateTime(month.year, month.month + 1, 0).day;
    return GridView.count(
      crossAxisCount: 7,
      physics: const NeverScrollableScrollPhysics(),
      childAspectRatio: 1.15,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      children: [
        for (var i = 0; i < 42; i++)
          if (i - firstWeekday + 1 < 1 ||
              i - firstWeekday + 1 > daysInMonth)
            const SizedBox()
          else
            _dayCell(month, i - firstWeekday + 1, dim),
      ],
    );
  }

  Widget _dayCell(DateTime month, int day, Color dim) {
    final date = '${month.year}-${pad(month.month)}-${pad(day)}';
    final count = counts[date] ?? 0;
    final isSelected = date == selectedDate;
    final isToday = date == today;
    final isFuture = date.compareTo(today) > 0;
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () async {
        setState(() {
          selectedDate = date;
          editingId = null;
          input.clear();
        });
        await _loadDay(scrollBottom: true);
      },
      child: Container(
        margin: const EdgeInsets.all(2),
        decoration: BoxDecoration(
          color: isSelected ? scheme.onSurface : null,
          borderRadius: BorderRadius.circular(12),
          border: isToday && !isSelected
              ? Border.all(color: scheme.onSurface)
              : null,
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              '$day',
              style: TextStyle(
                fontSize: 16,
                fontWeight:
                    isToday && !isSelected ? FontWeight.bold : FontWeight.w500,
                color: isSelected
                    ? scheme.surface
                    : isToday
                        ? scheme.onSurface
                        : isFuture
                            ? dim
                            : null,
              ),
            ),
            const SizedBox(height: 2),
            if (count > 0)
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                decoration: BoxDecoration(
                  color: scheme.onSurface,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '$count',
                  style: TextStyle(
                    color: scheme.surface,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              )
            else
              const SizedBox(height: 17),
          ],
        ),
      ),
    );
  }

  Widget _timeline() {
    if (entries.isEmpty) {
      return ListView(
        controller: scroll,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        children: [
          _row(
            time: timeStr(DateTime.now().toUtc().toIso8601String()),
            dotted: true,
            child: _entryText(
              '오늘의 기록을 남겨주세요',
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          _filler(),
        ],
      );
    }
    return ListView.builder(
      controller: scroll,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      itemCount: entries.length + 1,
      itemBuilder: (context, index) {
        if (index == entries.length) return _filler();
        final entry = entries[index];
        final isLast = index == entries.length - 1;
        if (editingId == entry.id) {
          return _row(
            time: timeStr(entry.createdAt),
            dotted: isLast,
            child: _editBox(entry),
          );
        }
        final canEdit =
            dateStr(DateTime.parse(entry.createdAt).toLocal()) == today;
        final addedAnotherDay =
            dateStr(DateTime.parse(entry.createdAt).toLocal()) !=
                entry.forDate;
        return _row(
          time: timeStr(entry.createdAt),
          dotted: isLast,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: canEdit
                    ? () => setState(() => editingId = entry.id)
                    : null,
                child: _entryText(entry.body),
              ),
              if (addedAnotherDay)
                Container(
                  margin: const EdgeInsets.only(top: 4),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    border: Border.all(color: Theme.of(context).colorScheme.onSurface.withValues(alpha: .5)),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _addedLabel(entry),
                    style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.onSurface),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }

  String _addedLabel(NoteEntry entry) {
    final added = DateTime.parse(entry.createdAt).toLocal();
    final yearPart =
        added.year != parseDate(entry.forDate).year ? '${added.year}년 ' : '';
    return '$yearPart${added.month}월 ${added.day}일 ${timeStr(entry.createdAt)}에 추가';
  }

  Widget _entryText(String text, {Color? color}) {
    final runes = text.runes.toList();
    if (runes.isEmpty) return const SizedBox();
    return Text.rich(
      TextSpan(
        style: TextStyle(fontSize: 16, height: 1.75, color: color),
        children: [
          TextSpan(
            text: String.fromCharCode(runes.first),
            style: TextStyle(fontSize: 16 * 1.3, height: 1),
          ),
          TextSpan(text: String.fromCharCodes(runes.skip(1))),
        ],
      ),
    );
  }

  Widget _row({
    required String time,
    required bool dotted,
    required Widget child,
  }) {
    final dim = Theme.of(context).colorScheme.onSurfaceVariant;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 48,
            child: Padding(
              padding: const EdgeInsets.only(top: 7, right: 8),
              child: Text(
                time,
                textAlign: TextAlign.right,
                style: TextStyle(
                  fontSize: 12,
                  color: dim,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ),
          ),
          SizedBox(
            width: 16,
            child: Stack(
              alignment: Alignment.topCenter,
              children: [
                Positioned(
                  top: 0,
                  bottom: 0,
                  child: dotted
                      ? CustomPaint(
                          size: const Size(1, double.infinity),
                          painter: _DottedPainter(Theme.of(context).colorScheme.onSurface),
                        )
                      : Container(
                          width: 1,
                          color: Theme.of(context).colorScheme.onSurface.withValues(alpha: .25),
                        ),
                ),
                Container(
                  margin: const EdgeInsets.only(top: 11),
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.onSurface,
                    shape: BoxShape.circle,
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(left: 8, bottom: 12),
              child: child,
            ),
          ),
        ],
      ),
    );
  }

  Widget _filler() {
    return SizedBox(
      height: 48,
      child: Row(
        children: [
          const SizedBox(width: 48),
          SizedBox(
            width: 16,
            child: Center(
              child: CustomPaint(
                size: const Size(1, 44),
                painter: _DottedPainter(Theme.of(context).colorScheme.onSurface),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _editBox(NoteEntry entry) {
    final controller = TextEditingController(text: entry.body);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        border:
            Border.all(color: Theme.of(context).colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          TextField(
            controller: controller,
            autofocus: true,
            minLines: 3,
            maxLines: null,
            textInputAction: TextInputAction.send,
            decoration: const InputDecoration(border: InputBorder.none),
            onSubmitted: (_) => _saveEdit(entry.id, controller.text),
          ),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              OutlinedButton(
                onPressed: () => setState(() => editingId = null),
                child: const Text('취소'),
              ),
              const SizedBox(width: 8),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.onSurface, foregroundColor: Theme.of(context).colorScheme.surface),
                onPressed: () => _saveEdit(entry.id, controller.text),
                child: const Text('저장'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Future<void> _saveEdit(int id, String text) async {
    if (text.trim().isEmpty) return;
    await db.updateEntryText(id, text.trim());
    setState(() => editingId = null);
    await _loadDay();
  }

  Widget _composer() {
    final selected = parseDate(selectedDate);
    final hint = selectedDate == today
        ? '지금 떠오르는 생각을 적어 주세요.'
        : '${selected.month}월 ${selected.day}일의 기록을 적어 주세요.';
    return SafeArea(
      top: false,
      child: Container(
        margin: const EdgeInsets.fromLTRB(16, 8, 16, 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surface,
          border:
              Border.all(color: Theme.of(context).colorScheme.outlineVariant),
          borderRadius: BorderRadius.circular(16),
          boxShadow: const [
            BoxShadow(color: Color(0x0F000000), blurRadius: 16),
          ],
        ),
        child: Stack(
          children: [
            TextField(
              controller: input,
              focusNode: inputFocus,
              minLines: 2,
              maxLines: 6,
              textInputAction: TextInputAction.send,
              decoration: InputDecoration(
                hintText: hint,
                border: InputBorder.none,
                contentPadding: const EdgeInsets.only(right: 44),
              ),
              onSubmitted: (_) => _submit(),
              onChanged: (_) => setState(() {}),
            ),
            Positioned(
              right: 0,
              bottom: 0,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTapDown: (_) => _submit(),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Icon(
                    Icons.subdirectory_arrow_left,
                    color: input.text.trim().isEmpty
                        ? Theme.of(context).colorScheme.onSurfaceVariant
                        : Theme.of(context).colorScheme.onSurface,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DottedPainter extends CustomPainter {
  const _DottedPainter(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color.withValues(alpha: .35)
      ..strokeWidth = 1;
    for (var y = 0.0; y < size.height; y += 6) {
      canvas.drawLine(Offset(0, y), Offset(0, y + 2), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _DottedPainter oldDelegate) => oldDelegate.color != color;
}
