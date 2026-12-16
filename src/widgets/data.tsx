import { useEffect, useState } from 'react';
import { dartString as dS, n, s } from '@/codegen/helpers';
import { EditRowContext } from '@/core/editRow';
import { useEditor } from '@/core/store';
import type { AppDoc, Props, WidgetDefinition } from "@/core/types";

type Item = Record<string, unknown>;

/** Sample rows for Edit mode and the settings panel, cached per source so each API is read once. */
const sampleCache = new Map<string, Promise<Item[]>>();
export function useSampleRows(doc: AppDoc | null, p: Props | null): Item[] | null {
  const api = doc && p && s(p.source) === 'api' ? doc.apis.find((a) => a.id === s(p.api)) : undefined;
  const key =
    doc && p
      ? s(p.source) === 'api'
        ? `api|${api?.url ?? ''}|${api?.listPath ?? ''}`
        : `table|${s(p.table)}|${doc.backend.provider}|${doc.backend.supabaseUrl}|${doc.backend.supabaseKey.length}`
      : '';
  const [rows, setRows] = useState<Item[] | null>(null);
  useEffect(() => {
    if (!doc || !p || !key) {
      setRows(null);
      return;
    }
    let alive = true;
    let job = sampleCache.get(key);
    if (!job) {
      job = loadPreviewRows(doc, { ...p, limit: 5 }, 5).catch(() => [] as Item[]);
      sampleCache.set(key, job);
    }
    job.then((r) => alive && setRows(r));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return rows;
}

/** Field names of a sample row, e.g. ["strMeal", "strMealThumb", "idMeal"]. */
export const rowFieldNames = (rows: Item[] | null) => (rows?.[0] ? Object.keys(rows[0]).filter((k) => !k.startsWith('_')) : []);

/** "search, category" → ["search", "category"] */
export const splitList = (v: unknown) =>
  String(v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Same rule as rowMatches() in the exported app: every query must appear in the chosen fields. */
export function rowMatches(row: Item, queries: string[], keys: string[]): boolean {
  const parts = keys.length ? keys.map((k) => fillPreview(`{{${k}}}`, row)) : Object.values(row).map((v) => (v == null ? '' : String(v)));
  const hay = parts.join(' ').toLowerCase();
  return queries.every((q) => {
    const t = q.trim().toLowerCase();
    return !t || t === 'all' || t.startsWith('all ') || hay.includes(t);
  });
}

/** Reads "a.b.c" from an object. */
export function pick(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .filter(Boolean)
    .reduce<unknown>((acc, k) => (acc && typeof acc === 'object' ? (acc as Item)[k] : undefined), obj);
}

/** Fills {{field}} placeholders for the editor preview. */
export function fillPreview(text: string, item: Item | null): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, key: string) => {
    if (key === 'user.email') return 'you@example.com';
    const v = item ? pick(item, key) : undefined;
    if (v === undefined || v === null) return item ? '' : `{{${key}}}`;
    // Lists of plain values read naturally: ["New Delhi"] → New Delhi, ["a","b"] → a, b
    if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) return v.join(', ');
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
}

/** Turns an API reply into a list of rows, following listPath ("data.items"). */
export function toRows(json: unknown, listPath: string): Item[] {
  const list = listPath.trim() ? pick(json, listPath.trim()) : json;
  if (!Array.isArray(list)) return [];
  return list.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Item) : { value: x }));
}

