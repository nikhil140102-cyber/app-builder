'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AccountChip } from '@/components/AuthGate';
import { brand } from '@/config/brand';
import { copySelected, cutSelected, deleteSelected, duplicateSelected, moveSelected, paste } from '@/core/actions';
import { storage } from '@/core/storage';
import { useEditor } from '@/core/store';
import { Canvas } from './Canvas';
import { ContextMenu } from './ContextMenu';
import { ExportDialog } from './ExportDialog';
import { ShareDialog } from './ShareDialog';
import { publishPreview } from '@/core/previews';
import { Inspector } from './Inspector';
import { LeftPanel } from './LeftPanel';
import { Resizer, StructureBox, useEditorLayout } from './Layout';

function PanelIcon({ side }: { side: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d={side === 'left' ? 'M9 5v14' : 'M15 5v14'} />
      <rect x={side === 'left' ? 4.5 : 15.5} y="6" width="3.5" height="12" rx="1" fill="currentColor" stroke="none" opacity=".35" />
    </svg>
  );
}

type SaveState = 'saved' | 'saving' | 'error';

function useAutosave(): SaveState {
  const doc = useEditor((s) => s.doc);
  const [state, setState] = useState<SaveState>('saved');
  const first = useRef(true);
  useEffect(() => {
    if (!doc) return;
    if (first.current) {
      first.current = false;
      return;
    }
    setState('saving');
    const t = setTimeout(() => {
      storage.save(doc).then(
        () => {
          setState('saved');
          // Keep the live preview link in step with the design.
          if (doc.share?.enabled) publishPreview(doc).catch(() => undefined);
        },
        () => setState('error'),
      );
    }, 500);
    return () => clearTimeout(t);
  }, [doc]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (state !== 'saved') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state]);
  return state;
}

export function Editor() {
  const doc = useEditor((s) => s.doc);
  const mode = useEditor((s) => s.mode);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [exporting, setExporting] = useState(false);
  const [layout, updateLayout] = useEditorLayout();
  const rightView = useEditor((s) => s.rightView);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const [sharing, setSharing] = useState(false);
  const save = useAutosave();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = !!el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
      const st = useEditor.getState();
      if (e.key === 'Escape' && !exporting && !sharing) {
        if (st.mode === 'preview') st.setMode('edit');
        else st.select(null);
        return;
      }
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        st.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId && st.mode === 'edit') {
        e.preventDefault();
        deleteSelected();
      } else if (st.mode !== 'edit') {
        return;
      } else if (mod && e.key.toLowerCase() === 'c' && st.selectedId) {
        e.preventDefault();
        copySelected();
      } else if (mod && e.key.toLowerCase() === 'x' && st.selectedId) {
        e.preventDefault();
        cutSelected();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        paste();
      } else if (mod && e.key.toLowerCase() === 'd' && st.selectedId) {
        e.preventDefault();
        duplicateSelected();
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.selectedId) {
        e.preventDefault();
        moveSelected(e.key === 'ArrowUp' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exporting, sharing]);

  // Panel shortcuts: Ctrl+Shift+[ / ] toggle the side panels, Ctrl+Shift+L the Structure box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
      if (e.code === 'BracketLeft') updateLayout({ leftOpen: !layoutRef.current.leftOpen });
      else if (e.code === 'BracketRight') updateLayout({ rightOpen: !layoutRef.current.rightOpen });
      else if (e.code === 'KeyL') updateLayout({ structure: { ...layoutRef.current.structure, open: !layoutRef.current.structure.open } });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [updateLayout]);

  if (!doc) return null;
  const saveText = save === 'saving' ? 'Saving…' : save === 'error' ? (storage.label === 'your account' ? 'Not saved — check your internet or sign in again' : 'Not saved — check the server') : `Saved in ${storage.label}`;

  return (
    <div className="ed">
      <header className="top">
        <Link href="/" className="brand" title="All projects">
          <i />
          {brand.name}
        </Link>
        <span className="pill">{doc.name}</span>
        <div className="viewbtns" role="group" aria-label="Panels">
          <button className={`ico${layout.leftOpen ? ' on' : ''}`} aria-pressed={layout.leftOpen} title="Widgets and pages panel (Ctrl+Shift+[)" onClick={() => updateLayout({ leftOpen: !layout.leftOpen })}>
            <PanelIcon side="left" />
          </button>
          <button
            className={`ico${layout.structure.open ? ' on' : ''}`}
            aria-pressed={layout.structure.open}
            title="Structure: every widget on this page (Ctrl+Shift+L)"
            onClick={() => updateLayout({ structure: { ...layout.structure, open: !layout.structure.open } })}
          >
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 6h10M8 12h12M8 18h12M4 6v12" /></svg>
          </button>
          <button className={`ico${layout.rightOpen ? ' on' : ''}`} aria-pressed={layout.rightOpen} title="Settings panel (Ctrl+Shift+])" onClick={() => updateLayout({ rightOpen: !layout.rightOpen })}>
            <PanelIcon side="right" />
          </button>
        </div>
        <button
          className={`btn backend-btn${rightView === 'backend' ? ' on' : ''}`}
          aria-pressed={rightView === 'backend'}
          title="App settings: name, theme, bottom navigation, backend (Supabase / Firebase) and APIs"
          onClick={() => {
            if (!layout.rightOpen) updateLayout({ rightOpen: true });
            useEditor.getState().setRightView(rightView === 'backend' ? 'design' : 'backend');
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></svg>
          Backend
        </button>
        <div className="grow" />
        <span className={`save${save === 'error' ? ' error' : ''}`} aria-live="polite">{saveText}</span>
        <button className="btn" disabled={!canUndo} onClick={() => useEditor.getState().undo()} title="Undo (Ctrl+Z)">↶ Undo</button>
        <button className="btn" disabled={!canRedo} onClick={() => useEditor.getState().redo()} title="Redo (Ctrl+Shift+Z)">↷ Redo</button>
        <button className={`btn${mode === 'preview' ? ' on' : ''}`} onClick={() => useEditor.getState().setMode(mode === 'preview' ? 'edit' : 'preview')}>
          {mode === 'preview' ? '■ Stop preview' : '▶ Preview'}
        </button>
        <button className="btn" onClick={() => setSharing(true)} title="Open this app on your phone with a QR code">📱 On phone</button>
        <Link className="btn" href="/help" target="_blank" title="How to use the builder and run your app">Help</Link>
        <button className="btn primary" onClick={() => setExporting(true)}>Export app</button>
        <AccountChip />
      </header>
      <div
        className="main"
        style={{
          gridTemplateColumns: `${layout.leftOpen ? `${layout.leftW}px 6px` : ''} minmax(0, 1fr) ${layout.rightOpen ? `6px ${layout.rightW}px` : ''}`,
        }}
      >
        {layout.leftOpen && (
          <>
            <LeftPanel />
            <Resizer side="left" width={layout.leftW} onWidth={(w) => updateLayout({ leftW: w })} />
          </>
        )}
        <Canvas />
        {layout.rightOpen && (
          <>
            <Resizer side="right" width={layout.rightW} onWidth={(w) => updateLayout({ rightW: w })} />
            <Inspector />
          </>
        )}
        <StructureBox layout={layout} update={updateLayout} />
      </div>
      {exporting && <ExportDialog doc={doc} onClose={() => setExporting(false)} />}
      {sharing && <ShareDialog onClose={() => setSharing(false)} />}
      <ContextMenu />
    </div>
  );
}
