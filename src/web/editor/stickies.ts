/** Editor actions for sticky notes. */
import { createStickies } from '../../shared/ops.ts';
import { STICKY_GAP, STICKY_SIZE } from '../../shared/sticky.ts';
import type { StickyNode } from '../../shared/types.ts';
import { commit, getState, setState } from '../store.ts';
import { getUserName } from '../sync.ts';

export function setStickyColor(ids: string[], color: string) {
  commit((d) => {
    for (const id of ids) {
      const n = d.nodes[id];
      if (n?.type === 'sticky') (n as StickyNode).color = color;
    }
  });
}

/** Creates a sticky centered on a canvas point and starts editing it. */
export function createStickyAt(x: number, y: number, color?: string, key?: string): string {
  const s = getState();
  let id = '';
  commit(
    (d) => {
      id = createStickies(d, s.pageId, [{ text: '', color: color ?? 'yellow', x: Math.round(x - STICKY_SIZE / 2), y: Math.round(y - STICKY_SIZE / 2) }], { author: getUserName() }).ids[0];
    },
    key ? { key } : undefined,
  );
  setState({ selection: [id], tool: 'move', editingTextId: id });
  return id;
}

/** Miro-style "next sticky": same color and size, right next to the given one. */
export function createNextSticky(fromId: string) {
  const s = getState();
  const from = s.doc?.nodes[fromId] as StickyNode | undefined;
  if (!from || from.type !== 'sticky') return;
  const occupied = (x: number, y: number) =>
    Object.values(s.doc!.nodes).some((n) => n.type === 'sticky' && n.parentId === from.parentId && Math.abs(n.x - x) < 8 && Math.abs(n.y - y) < 8);
  let x = from.x + from.width + STICKY_GAP;
  while (occupied(x, from.y)) x += from.width + STICKY_GAP;
  let id = '';
  setState({ editingTextId: null });
  // Let the current editor commit its text first.
  queueMicrotask(() => {
    commit((d) => {
      id = createStickies(d, s.pageId, [{ text: '', color: from.color, x, y: from.y, width: from.width, height: from.height }], { author: getUserName() }).ids[0];
    });
    setState({ selection: [id], editingTextId: id });
  });
}

export function toggleStickies() {
  const hide = !getState().hideStickies;
  try {
    localStorage.setItem('dc:hide-stickies', hide ? '1' : '0');
  } catch {}
  const s = getState();
  setState({ hideStickies: hide, selection: hide ? s.selection.filter((id) => s.doc?.nodes[id]?.type !== 'sticky') : s.selection, editingTextId: null });
}