/** Loads real rows for Preview: APIs straight from the browser, Supabase tables through its REST API. */
export async function loadPreviewRows(doc: AppDoc, p: Props, cap = 50): Promise<Item[]> {
  const limit = Math.max(1, Math.min(cap, n(p.limit) || 20));
  if (s(p.source) === 'api') {
    const api = doc.apis.find((a) => a.id === s(p.api));
    if (!api?.url) throw new Error('Choose an API for this list.');
    const res = await fetch(api.url);
    if (!res.ok) throw new Error(`The API answered ${res.status}.`);
    return toRows(await res.json(), api.listPath).slice(0, limit);
  }
  const b = doc.backend;
  if (b.provider === 'supabase' && b.supabaseUrl && b.supabaseKey && s(p.table)) {
    const url = `${b.supabaseUrl.replace(/\/$/, '')}/rest/v1/${encodeURIComponent(s(p.table))}?select=*&limit=${limit}`;
    const res = await fetch(url, { headers: { apikey: b.supabaseKey, Authorization: `Bearer ${b.supabaseKey}` } });
    if (!res.ok) throw new Error(res.status === 404 ? `Table "${s(p.table)}" not found.` : `Supabase answered ${res.status} (the table may need a policy that allows reading).`);
    return (await res.json()) as Item[];
  }
  throw new Error('sample');
}

const SAMPLE: Item[] = [{}, {}, {}];

