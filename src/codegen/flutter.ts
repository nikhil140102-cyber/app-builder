import { brand } from '@/config/brand';
import { iconDef, isCustomIcon } from '@/core/icons';
import { walkNodes } from '@/core/tree';
import type { AppDoc, GeneratedFile, PageDoc, WidgetNode } from '@/core/types';
import { FORM_HELPER_TYPES } from '@/widgets/controls';
import { isTappable, needsLauncher, tapKind, usesBackend, usesPageState } from './actions';
import { hasBinding, makeRenderer, navPages } from './common';
import { backendFiles, backendPackages } from './flutterBackend';
import { flutterWorkflow } from './workflow';
import { backendGuide, flutterGuide, flutterReadme } from './guides';
import { cleanOrg, dartColor, dartString, snake } from './helpers';

const crlf = (s: string) => s.replace(/\r?\n/g, '\r\n');

export function flutterPackageName(doc: AppDoc) {
  return snake(doc.name) || 'my_app';
}

/** "Open Sans" → "openSansTextTheme" (google_fonts method), or null for the phone's own font. */
export function googleFontMethod(font: string): string | null {
  if (!font || font === 'System') return null;
  const words = font.split(/\s+/);
  return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('') + 'TextTheme';
}

/** Divider with dashed / dotted / double / zigzag lines and optional text in the middle. */
const AB_DIVIDER = `import 'package:flutter/material.dart';

/// A divider line: solid, dashed, dotted, double or zigzag, with optional text in it.
class AbDivider extends StatelessWidget {
  const AbDivider({super.key, this.style = 'solid', this.color = const Color(0xFFE2E2E2), this.thickness = 1, this.label, this.labelColor = const Color(0xFF7A7A7A), this.labelAlign = 'center'});

  final String style;
  final Color color;
  final double thickness;
  final String? label;
  final Color labelColor;
  final String labelAlign;

  Widget _line() => SizedBox(
        height: style == 'zigzag' ? thickness * 4 + 4 : (style == 'double' ? thickness * 3 + 2 : thickness + 2),
        child: CustomPaint(painter: _LinePainter(style, color, thickness), size: Size.infinite),
      );

  @override
  Widget build(BuildContext context) {
    final text = label?.trim() ?? '';
    if (text.isEmpty) return Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: _line());
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(children: [
        labelAlign == 'start' ? SizedBox(width: 16, child: _line()) : Expanded(child: _line()),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: Text(text, style: TextStyle(color: labelColor, fontSize: 13))),
        labelAlign == 'end' ? SizedBox(width: 16, child: _line()) : Expanded(child: _line()),
      ]),
    );
  }
}

class _LinePainter extends CustomPainter {
  _LinePainter(this.style, this.color, this.thickness);
  final String style;
  final Color color;
  final double thickness;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = thickness
      ..style = PaintingStyle.stroke
      ..strokeCap = style == 'dotted' ? StrokeCap.round : StrokeCap.butt;
    final y = size.height / 2;
    switch (style) {
      case 'dashed':
      case 'dotted':
        final dash = style == 'dashed' ? thickness * 6 : 0.01;
        final gap = style == 'dashed' ? thickness * 4 : thickness * 3;
        for (double x = 0; x < size.width; x += dash + gap) {
          canvas.drawLine(Offset(x, y), Offset((x + dash).clamp(0, size.width).toDouble(), y), paint);
        }
      case 'double':
        canvas.drawLine(Offset(0, y - thickness), Offset(size.width, y - thickness), paint);
        canvas.drawLine(Offset(0, y + thickness), Offset(size.width, y + thickness), paint);
      case 'zigzag':
        final h = thickness * 2;
        final path = Path()..moveTo(0, y + h / 2);
        var up = true;
        for (double x = h * 2; x <= size.width + h * 2; x += h * 2) {
          path.lineTo(x, up ? y - h / 2 : y + h / 2);
          up = !up;
        }
        canvas.drawPath(path, paint);
      default:
        canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _LinePainter old) => old.style != style || old.color != color || old.thickness != thickness;
}
`;

