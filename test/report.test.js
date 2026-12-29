import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../app/importer.js';
import { draftReport, reportText } from '../app/report.js';
import * as example from './fixtures/example.js';

const r = draftReport(build(example), example.period, 'Harbor & Pine Studio');

test('Headline gives the total, range and largest source', () => {
  assert.match(r.headline, /3\.03 tCO2e/);
  assert.match(r.headline, /between 2\.40 and 9\.44/);
  assert.match(r.headline, /Claude \(Team or Enterprise plan\) is the largest source at 68%/);
});

test('Data requests cover spend-estimated tools, the scaled file and serving regions', () => {
  const asks = r.dataRequests.map(d => `${d.tool}: ${d.ask}`).join('\n');
  for (const tool of ['Notion (Notion AI)', 'Otter.ai', 'GitHub Copilot']) assert.ok(asks.includes(tool), tool);
  assert.match(asks, /120 of 365 days/);
  assert.match(asks, /serving region/i);
});

test('Action plan targets the biggest sources', () => {
  const levers = r.actions.map(a => a.lever);
  assert.equal(levers[0], 'Right-size the model');
  assert.ok(r.actions[0].tools.includes('Claude'));
  assert.ok(levers.includes('Drop unused AI add-ons')); // Notion is over 5%
});

test('Tools still waiting for a decision are named in the limits', () => {
  const files = [...example.files, { name: 'x.csv', text: 'Vendor,Description,Amount\nSlack,Slack Pro,4000\n' }];
  const r2 = draftReport(build({ period: example.period, files }), example.period);
  assert.match(r2.caveats[0], /1 tool still needs a decision.*Slack/);
});

test('Plain-text version has every section', () => {
  const s = reportText(r);
  for (const h of ['Headline', 'Summary for finance', 'What drives', 'Better data', 'Action plan', 'Limits']) assert.ok(s.includes(h), h);
});

test('The report carries a methodology that matches the factors used', () => {
  const period = example.period, rep = draftReport(build({ period, manual: [{ name: 'GreenPT', total: '1000000', source: 'Chart' }] }), period);
  const text = reportText(rep);
  assert.match(text, /Methodology/);
  assert.match(text, /× 0\.134 kg CO2e per USD/);
  assert.match(text, /PUE/);
  assert.deepEqual(rep.methodology.table.rows[0].slice(1), [0.29, 0.7]);
});

test('A full calendar year reads "in 2026"; individual plans are asked for seats, not token exports', () => {
  const period = { start: '2026-01-01', end: '2026-12-31' };
  const rep = draftReport(build({ period, manual: [{ name: 'Claude Pro', spend: '20', per: 'month', source: 'Card' }] }), period);
  assert.match(rep.headline, /AI use in 2026 is estimated at [0-9.]+ tCO2e \(tonnes of CO2 equivalent\)/);
  assert.match(rep.dataRequests[0].ask, /number of people on the plan/);
  assert.doesNotMatch(rep.dataRequests[0].ask, /token counts/i);
});
