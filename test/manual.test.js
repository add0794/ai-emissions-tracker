import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, readFile } from '../app/importer.js';
import { activityTier, spendTier } from '../app/calc.js';
import { draftReport } from '../app/report.js';

const period = { start: '2026-01-01', end: '2026-12-31' };

test('A tool typed in with spend only is estimated from spend', () => {
  const r = build({ period, manual: [{ name: 'Notion', spend: 10800, source: 'Finance, yearly total' }] });
  const t = r.tools.find(x => x.id === 'notion');
  assert.equal(t.tier, 'Spend');
  assert.ok(Math.abs(t.kg - spendTier(5400).kg) < 1e-9); // Notion's AI share is 50%
  assert.deepEqual(t.sources, ['Typed in']);
  assert.match(t.notes.join(), /Source: Finance, yearly total/);
});

test('Total tokens read off a dashboard use the blended factor; unknown tools count as AI', () => {
  const r = build({ period, manual: [{ name: 'Acme Chat', spend: 240, total: 5_000_000, source: 'Usage chart, read by eye' }] });
  const t = r.tools[0];
  assert.equal(t.tier, 'Activity');
  assert.equal(t.included, true);
  assert.ok(Math.abs(t.kg - activityTier({ provider: 'unknown', total: 5_000_000 }).kg) < 1e-9);
  assert.match(t.flags[0], /added by name/);
  const rep = draftReport(r, period);
  assert.ok(rep.dataRequests.some(d => /export of token counts/.test(d.ask) && d.tool.includes('Acme Chat')));
});

test('The fill-in template is read as one row per tool', () => {
  const text = 'Tool,Spend for the period (USD),Total tokens,Input tokens,Output tokens,Where the numbers came from\nClaude Team,13700,,1000000,50000,Admin console\nPerplexity Pro,400,,,,Card statement\n';
  assert.equal(readFile({ name: 't.csv', text }).kind, 'mixed');
  const r = build({ period, files: [{ name: 't.csv', text }] });
  const claude = r.tools.find(x => x.id === 'claude-team'), px = r.tools.find(x => x.id === 'perplexity');
  assert.equal(claude.tier, 'Activity');
  assert.equal(claude.tokens.input, 1_000_000);
  assert.equal(px.spend, 400);
  assert.match(px.notes.join(), /Card statement/);
});

test('The downloadable template has the right headings and reads back once filled in', async () => {
  const { templateXlsx } = await import('../app/export.js');
  const { readXlsx } = await import('../app/xlsx.js');
  const [header] = await readXlsx(templateXlsx());
  assert.deepEqual(header, ['Tool', 'Spend for the period (USD)', 'Total tokens', 'Input tokens', 'Output tokens', 'Where the numbers came from']);
  const rows = [header, ['ChatGPT Team', '1000', '', '', '', 'Card statement'], ['GreenPT', '240', '5000000', '', '', 'Usage chart']];
  const r = build({ period, files: [{ name: 'template.xlsx', rows }] });
  assert.equal(r.files[0].kind, 'mixed');
  assert.deepEqual(r.tools.map(x => x.tier).sort(), ['Activity', 'Spend']);
});

test('Spend per month is multiplied by the months in the period', () => {
  const r = build({ period: { start: '2026-01-01', end: '2026-10-31' }, manual: [{ name: 'Claude Pro', spend: '20', per: 'month', source: 'Card' }] });
  const t = r.tools[0];
  assert.equal(t.id, 'claude-pro');
  assert.ok(Math.abs(t.spend - 200) < 1e-9);
  assert.match(t.notes[0], /\$20 a month × 10 months = \$200/);
});

test('The same tool entered twice is added together, with a warning; missing sources are flagged', () => {
  const r = build({ period, manual: [{ name: 'Claude Team', spend: '20' }, { name: 'Claude Team', spend: '2000', source: 'Invoice' }] });
  const t = r.tools[0];
  assert.equal(t.spend, 2020);
  assert.match(t.flags.join(), /Entered 2 times: added together \(\$2,020\)/);
  assert.match(t.flags.join(), /No source given/);
  assert.match(draftReport(r, period).caveats.join(), /No source was recorded.*Claude/);
});

test('Without a company name the headline says "Your AI tools"; one report line per tool', () => {
  const r = build({ period, manual: [{ name: 'GreenPT', total: '229,000,000', source: 'Chart' }] });
  const rep = draftReport(r, period);
  assert.match(rep.headline, /^Your AI tools/);
  const lines = rep.dataRequests.filter(d => d.tool === 'GreenPT');
  assert.equal(lines.length, 1);
  assert.match(lines[0].ask, /export of token counts/);
  assert.doesNotMatch(lines[0].ask, /serving region/); // GreenPT says it runs in France
});
