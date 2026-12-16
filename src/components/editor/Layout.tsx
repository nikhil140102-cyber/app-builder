'use client';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { brand } from '@/config/brand';
import { StructureTree } from './LeftPanel';

/** Editor layout the person chose: panel widths, which panels are open, where the Structure box sits. */
export interface EditorLayout {
  leftW: number;
  rightW: number;
  leftOpen: boolean;
  rightOpen: boolean;
  structure: { open: boolean; dock: 'left' | 'right' | 'free'; x: number; y: number };
}

const KEY = `${brand.storagePrefix}:editor-layout`;
export const LAYOUT_DEFAULTS: EditorLayout = {
  leftW: 280,
  rightW: 320,
  leftOpen: true,
  rightOpen: true,
  structure: { open: false, dock: 'left', x: 300, y: 120 },
};
const LIMITS = { left: [200, 460], right: [240, 520] } as const;

export function useEditorLayout() {
  const [layout, setLayout] = useState<EditorLayout>(LAYOUT_DEFAULTS);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (saved) setLayout({ ...LAYOUT_DEFAULTS, ...saved, structure: { ...LAYOUT_DEFAULTS.structure, ...saved.structure } });
    } catch {
      /* use defaults */
    }
  }, []);
  const update = useCallback((patch: Partial<EditorLayout>) => {
    setLayout((cur) => {
      const next = { ...cur, ...patch, structure: { ...cur.structure, ...(patch.structure ?? {}) } };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* private window */
      }
      return next;
    });
  }, []);
  return [layout, update] as const;
}

/** Drag handle between a side panel and the canvas. Double-click resets the width. */
export function Resizer({ side, width, onWidth }: { side: 'left' | 'right'; width: number; onWidth: (w: number) => void }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [min, max] = LIMITS[side];
  const clamp = (w: number) => Math.round(Math.max(min, Math.min(max, w)));
  return (
    <div
      className="resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'left' ? 'Resize widgets panel' : 'Resize settings panel'}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e: RPointerEvent<HTMLDivElement>) => {
        start.current = { x: e.clientX, w: width };
        e.currentTarget.setPointerCapture(e.pointerId);
        document.body.classList.add('resizing');
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const dx = e.clientX - start.current.x;
        onWidth(clamp(start.current.w + (side === 'left' ? dx : -dx)));
      }}
      onPointerUp={(e) => {
        start.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
        document.body.classList.remove('resizing');
      }}
      onDoubleClick={() => onWidth(side === 'left' ? LAYOUT_DEFAULTS.leftW : LAYOUT_DEFAULTS.rightW)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 10;
        if (e.key === 'ArrowLeft') onWidth(clamp(width + (side === 'left' ? -step : step)));
        if (e.key === 'ArrowRight') onWidth(clamp(width + (side === 'left' ? step : -step)));
      }}
    />
  );
}

/** Floating "Structure" box: the page's widget tree. Drag it by its title, or snap it to the left or right. */
export function StructureBox({ layout, update }: { layout: EditorLayout; update: (p: Partial<EditorLayout>) => void }) {
  const s = layout.structure;
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  if (!s.open) return null;
  const style =
    s.dock === 'free'
      ? { left: s.x, top: s.y }
      : s.dock === 'left'
        ? { left: (layout.leftOpen ? layout.leftW + 6 : 0) + 12, top: 72 }
        : { right: (layout.rightOpen ? layout.rightW + 6 : 0) + 12, top: 72 };
  return (
    <div ref={boxRef} className={`structure ${s.dock}`} style={style} role="dialog" aria-label="Page structure">
      <div
        className="structure-head"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const r = boxRef.current!.getBoundingClientRect();
          drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const x = Math.max(8, Math.min(window.innerWidth - 220, e.clientX - drag.current.dx));
          const y = Math.max(56, Math.min(window.innerHeight - 80, e.clientY - drag.current.dy));
          update({ structure: { ...s, dock: 'free', x, y } });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <b>Structure</b>
        <span className="grow" />
        <button className={`ico${s.dock === 'left' ? ' on' : ''}`} title="Snap to the left" aria-label="Snap to the left" onClick={() => update({ structure: { ...s, dock: 'left' } })}>
          ⇤
        </button>
        <button className={`ico${s.dock === 'right' ? ' on' : ''}`} title="Snap to the right" aria-label="Snap to the right" onClick={() => update({ structure: { ...s, dock: 'right' } })}>
          ⇥
        </button>
        <button className="ico" title="Close (Ctrl+Shift+L)" aria-label="Close structure" onClick={() => update({ structure: { ...s, open: false } })}>
          ×
        </button>
      </div>
      <div className="structure-body">
        <StructureTree />
      </div>
    </div>
  );
}
