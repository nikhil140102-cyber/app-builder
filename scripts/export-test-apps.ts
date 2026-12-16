/**
 * Exports test apps so GitHub Actions can compile them with real Flutter and Expo.
 *
 *   npx tsx scripts/export-test-apps.ts            → writes test-exports/
 *
 * Exports every template, plus a "kitchen sink" app that uses every widget and
 * the special settings (links, uploaded icons, divider styles, box styles,
 * opacity, data lists, filters, sign in, OTP, save form, bottom navigation).
 * If the generated code stops compiling, the "Check exported apps" workflow fails.
 */
import { mkdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generateFlutter } from '@/codegen/flutter';
import { generateReactNative } from '@/codegen/reactNative';
import { checkProject } from '@/codegen/checks';
import { allWidgets } from '@/core/registry';
import { migrate } from '@/core/schema';
import { createNode } from '@/core/tree';
import type { AppDoc, GeneratedFile, WidgetNode } from '@/core/types';
import { templates } from '@/templates';
import '@/widgets';

const OUT = join(process.cwd(), 'test-exports');
/** A 1×1 PNG, standing in for an uploaded icon. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function kitchenSink(): AppDoc {
  const doc = templates.find((t) => t.id === 'blank')!.build('Kitchen Sink');
  const home = doc.pages[0];
  const second = { ...home, id: 'p_second', name: 'Second', title: 'Second page', nodes: [] as WidgetNode[] };
  const third = { ...home, id: 'p_third', name: 'Profile', title: 'Profile', nodes: [] as WidgetNode[], requiresLogin: true };
  doc.pages.push(second, third);

  // 1. Every widget with its default settings. Containers get a child.
  for (const def of allWidgets()) {
    const kids = def.container ? [createNode('text', { text: `Inside ${def.label}` })] : undefined;
    home.nodes.push(createNode(def.type, {}, kids));
  }

  // 2. Special settings, one widget each.
  const n = (type: string, props: Record<string, unknown>, kids?: WidgetNode[]) => createNode(type, props as never, kids);
  second.nodes.push(
    n('text', { text: 'Website link', _link: 'https://example.com' }),
    n('heading', { text: 'Phone link', _link: 'tel:+919876543210', _op: '50' }),
    n('image', { _link: 'mailto:hello@example.com' }),
    n('text', { text: 'Go to profile', tap: 'page', action: 'p_third' }),
    n('text', { text: 'Go back', tap: 'back' }),
    n('text', { text: 'Toast', tap: 'message', message: 'Hello' }),
    n('icon', { name: PNG, size: 32 }),
    n('icon', { name: PNG, size: 32, tint: true, color: '#FF0000' }),
    n('iconbutton', { name: PNG, size: 24, tap: 'whatsapp', phone: '+919876543210' }),
    ...['solid', 'dashed', 'dotted', 'double', 'zigzag'].map((s) => n('divider', { lineStyle: s, label: s === 'solid' ? '' : 'OR', labelAlign: s === 'dotted' ? 'start' : 'center' })),
    n('box', { _sh: 'strong', _bw: 2, _bc: '#6246EA', _br: 16, _m: '8 4 8 4', _p: '16 32 16 16', _bg: '#F4F5F9', _align: 'center' }, [
      n('heading', { text: 'In a box' }),
      n('row', { equal: true }, [n('text', { text: 'A' }), n('text', { text: 'B', _link: 'https://example.com' })]),
    ]),
    n('text', { text: 'Old spacing', _pad: 10 }),
    // Data, search and filters (Supabase backend below).
    n('input', { label: 'Search', field: 'q' }),
    n('chip', { text: 'Beauty', tap: 'filter', filterField: 'category', filterValue: 'beauty' }),
    n('datalist', { source: 'table', table: 'products', filterBy: 'category,q', searchIn: 'name' }, [
      n('text', { text: '{{name}} – ₹{{price}}', _link: 'https://example.com/{{id}}' }),
      n('button', { label: 'Open', tap: 'page', action: 'p_third' }),
    ]),
    n('total', { source: 'table', table: 'products', field: 'price', filterBy: 'category' }),
  );
  third.nodes.push(
    n('input', { label: 'Email', field: 'email' }),
    n('input', { label: 'Password', field: 'password', obscure: true }),
    n('input', { label: 'Code', field: 'code' }),
    n('button', { label: 'Sign in', tap: 'signIn', after: 'p_second' }),
    n('button', { label: 'Create account', tap: 'signUp' }),
    n('button', { label: 'Send code', tap: 'sendCode', via: 'email' }),
    n('button', { label: 'Verify', tap: 'verifyCode', via: 'email' }),
    n('button', { label: 'Save', tap: 'save', saveTo: 'table', table: 'orders', withItem: true, message: 'Saved' }),
    n('button', { label: 'Sign out', tap: 'signOut' }),
    n('text', { text: 'Signed in as {{user.email}}' }),
  );

  doc.nav = { enabled: true, items: doc.pages.map((p, i) => ({ pageId: p.id, label: p.name, icon: ['home', 'grid', 'person'][i] ?? 'star' })) } as AppDoc['nav'];
  doc.backend = { ...doc.backend, provider: 'supabase', supabaseUrl: 'https://example.supabase.co', supabaseKey: 'sb_publishable_test_key_0000000000000', loginPageId: 'p_third' };
  doc.theme = { ...doc.theme, font: 'Poppins' };
  return migrate(JSON.parse(JSON.stringify(doc)));
}

function write(dir: string, files: GeneratedFile[]) {
  for (const f of files) {
    const p = join(dir, f.path);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, f.content);
    if (f.executable) chmodSync(p, 0o755);
  }
}

const apps: { slug: string; doc: AppDoc }[] = [
  { slug: 'kitchen_sink', doc: kitchenSink() },
  ...templates.map((t) => ({ slug: t.id.replace(/-/g, '_'), doc: migrate(JSON.parse(JSON.stringify(t.build(`Test ${t.id}`)))) })),
];

rmSync(OUT, { recursive: true, force: true });
let errors = 0;
for (const { slug, doc } of apps) {
  write(join(OUT, 'flutter', slug), generateFlutter(doc));
  write(join(OUT, 'react-native', slug), generateReactNative(doc));
  // Templates ship without Supabase keys on purpose, so only the kitchen sink must pass the project check.
  const problems = slug === 'kitchen_sink' ? checkProject(doc).filter((c) => c.level === 'error') : [];
  for (const p of problems) console.log(`::warning title=${slug}::${p.message}`);
  console.log(`exported ${slug} (${doc.pages.length} pages)`);
  errors += problems.length;
}
writeFileSync(join(OUT, 'apps.json'), JSON.stringify(apps.map((a) => a.slug)));
console.log(`\n${apps.length} apps exported to test-exports/ (${errors} project-check errors).`);
if (errors) process.exit(1);
