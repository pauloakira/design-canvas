import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import DOMPurify from 'dompurify';
import type { CSSProperties } from 'react';
import type { FrameNode, ImageNode, SceneNode, StickyNode, SvgNode, TextNode } from '../../shared/types.ts';
import { stickyFill } from '../../shared/sticky.ts';
import { stickyName } from '../../shared/ops.ts';
import { createNextSticky } from '../editor/stickies.ts';
import { nodeStyle } from '../../shared/style.ts';
import { buildRenderTree, type RenderNode } from '../../shared/tree.ts';
import { commit, getState, setState, useEditor } from '../store.ts';

export function sanitizeSvg(svg: string): string {
  const clean = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } });
  return clean.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, '')} width="100%" height="100%" preserveAspectRatio="${/preserveAspectRatio/.test(attrs) ? '' : 'xMidYMid meet'}">`.replace(' preserveAspectRatio=""', ''));
}

const svgCache = new Map<string, string>();
function cachedSvg(svg: string) {
  let v = svgCache.get(svg);
  if (v === undefined) {
    v = sanitizeSvg(svg);
    if (svgCache.size > 500) svgCache.clear();
    svgCache.set(svg, v);
  }
  return v;
}

interface ParentInfo {
  type: SceneNode['type'];
  layout?: FrameNode['layout'];
}

function toReactStyle(s: Record<string, string>): CSSProperties {
  return s as CSSProperties;
}

/** Renders one real document node (and its children) on the canvas. */
export const NodeView = memo(function NodeView({ id }: { id: string }) {
  const node = useEditor((s) => s.doc?.nodes[id]);
  const parentType = useEditor((s) => (node ? s.doc?.nodes[node.parentId]?.type : undefined));
  const parentLayout = useEditor((s) => (node ? (s.doc?.nodes[node.parentId] as FrameNode | undefined)?.layout : undefined));
  const editing = useEditor((s) => s.editingTextId === id);
  const hideStickies = useEditor((s) => s.hideStickies);
  if (!node) return null;
  if (node.type === 'sticky') return hideStickies ? null : <StickyView node={node as StickyNode} editing={editing} />;
  const parent: ParentInfo | null = parentType ? { type: parentType, layout: parentLayout } : null;
  if (node.type === 'instance') return <InstanceView id={id} parent={parent} />;
  const style = toReactStyle(nodeStyle(node, { parent: parent as any, editor: true }));
  const common = { 'data-node-id': id, style } as const;
  switch (node.type) {
    case 'frame':
    case 'component':
      return (
        <div {...common} data-type={node.type}>
          {(node as FrameNode).children.map((c) => (
            <NodeView key={c} id={c} />
          ))}
        </div>
      );
    case 'text':
      if (editing) return <TextEditor node={node as TextNode} style={style} />;
      return <div {...common}>{(node as TextNode).text || '​'}</div>;
    case 'image':
      return <ImageView node={node as ImageNode} style={style} />;
    case 'svg':
      return <div {...common} dangerouslySetInnerHTML={{ __html: cachedSvg((node as SvgNode).svg || '') }} />;
    default:
      return <div {...common} />;
  }
});

function ImageView({ node, style }: { node: ImageNode; style: CSSProperties }) {
  if (!node.src) {
    return (
      <div data-node-id={node.id} style={{ ...style, background: '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', fontSize: 12, fontFamily: 'system-ui' }}>
        Image
      </div>
    );
  }
  return (
    <img
      data-node-id={node.id}
      src={node.src}
      alt={node.alt ?? node.name}
      draggable={false}
      style={style}
      onLoad={() => setState((s) => ({ layoutTick: s.layoutTick + 1 }))}
    />
  );
}

/** Instances render a virtual copy of their main component. */
function InstanceView({ id, parent }: { id: string; parent: ParentInfo | null }) {
  const nodes = useEditor((s) => s.doc?.nodes);
  const tree = useMemo(() => {
    const doc = getState().doc;
    return doc ? buildRenderTree(doc, id) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, id]);
  if (!tree) return null;
  return <StaticNode rn={tree} parent={parent} root />;
}

function StaticNode({ rn, parent, root }: { rn: RenderNode; parent: ParentInfo | null; root?: boolean }) {
  const node = rn.node;
  const style = toReactStyle(nodeStyle(node, { parent: parent as any, editor: true }));
  const attrs: Record<string, string> = root ? { 'data-node-id': rn.sourceId, 'data-type': 'instance' } : { 'data-instance-child': rn.componentNodeId ?? '' };
  const me: ParentInfo = { type: node.type, layout: (node as FrameNode).layout };
  switch (node.type) {
    case 'frame':
    case 'component':
      return (
        <div {...attrs} style={style}>
          {rn.children.map((c) => (
            <StaticNode key={c.node.id} rn={c} parent={me} />
          ))}
        </div>
      );
    case 'text':
      return (
        <div {...attrs} style={style}>
          {(node as TextNode).text || '​'}
        </div>
      );
    case 'image':
      return (node as ImageNode).src ? <img {...attrs} src={(node as ImageNode).src} alt="" draggable={false} style={style} /> : <div {...attrs} style={{ ...style, background: '#E5E7EB' }} />;
    case 'svg':
      return <div {...attrs} style={style} dangerouslySetInnerHTML={{ __html: cachedSvg((node as SvgNode).svg || '') }} />;
    default:
      return <div {...attrs} style={style} />;
  }
}

/** In-place text editing with contentEditable (plain text). */
function TextEditor({ node, style }: { node: TextNode; style: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const initial = useRef(node.text);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerText = initial.current;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);
  useEffect(() => {
    const el = ref.current;
    return () => {
      // Commit on unmount (blur / escape / selection change).
      if (!el) return;
      const text = el.innerText.replace(/\n$/, '');
      if (text !== node.text) {
        commit((d) => {
          const n = d.nodes[node.id] as TextNode | undefined;
          if (n) {
            n.text = text;
            if (n.name === initial.current.slice(0, 40) || n.name === 'Text') n.name = text.slice(0, 40) || 'Text';
          }
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      data-node-id={node.id}
      data-editing="true"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      style={{ ...style, outline: 'none', cursor: 'text', minWidth: 2, userSelect: 'text' }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          setState({ editingTextId: null });
        }
      }}
      onInput={() => setState((s) => ({ layoutTick: s.layoutTick + 1 }))}
      onBlur={() => {
        if (getState().editingTextId === node.id) setState({ editingTextId: null });
      }}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}

/** Base CSS for a sticky note box (canvas, thumbnails). */
export function stickyBoxStyle(node: StickyNode): CSSProperties {
  return {
    position: 'absolute',
    left: node.x,
    top: node.y,
    width: node.width,
    height: node.height,
    background: stickyFill(node.color),
    boxShadow: '0 1px 2px rgba(0,0,0,0.12), 0 6px 14px rgba(0,0,0,0.12)',
    borderRadius: 3,
    padding: 16,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    color: '#1F1F1F',
    fontFamily: "Inter, system-ui, sans-serif",
    opacity: node.opacity,
    visibility: node.visible === false ? 'hidden' : undefined,
  };
}

const STICKY_MAX_FONT = 28;
const STICKY_MIN_FONT = 11;

/** Largest font size (Miro-style) at which the text fits inside the note. */
function fitText(el: HTMLElement) {
  // Measure the text itself: a centered flex box hides overflow above its top edge.
  const inner = (el.firstElementChild as HTMLElement | null) ?? el;
  const fits = () =>
    inner === el ? el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1 : inner.offsetHeight <= el.clientHeight + 1 && inner.scrollWidth <= el.clientWidth + 1;
  let lo = STICKY_MIN_FONT;
  let hi = STICKY_MAX_FONT;
  el.style.fontSize = hi + 'px';
  if (fits()) return;
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    el.style.fontSize = mid + 'px';
    if (fits()) lo = mid;
    else hi = mid;
  }
  el.style.fontSize = Math.floor(lo) + 'px';
}

const stickyTextStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  lineHeight: 1.3,
  fontWeight: 500,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  textAlign: 'center',
  outline: 'none',
};

function StickyFooter({ node }: { node: StickyNode }) {
  if (!node.author) return null;
  return (
    <div style={{ fontSize: 10, opacity: 0.55, marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 'none' }}>
      {node.author}
      {node.createdAt ? ` · ${new Date(node.createdAt).toLocaleDateString()}` : ''}
    </div>
  );
}

/** A sticky note on the canvas; double-click edits it in place. */
function StickyView({ node, editing }: { node: StickyNode; editing: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current && !editing) fitText(ref.current);
  }, [node.text, node.width, node.height, editing]);
  useEffect(() => {
    // Re-fit once web fonts finish loading (the first fit may use a fallback font).
    const fonts = (document as any).fonts as FontFaceSet | undefined;
    if (!fonts) return;
    const refit = () => ref.current && fitText(ref.current);
    fonts.ready.then(refit);
    fonts.addEventListener?.('loadingdone', refit);
    return () => fonts.removeEventListener?.('loadingdone', refit);
  }, [editing]);
  return (
    <div data-node-id={node.id} data-type="sticky" style={stickyBoxStyle(node)}>
      {editing ? (
        <StickyEditor node={node} />
      ) : (
        <div ref={ref} style={stickyTextStyle}>
          <span style={{ opacity: node.text ? 1 : 0.4 }}>{node.text || ' '}</span>
        </div>
      )}
      <StickyFooter node={node} />
    </div>
  );
}

function StickyEditor({ node }: { node: StickyNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const initial = useRef(node.text);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerText = initial.current;
    fitText(el);
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);
  useEffect(() => {
    const el = ref.current;
    return () => {
      if (!el) return;
      const text = el.innerText.replace(/\n$/, '');
      if (text !== node.text) {
        commit((d) => {
          const n = d.nodes[node.id] as StickyNode | undefined;
          if (!n) return;
          if (n.name === stickyName(initial.current) || n.name === 'Sticky') n.name = stickyName(text);
          n.text = text;
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      ref={ref}
      data-editing="true"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      style={{ ...stickyTextStyle, cursor: 'text', userSelect: 'text', display: 'block', alignContent: 'center' }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Tab' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          createNextSticky(node.id);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setState({ editingTextId: null });
        }
      }}
      onInput={(e) => fitText(e.currentTarget)}
      onBlur={() => {
        if (getState().editingTextId === node.id) setState({ editingTextId: null });
      }}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
