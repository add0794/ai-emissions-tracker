import { classify, guessUsageTool, byId, REASON } from './library.js';
import { activityTier, spendTier, SPEND_RANGE } from './calc.js';
import { CLOUD_REGIONS, GRID } from './factors.js';

const DAY = 86_400_000;

export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') f += c; else if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

const num = s => { const v = String(s ?? '').trim(); const n = Number(v.replace(/[$,\s()]/g, '')) || 0; return /^\(.*\)$/.test(v) ? -n : n; };
const date = s => (/^\d{10}$/.test(s) ? s * 1000 : /^\d{5}(\.\d+)?$/.test(s) ? (s - 25569) * 86_400_000 : Date.parse(s));
const find = (hs, re, not) => hs.findIndex(h => re.test(h) && !(not && not.test(h)));

// Column names are normalised first: "TxnAmt" -> "transaction amount", "Merchant_Name" -> "merchant name".
const ABBR = { amt: 'amount', txn: 'transaction', trans: 'transaction', desc: 'description', descr: 'description', merch: 'merchant',
  dt: 'date', qty: 'quantity', ref: 'reference', vend: 'vendor', supp: 'supplier', cust: 'customer', acct: 'account', tot: 'total',
  betrag: 'amount', montant: 'amount', importe: 'amount', datum: 'date', fecha: 'date', lieferant: 'vendor', fournisseur: 'vendor', proveedor: 'vendor' };
export const normHeader = h => String(h).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => ABBR[w] ?? w).join(' ');

const COL = {
  date: [/\b(date|time|timestamp|day|posted|period|month)\b/],
  uncached: [/no cache|uncached|non cached/], cached: [/cache read|cached/],
  input: [/\b(input|prompt)\b/, /cache/], output: [/\b(output|completion|generated)\b/], total: [/total token|^tokens?$|token count$/, /input|output|prompt|completion|cache/],
  amount: [/\b(amount|total|cost|spend|charge|price|debit|paid|payment|value|usd|net)\b/, /\b(tax|vat|credit|quantity|tokens?|count|rate|unit|balance)\b/],
  credit: [/\bcredit\b/, /card/],
  region: [/\b(region|location|zone)\b/],
  source: [/\b(where|source|came from|evidence|notes?)\b/],
  vendor: [/\b(tool|app|software|vendor|payee|merchant|supplier|seller|counterparty|company|provider|name)\b/, /\b(file|account name|customer|product|item|plan|model|service)\b/],
  desc: [/\b(description|memo|item|product|line|details?|narrative|particulars|service|plan|sku|category|reference)\b/],
};
const AMOUNT_ORDER = [/\bamount\b/, /\btotal\b/, /\bnet\b/, /\b(cost|spend|charge|paid|payment|price|value|usd)\b/, /\bdebit\b/];
const looksNum = v => /^\(?-?[$€£]?\s?-?[\d,]+(\.\d+)?\)?$/.test(String(v).trim());
const looksDate = v => { const s = String(v).trim(); return /^\d{5}(\.\d+)?$/.test(s) || (/\d/.test(s) && /[-/ ]/.test(s) && !Number.isNaN(Date.parse(s))); };

