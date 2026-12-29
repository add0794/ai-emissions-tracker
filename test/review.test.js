// Fixes from the full code review (Dec 2026): each test is one problem that used to give the wrong number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../app/importer.js';
import { activityTier } from '../app/calc.js';
import { fromFile, load } from '../app/storage.js';
import { workbook } from '../app/xlsx.js';

const period = { start: '2026-01-01', end: '2026-12-31' };
const csv = rows => rows.map(r => r.join(',')).join('\n');
const usage = (name, rows, toolId = 'anthropic-api') => ({ name, toolId, text: csv([['date', 'input_tokens', 'output_tokens'], ...rows]) });
const tool = (r, id) => r.tools.find(x => x.id === id);

test('Two usage files for one tool (Jan–Jun and Jul–Dec) are counted once, not scaled up twice', () => {
  const r = build({ period, files: [usage('h1.csv', [['2026-01-01', 1e6, 0], ['2026-06-30', 1e6, 0]]), usage('h2.csv', [['2026-07-01', 1e6, 0], ['2026-12-31', 1e6, 0]])] });
  assert.equal(tool(r, 'anthropic-api').tokens.input, 4e6);
  assert.equal(r.files[0].scale, 1);
});

test('Monthly rows dated the 1st cover their whole month, so twelve months are not scaled up', () => {
  const rows = Array.from({ length: 12 }, (_, m) => [`2026-${String(m + 1).padStart(2, '0')}-01`, 1e6, 0]);
  const r = build({ period, files: [usage('monthly.csv', rows)] });
  assert.equal(tool(r, 'anthropic-api').tokens.input, 12e6);
  assert.equal(r.files[0].coveredDays, 365);
});

test('A usage file covering a few days is scaled up with a note to check it', () => {
  const r = build({ period, files: [usage('week.csv', [['2026-03-01', 1e6, 0], ['2026-03-07', 1e6, 0]])] });
  assert.match(tool(r, 'anthropic-api').notes.join(), /Check: the usage file covers only 7 days/);
});

test('Anthropic raw columns: cache reads are added to input, cache writes are not', () => {
  const text = csv([['date', 'input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'], ['2026-01-01', 200, 500, 2000, 10], ['2026-12-31', 0, 0, 0, 0]]);
  const r = build({ period, files: [{ name: 'raw.csv', toolId: 'anthropic-api', text }] });
  assert.equal(tool(r, 'anthropic-api').tokens.input, 2200);
});

test('OpenAI cached tokens are already inside input and are not added again', () => {
  const text = csv([['date', 'input_tokens', 'input_cached_tokens', 'output_tokens'], ['2026-01-01', 1000, 400, 10], ['2026-12-31', 0, 0, 0]]);
  const r = build({ period, files: [{ name: 'openai.csv', toolId: 'openai-api', text }] });
  assert.equal(tool(r, 'openai-api').tokens.input, 1000);
});

test('A total typed with input and output is not counted twice; tokens shown match the maths', () => {
  const r = build({ period, manual: [{ name: 'GreenPT', total: '1000000', input: '1000000', output: '', source: 'x' }] });
  const t = tool(r, 'greenpt');
  assert.deepEqual([t.tokens.input, t.tokens.total], [1e6, 0]);
  assert.match(t.notes.join(), /Total tokens \(1,000,000\) not used/);
  // Total from one source and a split from another are different tokens, so both count.
  assert.ok(Math.abs(activityTier({ input: 1e6, total: 1e6 }).kWh - activityTier({ input: 1e6 }).kWh - activityTier({ total: 1e6 }).kWh) < 1e-12);
});

test('A tool typed in and also in a file is flagged as a possible double count', () => {
  const spend = { name: 'card.csv', text: csv([['Date', 'Vendor', 'Amount'], ['2026-03-01', 'Perplexity', '400']]) };
  const r = build({ period, files: [spend], manual: [{ name: 'Perplexity', spend: '400', source: 'x' }] });
  const t = r.tools.find(x => /perplexity/i.test(x.name));
  assert.equal(t.spend, 800);
  assert.match(t.flags.join(), /Typed in and also in card\.csv/);
});

