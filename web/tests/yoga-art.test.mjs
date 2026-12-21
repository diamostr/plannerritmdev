import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('31 yoga illustrations are present, with step-by-step motion still available', async () => {
  const temp = await mkdtemp(join(tmpdir(),'ritm-yoga-'));
  try {
    const file = join(temp,'poses.mjs');
    await writeFile(file, await readFile(new URL('../src/js/yogafig.js',import.meta.url)));
    const { FIG_IDS, fig, figInner } = await import(new URL('file://' + file).href);
    assert.equal(FIG_IDS.length, 31);
    for (const id of FIG_IDS) {
      const path = new URL('../src/js/yoga-art/' + id + '.webp', import.meta.url);
      const bytes = await readFile(path);
      assert.equal(bytes.toString('ascii',0,4),'RIFF');
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      assert.ok(bytes.length > 2000 && bytes.length < 160000, id);
      assert.ok(fig(id).includes('/yoga-art/' + id + '.webp'));
      assert.match(fig(id), /<details class="yf-motion"><summary>Показать движение/);
      assert.doesNotMatch(figInner(id,1), /NaN|Infinity/);
    }
    assert.equal(fig('non-yoga'), '');
  } finally {
    await rm(temp,{recursive:true,force:true});
  }
});