export const dataList: WidgetDefinition = {
  type: 'datalist',
  label: 'Data list',
  category: 'Data',
  icon: '<rect x="4" y="4" width="16" height="4" rx="1"/><rect x="4" y="10" width="16" height="4" rx="1"/><rect x="4" y="16" width="16" height="4" rx="1"/>',
  container: 'vertical',
  rowFit: 'expanded',
  defaultProps: { source: 'table', table: 'products', api: '', limit: 20, empty: 'Nothing here yet.', filterBy: '', searchIn: '' },
  fields: [
    { key: 'source', label: 'Get rows from', kind: 'select', options: ['table', 'api'], optionLabels: ['A database table / collection', 'An API'] },
    { key: 'table', label: 'Table / collection name', kind: 'text', showIf: (p) => s(p.source) !== 'api', help: 'Set the database under the Backend button → Backend.' },
    { key: 'api', label: 'API', kind: 'api', showIf: (p) => s(p.source) === 'api', help: 'Add APIs under the Backend button → APIs.' },
    { key: 'limit', label: 'Show at most', kind: 'number', min: 1, max: 200 },
    { key: 'empty', label: 'Text when there are no rows', kind: 'text' },
    {
      key: 'filterBy',
      label: 'Filter by (fields on this page)',
      kind: 'text',
      group: 'Search & filter',
      suggest: 'pageFields',
      multi: true,
      help: 'The "Save as" name of a search box, dropdown or filter chips on this page, e.g. search. Several: search, category',
    },
    {
      key: 'searchIn',
      label: 'Look in (row fields)',
      kind: 'text',
      group: 'Search & filter',
      suggest: 'rowFields',
      multi: true,
      showIf: (p) => !!s(p.filterBy).trim(),
      help: 'Which fields of each row to search, e.g. strMeal or title, category. Empty = all fields.',
    },
  ],
  Render: function DataListView({ node, props: p, mode, renderChildren, renderTemplate }) {
    const doc = useEditor((st) => st.doc);
    const formValues = useEditor((st) => st.formValues);
    const [rows, setRows] = useState<Item[] | null>(null);
    const [note, setNote] = useState('');
    const key = `${s(p.source)}|${s(p.table)}|${s(p.api)}|${n(p.limit)}`;

    useEffect(() => {
      if (mode !== 'preview' || !doc) return;
      let alive = true;
      setRows(null);
      setNote('');
      loadPreviewRows(doc, p).then(
        (r) => alive && setRows(r),
        (e: Error) => {
          if (!alive) return;
          setRows(SAMPLE);
          const msg = /failed to fetch|networkerror|load failed/i.test(e.message) ? 'The browser could not read this data.' : e.message;
          setNote(e.message === 'sample' ? 'Sample rows — real data appears in the exported app.' : `${msg} Showing sample rows; the app loads the real data.`);
        },
      );
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, key, doc?.apis, doc?.backend]);

    const samples = useSampleRows(mode === 'edit' ? doc : null, p);
    if (mode === 'edit') {
      const sample = samples?.[0] ?? null;
      return (
        <div className="x-datalist">
          <div className="x-datalist-head">
            Repeats for each row of {s(p.source) === 'api' ? doc?.apis.find((a) => a.id === s(p.api))?.name ?? 'an API' : `"${s(p.table)}"`}.{' '}
            {sample ? 'Showing the first row as a sample.' : 'Write {{field}} in any text.'}
          </div>
          <EditRowContext.Provider value={sample}>{renderChildren?.({ gap: 8 })}</EditRowContext.Provider>
        </div>
      );
    }
    if (!rows) return <div className="x-datalist-note loading" aria-busy="true">Loading…</div>;
    const by = splitList(p.filterBy);
    const shown = rows === SAMPLE || !by.length ? rows : rows.filter((r) => rowMatches(r, by.map((k) => formValues[k] ?? ''), splitList(p.searchIn)));
    return (
      <div className="x-datalist" style={{ gap: 8 }}>
        {note && <div className="x-datalist-note">{note}</div>}
        {rows.length === 0 && <div className="x-datalist-note">{s(p.empty)}</div>}
        {rows.length > 0 && shown.length === 0 && <div className="x-datalist-note">No matches. Try another search or filter.</div>}
        {shown.map((row, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {renderTemplate?.(rows === SAMPLE ? null : row, `${node.id}-${i}`)}
          </div>
        ))}
      </div>
    );
  },
  toFlutter: ({ props: p }, ctx) => {
    const I = ' '.repeat(ctx.indent);
    const limit = Math.max(1, n(p.limit) || 20);
    let load: string;
    if (s(p.source) === 'api') {
      const api = ctx.doc.apis.find((a) => a.id === s(p.api));
      load = api ? `() => Api.getList(${dS(api.url)}, ${dS(api.listPath)}, limit: ${limit})` : `() async => <Map<String, dynamic>>[]`;
    } else {
      load = `() => Backend.list(${dS(s(p.table).trim() || 'items')}, limit: ${limit})`;
    }
    const by = splitList(p.filterBy);
    const filter = by.length
      ? `
${I}  listen: changes,
${I}  filter: (row) => rowMatches(row, [${by.map((k) => `value(${dS(k)})`).join(', ')}], const [${splitList(p.searchIn).map((k) => dS(k)).join(', ')}]),`
      : '';
    return `DataList(
${I}  load: ${load},
${I}  emptyText: ${dS(p.empty)},${filter}
${I}  itemBuilder: (context, item) => Column(
${I}    crossAxisAlignment: CrossAxisAlignment.stretch,
${I}    spacing: 8,
${I}    children: [
${ctx.renderChildren({ inRow: false, extraIndent: 6, inList: true })}
${I}    ],
${I}  ),
${I})`;
  },
  toReactNative: (_node, ctx) => {
    const I = ' '.repeat(ctx.indent);
    return `{/* Data list: loads real rows in the Flutter export. Shown once here as a preview. */}
${I}<View style={{ gap: 8 }}>
${ctx.renderChildren({ inRow: false, extraIndent: 2 })}
${I}</View>`;
  },
};

