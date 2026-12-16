'use client';
import { useEffect, useState } from 'react';
import { brand } from '@/config/brand';

/**
 * The signed-in person's own App Builder settings (like WordPress → Profile):
 * colour scheme, light/dark mode, avatar and editor tips. They change only the
 * builder's look, never the apps people build.
 */
export type SchemeId = 'violet' | 'ocean' | 'forest' | 'sunset' | 'rose' | 'graphite';
export type ModeId = 'system' | 'light' | 'dark';

export interface UiPrefs {
  scheme: SchemeId;
  mode: ModeId;
  /** Small square photo as a data URL ("" = initials). */
  avatar: string;
  /** Show the Quick start box in the editor. */
  tips: boolean;
}

export const SCHEMES: { id: SchemeId; name: string; colors: [string, string, string] }[] = [
  { id: 'violet', name: 'Violet', colors: ['#7B5CFF', '#4F6BFF', '#2F8CFF'] },
  { id: 'ocean', name: 'Ocean', colors: ['#2E7BFF', '#0A9BE0', '#00C2C7'] },
  { id: 'forest', name: 'Forest', colors: ['#19A57F', '#0F8F6E', '#0B6E57'] },
  { id: 'sunset', name: 'Sunset', colors: ['#FF8A3D', '#F2542D', '#E8336D'] },
  { id: 'rose', name: 'Rose', colors: ['#F25C9E', '#D6336C', '#A23CD8'] },
  { id: 'graphite', name: 'Graphite', colors: ['#4A4E69', '#33364D', '#22233A'] },
];

export const DEFAULT_PREFS: UiPrefs = { scheme: 'violet', mode: 'system', avatar: '', tips: true };
const KEY = `${brand.storagePrefix}:ui-prefs`;
const TIPS_KEY = `${brand.storagePrefix}:tips-dismissed`;

function clean(v: Partial<UiPrefs> | null | undefined): UiPrefs {
  const out = { ...DEFAULT_PREFS };
  if (v && SCHEMES.some((s) => s.id === v.scheme)) out.scheme = v.scheme as SchemeId;
  if (v && ['system', 'light', 'dark'].includes(String(v.mode))) out.mode = v.mode as ModeId;
  if (v && typeof v.avatar === 'string' && (v.avatar === '' || v.avatar.startsWith('data:image/'))) out.avatar = v.avatar;
  if (v && typeof v.tips === 'boolean') out.tips = v.tips;
  return out;
}

export function readPrefs(): UiPrefs {
  try {
    const p = clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    p.tips = localStorage.getItem(TIPS_KEY) !== '1';
    return p;
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Puts the scheme and mode on <html> so the whole builder recolours at once. */
export function applyPrefs(p: Pick<UiPrefs, 'scheme' | 'mode'>) {
  const el = document.documentElement;
  el.dataset.scheme = p.scheme;
  if (p.mode === 'system') delete el.dataset.mode;
  else el.dataset.mode = p.mode;
}

const listeners = new Set<(p: UiPrefs) => void>();

export function savePrefs(patch: Partial<UiPrefs>): UiPrefs {
  const next = clean({ ...readPrefs(), ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    if (next.tips) localStorage.removeItem(TIPS_KEY);
    else localStorage.setItem(TIPS_KEY, '1');
  } catch {
    /* private window: still applies for this visit */
  }
  applyPrefs(next);
  listeners.forEach((fn) => fn(next));
  return next;
}

/** Live preferences for components (avatar in the top bar, etc.). */
export function usePrefs(): UiPrefs {
  const [p, setP] = useState<UiPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    setP(readPrefs());
    listeners.add(setP);
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}

/** Runs before the page paints (in <head>) so there is no flash of the wrong colours. */
export const PREFS_BOOT_SCRIPT = `try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(KEY)})||'{}');var e=document.documentElement;if(p.scheme)e.dataset.scheme=p.scheme;if(p.mode&&p.mode!=='system')e.dataset.mode=p.mode;}catch(_){}`;

/** Shrinks a chosen photo to a centred square (default 128 px) JPEG data URL. */
export function squareImage(file: File, size = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file (JPG, PNG or WebP).'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('This browser cannot resize images.'));
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That image could not be opened.'));
    };
    img.src = url;
  });
}

/** "Nikhil Rana" → "NR" */
export const initials = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';
