import { fieldKey } from '@/codegen/helpers';
import { walkNodes } from './tree';
import type { AppDoc, Props, WidgetNode } from './types';

const opens = (n: WidgetNode, pageId: string) =>
  (n.props.tap === 'page' || (!n.props.tap && !!n.props.action)) && n.props.action === pageId;

/**
 * The Data list whose rows a page is opened with (e.g. the dish list that opens "Dish"),
 * also one step further (dish list → Dish → Checkout). Used to show sample data in Edit mode.
 */
export function pageSource(doc: AppDoc, pageId: string, depth = 0): Props | null {
  if (depth > 2) return null;
  for (const page of doc.pages) {
    let found: Props | null = null;
    let passOn = false;
    const visit = (nodes: WidgetNode[], list: WidgetNode | null) => {
      for (const n of nodes) {
        if (found) return;
        if (opens(n, pageId)) {
          if (list) found = list.props;
          else if (page.id !== pageId) passOn = true;
        }
        if (n.children) visit(n.children, n.type === 'datalist' ? n : list);
      }
    };
    visit(page.nodes, null);
    if (found) return found;
    if (passOn) {
      const up = pageSource(doc, page.id, depth + 1);
      if (up) return up;
    }
  }
  return null;
}

/** The ancestors of a node, outermost first. */
export function ancestors(nodes: WidgetNode[], id: string, path: WidgetNode[] = []): WidgetNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return path;
    if (n.children) {
      const hit = ancestors(n.children, id, [...path, n]);
      if (hit) return hit;
    }
  }
  return null;
}

/** "Save as" names and filter names used on a page (for the settings panel's suggestions). */
export function pageFieldNames(nodes: WidgetNode[]): string[] {
  const out = new Set<string>();
  walkNodes(nodes, (n) => {
    if (['input', 'checkbox', 'switch', 'dropdown'].includes(n.type)) out.add(fieldKey(n.props));
    if (n.props.tap === 'filter' && String(n.props.filterField ?? '').trim()) out.add(String(n.props.filterField).trim());
  });
  return [...out];
}
