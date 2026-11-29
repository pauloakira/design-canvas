/**
 * Sticky notes: Miro-style post-its for brainstorming on the canvas.
 *
 * A sticky is a top-level node on a page (type "sticky"). It is not part of the design:
 * code generation, design context and Send to Figma skip it.
 */
import type { DesignDoc, SceneNode, StickyNode } from './types.ts';

export const STICKY_SIZE = 200;
export const STICKY_GAP = 24;

/** Palette, in the order of the 1–6 shortcuts. */
export const STICKY_COLORS = {
  yellow: '#FFE57F',
  pink: '#FFB5C8',
  green: '#B9E8A4',
  blue: '#A9D3FF',
  purple: '#D5BCFF',
  gray: '#E2E2E2',
} as const;
export type StickyColor = keyof typeof STICKY_COLORS;
export const STICKY_COLOR_NAMES = Object.keys(STICKY_COLORS) as StickyColor[];

const ALIASES: Record<string, StickyColor> = {
  orange: 'yellow',
  gold: 'yellow',
  red: 'pink',
  rose: 'pink',
  lime: 'green',
  teal: 'green',
  cyan: 'blue',
  violet: 'purple',
  lilac: 'purple',
  grey: 'gray',
  white: 'gray',
};

/** Normalizes a color for a sticky: a palette name when it matches one, else the CSS color as given. */
export function stickyColorName(input: unknown, warnings: string[] = []): string {
  if (typeof input !== 'string' || !input.trim()) {
    warnings.push(`Ignored sticky color ${JSON.stringify(input)}; using yellow.`);
    return 'yellow';
  }
  const v = input.trim().toLowerCase();
  if (v in STICKY_COLORS) return v;
  if (v in ALIASES) return ALIASES[v];
  for (const [name, hex] of Object.entries(STICKY_COLORS)) if (hex.toLowerCase() === v) return name;
  if (/^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/.test(v)) return input.trim();
  warnings.push(`Unknown sticky color ${JSON.stringify(input)}; use ${STICKY_COLOR_NAMES.join(', ')} or a hex color. Using yellow.`);
  return 'yellow';
}

/** CSS background for a sticky color. */
export function stickyFill(color: string | undefined): string {
  if (!color) return STICKY_COLORS.yellow;
  return (STICKY_COLORS as Record<string, string>)[color] ?? color;
}

export function isSticky(n: SceneNode | undefined | null): n is StickyNode {
  return !!n && n.type === 'sticky';
}

/** Stickies on a page, in canvas order. */
export function pageStickies(doc: DesignDoc, pageId: string): StickyNode[] {
  return (doc.pages[pageId]?.children ?? []).map((id) => doc.nodes[id]).filter(isSticky);
}

/**
 * Groups stickies that sit together: two stickies are in the same cluster when the gap
 * between them is at most `gap` px (transitively). Clusters are sorted top-left first.
 */
export function stickyClusters(stickies: StickyNode[], gap = 60): StickyNode[][] {
  const parent = stickies.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const near = (a: StickyNode, b: StickyNode) =>
    a.x - gap <= b.x + b.width && b.x - gap <= a.x + a.width && a.y - gap <= b.y + b.height && b.y - gap <= a.y + a.height;
  for (let i = 0; i < stickies.length; i++)
    for (let j = i + 1; j < stickies.length; j++) if (near(stickies[i], stickies[j])) parent[find(i)] = find(j);
  const groups = new Map<number, StickyNode[]>();
  stickies.forEach((s, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(s);
  });
  const byPos = (a: StickyNode, b: StickyNode) => a.y - b.y || a.x - b.x;
  return [...groups.values()].map((g) => g.sort(byPos)).sort((a, b) => byPos(a[0], b[0]));
}

/** Grid positions for `count` new stickies, starting at (x, y), `cols` per row. */
export function stickyGrid(count: number, x: number, y: number, cols = 4, size = STICKY_SIZE): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) out.push({ x: Math.round(x + (i % cols) * (size + STICKY_GAP)), y: Math.round(y + Math.floor(i / cols) * (size + STICKY_GAP)) });
  return out;
}
