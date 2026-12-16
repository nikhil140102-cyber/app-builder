'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fileToIcon, ICON_NAMES, ICONS, iconSvg, isCustomIcon } from '@/core/icons';
import { sides, sidesText, type Sides } from '@/core/boxStyle';
import { useEditor } from '@/core/store';
import { walkNodes } from '@/core/tree';
import type { AppDoc, FieldDef, PropValue } from '@/core/types';

/** Colours already used in this app, most used first — shown as one-click swatches. */
function useProjectColours(): string[] {
  const doc = useEditor((s) => s.doc);
  return useMemo(() => projectColours(doc), [doc]);
}

function projectColours(doc: AppDoc | null): string[] {
  if (!doc) return [];
  const count = new Map<string, number>();
  const add = (v: unknown) => {
    if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) count.set(v.toUpperCase(), (count.get(v.toUpperCase()) ?? 0) + 1);
  };
  add(doc.theme.primary);
  count.set(doc.theme.primary.toUpperCase(), 999);
  for (const p of doc.pages) {
    add(p.background);
    walkNodes(p.nodes, (n) => Object.values(n.props).forEach(add));
  }
  for (const base of ['#FFFFFF', '#1B1B1B', '#5A5A5A']) if (!count.has(base)) count.set(base, 0);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 12);
}

