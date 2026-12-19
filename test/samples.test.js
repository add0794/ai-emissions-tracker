// Node only: checks the demo files in test/samples/ match the test fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as example from './fixtures/example.js';

test('Demo CSVs in test/samples match the example fixture', () => {
  for (const f of example.files) assert.equal(fs.readFileSync(new URL(`./samples/${f.name}`, import.meta.url), 'utf8'), f.text, f.name);
});

test('An Excel spend file gives the same total as the CSV', async () => {
  const { readXlsx } = await import('../app/xlsx.js');
  const { build } = await import('../app/importer.js');
  const rows = await readXlsx(new Uint8Array(fs.readFileSync(new URL('./samples/example-spend.xlsx', import.meta.url))));
  const files = example.files.map(f => (f.name === 'example-spend.csv' ? { name: 'example-spend.xlsx', rows } : f));
  const a = build({ period: example.period, files }).totals.kg, b = build(example).totals.kg;
  assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
});