/** Same rule as formatAmount() in the exported app: Indian grouping, decimals only when needed. */
export function formatAmount(v: number): string {
  const whole = Number.isInteger(v);
  return v.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/** Works out a sum / count / average from rows (same maths as DataTotal in the exported app). */
export function workTotal(rows: Item[], p: Props): number {
  const num = (r: Item) => Number(fillPreview(`{{${s(p.field)}}}`, r).replace(/[^0-9.-]/g, '')) || 0;
  const sum = rows.reduce((a, r) => a + num(r), 0);
  switch (s(p.calc)) {
    case 'count':
      return rows.length;
    case 'average':
      return rows.length ? sum / rows.length : 0;
    case 'perGroup': {
      const groups = new Set(rows.map((r) => fillPreview(`{{${s(p.groupBy)}}}`, r)));
      return groups.size ? sum / groups.size : 0;
    }
    default:
      return sum;
  }
}

/** Queries a Total / list filters by: values typed on the page plus the fixed "Only rows containing" text. */
const totalQueries = (p: Props, read: (k: string) => string) => [...splitList(p.filterBy).map(read), s(p.where)];

export const dataTotal: WidgetDefinition = {
  type: 'total',
  label: 'Total',
  category: 'Data',
  icon: '<path d="M6 4h12M6 20h12M7 4l6 8-6 8"/>',
  defaultProps: {
    label: 'Total spent',
    source: 'table',
    table: 'expenses',
    api: '',
    limit: 1000,
    field: 'amount',
    calc: 'sum',
    groupBy: 'month',
    prefix: '₹',
    suffix: '',
    where: '',
    filterBy: '',
    searchIn: '',
    size: 28,
    color: '#1B1B1B',
    align: 'left',
  },
  fields: [
    { key: 'label', label: 'Label', kind: 'text' },
    { key: 'source', label: 'Get rows from', kind: 'select', options: ['table', 'api'], optionLabels: ['A database table / collection', 'An API'] },
    { key: 'table', label: 'Table / collection name', kind: 'text', showIf: (p) => s(p.source) !== 'api' },
    { key: 'api', label: 'API', kind: 'api', showIf: (p) => s(p.source) === 'api' },
    {
      key: 'calc',
      label: 'Show',
      kind: 'select',
      options: ['sum', 'count', 'average', 'perGroup'],
      optionLabels: ['Total (sum)', 'How many rows', 'Average per row', 'Average per group (e.g. per month)'],
    },
    { key: 'field', label: 'Number field', kind: 'text', suggest: 'rowFields', showIf: (p) => s(p.calc) !== 'count', help: 'The row field to add up, e.g. amount.' },
    { key: 'groupBy', label: 'Group by field', kind: 'text', suggest: 'rowFields', showIf: (p) => s(p.calc) === 'perGroup', help: 'e.g. month → the total divided by the number of months.' },
    { key: 'prefix', label: 'Before the number', kind: 'text', help: 'e.g. ₹' },
    { key: 'suffix', label: 'After the number', kind: 'text' },
    { key: 'limit', label: 'Read at most (rows)', kind: 'number', min: 1, max: 5000 },
    {
      key: 'where',
      label: 'Only rows containing',
      kind: 'text',
      group: 'Search & filter',
      help: 'Fixed filter, e.g. Food for a "Food" total. Empty = all rows.',
    },
    {
      key: 'filterBy',
      label: 'Filter by (fields on this page)',
      kind: 'text',
      group: 'Search & filter',
      suggest: 'pageFields',
      multi: true,
      help: 'The "Save as" name of dropdowns / search boxes / filter chips on this page, e.g. month, category.',
    },
    {
      key: 'searchIn',
      label: 'Look in (row fields)',
      kind: 'text',
      group: 'Search & filter',
      suggest: 'rowFields',
      multi: true,
      help: 'Which row fields the filters check, e.g. month, category. Empty = all fields.',
    },
    { key: 'size', label: 'Number size', kind: 'number', min: 12, max: 60, group: 'Style' },
    { key: 'align', label: 'Alignment', kind: 'select', options: ['left', 'right'], optionLabels: ['Left', 'Right'], group: 'Style' },
    { key: 'color', label: 'Colour', kind: 'color', group: 'Style' },
  ],
  Render: function TotalView({ props: p, mode }) {
    const doc = useEditor((st) => st.doc);
    const formValues = useEditor((st) => st.formValues);
    const [rows, setRows] = useState<Item[] | null>(null);
    const [note, setNote] = useState('');
    const key = `${s(p.source)}|${s(p.table)}|${s(p.api)}|${n(p.limit)}`;

    useEffect(() => {
      if (mode !== 'preview' || !doc) return;
      let alive = true;
      setRows(null);
      setNote('');
      loadPreviewRows(doc, p, 1000).then(
        (r) => alive && setRows(r),
        (e: Error) => alive && (setRows([]), setNote(e.message === 'sample' ? 'Real total appears once the backend is set (Backend button → Backend).' : e.message)),
      );
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, key, doc?.apis, doc?.backend]);

    let value = '₹ 12,345';
    if (mode === 'preview') {
      if (!rows) value = '…';
      else if (note) value = '—';
      else {
        const shown = rows.filter((r) => rowMatches(r, totalQueries(p, (k) => formValues[k] ?? ''), splitList(p.searchIn)));
        const v = workTotal(shown, p);
        value = `${s(p.prefix)}${s(p.calc) === 'count' ? v : formatAmount(v)}${s(p.suffix)}`;
      }
    } else {
      value = `${s(p.prefix)}${s(p.calc) === 'count' ? '12' : '12,345'}${s(p.suffix)}`;
    }
    return (
      <div className="x-total" style={{ color: s(p.color) || undefined, alignItems: s(p.align) === 'right' ? 'flex-end' : undefined, textAlign: s(p.align) === 'right' ? 'right' : undefined }}>
        {s(p.label) && <div className="x-total-label">{s(p.label)}</div>}
        <div className="x-total-value" style={{ fontSize: n(p.size) || 28 }}>
          {value}
        </div>
        {mode === 'preview' && note && <div className="x-datalist-note">{note}</div>}
      </div>
    );
  },
  toFlutter: ({ props: p }, ctx) => {
    const I = ' '.repeat(ctx.indent);
    const limit = Math.max(1, n(p.limit) || 1000);
    let load: string;
    if (s(p.source) === 'api') {
      const api = ctx.doc.apis.find((a) => a.id === s(p.api));
      load = api ? `() => Api.getList(${dS(api.url)}, ${dS(api.listPath)}, limit: ${limit})` : `() async => <Map<String, dynamic>>[]`;
    } else {
      load = `() => Backend.list(${dS(s(p.table).trim() || 'items')}, limit: ${limit})`;
    }
    const by = splitList(p.filterBy);
    const queries = [...by.map((k) => `value(${dS(k)})`), ...(s(p.where).trim() ? [dS(s(p.where).trim())] : [])];
    const filter = queries.length
      ? `
${I}  filter: (row) => rowMatches(row, [${queries.join(', ')}], const [${splitList(p.searchIn).map((k) => dS(k)).join(', ')}]),`
      : '';
    const listen = by.length ? `\n${I}  listen: changes,` : '';
    const color = /^#[0-9a-f]{6}$/i.test(s(p.color)) ? `\n${I}  color: Color(0xFF${s(p.color).slice(1)}),` : '';
    return `DataTotal(
${I}  load: ${load},
${I}  label: ${dS(p.label)},
${I}  field: ${dS(s(p.field).trim())},
${I}  calc: ${dS(s(p.calc) || 'sum')},
${I}  groupBy: ${dS(s(p.groupBy).trim())},
${I}  prefix: ${dS(p.prefix)},
${I}  suffix: ${dS(p.suffix)},
${I}  size: ${n(p.size) || 28},${s(p.align) === 'right' ? `\n${I}  alignEnd: true,` : ''}${color}${listen}${filter}
${I})`;
  },
  toReactNative: ({ props: p }, ctx) => {
    const I = ' '.repeat(ctx.indent);
    return `{/* Total: works out the real number in the Flutter export. */}
${I}<View>
${I}  <Text style={{ fontSize: 13, color: '#6A6A6A' }}>{${JSON.stringify(s(p.label))}}</Text>
${I}  <Text style={{ fontSize: ${n(p.size) || 28}, fontWeight: '800' }}>{${JSON.stringify(`${s(p.prefix)}—${s(p.suffix)}`)}}</Text>
${I}</View>`;
  },
};
