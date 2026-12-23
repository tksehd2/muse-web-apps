import 'dart:convert';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import 'database.dart';

void main() {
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
        fontFamily: 'MaruBuri',
        colorScheme: scheme,
        scaffoldBackgroundColor: dark
            ? const Color(0xFF000000)
            : const Color(0xFFFAFAFA),
        useMaterial3: true,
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

class _HomePageState extends State<HomePage>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final db = AppDatabase();
  final input = TextEditingController();
  final inputFocus = FocusNode();
  final scroll = ScrollController();
  static const monthBase = 1200;
  late final PageController monthPages = PageController(initialPage: monthBase);

  late String selectedDate = dateStr(DateTime.now());
  bool calendarOpen = false;
  int? editingId;
  TextEditingController? editController;
  final editKey = GlobalKey();
  final timelineKey = GlobalKey();
  bool editWasVisible = false;
  List<NoteEntry> entries = [];
  Map<String, int> counts = {};
  String? countsLoadedFor;
  // 캘린더 페이지의 기준 달. 선택 날짜가 바뀌어도 흔들리지 않게 고정한다.
  final DateTime baseMonth = DateTime(
    DateTime.now().year,
    DateTime.now().month,
  );
  late DateTime calMonth = baseMonth;

  DateTime monthForPage(int page) =>
      DateTime(baseMonth.year, baseMonth.month + page - monthBase);
  int pageForMonth(DateTime month) =>
      monthBase +
      (month.year - baseMonth.year) * 12 +
      month.month -
      baseMonth.month;

  String get today => dateStr(DateTime.now());

  late final AnimationController dotPulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 550),
  )..repeat(reverse: true);

  // 키보드가 올라오기 직전 맨 아래에 있었으면, 뷰포트가 줄어드는
  // 동안 최신 기록이 입력 박스 위에 붙어 있도록 따라간다.
  // 위로 스크롤해 읽는 중이면 건드리지 않는다.
  double _prevKeyboardInset = 0;
  bool _pinToBottomOnKeyboard = false;

  @override
  void didChangeMetrics() {
    final view = View.of(context);
    final inset = view.viewInsets.bottom / view.devicePixelRatio;
    if (_prevKeyboardInset == 0 && inset > 0 && scroll.hasClients) {
      _pinToBottomOnKeyboard =
          scroll.position.pixels >= scroll.position.maxScrollExtent - 80;
    }
    if (inset == 0) _pinToBottomOnKeyboard = false;
    _prevKeyboardInset = inset;
    // 편집 중 키보드가 올라오면 편집 행이 키보드 위에 보이게 맞춘다.
    if (editingId != null && inset > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final ctx = editKey.currentContext;
        if (ctx != null) {
          Scrollable.ensureVisible(ctx, alignment: 0.9);
        }
      });
    }
    if (_pinToBottomOnKeyboard && inset > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (scroll.hasClients) {
          scroll.jumpTo(scroll.position.maxScrollExtent);
        }
      });
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadDay(scrollBottom: true);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    dotPulse.dispose();
    input.dispose();
    inputFocus.dispose();
    editController?.dispose();
    scroll.dispose();
    monthPages.dispose();
    db.close();
    super.dispose();
  }

  void _startEdit(NoteEntry entry) {
    editController?.dispose();
    editController = TextEditingController(text: entry.body);
    editWasVisible = false;
    setState(() => editingId = entry.id);
  }

  void _endEdit() {
    editController?.dispose();
    editController = null;
    setState(() => editingId = null);
  }

  Future<void> _loadDay({bool scrollBottom = false}) async {
    final rows = await db.dayEntries(selectedDate);
    if (!mounted) return;
    setState(() => entries = rows);
    if (scrollBottom) _scrollBottom();
  }

  void _scrollBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!scroll.hasClients) return;
      if (scroll.position.pixels >= scroll.position.maxScrollExtent - 1) {
        return;
      }
      scroll.jumpTo(scroll.position.maxScrollExtent);
    });
  }

  Future<void> _loadCounts() async {
    final key = '${calMonth.year}-${calMonth.month}';
    if (countsLoadedFor == key) return;
    countsLoadedFor = key;
    final from = DateTime(calMonth.year, calMonth.month, 1);
    final to = DateTime(calMonth.year, calMonth.month + 1, 0);
    final map = await db.countsBetween(dateStr(from), dateStr(to));
    if (mounted) setState(() => counts = map);
  }

  Future<void> _submit() async {
    final text = input.text.trim();
    if (text.isEmpty) return;
    final createdAt = DateTime.now().toUtc().toIso8601String();
    final int id;
    try {
      id = await db.addEntry(text, selectedDate, createdAt);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('저장 오류: $e')));
      }
      return;
    }
    // 전체를 다시 읽지 않고 새 항목만 끝에 붙인다. 포커스도 건드리지 않는다.
    // 다시 읽고 포커스를 재요청하면 Safari 주소창이 매번 점프한다.
    input.clear();
    setState(() {
      entries = [
        ...entries,
        NoteEntry(
          id: id,
          body: text,
          forDate: selectedDate,
          createdAt: createdAt,
        ),
      ];
      counts = {...counts, selectedDate: (counts[selectedDate] ?? 0) + 1};
      countsLoadedFor = null;
    });
    _scrollBottom();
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
    await SharePlus.instance.share(
      ShareParams(
        files: [
          XFile.fromData(
            Uint8List.fromList(utf8.encode(json)),
            name: 'yeobaek-$today.json',
            mimeType: 'application/json',
          ),
        ],
      ),
    );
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
        rows.add(
          NoteEntriesCompanion.insert(
            body: e['text'] as String,
            forDate: e['forDate'] as String,
            createdAt: e['createdAt'] as String,
          ),
        );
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
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  void _showSettings() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.transparent,
      elevation: 0,
      builder: (context) => Container(
        decoration: BoxDecoration(
          color: Theme.of(context).scaffoldBackgroundColor,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
          boxShadow: const [
            BoxShadow(
              color: Color(0x1F000000),
              offset: Offset(0, -4),
              blurRadius: 16,
            ),
          ],
        ),
        child: SafeArea(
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
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final dim = Theme.of(context).colorScheme.onSurfaceVariant;
    final selected = parseDate(selectedDate);
    final monthCount = counts.entries
        .where(
          (e) => e.key.startsWith('${calMonth.year}-${pad(calMonth.month)}-'),
        )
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
                            onTap: () async {
                              final now = DateTime.now();
                              monthPages.animateToPage(
                                pageForMonth(DateTime(now.year, now.month)),
                                duration: const Duration(milliseconds: 300),
                                curve: Curves.easeOut,
                              );
                              if (selectedDate != today) {
                                editController?.dispose();
                                editController = null;
                                setState(() {
                                  selectedDate = today;
                                  editingId = null;
                                });
                                await _loadDay(scrollBottom: true);
                              }
                            },
                            child: Text(
                              '${calMonth.year}.${pad(calMonth.month)} · $monthCount건',
                              style: TextStyle(
                                color: dim,
                                fontSize: 14,
                                letterSpacing: 0.28,
                              ),
                            ),
                          )
                        : Text(
                            '${selectedDate.replaceAll('-', '.')} '
                            '${weekdays[selected.weekday % 7]}요일 · ${entries.length}건',
                            style: TextStyle(
                              color: dim,
                              fontSize: 14,
                              letterSpacing: 0.28,
                            ),
                          ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.more_horiz),
                    onPressed: _showSettings,
                  ),
                  IconButton(
                    icon: Icon(
                      calendarOpen
                          ? Icons.calendar_month
                          : Icons.calendar_month_outlined,
                    ),
                    onPressed: () {
                      final open = !calendarOpen;
                      if (open && editingId != null) _endEdit();
                      setState(() => calendarOpen = open);
                      if (open) {
                        final d = parseDate(selectedDate);
                        calMonth = DateTime(d.year, d.month);
                        final targetPage = pageForMonth(calMonth);
                        _loadCounts();
                        WidgetsBinding.instance.addPostFrameCallback((_) {
                          if (monthPages.hasClients) {
                            monthPages.jumpToPage(targetPage);
                          }
                        });
                      }
                    },
                  ),
                ],
              ),
            ),
            if (calendarOpen) _calendar(),
            Expanded(
              child: NotificationListener<ScrollUpdateNotification>(
                onNotification: (n) {
                  if (editingId != null && n.dragDetails != null) {
                    final editBox =
                        editKey.currentContext?.findRenderObject()
                            as RenderBox?;
                    final timelineBox =
                        timelineKey.currentContext?.findRenderObject()
                            as RenderBox?;
                    if (editBox != null &&
                        timelineBox != null &&
                        editBox.hasSize) {
                      final editRect =
                          editBox.localToGlobal(Offset.zero) & editBox.size;
                      final timelineRect =
                          timelineBox.localToGlobal(Offset.zero) &
                          timelineBox.size;
                      if (editRect.overlaps(timelineRect)) {
                        editWasVisible = true;
                      } else if (editWasVisible) {
                        _endEdit();
                      }
                    }
                  }
                  return false;
                },
                child: KeyedSubtree(key: timelineKey, child: _timeline()),
              ),
            ),
            if (editingId == null && !calendarOpen) _composer(),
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
        AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOutCubic,
          height:
              ((DateTime(calMonth.year, calMonth.month, 1).weekday % 7 +
                      DateTime(calMonth.year, calMonth.month + 1, 0).day +
                      6) ~/
                  7) *
              48.0,
          child: PageView.builder(
            controller: monthPages,
            onPageChanged: (page) {
              setState(() => calMonth = monthForPage(page));
              _loadCounts();
            },
            itemBuilder: (context, page) => _monthGrid(monthForPage(page)),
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
          if (i - firstWeekday + 1 < 1 || i - firstWeekday + 1 > daysInMonth)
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
        if (date == selectedDate) return;
        editController?.dispose();
        editController = null;
        setState(() {
          selectedDate = date;
          editingId = null;
        });
        await _loadDay();
        if (scroll.hasClients) scroll.jumpTo(0);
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
                fontWeight: isToday && !isSelected
                    ? FontWeight.bold
                    : FontWeight.w500,
                color: isSelected
                    ? scheme.surface
                    : isToday
                    ? scheme.onSurface
                    : isFuture
                    ? dim
                    : null,
              ),
            ),
            if (count > 0) ...[
              Container(
                width: 18,
                height: 1,
                margin: const EdgeInsets.symmetric(vertical: 1),
                color: isSelected ? scheme.surface : dim,
              ),
              Text(
                '${count > 999 ? 999 : count}',
                style: TextStyle(
                  fontSize: 11,
                  color: isSelected ? scheme.surface : dim,
                ),
              ),
            ] else
              const SizedBox(height: 20),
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
            first: true,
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
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      itemCount: entries.length + 1,
      itemBuilder: (context, index) {
        if (index == entries.length) return _filler();
        final entry = entries[index];
        final isLast = index == entries.length - 1;
        if (editingId == entry.id) {
          return KeyedSubtree(
            key: editKey,
            child: _row(
              time: timeStr(entry.createdAt),
              dotted: isLast,
              first: index == 0,
              child: _editBox(entry),
            ),
          );
        }
        final canEdit =
            dateStr(DateTime.parse(entry.createdAt).toLocal()) == today;
        final addedAnotherDay =
            dateStr(DateTime.parse(entry.createdAt).toLocal()) != entry.forDate;
        final row = _row(
          time: timeStr(entry.createdAt),
          dotted: isLast,
          first: index == 0,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                onTap: canEdit && !calendarOpen
                    ? () => _startEdit(entry)
                    : null,
                child: _entryText(entry.body),
              ),
              if (addedAnotherDay)
                Container(
                  margin: const EdgeInsets.only(top: 4),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    border: Border.all(
                      color: Theme.of(
                        context,
                      ).colorScheme.onSurface.withValues(alpha: .5),
                    ),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    _addedLabel(entry),
                    style: TextStyle(
                      fontSize: 12,
                      color: Theme.of(context).colorScheme.onSurface,
                    ),
                  ),
                ),
            ],
          ),
        );
        return row;
      },
    );
  }

  String _addedLabel(NoteEntry entry) {
    final added = DateTime.parse(entry.createdAt).toLocal();
    final yearPart = added.year != parseDate(entry.forDate).year
        ? '${added.year}년 '
        : '';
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
    required bool first,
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
                if (!first)
                  Positioned(
                    top: 0,
                    height: 14,
                    child: Container(
                      width: 1,
                      color: Theme.of(
                        context,
                      ).colorScheme.onSurface.withValues(alpha: .25),
                    ),
                  ),
                Positioned(
                  top: 14,
                  bottom: 0,
                  child: dotted
                      ? CustomPaint(
                          size: const Size(1, double.infinity),
                          painter: _DottedPainter(
                            Theme.of(context).colorScheme.onSurface,
                          ),
                        )
                      : Container(
                          width: 1,
                          color: Theme.of(
                            context,
                          ).colorScheme.onSurface.withValues(alpha: .25),
                        ),
                ),
                FadeTransition(
                  opacity: dotted && !calendarOpen
                      ? Tween<double>(begin: 0.2, end: 1).animate(
                          CurvedAnimation(
                            parent: dotPulse,
                            curve: Curves.easeInOut,
                          ),
                        )
                      : const AlwaysStoppedAnimation(1),
                  child: Container(
                    margin: const EdgeInsets.only(top: 11),
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.onSurface,
                      shape: BoxShape.circle,
                    ),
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
                painter: _DottedPainter(
                  Theme.of(context).colorScheme.onSurface,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _editBox(NoteEntry entry) {
    final controller = editController!;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          TextField(
            controller: controller,
            autofocus: true,
            minLines: 3,
            maxLines: 6,
            textInputAction: TextInputAction.send,
            decoration: const InputDecoration(border: InputBorder.none),
            onSubmitted: (_) => _saveEdit(entry.id, controller.text),
          ),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              OutlinedButton(onPressed: _endEdit, child: const Text('취소')),
              const SizedBox(width: 8),
              FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: Theme.of(context).colorScheme.onSurface,
                  foregroundColor: Theme.of(context).colorScheme.surface,
                ),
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
    _endEdit();
    setState(() {
      entries = [
        for (final e in entries)
          if (e.id == id)
            NoteEntry(
              id: e.id,
              body: text.trim(),
              forDate: e.forDate,
              createdAt: e.createdAt,
            )
          else
            e,
      ];
    });
  }

  Widget _composer() {
    final selected = parseDate(selectedDate);
    final hint = selectedDate == today
        ? '지금 떠오르는 생각을 적어 주세요.'
        : '${selected.month}월 ${selected.day}일의 기록을 적어 주세요.';
    return SafeArea(
      top: false,
      child: Container(
        // 웹 standalone에서는 SafeArea 하단 인셋이 0으로 와서
        // 홈 인디케이터 영역만큼 직접 띄운다. 키보드가 열리면 붙인다.
        margin: EdgeInsets.fromLTRB(
          16,
          8,
          16,
          MediaQuery.viewInsetsOf(context).bottom > 0 ? 8 : 28,
        ),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surface,
          border: Border.all(
            color: Theme.of(context).colorScheme.outlineVariant,
          ),
          borderRadius: BorderRadius.circular(16),
          boxShadow: const [
            BoxShadow(
              color: Color(0x0F000000),
              offset: Offset(0, 2),
              blurRadius: 12,
            ),
          ],
        ),
        child: Stack(
          children: [
            TextField(
              controller: input,
              focusNode: inputFocus,
              autofillHints: const [],
              // Safari에서 키보드만 닫히고 포커스가 남으면 다시 탭해도
              // 키보드가 안 올라온다. 탭할 때마다 포커스를 새로 잡는다.
              onTap: () {
                if (inputFocus.hasFocus) {
                  inputFocus.unfocus();
                  WidgetsBinding.instance.addPostFrameCallback(
                    (_) => inputFocus.requestFocus(),
                  );
                }
              },
              minLines: 2,
              maxLines: 2,
              textInputAction: TextInputAction.send,
              decoration: InputDecoration(
                hintText: hint,
                border: InputBorder.none,
                contentPadding: const EdgeInsets.only(right: 44),
              ),
              onSubmitted: (_) async {
                await _submit();
                inputFocus.requestFocus();
              },
            ),
            Positioned(
              right: 0,
              bottom: 0,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTapDown: (_) => _submit(),
                child: Padding(
                  padding: const EdgeInsets.only(left: 12, top: 12),
                  child: ValueListenableBuilder<TextEditingValue>(
                    valueListenable: input,
                    builder: (context, value, _) => Icon(
                      Icons.subdirectory_arrow_left,
                      color: value.text.trim().isEmpty
                          ? Theme.of(context).colorScheme.onSurfaceVariant
                          : Theme.of(context).colorScheme.onSurface,
                    ),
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
  bool shouldRepaint(covariant _DottedPainter oldDelegate) =>
      oldDelegate.color != color;
}
