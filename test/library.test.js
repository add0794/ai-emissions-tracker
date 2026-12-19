import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, classify } from '../app/library.js';

test('Tool list: about 300 tools, no duplicate ids', () => {
  assert.ok(LIBRARY.length >= 300, `${LIBRARY.length}`);
  assert.equal(new Set(LIBRARY.map(t => t.id)).size, LIBRARY.length);
});

test('Every tool name finds its own entry (no entry hidden by an earlier one)', () => {
  for (const t of LIBRARY.filter(t => !/[()]/.test(t.name))) assert.equal(classify(t.name)?.id, t.id, t.name);
});

// A typical small company's software list: vendor, app name, expected kind.
const SOFTWARE = [
  ['Anthropic', 'Claude Team', 'ai'], ['OpenAI', 'ChatGPT Team', 'ai'], ['GitHub', 'Copilot Business', 'ai'], ['Otter.ai', 'Otter Business', 'ai'],
  ['Perplexity', 'Perplexity Pro', 'ai'], ['Anthropic', 'API usage', 'ai'], ['OpenAI', 'API usage', 'ai'], ['Amazon Web Services', 'Amazon Bedrock', 'ai'],
  ['Notion', 'Notion Business', 'feat'], ['Airtable', 'Airtable Team', 'feat'], ['Slack', 'Slack Pro', 'feat'], ['Zoom', 'Zoom Workplace', 'feat'],
  ['Microsoft', 'Microsoft 365', 'feat'], ['Google', 'Google Workspace', 'feat'], ['Canva', 'Canva Teams', 'feat'], ['Figma', 'Figma', 'feat'],
  ['Zapier', 'Zapier Professional', 'fee'], ['Calendly', 'Calendly Teams', 'no'], ['Intuit', 'QuickBooks Online', 'no'], ['Stripe', 'Stripe', 'no'],
  ['Amazon Web Services', 'EC2 and hosting', 'no'], ['GitHub', 'GitHub Team', 'no'], ['Staff expenses', 'ChatGPT Plus (personal, expensed)', 'ai'],
];

test('A typical software list is sorted into AI, AI features, fees and not AI', () => {
  for (const [vendor, app, kind] of SOFTWARE) assert.equal(classify(vendor, app)?.kind, kind, app);
});

test('GreenPT is a known AI tool', () => {
  const t = classify('GreenPT', 'Pro plan');
  assert.equal(t?.id, 'greenpt');
  assert.equal(t.kind, 'ai');
});

test('GreenPT runs in France by default, from its own site', async () => {
  const { build } = await import('../app/importer.js');
  const r = build({ period: { start: '2026-01-01', end: '2026-12-31' }, manual: [{ name: 'GreenPT', total: '1000000', source: 'Chart' }] });
  assert.equal(r.tools[0].region, 'country:FR');
  assert.equal(r.tools[0].regionSet, true);
});
