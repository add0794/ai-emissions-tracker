import { build } from './importer.js';
import { LIBRARY, classify } from './library.js';
import { VERSION } from './version.js';
import { GRID } from './factors.js';
import { readXlsx } from './xlsx.js';
import * as saved from './storage.js';
import { templateXlsx, dataXlsx } from './export.js';
import { draftReport, reportText } from './report.js';

const $ = id => document.getElementById(id);
// Not saved: the row waiting for an AI share, and the last decision (for Undo).
let partly = null, undo = null;
const BLANK = () => ({ view: 'results', company: '', period: { start: '', end: '' }, files: [], manual: [], overrides: {}, demo: false });
const state = BLANK();

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = (n, d = 0) => (n == null ? '–' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const t = kg => (kg > 0 && kg < 5 ? '<0.01' : fmt(kg == null ? null : kg / 1000, 2));
const tokens = x => { const n = x.input + x.output + x.total; return !n ? '–' : n >= 1e9 ? `${fmt(n / 1e9, 1)} billion` : n >= 1e6 ? `${fmt(n / 1e6, 1)} million` : fmt(n); };
const usageTools = LIBRARY.filter(l => l.usage);
const longDate = s => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const toNum = v => Number(String(v ?? '').replace(/,/g, '')) || 0;
// Shows a short confirmation, then puts the original text back after a few seconds.
const flash = (el, html) => {
  el.dataset.orig ??= el.innerHTML;
  el.innerHTML = html;
  clearTimeout(el.flashTimer);
  el.flashTimer = setTimeout(() => (el.innerHTML = el.dataset.orig), 3000);
};
// Token boxes: add thousands separators as you type, keeping the cursor in place.
document.querySelectorAll('input.count').forEach(i => i.addEventListener('input', () => {
  const digitsBefore = i.value.slice(0, i.selectionStart).replace(/\D/g, '').length;
  const digits = i.value.replace(/\D/g, '');
  i.value = digits ? Number(digits).toLocaleString('en-US') : '';
  let pos = 0, seen = 0;
  while (pos < i.value.length && seen < digitsBefore) if (/\d/.test(i.value[pos++])) seen++;
  i.setSelectionRange(pos, pos);
}));
const regionOptions = sel => {
  const opt = ([k, g]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(g.label.replace(/^U\.S\. (?!average)/, ''))}</option>`;
  const all = Object.entries(GRID);
  return opt(all[0]) + `<optgroup label="United States (eGRID2023)">${all.filter(([k]) => k.startsWith('egrid:')).map(opt).join('')}</optgroup>`
    + `<optgroup label="Other countries (Ember 2025)">${all.filter(([k]) => k.startsWith('country:')).map(opt).join('')}</optgroup>`;
};

async function addFiles(list) {
  const skipped = [];
  for (const f of list) {
    const file = /\.xlsx$/i.test(f.name) ? { name: f.name, rows: await readXlsx(new Uint8Array(await f.arrayBuffer())).catch(() => [[]]) } : { name: f.name, text: await f.text() };
    const same = JSON.stringify(file.rows ?? file.text);
    if (state.files.some(g => g.name === file.name && JSON.stringify(g.rows ?? g.text) === same)) skipped.push(f.name);
    else state.files.push(file);
  }
  render();
  if (skipped.length) $('drop').dataset.note = `Skipped ${skipped.join(', ')}: already added.`;
  else delete $('drop').dataset.note;
}

// Rebuilding the page loses keyboard focus, so it's put back on the same control afterwards.
function render() {
  const a = document.activeElement, key = a && $('out').contains(a) ? Object.entries(a.dataset)[0] : null;
  try { draw(); } catch (err) {
    console.error(err);
    $('out').innerHTML = '<div class="card wait"><b>Something went wrong showing this work.</b><span>Click "Start a new client", or open a client file saved earlier.</span></div>';
  }
  if (key) document.querySelector(`#out [data-${key[0].replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}="${CSS.escape(key[1])}"]`)?.focus();
}

function draw() {
  const kept = saved.save(state);
  $('kept').textContent = kept === 'all' ? 'Work is saved in this browser only.' : kept === 'no-files' ? 'Saved in this browser, except files (too large).' : 'Could not save in this browser.';
  $('company').value = state.company;
  $('demolabel').hidden = !state.demo;
  $('start').value = state.period.start; $('end').value = state.period.end;
  const { start, end } = state.period;
  const any = state.files.length || state.manual.length, dated = start && end && end >= start;
  const r = any && dated ? build(state) : null;
  $('filelist').innerHTML = filesHtml(r);
  const bar = $('totalbar');
  bar.hidden = !r;
  if (r) {
    const n = r.tools.filter(x => x.included && x.kg != null).length, w = r.tools.filter(x => x.undecided).length;
    bar.innerHTML = `Total so far: <b>${t(r.totals.kg)} tCO2e</b> <span class="muted">range ${t(r.totals.low)}–${t(r.totals.high)} · ${n} tool${n === 1 ? '' : 's'} counted</span>${w ? ` · <a href="#review">${w} need${w === 1 ? 's' : ''} a decision</a>` : ''}`;
  }
  if (!any) { $('out').innerHTML = ''; return; }
  if (!r) {
    $('out').innerHTML = `<div class="card wait"><b>Set the reporting period</b><span>${end && start && end < start ? 'The end date is before the start date.' : 'Choose the start and end dates above to calculate.'}</span></div>`;
    return;
  }
  const counted = r.tools.filter(x => x.included), review = r.tools.filter(x => x.undecided), left = r.tools.filter(x => !x.included && !x.undecided);
  const activityKg = counted.filter(x => x.tier === 'Activity').reduce((s, x) => s + x.kg, 0);
  const rep = draftReport(r, state.period, state.company);
  const panel = (v, html) => `<div class="panel ${state.view === v ? '' : 'off'}" id="p-${v}" role="tabpanel">${html}</div>`;
  $('out').innerHTML = `<div class="nopdf">
  ${undo ? `<p class="undo" role="status">${esc(undo.name)} moved to ${undo.to} · <button class="link" data-undo="1">Undo</button></p>` : ''}
  ${review.length ? `<h2 id="review">Needs a decision (${review.length})</h2>
  <p class="muted">Does this tool use generative AI? <b>All AI</b>: it is an AI product. <b>Partly AI</b>: staff use its AI features; you'll enter the AI share of the cost. <b>No AI</b>: leave it out.</p>
  <div class="scroll"><table><tr><th>Tool</th><th class="n">Spend</th><th>Decision</th></tr>
  ${review.map(x => `<tr><td><b>${esc(x.name)}</b><div class="muted small">${x.kind === 'unknown' ? 'Not in the tool list' : 'Has AI features'}</div>${typedHtml(x)}</td>
    <td class="n">$${fmt(x.spend)}</td>
    <td class="decide">${partly === x.id
      ? `<label class="small">AI share <input type="number" class="share" min="1" max="100" data-partshare="${esc(x.id)}" aria-label="AI share for ${esc(x.name)} (%)">%</label> <button data-partok="${esc(x.id)}">Count it</button> <button class="link" data-partcancel="1">Cancel</button>`
      : ['all', 'part', 'none'].map(k => { const l = { all: 'All AI', part: 'Partly AI', none: 'No AI' }[k]; return `<button class="secondary" data-decide="${k}" data-id="${esc(x.id)}" aria-label="${l}: ${esc(x.name)}">${l}</button>`; }).join('')}</td></tr>`).join('')}
  </table></div>` : ''}
  </div>
  <nav class="tabs" role="tablist">
    ${['results', 'report'].map(v => `<button class="tab ${state.view === v ? 'on' : ''}" role="tab" aria-selected="${state.view === v}" aria-controls="p-${v}" data-view="${v}">${v === 'results' ? 'Results' : 'Report'}</button>`).join('')}
    <span class="spacer"></span><button id="pdf">Download PDF</button></nav>
  <p id="saved" class="muted small right">Downloads one PDF with the results, report and methodology.</p>
  <div class="printhead"><h1>${state.company ? `${esc(state.company)}: ` : ''}AI emissions report${state.demo ? ' (demo data)' : ''}</h1><p>${longDate(start)} to ${longDate(end)} · Prepared on ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p></div>
  ${panel('results', `<div class="cards">
    <div class="card"><span>Total emissions</span><b>${t(r.totals.kg)} tCO2e</b><span>Range ${t(r.totals.low)} to ${t(r.totals.high)} tCO2e</span><button class="link note" data-method="1">Low: big-cloud data centres. High: unknown data centres and spend uncertainty.</button></div>
    <div class="card"><span>Based on token data</span><b>${fmt(r.totals.kg ? (100 * activityKg) / r.totals.kg : 0)}%</b><span>The rest is estimated from spend</span></div>
    <div class="card"><span>Electricity</span><b>${fmt(r.totals.kWh)} kWh</b><span>Tools with token data only</span></div>
  </div>
  <p class="muted small">Model training (not in the total): ${t(r.totals.trainingKg)} tCO2e</p>
  <div class="noprint">${toolsTable(rep.tools)}</div>
  <div class="method">${methodHtml(rep.methodology)}</div>`)}
  ${panel('report', reportHtml(rep))}
  <div class="nopdf">
  <div class="datahead"><h2>Your data</h2><button id="datadl" class="secondary">Download data</button><span id="datasaved" class="muted small"></span></div>
  <h3>Counted (${counted.length})</h3>
  ${counted.length ? '<p class="muted">Untick a tool to leave it out.</p>' : ''}
  ${table(counted)}
  <h3>Left out (${left.length})</h3>
  ${left.length ? '<p class="muted">Tick a tool to count it.</p>' : ''}
  ${table(left)}
  </div>`;
}

// Imported files, listed in the Import box.
function filesHtml(r) {
  if (!state.files.length) return '';
  return `<ul class="filelist">${state.files.map((g, i) => {
    const f = r?.files[i] ?? { name: g.name };
    const kind = f.kind === 'usage' ? 'Token usage' : f.kind === 'spend' ? 'Spend' : f.kind === 'mixed' ? 'Spend and tokens per tool' : f.kind === null ? '<span class="flag">Not recognised</span>' : '';
    return `<li><b>${esc(f.name)}</b> <button class="link" data-remove="${i}" aria-label="Remove ${esc(f.name)}">Remove</button>
      ${kind ? `<div class="muted small">${kind}${f.coveredDays ? (f.scale > 1 ? ` · covers ${f.coveredDays} of ${f.periodDays} days · scaled up ×${fmt(f.scale, 2)} to the full period` : ' · covers the whole period') : ''}</div>` : ''}
      ${f.badDates ? `<div class="flag">${f.badDates} row${f.badDates === 1 ? '' : 's'} left out: the date could not be read</div>` : ''}
      ${f.kind === 'usage' ? `<label class="small">Belongs to: <select data-file="${i}"><option value="">Pick a tool…</option>${usageTools.map(u => `<option value="${u.id}" ${u.id === f.toolId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>` : ''}</li>`;
  }).join('')}</ul>`;
}

// Which typed entries belong to a tool row, so they can be edited from there.
const entryTool = m => classify(m.name)?.id ?? `x:${m.name.toLowerCase()}`;
function typedHtml(x) {
  return state.manual.map((m, i) => [m, i]).filter(([m]) => entryTool(m) === x.id).map(([m, i]) => `<div class="entry small">Typed in:
    ${m.spend === '' ? '' : `$${fmt(toNum(m.spend))}${m.per === 'month' ? ' a month' : ''}`}${m.spend !== '' && (toNum(m.total) || toNum(m.input) || toNum(m.output)) ? ' · ' : ''}${toNum(m.total) ? `${fmt(toNum(m.total))} tokens` : toNum(m.input) || toNum(m.output) ? `${fmt(toNum(m.input))} in / ${fmt(toNum(m.output))} out` : ''}
    · ${m.source ? esc(m.source) : '<span class="flag">no source given</span>'}
    <div class="entry-actions"><button class="link" data-edit="${i}">Edit</button><button class="link" data-unmanual="${i}">Remove</button></div></div>`).join('');
}

function methodHtml(m) {
  return `<details class="methodology"><summary><h3>Methodology</h3></summary>
  ${m.sections.map(x => `<h4>${esc(x.title)}</h4><ul>${x.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`).join('')}
  <div class="scroll"><table class="factors"><tr>${m.table.head.map((h, i) => `<th class="${i ? 'n' : ''}">${esc(h)}</th>`).join('')}</tr>
  ${m.table.rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div></details>`;
}

const TIER = { Spend: 'From spend', Activity: 'From tokens' };
const check = x => `<td><input type="checkbox" data-include="${esc(x.id)}" ${x.included ? 'checked' : ''} aria-label="Count ${esc(x.name)}"></td>`;
function table(rows) {
  if (!rows.length) return '<p class="muted">None.</p>';
  return `<div class="scroll"><table class="tools"><tr><th></th><th>Tool</th><th class="n">Spend</th><th class="n">tCO2e</th></tr>
  ${rows.map(x => {
    const files = x.sources.filter(f => f !== 'Typed in'), typed = typedHtml(x);
    // Left out: one line with the reason.
    if (!x.included) return `<tr class="out">${check(x)}<td><b>${esc(x.name)}</b> <span class="tag No">Not counted</span> <span class="small">${esc(x.flags.at(-1) ?? '')}</span>${typed}</td>
      <td class="n">${x.spend ? `$${fmt(x.spend)}` : '–'}</td><td class="n">–</td></tr>`;
    const tag = x.tier === 'No data' && x.aiShare == null ? 'Needs AI share' : TIER[x.tier] ?? x.tier;
    return `<tr>${check(x)}
    <td><b>${esc(x.name)}</b> <span class="tag ${x.tier.split(' ')[0]}">${tag}</span>
      ${x.flags.filter(f => !f.startsWith('No source given')).map(f => `<div class="flag">${esc(f)}</div>`).join('')}${x.shareNote && !x.flags.length ? `<div class="muted small">${esc(x.shareNote)}</div>` : ''}
      ${x.notes.filter(n => !(n.startsWith('Source: ') && typed)).map(n => `<div class="muted small">${esc(n)}</div>`).join('')}
      <div class="fields">
        ${x.tier === 'Activity' ? `<span>Tokens <b>${tokens(x.tokens)}</b> <span class="muted">· electricity ${fmt(x.kWh)} kWh</span></span>` : '<span>Tokens <span class="muted">not entered</span></span>'}
        <label>AI share ${x.aiMain ? '100%' : `<input type="number" class="share" min="0" max="100" data-share="${esc(x.id)}" value="${x.aiShare == null ? '' : Math.round(x.aiShare * 100)}" aria-label="AI share for ${esc(x.name)} (%)">%`}</label>
      </div>
      ${x.spend !== x.originalSpend ? `<input type="text" class="note" data-spendnote="${esc(x.id)}" placeholder="Why was the spend changed?" aria-label="Why the spend for ${esc(x.name)} was changed" value="${esc(state.overrides[x.id]?.spendNote ?? '')}">` : ''}
      ${x.tier === 'Activity' && x.included ? `<label class="small">Runs in: <select data-region="${esc(x.id)}">${regionOptions(x.region)}</select></label>${x.regionNote && !state.overrides[x.id]?.region ? `<div class="muted small">${esc(x.regionNote)}</div>` : ''}` : ''}
      ${typed}
      ${files.length ? `<div class="muted small">From: ${esc(files.join(', '))}</div>` : ''}</td>
    <td class="n">${x.tier === 'Activity'
      ? `<span class="muted">$${fmt(x.spend)}</span><div class="muted small">not used:<br> worked out<br> from tokens</div>`
      : `<input type="number" class="spend" min="0" step="any" data-spend="${esc(x.id)}" value="${x.spend ? Math.round(x.spend * 100) / 100 : ''}" placeholder="not entered" aria-label="Spend for ${esc(x.name)} (USD)">`}</td>
    <td class="n"><b>${t(x.kg)}</b>${x.low == null ? '' : `<div class="muted small">range ${t(x.low)}–${t(x.high)}</div>`}</td>
    </tr>`;
  }).join('')}
  </table></div>`;
}

// Tools counted, biggest first: on Results, and in the PDF.
function toolsTable(tools) {
  if (!tools?.length) return '';
  return `<h3>Tools counted</h3><div class="scroll"><table class="summary"><thead><tr><th>Tool</th><th class="n">Spend</th><th class="n">AI share</th><th class="n">AI spend</th><th class="n">Tokens</th><th class="n">tCO2e</th><th class="n">Range</th></tr></thead>
  ${tools.map(x => `<tr><td>${esc(x.name)}</td><td class="n">$${fmt(x.spend)}</td><td class="n">${fmt(x.aiShare * 100)}%</td><td class="n">$${fmt(x.aiSpend)}</td><td class="n">${x.tier === 'Activity' ? tokens(x.tokens) : '–'}</td><td class="n">${t(x.kg)}</td><td class="n">${t(x.low)}–${t(x.high)}</td></tr>`).join('')}</table></div>`;
}

function reportHtml(rep) {
  const ul = items => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
  return `<section class="report">
  ${rep.draft ? `<p class="draft">${esc(rep.draft)}</p>` : ''}
  <h2><span class="noprint">Draft report</span><span class="printonly">Report</span> <button id="copy" class="secondary">Copy as text</button></h2>
  <p class="muted small">A starting point drafted from the results. Copy it into your document and edit.</p>
  <h3>Headline</h3><p>${esc(rep.headline)}</p>
  ${rep.cfo ? `<h3>Summary for finance</h3><p>${esc(rep.cfo)}</p>` : ''}
  <div class="printonly">${toolsTable(rep.tools)}</div>
  ${rep.drivers.length ? `<h3>What drives the emissions</h3>${ul(rep.drivers.map(esc))}` : ''}
  ${rep.dataRequests.length ? `<h3>Better data to ask for</h3>${ul(rep.dataRequests.map(d => `<b>${esc(d.tool)}</b>: ${esc(d.ask)}. <span class="muted">Who to ask: ${esc(d.who)}.</span>`))}` : ''}
  ${rep.actions.length ? `<h3>Action plan</h3>${ul(rep.actions.map(a => `<b>${esc(a.lever)}</b>: ${esc(a.tools)}. ${esc(a.what)} <span class="muted">Why: ${esc(a.why)}.</span>`))}` : ''}
  <h3>Limits of this estimate</h3>${ul(rep.caveats.map(esc))}
  ${rep.left.length ? `<div class="printonly"><h3>Left out, with reason</h3>${ul(rep.left.map(x => `<b>${esc(x.name)}</b>${x.spend ? ` ($${fmt(x.spend)})` : ''}: ${esc(x.reason)}`))}</div>` : ''}
  ${methodHtml(rep.methodology)}
  </section>`;
}

const ov = id => (state.overrides[id] ??= {});
$('out').addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.partshare) return; // read when "Count it" is clicked
  if (d.include) ov(d.include).include = e.target.checked;
  if (d.share) ov(d.share).aiShare = e.target.value === '' ? null : Math.min(100, Math.max(0, +e.target.value)) / 100;
  if (d.region) ov(d.region).region = e.target.value;
  if (d.spend) { const v = e.target.value === '' ? undefined : Math.max(0, +e.target.value); ov(d.spend).spend = v; }
  if (d.spendnote) ov(d.spendnote).spendNote = e.target.value.trim();
  render();
});
$('out').addEventListener('click', e => {
  const { decide, id, view, unmanual, edit } = e.target.dataset;
  if (unmanual != null) { state.manual.splice(unmanual, 1); if (editing == unmanual) stopEditing(); render(); }
  if (edit != null) {
    editing = +edit;
    const m = state.manual[editing];
    for (const k of FIELDS) $(`m-${k}`).value = k === 'per' ? m.per || 'period' : m[k] ?? '';
    $('m-submit').textContent = 'Save changes'; $('m-cancel').hidden = false;
    $('add').scrollIntoView({ behavior: 'smooth' }); $('m-name').focus();
  }
  if (view) { state.view = view; render(); return; }
  if (e.target.dataset.method) { const d = document.querySelector('#p-results details.methodology'); d.open = true; d.scrollIntoView({ behavior: 'smooth' }); }
  if (e.target.id === 'pdf') {
    const title = document.title;
    document.title = `ai-emissions-${state.company ? state.company.replace(/\W+/g, '-').toLowerCase() + '-' : ''}${state.period.start}-to-${state.period.end}`;
    window.print();
    document.title = title;
    flash($('saved'), '<b class="ok">In the print window, choose "Save as PDF".</b>');
  }
  const decided = (id, o) => {
    const name = build(state).tools.find(x => x.id === id)?.name ?? id;
    undo = { id, name, prev: state.overrides[id], to: o.include ? 'Counted' : 'Left out' };
    state.overrides[id] = { decided: true, ...o }; partly = null; render();
  };
  if (decide === 'part') { partly = id; render(); document.querySelector('#out [data-partshare]')?.focus(); return; }
  if (decide) decided(id, { include: decide !== 'none', aiShare: decide === 'all' ? 1 : null });
  if (e.target.dataset.partok) {
    const v = +document.querySelector('#out [data-partshare]').value;
    if (!(v > 0 && v <= 100)) { document.querySelector('#out [data-partshare]').focus(); return; }
    decided(e.target.dataset.partok, { include: true, aiShare: v / 100 });
  }
  if (e.target.dataset.partcancel) { partly = null; render(); }
  if (e.target.dataset.undo) {
    if (undo.prev) state.overrides[undo.id] = undo.prev; else delete state.overrides[undo.id];
    undo = null; render();
  }
  if (e.target.id === 'copy') {
    const b = e.target;
    navigator.clipboard.writeText(reportText(draftReport(build(state), state.period, state.company)))
      .then(() => (b.textContent = 'Copied'), () => (b.textContent = 'Could not copy: select the text instead'));
  }
  if (e.target.id === 'datadl') {
    const url = URL.createObjectURL(new Blob([dataXlsx(build(state))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const name = `ai-emissions-data-${state.period.start}-to-${state.period.end}.xlsx`;
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    flash($('datasaved'), `<b class="ok">✓ Saved ${esc(name)}</b> to your Downloads folder.`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});
$('out').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.partshare) document.querySelector('#out [data-partok]').click(); });
$('company').addEventListener('input', e => { state.company = e.target.value; render(); });
for (const k of ['start', 'end']) $(k).addEventListener('change', e => { state.period[k] = e.target.value; render(); });
// Copy the list first: Safari empties it when the input is cleared.
$('pick').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
// Demo: a made-up company, loaded from the same sample files the tests check (3.03 tCO2e).
const DEMO = ['example-spend.csv', 'claude-team-usage.csv', 'anthropic-api-usage.csv', 'openai-usage.csv', 'bedrock-cloudwatch.csv'];
$('demo').addEventListener('click', async () => {
  if ((state.manual.length || state.files.length) && !confirm('Load the demo? It replaces what is on screen now. Save a client file first if you need it.')) return;
  try {
    const files = await Promise.all(DEMO.map(async name => ({ name, text: await (await fetch(`../test/samples/${name}`)).text() })));
    Object.assign(state, BLANK(), { company: 'Harbor & Pine Studio', period: { start: '2026-01-01', end: '2026-12-31' }, files, demo: true });
    render();
  } catch { flash($('kept'), '<span class="flag">The demo could not be loaded.</span>'); }
});
$('pickbtn').addEventListener('click', () => $('pick').click());
$('clear').addEventListener('click', () => {
  if (!confirm('Start a new client? This clears everything entered so far and cannot be undone.')) return;
  saved.clear(); Object.assign(state, BLANK()); render();
});
$('tools').innerHTML = LIBRARY.filter(l => l.kind === 'ai' || l.kind === 'feat').map(l => `<option value="${esc(l.name)}">`).join('');
const FIELDS = ['name', 'spend', 'per', 'total', 'input', 'output', 'source'];
let editing = null;
const stopEditing = () => { editing = null; $('add').reset(); $('m-submit').textContent = 'Add tool'; $('m-cancel').hidden = true; };
$('add').addEventListener('submit', e => {
  e.preventDefault();
  const entry = Object.fromEntries(FIELDS.map(k => [k, $(`m-${k}`).value.trim()]));
  const was = editing;
  if (editing != null) state.manual[editing] = entry; else state.manual.push(entry);
  stopEditing(); $('m-name').focus();
  flash($('m-added'), `<b class="ok">✓ ${was != null ? 'Saved' : 'Added'} ${esc(entry.name)}</b>`);
  render();
});
$('m-cancel').addEventListener('click', stopEditing);
$('filelist').addEventListener('change', e => { const i = e.target.dataset.file; if (i != null) { state.files[i].toolId = e.target.value || null; render(); } });
$('filelist').addEventListener('click', e => { const i = e.target.dataset.remove; if (i != null) { state.files.splice(i, 1); render(); } });
$('template').addEventListener('click', e => {
  e.preventDefault();
  const url = URL.createObjectURL(new Blob([templateXlsx()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  Object.assign(document.createElement('a'), { href: url, download: 'ai-emissions-template.xlsx' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  flash($('template-note'), '<b class="ok">✓ Saved to your Downloads folder.</b>');
});
const drop = $('drop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); });

// The PDF always includes the methodology, even when it is folded away on screen.
addEventListener('beforeprint', () => document.querySelectorAll('details.methodology').forEach(d => { d.dataset.was = d.open; d.open = true; }));
addEventListener('afterprint', () => document.querySelectorAll('details.methodology').forEach(d => { d.open = d.dataset.was === 'true'; }));

// Client files: save this client's work to a file, or open one saved earlier.
$('savefile').addEventListener('click', () => {
  const name = `${(state.company || 'client').replace(/\W+/g, '-').toLowerCase()}-${state.period.start || 'no-period'}.ai-emissions.json`;
  const url = URL.createObjectURL(new Blob([saved.toFile(state)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  flash($('kept'), `<b class="ok">✓ Saved ${esc(name)}</b> to your Downloads folder.`);
});
$('openbtn').addEventListener('click', () => $('openfile').click());
$('openfile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = saved.fromFile(await f.text());
    if ((state.manual.length || state.files.length) && !confirm('Open this client file? It replaces what is on screen now. Save a client file first if you need it.')) return;
    Object.assign(state, BLANK(), data);
    render();
    flash($('kept'), `<b class="ok">✓ Opened ${esc(f.name)}</b>`);
  } catch (err) { flash($('kept'), `<span class="flag">${esc(err instanceof SyntaxError ? 'That file could not be read.' : err.message)}</span>`); }
});

// Last, so every button works even if the saved work can't be shown.
Object.assign(state, saved.load() ?? {});
$('version').textContent = `v${VERSION}`;
render();
