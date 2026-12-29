import { workbook } from './xlsx.js';

// Blank fill-in sheet: one row per tool. The app reads it back like any other file.
export function templateXlsx() {
  const B = v => ({ v, s: 'bold' });
  return workbook([
    { name: 'Fill in', freeze: true, widths: [32, 26, 16, 16, 16, 48],
      rows: [['Tool', 'Spend for the period (USD)', 'Total tokens', 'Input tokens', 'Output tokens', 'Where the numbers came from'].map(B)] },
    { name: 'How to fill in', widths: [110], rows: [
      [B('One row per AI tool. Leave a cell empty if you do not know it.')], [],
      ['Tool: the product name, e.g. "Claude Team", "ChatGPT Plus", "Notion".'],
      ['Spend: what was paid for the reporting period, after refunds. For a yearly plan, the share that falls in the period.'],
      ['Tokens: from the provider\'s usage page. Use Input and Output if it splits them, otherwise Total. Leave empty if not shown.'],
      ['Where the numbers came from: e.g. "Finance, card statement" or "Usage chart, read by eye, Jan to Oct".'],
      [], ['Save the file and drop it into the AI Emissions Tracker. The app also accepts billing and usage exports as they are.'],
    ] },
  ]);
}

// "Download data": the tool list as it stands, one tab for counted tools and one for left-out tools.
export function dataXlsx(result) {
  const B = v => ({ v, s: 'bold' }), d = v => (v == null ? '' : { v, s: 'dec' });
  const head = ['Tool', 'Worked out from', 'Spend (USD)', 'AI share', 'Tokens', 'kWh', 'tCO2e', 'Low tCO2e', 'High tCO2e', 'Where from', 'Notes'].map(B);
  const row = t => [t.name, { Activity: 'Tokens', Spend: 'Spend' }[t.tier] ?? 'No data', d(t.spend), t.aiShare == null ? '' : { v: t.aiShare, s: 'pct' },
    t.tier === 'Activity' ? { v: t.tokens.input + t.tokens.output + t.tokens.total, s: 'int' } : '', d(t.kWh), d(t.kg == null ? null : t.kg / 1000), d(t.low == null ? null : t.low / 1000), d(t.high == null ? null : t.high / 1000),
    t.sources.join(', '), [...t.flags, ...t.notes].join('; ')];
  const sheet = (name, rows) => ({ name, freeze: true, widths: [34, 16, 13, 10, 16, 10, 10, 11, 11, 30, 60], rows: [head, ...rows.map(row)] });
  return workbook([sheet('Counted', result.tools.filter(t => t.included)), sheet('Left out', result.tools.filter(t => !t.included))]);
}
