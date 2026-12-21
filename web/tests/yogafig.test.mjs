import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const src = await readFile(new URL('../src/js/yogafig.js', import.meta.url),'utf8');
const { FIG_IDS, fig, figInner } = await import('data:text/javascript,' + encodeURIComponent(src));

test('all 31 exercise illustrations render finite SVG throughout the cycle', () => {
  assert.equal(FIG_IDS.length, 31);
  for (const id of FIG_IDS) {
    assert.match(fig(id), /role="img".*figcaption/);
    for (let j=0;j<180;j++) {
      const svg = figInner(id, j / 12);
      assert.match(svg, /class="yf-mat"/);
      assert.match(svg, /class="yf-pants"/);
      assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    }
  }
});

test('unknown exercises still omit the illustration', () => {
  assert.equal(fig('no-yoga-illustration'), '');
  assert.equal(figInner('no-yoga-illustration'), '');
});

test('reduced motion renders the final held phase', async () => {
  globalThis.window = { matchMedia: () => ({ matches: true, addEventListener() {} }) };
  try {
    const { fig: reducedFig } = await import('data:text/javascript,' + encodeURIComponent(src + '\n// reduced motion fixture'));
    assert.match(reducedFig('y_warrior2'), /class="yf-step">3\/3/);
  } finally {
    delete globalThis.window;
  }
});
