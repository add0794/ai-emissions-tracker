import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, parseCsv } from '../app/importer.js';
import * as example from './fixtures/example.js';

// Expected kg for the example, worked out separately by hand from the Watershed formulas:
// token tools (Claude Team scaled ×365/120, Anthropic API, OpenAI API, Bedrock) and spend tools × 0.134.
const HAND_KG = { 'claude-team': 2054.0473, 'anthropic-api': 7.1055, 'openai-api': 12.5647, bedrock: 7.4308 };
const HAND_TOTAL = 3033.8213;

test('Example files give the hand-calculated results', () => {
  const { tools, totals } = build(example);
  for (const [id, kg] of Object.entries(HAND_KG)) assert.ok(Math.abs(tools.find(t => t.id === id).kg - kg) < 1e-3, id);
  assert.ok(Math.abs(totals.kg - HAND_TOTAL) < 1e-3, `${totals.kg} vs ${HAND_TOTAL}`);
});

test('Example: every usage file is matched to a tool and the 120-day file is scaled', () => {
  const { files } = build(example);
  for (const f of files.filter(f => f.kind === 'usage')) assert.ok(f.toolId, `${f.name} unmatched`);
  const team = files.find(f => f.name.includes('team'));
  assert.equal(team.coveredDays, 120);
  assert.equal(team.periodDays, 365);
});

test('Non-AI and platform-fee lines are left out, with a reason', () => {
  const { tools } = build(example);
  for (const id of ['zapier', 'calendly', 'quickbooks', 'aws', 'github']) {
    const t = tools.find(t => t.id === id);
    assert.equal(t.included, false, id);
    assert.ok(t.flags.length, id);
  }
});

test('Unknown tools need a decision and are not counted until marked as AI', () => {
  const files = [{ name: 's.csv', text: 'Vendor,Description,Amount\nAcme,Mystery AI,500\n' }];
  const period = { start: '2026-01-01', end: '2026-12-31' };
  const a = build({ period, files });
  assert.equal(a.totals.kg, 0);
  assert.equal(a.tools[0].undecided, true);
  assert.match(a.tools[0].flags[0], /Not in the tool list/);
  const b = build({ period, files, overrides: { [a.tools[0].id]: { include: true, aiShare: 1, decided: true } } });
  assert.ok(Math.abs(b.totals.kg - 500 * 0.134) < 1e-9);
  assert.equal(b.tools[0].undecided, false);
});

test('Tools with AI features need a decision; "No AI" leaves them out with a reason', () => {
  const files = [{ name: 's.csv', text: 'Vendor,Description,Amount\nSlack,Slack Pro,4000\n' }];
  const period = { start: '2026-01-01', end: '2026-12-31' };
  const a = build({ period, files });
  assert.equal(a.tools[0].id, 'slack');
  assert.equal(a.tools[0].undecided, true);
  assert.equal(a.tools[0].included, false);
  const b = build({ period, files, overrides: { slack: { include: false, decided: true } } });
  assert.equal(b.tools[0].undecided, false);
  assert.match(b.tools[0].flags[0], /not using generative AI/);
  const c = build({ period, files, overrides: { slack: { include: true, aiShare: 0.1, decided: true } } });
  assert.ok(Math.abs(c.totals.kg - 400 * 0.134) < 1e-9);
});

test('CSV parser handles quotes and commas inside fields', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
});

test('Every counted tool has a range, and the total sits inside it', () => {
  const { tools, totals } = build(example);
  for (const x of tools.filter(x => x.included)) assert.ok(x.low <= x.kg && x.kg <= x.high && x.low < x.high, x.name);
  assert.ok(totals.low <= totals.kg && totals.kg < totals.high);
});

test('Serving region: picked by hand or read from a region column', () => {
  const ie = 0.25654, us = 0.341;
  const base = build(example).tools.find(t => t.id === 'bedrock');
  const set = build({ ...example, overrides: { bedrock: { region: 'country:IE' } } }).tools.find(t => t.id === 'bedrock');
  assert.ok(Math.abs(set.kg - (base.kg - base.kWh * us + base.kWh * ie)) < 1e-9);
  const files = example.files.map(f => f.name === 'bedrock-cloudwatch.csv'
    ? { ...f, text: f.text.replace('Timestamp,', 'Region,Timestamp,').replace(/\n2026/g, '\neu-west-1,2026') } : f);
  const read = build({ ...example, files }).tools.find(t => t.id === 'bedrock');
  assert.equal(read.region, 'country:IE');
  assert.ok(Math.abs(read.kg - set.kg) < 1e-9);
});

test('Accounting-style negatives such as (120.00) are refunds', () => {
  const files = [{ name: 's.csv', text: 'Vendor,Description,Amount\nPerplexity,Pro,400\nPerplexity,Refund,(120.00)\n' }];
  const t = build({ period: { start: '2026-01-01', end: '2026-12-31' }, files }).tools[0];
  assert.equal(t.spend, 280);
});

test('Yearly plans are spread over the period, month by month', () => {
  const t = build(example).tools.find(x => x.id === 'perplexity');
  assert.ok(Math.abs(t.spend - 240 * 9 / 12) < 1e-9);
  assert.match(t.notes[0], /\$240 yearly plan from 2026-04-01: 9 of 12 months/);
  const before = build({ period: { start: '2027-01-01', end: '2027-12-31' }, files: example.files }).tools.find(x => x.id === 'perplexity');
  assert.ok(Math.abs(before.spend - 240 * 3 / 12) < 1e-9); // Jan to Mar 2027 = 3 of 12 months
});

test('Spend can be changed by hand, with a note', () => {
  const a = build({ ...example, overrides: { 'github-copilot': { spend: 800 } } }).tools.find(x => x.id === 'github-copilot');
  assert.equal(a.spend, 800);
  assert.match(a.flags.join(), /Add a note/);
  const b = build({ ...example, overrides: { 'github-copilot': { spend: 800, spendNote: 'One seat unused' } } }).tools.find(x => x.id === 'github-copilot');
  assert.match(b.notes.at(-1), /Spend changed from \$912 to \$800: One seat unused/);
  assert.equal(b.flags.length, 0);
});