test('Amounts with text or another currency are read, and other currencies are flagged', () => {
  const spend = { name: 'card.csv', text: csv([['Date', 'Vendor', 'Amount'], ['2026-03-01', 'Notion', 'USD 100'], ['2026-03-02', 'Perplexity', '"€1,200.00"']]) };
  const r = build({ period, files: [spend] });
  assert.equal(tool(r, 'notion').spend, 100);
  const p = r.tools.find(x => /perplexity/i.test(x.name));
  assert.equal(p.spend, 1200);
  assert.match(p.flags.join(), /Amounts in €/);
});

test('Dates: unreadable ones are left out and counted; day-first files are read day-first', () => {
  const spend = { name: 'card.csv', text: csv([['Date', 'Vendor', 'Amount'], ['13/01/2026', 'Notion', '100'], ['05/02/2025', 'Notion', '50'], ['soon', 'Notion', '7']]) };
  const r = build({ period, files: [spend] });
  assert.equal(tool(r, 'notion').spend, 100); // 05/02/2025 is 5 Feb 2025 in this file: outside 2026
  assert.equal(r.files[0].badDates, 1);
});

test('Billing files with a token column still check the period', () => {
  const text = csv([['Date', 'Tool', 'Amount', 'Tokens'], ['2024-05-01', 'Notion', '999', ''], ['2026-05-01', 'Notion', '100', '']]);
  const r = build({ period, files: [{ name: 'mixed.csv', text }] });
  assert.equal(tool(r, 'notion').spend, 100);
});

test('Download data: left-out tools have no tCO2e (blank, not 0); control characters are dropped', async () => {
  const { dataXlsx } = await import('../app/export.js');
  const r = build({ period, manual: [{ name: 'Zapier', spend: '100', source: 'x' }] });
  const left = r.tools.find(x => !x.included);
  assert.ok(left, 'Zapier is left out');
  const text = new TextDecoder('latin1').decode(dataXlsx(r));
  assert.doesNotMatch(text, /<c r="G2"[^>]*><v>0<\/v>/);
  const book = new TextDecoder('latin1').decode(workbook([{ name: 'S', rows: [['a\u0001b']] }]));
  assert.match(book, />ab</);
});

test('A damaged client file is refused; damaged saved work is ignored field by field', () => {
  assert.throws(() => fromFile(JSON.stringify({ app: 'ai-emissions-tracker', manual: [{ spend: 1 }] })), /damaged/);
  assert.throws(() => fromFile(JSON.stringify({ app: 'ai-emissions-tracker', period: 2026 })), /damaged/);
  const store = { getItem: () => JSON.stringify({ company: 'A', period: 5, manual: 'x' }) };
  assert.deepEqual(load(store), { company: 'A' });
});

test('Unknown tools are named "Vendor: description"', () => {
  const r = build({ period, files: [{ name: 's.csv', text: csv([['Date', 'Vendor', 'Description', 'Amount'], ['2026-03-01', 'Acme Insights', 'Analytics seat', '1200']]) }] });
  assert.equal(r.tools[0].name, 'Acme Insights: Analytics seat');
});

test('Report: draft banner while tools need a decision; left-out list; copied text has the tools table', async () => {
  const { draftReport, reportText } = await import('../app/report.js');
  const text = csv([['Date', 'Vendor', 'Description', 'Amount'], ['2026-03-01', 'Slack', 'Slack Pro', '4000'], ['2026-03-01', 'Calendly', 'Calendly', '96'], ['2026-03-01', 'Anthropic', 'Claude Team plan', '5400']]);
  const rep = draftReport(build({ period, files: [{ name: 's.csv', text }] }), period);
  assert.match(rep.draft, /^Draft: 1 tool still needs a decision \(Slack\) and is not in the total\.$/);
  assert.deepEqual(rep.left.map(x => x.name), ['Calendly']);
  assert.match(reportText(rep), /Tools counted\n- Claude \(Team or Enterprise plan\): 0\.72 tCO2e/);
});