export function generateFlutter(doc: AppDoc): GeneratedFile[] {
  const { names, renderList } = makeRenderer(doc, 'flutter');
  const pkg = flutterPackageName(doc);
  const org = cleanOrg(doc.org ?? '');
  const files: GeneratedFile[] = [];
  const tabs = navPages(doc);
  const tabIndex = new Map(tabs.map((t, i) => [t.pageId, i]));
  const isTap = (nd: WidgetNode) => isTappable(nd);
  const pageUses = (page: PageDoc) => {
    const u = { launcher: false, forms: false, inputs: false, actions: false, backend: false, api: false, dataList: false, divider: false, customIcon: false };
    walkNodes(page.nodes, (nd) => {
      if (isTap(nd) && needsLauncher(nd.props)) u.launcher = true;
      if (FORM_HELPER_TYPES.has(nd.type)) u.forms = true;
      if (nd.type === 'divider' && (String(nd.props.lineStyle ?? 'solid') !== 'solid' || String(nd.props.label ?? '').trim())) u.divider = true;
      if (nd.type === 'input') u.inputs = true;
      if ((nd.type === 'icon' || nd.type === 'iconbutton') && isCustomIcon(nd.props.name)) u.customIcon = true;
      // Search / filter needs the page's field state (value(), setValue(), changes).
      if (isTap(nd) && usesPageState(nd.props)) u.inputs = true;
      if ((nd.type === 'datalist' || nd.type === 'total') && String(nd.props.filterBy ?? '').trim()) u.inputs = true;
      if (isTap(nd) && usesBackend(nd.props)) {
        u.actions = true;
        const saveToApi = tapKind(nd.props) === 'save' && String(nd.props.saveTo) === 'api';
        if (saveToApi) u.api = true;
        else u.backend = true;
      }
      if (nd.type === 'datalist' || nd.type === 'total') {
        u.dataList = true;
        if (String(nd.props.source) === 'api') u.api = true;
        else u.backend = true;
      }
      if (Object.values(nd.props).some(hasBinding)) u.backend = true; // fill() lives in backend.dart
    });
    return { ...u, stateful: u.forms || u.inputs || u.actions };
  };
  const all = doc.pages.map(pageUses);
  const usesLauncher = all.some((u) => u.launcher);
  const usesForms = all.some((u) => u.forms);
  const usesApi = all.some((u) => u.api);
  const usesDataList = all.some((u) => u.dataList);
  const usesActions = all.some((u) => u.stateful);
  const guarded = new Set(doc.pages.filter((p) => p.requiresLogin).map((p) => p.id));
  // Google font from App → Theme (google_fonts downloads it on first launch and caches it).
  const fontMethod = googleFontMethod(doc.theme.font);
  const extraPackages = [...(usesLauncher ? ['url_launcher'] : []), ...(fontMethod ? ['google_fonts'] : []), ...backendPackages(doc, { api: usesApi })];
  const loginPage = doc.pages.find((p) => p.id === doc.backend.loginPageId && !p.requiresLogin);
  const guard = (id: string, widget: string) =>
    guarded.has(id) ? `AuthGuard(${loginPage ? `login: ${names.get(loginPage.id)!.className}(), ` : ''}child: ${widget})` : widget;

  /* ---------- project files ---------- */

  files.push({
    path: 'pubspec.yaml',
    keepIfExists: true,
    content: `name: ${pkg}
description: ${JSON.stringify(`${doc.name} — generated by ${brand.name}`)}
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: ^3.6.0

dependencies:
  flutter:
    sdk: flutter
${extraPackages.map((pk) => `  ${pk}: any\n`).join('')}
dev_dependencies:
  flutter_test:
    sdk: flutter

flutter:
  uses-material-design: true
`,
  });

  files.push({
    path: 'analysis_options.yaml',
    keepIfExists: true,
    content: `# Analyzer settings for this generated app.
# For stricter style checks: add flutter_lints to dev_dependencies in
# pubspec.yaml and put this line at the top of this file:
#   include: package:flutter_lints/flutter.yaml
analyzer:
  exclude:
    - build/**
`,
  });

  /* ---------- app code ---------- */

  const imports = doc.pages.map((p) => `import 'pages/${names.get(p.id)!.fileName}';`).join('\n');
  const routes = doc.pages
    .map((p) => {
      const nm = names.get(p.id)!;
      const target = tabIndex.has(p.id) ? `const MainShell(initialIndex: ${tabIndex.get(p.id)})` : `const ${guard(p.id, `${nm.className}()`)}`;
      return `        '${nm.route}': (context) => ${target},`;
    })
    .join('\n');

  const shell = tabs.length
    ? `

/// Bottom navigation bar shared by the main pages.
class MainShell extends StatefulWidget {
  const MainShell({super.key, this.initialIndex = 0});

  final int initialIndex;

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  late int index = widget.initialIndex;

  static const pages = <Widget>[
${tabs.map((t) => `    ${guard(t.pageId, `${names.get(t.pageId)!.className}()`)},`).join('\n')}
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: pages[index],
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (i) => setState(() => index = i),
        destinations: const [
${tabs.map((t) => `          NavigationDestination(icon: Icon(Icons.${iconDef(t.icon).flutter}), label: ${dartString(t.label || 'Tab')}),`).join('\n')}
        ],
      ),
    );
  }
}
`
    : '';

  files.push({
    path: 'lib/main.dart',
    content: `// ${doc.name} — generated by ${brand.name}
import 'package:flutter/material.dart';
${fontMethod ? "import 'package:google_fonts/google_fonts.dart';\n" : ''}
import 'backend/backend.dart';
${imports}
${fontMethod ? `
/// Uses the theme's Google font. The automatic tests turn this off, because they run offline.
bool useGoogleFonts = true;
` : ''}
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Backend.init();
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: ${dartString(doc.name)},
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: ${dartColor(doc.theme.primary)},
        scaffoldBackgroundColor: ${dartColor(doc.theme.background)},${fontMethod ? `
        textTheme: useGoogleFonts ? GoogleFonts.${fontMethod}() : null,` : ''}
      ),
      initialRoute: '/',
      routes: {
${routes}
      },
    );
  }
}
${shell}`,
  });

  if (all.some((u) => u.divider)) files.push({ path: 'lib/widgets/ab_divider.dart', content: AB_DIVIDER });

  if (usesForms) {
    files.push({
      path: 'lib/widgets/form_controls.dart',
      content: `// Form controls used by the generated pages. They remember their own value.
import 'package:flutter/material.dart';

class AbCheckbox extends StatefulWidget {
  const AbCheckbox({super.key, required this.label, this.initial = false, this.onChanged});

  final String label;
  final bool initial;
  final ValueChanged<bool>? onChanged;

  @override
  State<AbCheckbox> createState() => _AbCheckboxState();
}

class _AbCheckboxState extends State<AbCheckbox> {
  late bool value = widget.initial;

  @override
  void initState() {
    super.initState();
    widget.onChanged?.call(value);
  }

  @override
  Widget build(BuildContext context) {
    return CheckboxListTile(
      contentPadding: EdgeInsets.zero,
      controlAffinity: ListTileControlAffinity.leading,
      title: Text(widget.label),
      value: value,
      onChanged: (v) {
        setState(() => value = v ?? false);
        widget.onChanged?.call(value);
      },
    );
  }
}

class AbSwitch extends StatefulWidget {
  const AbSwitch({super.key, required this.label, this.initial = false, this.onChanged});

  final String label;
  final bool initial;
  final ValueChanged<bool>? onChanged;

  @override
  State<AbSwitch> createState() => _AbSwitchState();
}

class _AbSwitchState extends State<AbSwitch> {
  late bool value = widget.initial;

  @override
  void initState() {
    super.initState();
    widget.onChanged?.call(value);
  }

  @override
  Widget build(BuildContext context) {
    return SwitchListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(widget.label),
      value: value,
      onChanged: (v) {
        setState(() => value = v);
        widget.onChanged?.call(v);
      },
    );
  }
}

class AbDropdown extends StatefulWidget {
  const AbDropdown({super.key, required this.label, required this.options, this.onChanged});

  final String label;
  final List<String> options;
  final ValueChanged<String?>? onChanged;

  @override
  State<AbDropdown> createState() => _AbDropdownState();
}

class _AbDropdownState extends State<AbDropdown> {
  @override
  void initState() {
    super.initState();
    widget.onChanged?.call(widget.options.isEmpty ? null : widget.options.first);
  }

  @override
  Widget build(BuildContext context) {
    return DropdownMenu<String>(
      label: Text(widget.label),
      initialSelection: widget.options.isEmpty ? null : widget.options.first,
      expandedInsets: EdgeInsets.zero,
      onSelected: widget.onChanged,
      dropdownMenuEntries: [for (final o in widget.options) DropdownMenuEntry(value: o, label: o)],
    );
  }
}
`,
    });
  }

  files.push(...backendFiles(doc, { api: usesApi, dataList: usesDataList, pageActions: usesActions }));

  for (const page of doc.pages) {
    const nm = names.get(page.id)!;
    const uses = pageUses(page);
    const head = uses.stateful
      ? `class ${nm.className} extends StatefulWidget {
  const ${nm.className}({super.key});

  @override
  State<${nm.className}> createState() => _${nm.className}State();
}

class _${nm.className}State extends State<${nm.className}> with PageActions {`
      : `class ${nm.className} extends StatelessWidget {
  const ${nm.className}({super.key});
`;
    const pageImportLines = [
      uses.launcher ? "import 'package:url_launcher/url_launcher.dart';" : '',
      '',
      uses.backend || uses.actions ? "import '../backend/backend.dart';" : '',
      uses.api ? "import '../backend/api.dart';" : '',
      uses.dataList ? "import '../backend/data_list.dart';" : '',
      uses.stateful ? "import '../backend/page_actions.dart';" : '',
      uses.forms ? "import '../widgets/form_controls.dart';" : '',
      uses.divider ? "import '../widgets/ab_divider.dart';" : '',
    ]
      .filter((l, i, arr) => l || (i === 1 && arr.slice(2).some(Boolean)))
      .join('\n');
    const appBar = page.showAppBar
      ? `\n      appBar: AppBar(title: Text(${dartString(page.title || page.name)}), backgroundColor: ${dartColor(page.background)}),`
      : '';
    files.push({
      path: `lib/pages/${nm.fileName}`,
      content: `${uses.customIcon ? "import 'dart:convert';\n\n" : ''}import 'package:flutter/material.dart';
${pageImportLines ? pageImportLines + '\n' : ''}
${head}
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ${dartColor(page.background)},${appBar}
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
${renderList(page.nodes, 14)}
            ],
          ),
        ),
      ),
    );
  }
}
`,
    });
  }

  /* ---------- automatic tests ---------- */

  const pageImports = doc.pages.map((p) => `import 'package:${pkg}/pages/${names.get(p.id)!.fileName}';`).join('\n');
  const pageTests = doc.pages
    .map((p) => {
      const nm = names.get(p.id)!;
      return `
  testWidgets(${dartString(`Page "${p.name}" fits a phone screen without errors`)}, (tester) async {
    await openOnPhone(tester, const MaterialApp(home: ${nm.className}()));
    expect(find.byType(${nm.className}), findsOneWidget);
  });`;
    })
    .join('\n');

  const navTests: string[] = [];
  for (const p of doc.pages) {
    const walk = (nodes: WidgetNode[]) =>
      nodes.forEach((n) => {
        const label = hasBinding(n.props.label) ? '' : String(n.props.label ?? '').trim();
        const target = n.type === 'button' && label && tapKind(n.props) === 'page' ? names.get(String(n.props.action)) : undefined;
        const message = String(n.props.message ?? '').trim();
        if (n.type === 'button' && label && tapKind(n.props) === 'message' && message && !guarded.has(p.id)) {
          const route = names.get(p.id)!.route;
          navTests.push(`
  testWidgets(${dartString(`Button "${label}" on ${p.name} shows its message`)}, (tester) async {
    await openOnPhone(tester, const MyApp());
    ${route === '/' ? '' : `tester.state<NavigatorState>(find.byType(Navigator).first).pushNamed('${route}');
    await tester.pumpAndSettle();
    `}final button = find.widgetWithText(ElevatedButton, ${dartString(label)}).first;
    await tester.ensureVisible(button);
    await tester.tap(button);
    await tester.pump();
    expect(find.text(${dartString(message)}), findsWidgets);
  });`);
        }
        if (target && !guarded.has(String(n.props.action)) && !guarded.has(p.id)) {
          const targetName = doc.pages.find((x) => x.id === n.props.action)!.name;
          const route = names.get(p.id)!.route;
          const goToPage =
            route === '/'
              ? ''
              : `tester.state<NavigatorState>(find.byType(Navigator).first).pushNamed('${route}');
    await tester.pumpAndSettle();
    `;
          navTests.push(`
  testWidgets(${dartString(`Button "${label}" on ${p.name} opens ${targetName}`)}, (tester) async {
    await openOnPhone(tester, const MyApp());
    ${goToPage}final button = find.widgetWithText(ElevatedButton, ${dartString(label)}).first;
    await tester.ensureVisible(button);
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.byType(${target.className}), findsOneWidget);
  });`);
        }
        // Widgets inside a Data list only appear when it has rows, and tests run without data.
        if (n.children && n.type !== 'datalist') walk(n.children);
      });
    walk(p.nodes);
  }

  if (tabs.length) {
    const startInTabs = tabIndex.has(doc.pages[0].id);
    const openShell = startInTabs
      ? ''
      : `tester.state<NavigatorState>(find.byType(Navigator).first).pushNamed('${names.get(tabs[0].pageId)!.route}');
    await tester.pumpAndSettle();
    `;
    tabs.filter((t) => !guarded.has(t.pageId)).forEach((t) => {
      const pg = doc.pages.find((x) => x.id === t.pageId)!;
      navTests.push(`
  testWidgets(${dartString(`Bottom bar "${t.label}" opens ${pg.name}`)}, (tester) async {
    await openOnPhone(tester, const MyApp());
    ${openShell}await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(${dartString(t.label || 'Tab')})));
    await tester.pumpAndSettle();
    expect(find.byType(${names.get(t.pageId)!.className}), findsOneWidget);
  });`);
    });
  }

  files.push({
    path: 'test/widget_test.dart',
    content: `// Automatic checks generated by ${brand.name}. Run with: flutter test
// They open every page at phone size and tap every button that goes to a page.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:${pkg}/main.dart';
${pageImports}

/// Shows [app] on a typical phone screen (360 x 800) and waits until it settles.
Future<void> openOnPhone(WidgetTester tester, Widget app) async {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 3.0;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(app);
  await tester.pumpAndSettle();
}

void main() {${fontMethod ? `
  // Tests run offline, so the Google font is not downloaded.
  setUpAll(() => useGoogleFonts = false);
` : ''}
  testWidgets('App starts', (tester) async {
    await openOnPhone(tester, const MyApp());
    expect(find.byType(MaterialApp), findsOneWidget);
  });
${pageTests}
${navTests.join('\n')}
}
`,
  });

  /* ---------- helper tool + one-click scripts ---------- */

  files.push({
    path: 'tool/prepare_android.dart',
    content: `// Prepares the Android project generated by "flutter create".
// Adds the INTERNET permission so images from the web also load in
// release builds (debug builds already allow it). Safe to run many times.
import 'dart:io';

void main() {
  final file = File('android/app/src/main/AndroidManifest.xml');
  if (!file.existsSync()) {
    stdout.writeln('  Android folder not found. Run "flutter create ." first.');
    return;
  }
  final xml = file.readAsStringSync();
  if (xml.contains('android.permission.INTERNET')) {
    stdout.writeln('  Internet permission is already set.');
    return;
  }
  final updated = xml.replaceFirstMapped(
    RegExp(r'<manifest[^>]*>'),
    (m) => '\${m[0]}\\n    <uses-permission android:name="android.permission.INTERNET"/>',
  );
  file.writeAsStringSync(updated);
  stdout.writeln('  Added internet permission (needed for images from the web).');
}
`,
  });

  const fbId = doc.backend.firebaseProjectId.trim().replace(/[^a-z0-9-]/gi, '');
  const createCmd = `flutter create --org ${org} --project-name ${pkg} --platforms android,ios,web .`;

  files.push({
    path: 'run_windows.bat',
    content: crlf(`@echo off
setlocal
cd /d "%~dp0"
title ${doc.name.replace(/[&|<>^%"]/g, '')} - setup and run
echo.
echo  ===================================================
echo   Flutter setup and run
echo  ===================================================
echo.

where flutter >nul 2>nul
if errorlevel 1 goto :noflutter

echo %CD% | find /I "OneDrive" >nul
if not errorlevel 1 echo  [!] This folder is inside OneDrive. If the build fails, move it to C:\\projects\\apps and run again.

if exist "android\\" goto :haveplatforms
echo  [1/5] Creating the Android, iOS and web project files...
call ${createCmd}
if errorlevel 1 goto :failed
goto :pubget
:haveplatforms
echo  [1/5] Project files already exist. Skipped.

:pubget
echo  [2/5] Downloading packages...
call flutter pub get
if errorlevel 1 goto :failed
${extraPackages.length ? `call flutter pub add ${extraPackages.join(' ')}\n` : ''}${doc.backend.provider === 'firebase' ? `
if exist "lib\\firebase_options.dart" goto :firebaseok
echo  [2b] Connecting the app to Firebase project "${fbId || '(not set)'}"...
${fbId ? `call dart pub global activate flutterfire_cli
call dart pub global run flutterfire_cli:flutterfire configure --project=${fbId} --platforms=android,ios,web --yes
if errorlevel 1 goto :firebasefail` : 'goto :firebasefail'}
:firebaseok
` : ''}
echo  [3/5] Preparing Android settings...
call dart tool\\prepare_android.dart

echo  [4/5] Running automatic checks...
call flutter test
if errorlevel 1 echo  [!] Some checks failed. Read the messages above. The app will still start.
if not errorlevel 1 echo  [OK] All checks passed.

echo.
echo  [5/5] Starting the app.
echo       Start your Android emulator first, or pick Chrome from the list.
echo       While it runs: r = reload, R = restart, q = quit.
echo.
call flutter run
goto :end

:firebasefail
echo.
echo  [X] Could not connect to Firebase.
echo      1. Install the Firebase CLI:  npm install -g firebase-tools
echo      2. Sign in:                   firebase login
echo      3. Check the Firebase project ID in the builder, App - Backend.
echo      Then run this file again. See HOW_TO_RUN.md, "Firebase".
goto :end

:noflutter
echo  [X] Flutter was not found on this computer.
echo      Install Flutter and add its bin folder to PATH, then run this file again.
echo      See HOW_TO_RUN.md, step 1.
goto :end

:failed
echo.
echo  [X] Setup stopped because of the error above.
echo      See HOW_TO_RUN.md, section "Problems and fixes".

:end
echo.
pause
`),
  });

  files.push({
    path: 'run_mac_linux.sh',
    executable: true,
    content: `#!/usr/bin/env bash
# Sets up and runs this Flutter app. Usage: ./run_mac_linux.sh
cd "$(dirname "$0")" || exit 1
echo
echo "  Flutter setup and run"
echo

if ! command -v flutter >/dev/null 2>&1; then
  echo "  [X] Flutter was not found. Install it and add it to PATH (see HOW_TO_RUN.md, step 1)."
  exit 1
fi

if [ ! -d android ]; then
  echo "  [1/5] Creating the Android, iOS and web project files..."
  ${createCmd} || { echo "  [X] Setup stopped. See HOW_TO_RUN.md, 'Problems and fixes'."; exit 1; }
else
  echo "  [1/5] Project files already exist. Skipped."
fi

echo "  [2/5] Downloading packages..."
flutter pub get || { echo "  [X] Setup stopped. See HOW_TO_RUN.md, 'Problems and fixes'."; exit 1; }
${extraPackages.length ? `flutter pub add ${extraPackages.join(' ')}\n` : ''}${
    doc.backend.provider === 'firebase'
      ? `if [ ! -f lib/firebase_options.dart ]; then
  echo "  [2b] Connecting the app to Firebase..."
  ${fbId ? `dart pub global activate flutterfire_cli && dart pub global run flutterfire_cli:flutterfire configure --project=${fbId} --platforms=android,ios,web --yes ||` : ''} { echo "  [X] Could not connect to Firebase. Install the Firebase CLI (npm install -g firebase-tools), run 'firebase login', check the project ID in the builder, then run again."; exit 1; }
fi
`
      : ''
  }
echo "  [3/5] Preparing Android settings..."
dart tool/prepare_android.dart

echo "  [4/5] Running automatic checks..."
if flutter test; then
  echo "  [OK] All checks passed."
else
  echo "  [!] Some checks failed. Read the messages above. The app will still start."
fi

echo
echo "  [5/5] Starting the app. Start an emulator first, or pick Chrome from the list."
echo "        While it runs: r = reload, R = restart, q = quit."
echo
flutter run
`,
  });

  files.push(flutterWorkflow(doc, pkg, org));
  files.push({ path: 'README.md', content: flutterReadme(doc, pkg) });
  files.push({ path: 'HOW_TO_RUN.md', content: flutterGuide(doc, pkg, org, createCmd) + backendGuide(doc, extraPackages, fbId) });

  return files;
}