function columns(hs, rows) {
  const c = Object.fromEntries(Object.entries(COL).map(([k, [re, not]]) => [k, find(hs, re, not)]));
  for (const re of AMOUNT_ORDER) { const i = find(hs, re, COL.amount[1]); if (i >= 0) { c.amount = i; break; } }
  if (c.vendor === c.desc) c.desc = -1;
  // No helpful names? Look at the values: dates, amounts, then text columns for vendor and description.
  const sample = rows.slice(0, 50), share = (i, test) => { const v = sample.map(r => r[i]).filter(x => String(x ?? '').trim()); return v.length ? v.filter(test).length / v.length : 0; };
  const used = () => new Set(Object.values(c).filter(i => i >= 0));
  const free = hs.map((_, i) => i).filter(i => !used().has(i));
  if (c.date < 0) c.date = free.find(i => share(i, looksDate) > 0.8) ?? -1;
  if (c.amount < 0) c.amount = free.find(i => i !== c.date && share(i, looksNum) > 0.8 && share(i, v => /[.$€£]/.test(v)) > 0.3) ?? -1;
  const text = hs.map((_, i) => i).filter(i => !used().has(i) && share(i, v => !looksNum(v) && !looksDate(v)) > 0.8);
  if (c.vendor < 0 && c.desc < 0 && text.length) { c.vendor = text[0]; c.desc = text[1] ?? -1; }
  else if (c.vendor < 0) c.vendor = text[0] ?? -1;
  else if (c.desc < 0) c.desc = text[0] ?? -1;
  return c;
}

// Reads one file and works out whether it's spend (billing) or usage (tokens).
export function readFile({ name, text, rows: table }) {
  const all = (table ?? parseCsv(text)).map(r => Array.from(r, c => String(c ?? '')));
  // The header is the row (among the first 10) with the most recognisable column names; title rows above it are skipped.
  const score = r => r.map(normHeader).filter(h => Object.values(COL).some(([re]) => re.test(h)) || /token/.test(h)).length;
  let at = 0;
  all.slice(0, 10).forEach((r, i) => { if (score(r) > score(all[at])) at = i; });
  const header = all[at] ?? [], rows = all.slice(at + 1);
  const hs = header.map(normHeader);
  const c = columns(hs, rows);
  const tokens = hs.some(h => /token/.test(h));
  const kind = tokens && c.amount >= 0 && c.vendor >= 0 ? 'mixed' : tokens ? 'usage' : c.amount >= 0 ? 'spend' : null;
  return { name, kind, c, rows, header, guess: kind === 'usage' ? guessUsageTool(`${name} ${header.join(' ')}`) : null };
}

const amountOf = (r, c) => num(r[c.amount]) - (c.credit >= 0 && c.credit !== c.amount ? num(r[c.credit]) : 0);

const YEARLY = /\b(annual|annually|yearly|12[ -]?months?|per year|year plan)\b|\/\s?yr\b/i;
const addMonths = (t, n) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()); };
// Share of a 12-month plan starting at t that falls in the period, counted month by month (4 of 12 months = 1/3).
export function yearShare(t, p) {
  let months = 0;
  for (let i = 0; i < 12; i++) {
    const a = addMonths(t, i), b = addMonths(t, i + 1);
    months += Math.max(0, Math.min(b, p.end + DAY) - Math.max(a, p.start)) / (b - a);
  }
  return months;
}
// Calendar months in the period: Jan 1 to Dec 31 is 12, Jan 1 to Oct 31 is 10.
export function monthsIn(p) {
  const a = new Date(p.start), b = new Date(p.end + DAY);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + (b.getUTCDate() - a.getUTCDate()) / 30.4375;
}
const usd = n => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const ymd = t => new Date(t).toISOString().slice(0, 10);

function inPeriod(t, p) { return Number.isNaN(t) || (t >= p.start && t < p.end + DAY); }

function summarizeUsage({ c, rows }, p) {
  let input = 0, output = 0, total = 0, cached = 0, min = Infinity, max = -Infinity; const regions = {};
  for (const r of rows) {
    const t = c.date >= 0 ? date(r[c.date]) : NaN;
    if (!inPeriod(t, p)) continue;
    if (!Number.isNaN(t)) { min = Math.min(min, t); max = Math.max(max, t); }
    const cache = c.cached >= 0 ? num(r[c.cached]) : 0;
    input += c.uncached >= 0 ? num(r[c.uncached]) + cache : c.input >= 0 ? num(r[c.input]) : 0;
    output += c.output >= 0 ? num(r[c.output]) : 0;
    total += c.total >= 0 ? num(r[c.total]) : 0;
    cached += cache;
    const g = c.region >= 0 ? CLOUD_REGIONS[String(r[c.region]).trim().toLowerCase()] : null;
    if (g) regions[g] = (regions[g] ?? 0) + 1;
  }
  const region = Object.entries(regions).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const periodDays = Math.round((p.end - p.start) / DAY) + 1;
  const coveredDays = min <= max ? Math.round((max - min) / DAY) + 1 : null;
  const scale = coveredDays && coveredDays < periodDays ? periodDays / coveredDays : 1;
  return { input: input * scale, output: output * scale, total: total * scale, cached: cached * scale, coveredDays, periodDays, scale, region };
}

