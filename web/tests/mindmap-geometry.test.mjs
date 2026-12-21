import test from 'node:test';
import assert from 'node:assert/strict';
import { edgePath, fitBoxes } from '../src/js/views/mindmap-geometry.js';

const a = { x: 0, y: 0, w: 120, h: 40 };
test('connectors leave and enter the outline, in either horizontal direction', () => {
  const b = { x: 240, y: 80, w: 160, h: 50 };
  assert.equal(edgePath(a, b), 'M60,0 C110,0 110,80 160,80');
  assert.equal(edgePath(b, a), 'M160,80 C110,80 110,0 60,0');
});
test('vertical paths use the corresponding borders and overlapping nodes have no path', () => {
  const b = { x: 30, y: -100, w: 150, h: 48 };
  assert.equal(edgePath(a, b), 'M0,-20 C0,-48 30,-48 30,-76');
  assert.equal(edgePath(a, { ...a, x: 10, y: 10 }), '');
});
test('fit includes wide labels and keeps clear of wrapped toolbars', () => {
  const nodes = [a, { x: 340, y: 290, w: 590, h: 58 }];
  const rect = { l: 24, t: 146, r: 912, b: 570 };
  const f = fitBoxes(nodes, rect);
  for (const {x,y,w,h} of nodes) {
    assert.ok(f.x + (x - w / 2) * f.k >= rect.l - 1e-8);
    assert.ok(f.x + (x + w / 2) * f.k <= rect.r + 1e-8);
    assert.ok(f.y + (y - h / 2) * f.k >= rect.t - 1e-8);
    assert.ok(f.y + (y + h / 2) * f.k <= rect.b + 1e-8);
  }
  assert.equal(fitBoxes([], rect), null);
  assert.equal(fitBoxes(nodes, { ...rect, b: rect.t }), null);
});