function IconPicker({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const custom = isCustomIcon(value);
  const list = ICON_NAMES.filter((name) => !q || name.includes(q.toLowerCase()) || ICONS[name].label.toLowerCase().includes(q.toLowerCase()));
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setErr('');
    try {
      onChange(await fileToIcon(file));
      setOpen(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not use that file.');
    }
  };
  return (
    <div className="iconpick">
      <button id={id} type="button" className="btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span dangerouslySetInnerHTML={{ __html: iconSvg(value, 20) }} />
        {custom ? 'Your icon' : (ICONS[value]?.label ?? value)}
        <span className="caret">▾</span>
      </button>
      <div className="iconup">
        <button type="button" className="btn small" onClick={() => fileRef.current?.click()} title="SVG or PNG, square works best">
          ⬆ Upload your own icon
        </button>
        {custom && (
          <button type="button" className="btn small" onClick={() => onChange('star')}>
            Use a library icon
          </button>
        )}
        <input
          ref={fileRef}
          id={`${id}-file`}
          type="file"
          accept="image/svg+xml,image/png,image/jpeg,image/webp,.svg"
          hidden
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {err && <p className="hint err">{err}</p>}
      {open && (
        <div className="iconpanel">
          <input id={`${id}-search`} type="text" placeholder="Search icons" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <div className="icongrid">
            {list.map((name) => (
              <button
                key={name}
                type="button"
                title={ICONS[name].label}
                aria-label={ICONS[name].label}
                className={name === value ? 'cur' : ''}
                onClick={() => {
                  onChange(name);
                  setOpen(false);
                }}
                dangerouslySetInnerHTML={{ __html: iconSvg(name, 20) }}
              />
            ))}
            {!list.length && <span className="note">No icon matches “{q}”. Upload your own instead.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

interface Props {
  id: string;
  field: FieldDef;
  value: PropValue | undefined;
  onChange: (v: PropValue) => void;
  /** Names offered as one-click choices (see FieldDef.suggest). */
  suggestions?: string[];
  /** Data fields that can be inserted into this text as {{field}}. */
  insertable?: string[];
}

/** One-click name chips under a text field. */
function Suggestions({ names, value, multi, onPick }: { names: string[]; value: string; multi?: boolean; onPick: (v: string) => void }) {
  const chosen = value.split(',').map((x) => x.trim()).filter(Boolean);
  return (
    <div className="suggest" role="group" aria-label="Choose">
      {names.map((k) => {
        const on = multi ? chosen.includes(k) : value.trim() === k;
        return (
          <button
            key={k}
            type="button"
            className={on ? 'on' : ''}
            aria-pressed={on}
            onClick={(e) => {
              e.preventDefault();
              if (!multi) return onPick(k);
              onPick((on ? chosen.filter((x) => x !== k) : [...chosen, k]).join(', '));
            }}
          >
            {on ? '✓ ' : ''}
            {k}
          </button>
        );
      })}
    </div>
  );
}

/** Four sides (top, right, bottom, left) with a 🔗 lock that keeps them equal, like WordPress / Elementor. */
function SpacingInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const vals = sides(value);
  const [linked, setLinked] = useState(() => vals.every((x) => x === vals[0]));
  const names = ['Top', 'Right', 'Bottom', 'Left'];
  const set = (i: number, raw: string) => {
    const v = Math.max(0, Math.min(200, Number(raw) || 0));
    const next: Sides = linked ? [v, v, v, v] : (vals.map((x, j) => (j === i ? v : x)) as Sides);
    onChange(next.every((x) => x === 0) ? '' : sidesText(next));
  };
  return (
    <div className="spacing">
      {vals.map((v, i) => (
        <label key={names[i]} className="side-in">
          <input id={i === 0 ? id : `${id}-${i}`} type="number" min={0} max={200} value={v} onChange={(e) => set(i, e.target.value)} aria-label={names[i]} />
          <small>{names[i]}</small>
        </label>
      ))}
      <button
        type="button"
        className={`ico link${linked ? ' on' : ''}`}
        aria-pressed={linked}
        title={linked ? 'Linked: all sides change together. Click to set each side.' : 'Click to set all sides together'}
        onClick={(e) => {
          e.preventDefault();
          const nl = !linked;
          setLinked(nl);
          if (nl && !vals.every((x) => x === vals[0])) onChange(vals[0] ? sidesText([vals[0], vals[0], vals[0], vals[0]]) : '');
        }}
      >
        {linked ? '🔗' : '⛓︎'}
      </button>
    </div>
  );
}

function ColorInput({ id, value, onChange, clearable }: { id: string; value: string; onChange: (v: string) => void; clearable?: boolean }) {
  const [draft, setDraft] = useState(value);
  const swatches = useProjectColours();
  useEffect(() => setDraft(value), [value]);
  return (
    <>
    <div className="swatches" aria-label="Colours used in this app">
      {swatches.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          aria-label={`Use ${c}`}
          className={c === value.toUpperCase() ? 'cur' : ''}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
    <div className="colorrow">
      <input id={`${id}-pick`} type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} aria-label="Pick colour" />
      <input
        id={id}
        type="text"
        placeholder={clearable ? 'None' : undefined}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toUpperCase());
        }}
        onBlur={() => setDraft(value)}
      />
      {clearable && value && (
        <button type="button" className="btn small" title="No colour" onClick={() => onChange('')}>
          None
        </button>
      )}
    </div>
    </>
  );
}

export function FieldControl({ id, field, value, onChange, suggestions, insertable }: Props) {
  const pages = useEditor((s) => s.doc?.pages ?? []);
  const apis = useEditor((s) => s.doc?.apis ?? []);
  let control: React.ReactNode;
  switch (field.kind) {
    case 'textarea':
      control = <textarea id={id} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'number':
      control = (
        <input
          id={id}
          type="number"
          min={field.min}
          max={field.max}
          value={Number(value ?? 0)}
          onChange={(e) => {
            let v = Number(e.target.value) || 0;
            if (field.min !== undefined) v = Math.max(field.min, v);
            if (field.max !== undefined) v = Math.min(field.max, v);
            onChange(v);
          }}
        />
      );
      break;
    case 'color':
      return (
        <div className="field">
          <span>{field.label}</span>
          <ColorInput id={id} value={String(value ?? (field.clearable ? '' : '#000000'))} onChange={onChange} clearable={field.clearable} />
        </div>
      );
    case 'select':
      control = (
        <select id={id} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          {(field.options ?? []).map((o, i) => (
            <option key={o} value={o}>
              {field.optionLabels?.[i] ?? o}
            </option>
          ))}
        </select>
      );
      break;
    case 'page':
      control = (
        <select id={id} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">Do nothing</option>
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              Go to {p.name}
            </option>
          ))}
        </select>
      );
      break;
    case 'api':
      control = (
        <select id={id} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">{apis.length ? 'Choose an API' : 'No APIs yet — add one under the Backend button → APIs'}</option>
          {apis.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      );
      break;
    case 'spacing':
      return (
        <div className="field">
          <label htmlFor={id}>{field.label}</label>
          <SpacingInput id={id} value={String(value ?? '')} onChange={onChange} />
          {field.help && <small>{field.help}</small>}
        </div>
      );
    case 'icon':
      return (
        <div className="field">
          <span>{field.label}</span>
          <IconPicker id={id} value={String(value ?? 'star')} onChange={onChange} />
        </div>
      );
    case 'boolean':
      return (
        <div className="field">
          <span>{field.label}</span>
          <label className="check">
            <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
            Yes
          </label>
        </div>
      );
    default:
      control = <input id={id} type="text" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
  }
  const text = String(value ?? '');
  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      {control}
      {!!suggestions?.length && <Suggestions names={suggestions} value={text} multi={field.multi} onPick={onChange} />}
      {!!insertable?.length && (
        <div className="suggest insert" role="group" aria-label="Insert a data field">
          <small>Insert data:</small>
          {insertable.map((k) => (
            <button
              key={k}
              type="button"
              title={`Add {{${k}}}`}
              onClick={(e) => {
                e.preventDefault();
                onChange(`${text}${text && !text.endsWith(' ') ? ' ' : ''}{{${k}}}`);
              }}
            >
              {k}
            </button>
          ))}
        </div>
      )}
      {field.help && <small>{field.help}</small>}
    </div>
  );
}