// state: { period: {start, end} as 'YYYY-MM-DD', files: [{name, text, toolId?}], overrides: {toolId: {include, aiShare, provider}} }
export function build({ period, files = [], manual = [], overrides = {} }) {
  const p = { start: Date.parse(period.start), end: Date.parse(period.end) };
  const tools = new Map();
  const tool = (id, base) => {
    if (!tools.has(id)) tools.set(id, { id, ...base, spend: 0, tokens: { input: 0, output: 0, total: 0, cached: 0 }, sources: [], notes: [] });
    return tools.get(id);
  };
  const read = files.map(readFile);

  // One tool with its spend and tokens for the whole period: typed in, or a row of the template.
  const months = monthsIn(p);
  const entry = ({ name, spend, per, input, output, total, source }, origin) => {
    const lib = classify(name);
    const t = lib ? tool(lib.id, lib) : tool(`x:${name.toLowerCase()}`, { name, vendor: '', channel: 'Unknown', kind: 'ai', typedUnknown: true });
    const amount = num(spend) * (per === 'month' ? months : 1);
    if (per === 'month' && num(spend)) t.notes.push(`${usd(num(spend))} a month × ${+months.toFixed(1)} months = ${usd(amount)}`);
    t.spend += amount;
    t.entries = (t.entries ?? 0) + 1;
    t.typedTotal = (t.typedTotal ?? 0) + amount;
    if (!source && origin === 'Typed in') t.noSource = true;
    for (const [k, v] of Object.entries({ input, output, total })) t.tokens[k] += num(v);
    if (num(input) + num(output) + num(total) > 0) t.tokensByHand = true;
    if (!t.sources.includes(origin)) t.sources.push(origin);
    if (source) t.notes.push(`Source: ${source}`);
  };
  for (const m of manual) entry(m, 'Typed in');
  for (const f of read.filter(f => f.kind === 'mixed'))
    for (const r of f.rows) {
      const name = (r[f.c.vendor] ?? '').trim();
      if (name) entry({ name, spend: r[f.c.amount], input: r[f.c.input], output: r[f.c.output], total: r[f.c.total], source: r[f.c.source] }, f.name);
    }

  for (const f of read.filter(f => f.kind === 'spend')) {
    for (const r of f.rows) {
      const vendor = (r[f.c.vendor] ?? '').trim(), desc = (r[f.c.desc] ?? '').trim();
      const when = f.c.date >= 0 ? date(r[f.c.date]) : NaN;
      const yearly = YEARLY.test(`${vendor} ${desc}`) && !Number.isNaN(when);
      if (!yearly && !inPeriod(when, p)) continue;
      const months = yearly ? yearShare(when, p) : 12;
      if (yearly && months === 0) continue;
      const lib = classify(vendor, desc);
      const t = lib ? tool(lib.id, lib) : tool(`x:${`${vendor} ${desc}`.toLowerCase()}`, { name: desc || vendor, vendor, channel: 'Unknown', kind: 'unknown' });
      const amount = amountOf(r, f.c) * months / 12;
      t.spend += amount;
      if (yearly) t.notes.push(`${usd(amountOf(r, f.c))} yearly plan from ${ymd(when)}: ${+months.toFixed(1)} of 12 months fall in the period, so ${usd(amount)} counts`);
      if (!t.sources.includes(f.name)) t.sources.push(f.name);
    }
  }

  const fileInfo = read.map((f, i) => {
    const info = { name: f.name, kind: f.kind, toolId: files[i].toolId ?? f.guess };
    if (f.kind !== 'usage' || !info.toolId) return info;
    const u = summarizeUsage(f, p);
    const t = tool(info.toolId, byId[info.toolId]);
    for (const k of ['input', 'output', 'total', 'cached']) t.tokens[k] += u[k];
    t.detectedRegion ??= u.region;
    t.sources.push(f.name);
    return { ...info, coveredDays: u.coveredDays, periodDays: u.periodDays, scale: u.scale, region: u.region };
  });

  const rows = [...tools.values()].map(t => {
    const o = overrides[t.id] ?? {};
    const aiMain = t.kind === 'ai';
    const undecided = (t.kind === 'unknown' || (t.kind === 'feat' && t.aiShare == null)) && !o.decided;
    const included = o.include ?? (aiMain || (t.kind === 'feat' && t.aiShare != null));
    const aiShare = o.aiShare !== undefined ? o.aiShare : aiMain ? 1 : t.aiShare ?? null;
    const spend = typeof o.spend === 'number' ? o.spend : t.spend;
    const notes = [...t.notes];
    if (typeof o.spend === 'number') notes.push(`Spend changed from ${usd(t.spend)} to ${usd(spend)}${o.spendNote ? `: ${o.spendNote}` : ''}`);
    const aiSpend = aiShare == null ? null : spend * aiShare;
    const provider = o.provider ?? t.provider ?? 'unknown';
    const region = GRID[o.region] ? o.region : t.detectedRegion ?? t.defaultRegion ?? 'us_average';
    const hasTokens = t.tokens.input + t.tokens.output + t.tokens.total > 0;
    const tier = hasTokens ? 'Activity' : aiSpend > 0 ? 'Spend' : 'No data';
    const flags = [];
    if (t.entries > 1) flags.push(`Entered ${t.entries} times: added together (${usd(t.typedTotal)}). Remove one if it's a mistake`);
    if (t.noSource && included) flags.push('No source given for the typed-in numbers');
    if (t.typedUnknown) flags.push('Not in the tool list: counted as an AI tool because it was added by name');
    if (undecided) flags.push(t.kind === 'unknown' ? 'Not in the tool list: does it use generative AI?' : REASON.feat);
    else if (!included) flags.push(o.decided ? 'Marked as not using generative AI' : t.reason ?? REASON[t.kind] ?? REASON.no);
    if (included && !hasTokens && aiShare == null) flags.push('Set the AI share of spend');
    if (typeof o.spend === 'number' && !o.spendNote) flags.push('Add a note saying why the spend was changed');
    let r = { kWh: null, kg: null, trainingKg: null, low: null, high: null };
    if (included && tier === 'Activity') {
      const a = activityTier({ provider, region, ...t.tokens });
      // Range bounds are Watershed's two factor sets: hyperscaler (low) and unknown provider (high).
      r = { ...a, low: activityTier({ provider: 'hyperscaler', region, ...t.tokens }).kg, high: activityTier({ provider: 'unknown', region, ...t.tokens }).kg };
    } else if (included && tier === 'Spend') {
      const s = spendTier(aiSpend);
      r = { ...s, low: s.kg * SPEND_RANGE[0], high: s.kg * SPEND_RANGE[1] };
    }
    return { ...t, spend, originalSpend: t.spend, notes, aiMain, undecided, included, aiShare, aiSpend, provider, region, regionSet: region !== 'us_average', tier, flags, ...r };
  }).sort((a, b) => (b.kg ?? -1) - (a.kg ?? -1) || b.spend - a.spend);

  const sum = k => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
  return { tools: rows, files: fileInfo, totals: { kg: sum('kg'), low: sum('low'), high: sum('high'), kWh: sum('kWh'), trainingKg: sum('trainingKg') } };
}
