import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../app/importer.js';
import * as example from './fixtures/example.js';

const text = bytes => new TextDecoder().decode(bytes);

test('Download data: one tab for counted tools, one for left-out tools', async () => {
  const { dataXlsx } = await import('../app/export.js');
  const { readXlsx } = await import('../app/xlsx.js');
  const r = build(example);
  const bytes = dataXlsx(r);
  const xml = new TextDecoder('latin1').decode(bytes);
  assert.match(xml, /<sheet name="Counted"[^>]*\/><sheet name="Left out"/);
  const rows = await readXlsx(bytes); // first tab
  assert.equal(rows.length - 1, r.tools.filter(t => t.included).length);
  assert.ok(rows.slice(1).every(row => !String(row).includes('[object')));
});
