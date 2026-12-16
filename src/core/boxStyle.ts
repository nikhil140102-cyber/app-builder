import type { CSSProperties } from 'react';
import type { Props } from './types';

/**
 * Advanced styling every widget has, like Elementor's Advanced tab:
 * margin and padding per side, background, border, corner radius and shadow.
 * Margin / padding are stored as "top right bottom left" (e.g. "8 16 8 16").
 */
export type Sides = [number, number, number, number];

export function sides(v: unknown, fallback = 0): Sides {
  if (typeof v === 'number') return [v, v, v, v];
  const parts = String(v ?? '')
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((x) => Math.max(0, Math.min(200, Number(x) || 0)));
  if (!parts.length) return [fallback, fallback, fallback, fallback];
  const [t, r = t, b = t, l = r] = parts;
  return [t, r, b, l];
}
export const sidesText = (s: Sides) => s.join(' ');
const any = (s: Sides) => s.some((x) => x > 0);

const HEX = /^#[0-9a-f]{6}$/i;

export const SHADOWS = {
  soft: { css: '0 2px 6px rgba(0,0,0,.08)', dart: 'BoxShadow(color: Color(0x14000000), blurRadius: 6, offset: Offset(0, 2))', rn: { o: 0.08, r: 6, y: 2, e: 2 } },
  medium: { css: '0 6px 16px rgba(0,0,0,.12)', dart: 'BoxShadow(color: Color(0x1F000000), blurRadius: 16, offset: Offset(0, 6))', rn: { o: 0.12, r: 16, y: 6, e: 6 } },
  strong: { css: '0 12px 30px rgba(0,0,0,.2)', dart: 'BoxShadow(color: Color(0x33000000), blurRadius: 30, offset: Offset(0, 12))', rn: { o: 0.2, r: 30, y: 12, e: 12 } },
} as const;
type ShadowId = keyof typeof SHADOWS;

/** Everything the Advanced tab sets, read safely from a widget's props. */
export function boxOf(p: Props) {
  // Older projects stored one "Space around" value in _pad: it becomes the margin.
  const margin = p._m !== undefined && String(p._m).trim() !== '' ? sides(p._m) : sides(Number(p._pad) || 0);
  const padding = sides(p._p);
  const bg = HEX.test(String(p._bg ?? '')) ? String(p._bg) : '';
  const bw = Math.max(0, Math.min(20, Number(p._bw) || 0));
  const bc = HEX.test(String(p._bc ?? '')) ? String(p._bc) : '#D9D9D9';
  const radius = Math.max(0, Math.min(200, Number(p._br) || 0));
  const shadow = (String(p._sh ?? '') in SHADOWS ? String(p._sh) : '') as ShadowId | '';
  const decorated = !!bg || bw > 0 || !!shadow || (radius > 0 && (!!bg || bw > 0 || !!shadow));
  return { margin, padding, bg, bw, bc, radius, shadow, decorated, hasMargin: any(margin), hasPadding: any(padding) };
}

/** Editor preview: margin on the outer wrapper (keeps the selection outline around it). */
export function marginCss(p: Props): CSSProperties | undefined {
  const { margin, hasMargin } = boxOf(p);
  return hasMargin ? { padding: `${margin[0]}px ${margin[1]}px ${margin[2]}px ${margin[3]}px` } : undefined;
}

/** Editor preview: padding, background, border, radius and shadow on an inner box. */
export function decoCss(p: Props): CSSProperties | undefined {
  const b = boxOf(p);
  if (!b.decorated && !b.hasPadding) return undefined;
  return {
    padding: b.hasPadding ? `${b.padding[0]}px ${b.padding[1]}px ${b.padding[2]}px ${b.padding[3]}px` : undefined,
    background: b.bg || undefined,
    border: b.bw ? `${b.bw}px solid ${b.bc}` : undefined,
    borderRadius: b.radius || undefined,
    boxShadow: b.shadow ? SHADOWS[b.shadow].css : undefined,
    overflow: b.radius ? 'hidden' : undefined,
  };
}

const ltrb = (s: Sides) => `EdgeInsets.fromLTRB(${s[3]}, ${s[0]}, ${s[1]}, ${s[2]})`;
const dColor = (h: string) => `Color(0xFF${h.slice(1).toUpperCase()})`;

/** Flutter: wraps a widget's code in the decoration / padding container. Margin is added separately. */
export function flutterDeco(p: Props, code: string): string {
  const b = boxOf(p);
  if (!b.decorated && !b.hasPadding) return code;
  const deco: string[] = [];
  if (b.bg) deco.push(`color: ${dColor(b.bg)}`);
  if (b.bw) deco.push(`border: Border.all(color: ${dColor(b.bc)}, width: ${b.bw})`);
  if (b.radius) deco.push(`borderRadius: BorderRadius.circular(${b.radius})`);
  if (b.shadow) deco.push(`boxShadow: const [${SHADOWS[b.shadow].dart}]`);
  const parts: string[] = [];
  if (b.hasPadding) parts.push(`padding: const ${ltrb(b.padding)}`);
  if (deco.length) parts.push(`decoration: BoxDecoration(${deco.join(', ')})`);
  if (deco.length && b.radius) parts.push('clipBehavior: Clip.antiAlias');
  return `Container(${parts.join(', ')}, child: ${code})`;
}
export function flutterMargin(p: Props, code: string): string {
  const b = boxOf(p);
  return b.hasMargin ? `Padding(padding: const ${ltrb(b.margin)}, child: ${code})` : code;
}

/** React Native: style keys for the wrapping View, or "" when nothing is set. */
export function rnBoxStyle(p: Props): string {
  const b = boxOf(p);
  const st: string[] = [];
  if (b.hasMargin) st.push(`marginTop: ${b.margin[0]}, marginRight: ${b.margin[1]}, marginBottom: ${b.margin[2]}, marginLeft: ${b.margin[3]}`);
  if (b.hasPadding) st.push(`paddingTop: ${b.padding[0]}, paddingRight: ${b.padding[1]}, paddingBottom: ${b.padding[2]}, paddingLeft: ${b.padding[3]}`);
  if (b.bg) st.push(`backgroundColor: '${b.bg}'`);
  if (b.bw) st.push(`borderWidth: ${b.bw}, borderColor: '${b.bc}'`);
  if (b.radius) st.push(`borderRadius: ${b.radius}, overflow: 'hidden'`);
  if (b.shadow) {
    const s = SHADOWS[b.shadow].rn;
    st.push(`shadowColor: '#000', shadowOpacity: ${s.o}, shadowRadius: ${s.r}, shadowOffset: { width: 0, height: ${s.y} }, elevation: ${s.e}`);
  }
  return st.join(', ');
}

/** Opacity from the Advanced tab as 0–1, or null when the widget is fully solid (the default). */
export function opacityOf(p: Props): number | null {
  const raw = p._op;
  if (raw === undefined || raw === null || raw === '') return null;
  const v = Math.max(0, Math.min(100, Number(raw)));
  return Number.isFinite(v) && v < 100 ? Math.round(v) / 100 : null;
}
