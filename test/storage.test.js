import { test } from 'node:test';
import assert from 'node:assert/strict';
import { save, load, clear } from '../app/storage.js';

const memory = (limit = Infinity) => {
  const m = new Map();
  return { setItem: (k, v) => { if (v.length > limit) throw new Error('quota'); m.set(k, v); }, getItem: k => m.get(k) ?? null, removeItem: k => m.delete(k) };
};
const state = { company: 'Acme', period: { start: '2026-01-01', end: '2026-12-31' }, manual: [{ name: 'Notion', spend: '10800' }],
  files: [{ name: 'big.csv', text: 'x'.repeat(5000) }], overrides: { notion: { aiShare: 0.4 } }, view: 'report', unrelated: 1 };

test('Work is saved and restored', () => {
  const store = memory();
  assert.equal(save(state, store), 'all');
  const back = load(store);
  assert.deepEqual(back.manual, state.manual);
  assert.equal(back.files[0].name, 'big.csv');
  assert.equal(back.unrelated, undefined);
});

test('If files are too big, typed entries and decisions are still saved', () => {
  const store = memory(2000);
  assert.equal(save(state, store), 'no-files');
  const back = load(store);
  assert.deepEqual(back.files, []);
  assert.deepEqual(back.overrides, state.overrides);
});

test('Clear all removes everything', () => {
  const store = memory();
  save(state, store); clear(store);
  assert.equal(load(store), null);
});

test('A client file saves the work and opens it again; other files are refused', async () => {
  const { toFile, fromFile } = await import('../app/storage.js');
  const state = { company: 'Acme', period: { start: '2026-01-01', end: '2026-12-31' }, manual: [{ name: 'GreenPT', total: '5,000' }], files: [], overrides: {}, view: 'report', other: 1 };
  const back = fromFile(toFile(state));
  assert.equal(back.company, 'Acme');
  assert.deepEqual(back.manual, state.manual);
  assert.equal(back.other, undefined);
  assert.throws(() => fromFile('{"hello":1}'), /not a client file/);
});
