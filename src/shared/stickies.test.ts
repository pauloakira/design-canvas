import { test } from 'node:test';
import assert from 'node:assert/strict';
import { produce } from 'immer';
import { createDoc } from './doc.ts';
import { createNodes, createStickies, moveNodes } from './ops.ts';
import { pageStickies, stickyClusters, stickyColorName, stickyFill } from './sticky.ts';
import { generateCode } from './codegen.ts';
import { buildFigmaExport } from './figma.ts';
import { pageOutline } from './outline.ts';
import type { DesignDoc, StickyNode } from './types.ts';

function setup() {
  let page = '';
  let frame = '';
  const doc = produce(createDoc('t'), (draft) => {
    const d = draft as DesignDoc;
    page = d.pageOrder[0];
    frame = createNodes(d, [{ type: 'frame', name: 'Checkout', x: 0, y: 0, width: 400, height: 800 }], page).ids[0];
  });
  return { doc, page, frame };
}

test('colors: palette names, aliases, hex and fallback', () => {
  assert.equal(stickyColorName('Pink'), 'pink');
  assert.equal(stickyColorName('grey'), 'gray');
  assert.equal(stickyColorName('#ffe57f'), 'yellow');
  assert.equal(stickyColorName('#123456'), '#123456');
  const w: string[] = [];
  assert.equal(stickyColorName('sparkly', w), 'yellow');
  assert.equal(w.length, 1);
  assert.equal(stickyFill('blue'), '#A9D3FF');
});

test('createStickies lays notes out next to a node and signs them', () => {
  const { doc, page, frame } = setup();
  const d2 = produce(doc, (d) => void createStickies(d as DesignDoc, page, [{ text: 'Idea one' }, { text: 'Idea two', color: 'green' }, { text: 'Pinned', x: -500, y: 10 }], { author: 'Claude Code', near: frame }));
  const s = pageStickies(d2, page);
  assert.equal(s.length, 3);
  assert.deepEqual([s[0].x, s[0].y], [480, 0], 'right of the frame, 80px gap');
  assert.equal(s[1].x, 480 + 200 + 24);
  assert.equal(s[1].color, 'green');
  assert.deepEqual([s[2].x, s[2].y], [-500, 10]);
  assert.equal(s[0].author, 'Claude Code');
  assert.equal(s[0].name, 'Idea one');
  assert.ok(s[0].createdAt);
});

test('stickies stay at the top level of a page', () => {
  const { doc, page, frame } = setup();
  const r = produce(doc, (d) => {
    const res = createNodes(d as DesignDoc, [{ type: 'frame', children: [{ type: 'sticky', text: 'nested' }] }], frame);
    assert.match(res.warnings.join(), /top level/);
  });
  assert.equal(Object.values(r.nodes).filter((n) => n.type === 'sticky').length, 0);
  let id = '';
  const d2 = produce(doc, (d) => void (id = createStickies(d as DesignDoc, page, [{ text: 'x' }]).ids[0]));
  assert.throws(() => produce(d2, (d) => void moveNodes(d as DesignDoc, [id], frame)), /top level/);
});

test('clusters group notes that sit together', () => {
  const { doc, page } = setup();
  const d2 = produce(doc, (d) => {
    createStickies(d as DesignDoc, page, [
      { text: 'a', x: 1000, y: 0 },
      { text: 'b', x: 1224, y: 0 },
      { text: 'c', x: 1000, y: 224 },
      { text: 'far', x: 3000, y: 3000 },
    ]);
  });
  const clusters = stickyClusters(pageStickies(d2, page));
  assert.deepEqual(
    clusters.map((c) => c.map((s) => s.text)),
    [['a', 'b', 'c'], ['far']],
  );
});

test('stickies stay out of code, Figma and the design outline', () => {
  const { doc, page } = setup();
  let id = '';
  const d2 = produce(doc, (d) => void (id = createStickies(d as DesignDoc, page, [{ text: 'Remember dark mode' }]).ids[0]));
  assert.throws(() => generateCode(d2, id, { framework: 'html' } as any), /not part of the design/);
  const exp = buildFigmaExport(d2, { pageId: page, assetBase: '' });
  assert.ok(!JSON.stringify(exp).includes('Remember dark mode'));
  assert.throws(() => buildFigmaExport(d2, { nodeIds: [id], assetBase: '' }), /not sent to Figma/);
  const o = pageOutline(d2, page);
  assert.ok(!o.includes('Remember dark mode'));
  assert.match(o, /1 sticky note on this page/);
  assert.equal((d2.nodes[id] as StickyNode).text, 'Remember dark mode');
});

test('auto-placed stickies do not cover other layers', () => {
  const { doc, page, frame } = setup();
  const d2 = produce(doc, (d) => {
    createNodes(d as DesignDoc, [{ type: 'frame', name: 'Next door', x: 500, y: 0, width: 300, height: 300 }], page);
    createStickies(d as DesignDoc, page, [{ text: 'a' }, { text: 'b' }], { near: frame });
  });
  const s = pageStickies(d2, page);
  assert.ok(s.every((n) => n.x >= 500 + 300), `placed at ${s.map((n) => n.x)}`);
});
