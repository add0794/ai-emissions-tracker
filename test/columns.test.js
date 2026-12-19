import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, readFile, normHeader } from '../app/importer.js';

const period = { start: '2026-01-01', end: '2026-12-31' };
const spendOf = (text, id) => build({ period, files: [{ name: 's.csv', text }] }).tools.find(t => t.id === id)?.spend;

test('Column names are normalised', () => {
  assert.equal(normHeader('TxnAmt'), 'transaction amount');
  assert.equal(normHeader('Merchant_Name'), 'merchant name');
  assert.equal(normHeader('InputTokenCount'), 'input token count');
});

test('Card statement headings: Txn Date, Merchant Name, Memo, Txn Amt', () => {
  assert.equal(spendOf('Txn Date,Merchant Name,Memo,Txn Amt\n2026-03-01,NOTION LABS,Business plan,"$1,080.00"\n', 'notion'), 1080);
});

test('Bank export with Debit and Credit columns: credits are subtracted', () => {
  assert.equal(spendOf('Posted,Payee,Details,Debit,Credit\n2026-02-01,Perplexity,Pro plan,400,\n2026-02-09,Perplexity,Refund,,120\n', 'perplexity'), 280);
});

test('Amount wins over Tax; title rows above the headings are skipped', () => {
  const text = 'Harbor & Pine Studio\nSoftware spend export\n\nSupplier,Product,Tax,Total\nOtter.ai,Otter Business,0,1440\n';
  assert.equal(spendOf(text, 'otter-ai'), 1440);
});

test('Headings that mean nothing: columns are worked out from the values', () => {
  const f = readFile({ name: 'x.csv', text: 'A,B,C,D\n2026-01-31,Slack,Pro plan,$540.00\n2026-02-28,Zoom,Workplace,$144.00\n' });
  assert.deepEqual([f.c.date, f.c.vendor, f.c.desc, f.c.amount], [0, 1, 2, 3]);
  assert.equal(f.kind, 'spend');
});

test('Other-language headings: Datum, Lieferant, Betrag', () => {
  assert.equal(spendOf('Datum,Lieferant,Beschreibung,Betrag\n2026-04-01,Wispr,Flow,450\n', 'wispr-flow'), 450);
});
