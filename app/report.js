// Drafts the conclusions from the results. Everything here is a starting point for the consultant to edit.
import { ACTIVITY, SPEND_KG_PER_USD, GRID, FACTORS_SOURCE } from './factors.js';
const t = kg => (kg > 0 && kg < 5 ? 'under 0.01' : (kg / 1000).toFixed(2));
const pct = x => (x > 0 && x < 0.005 ? 'under 1%' : `${Math.round(x * 100)}%`);
const day = s => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

export function draftReport(result, period, company = '') {
  const who = company ? `${company}'s` : 'Your';
  const counted = result.tools.filter(x => x.included && x.kg > 0).sort((a, b) => b.kg - a.kg);
  const total = result.totals.kg || 1;
  const share = x => x.kg / total;
  const activity = counted.filter(x => x.tier === 'Activity'), spend = counted.filter(x => x.tier === 'Spend');
  const sum = a => a.reduce((s, x) => s + x.kg, 0);
  const top = counted[0];
  const fullYear = period.start.endsWith('-01-01') && period.end === `${period.start.slice(0, 4)}-12-31`;
  const when = fullYear ? `in ${period.start.slice(0, 4)}` : `from ${day(period.start)} to ${day(period.end)}`;

  const headline = counted.length
    ? `${who} AI use ${when} is estimated at ${t(result.totals.kg)} tCO2e (tonnes of CO2 equivalent), between ${t(result.totals.low)} and ${t(result.totals.high)}. ${top.name} is the largest source at ${pct(share(top))} of the total.`
    : 'No AI emissions counted yet: add spend and usage files, and decide on any tools in the review list.';

  const cfo = counted.length ? [
    `We estimate ${t(result.totals.kg)} tCO2e from AI tools ${when}, following the Watershed (2026) method with local grid electricity factors (location-based).`,
    `${pct(sum(activity) / total)} of this is measured from token data and the rest is estimated from spend. The range of ${t(result.totals.low)} to ${t(result.totals.high)} tCO2e reflects uncertainty about the data centres the models run in and about the spend-based estimates.`,
    `Model training adds a further ${t(result.totals.trainingKg)} tCO2e, reported separately as Watershed recommends.`,
  ].join(' ') : '';

  const drivers = counted.slice(0, 3).map(x => `${x.name}: ${t(x.kg)} tCO2e (${pct(share(x))}), ${x.tier === 'Activity' ? 'from token data' : 'estimated from spend'}.`);

  // Collect what to ask for, per tool, then merge tools that need exactly the same things into one line.
  const asks = new Map();
  const ask = (x, what, ...who) => { const a = asks.get(x.name) ?? { kg: x.kg, what: [], who: new Set() }; a.what.push(what); who.forEach(w => a.who.add(w)); asks.set(x.name, a); };
  const big = spend.filter(x => share(x) >= 0.01);
  const individual = x => /\(individual\)/.test(x.name);
  for (const x of big.filter(individual)) ask(x, 'the number of people on the plan and how often they use it (individual plans have no token export)', 'the people who expense it');
  for (const x of big.filter(x => !individual(x))) ask(x, 'token counts (input and output) by model for the period, and the serving region', 'the vendor\'s account manager', 'the workspace admin');
  for (const x of spend.filter(x => share(x) < 0.01)) ask(x, 'token counts if easy to get (low priority: under 1% of the total)', 'the workspace admin');
  for (const f of result.files.filter(f => f.scale > 1)) {
    const x = counted.find(c => c.id === f.toolId);
    if (x) ask(x, `usage for the whole period, from the admin console export (the file covers ${f.coveredDays} of ${f.periodDays} days and was scaled up ×${f.scale.toFixed(2)})`, 'the workspace admin');
  }
  for (const x of activity.filter(x => x.tokensByHand)) ask(x, 'a downloadable export of token counts (the figures used were typed in, e.g. read off a usage chart)', 'vendor support', 'the workspace admin');
  for (const x of activity.filter(x => !x.regionSet && !x.region?.startsWith('country'))) if (!asks.get(x.name)?.what.some(w => /serving region/.test(w))) ask(x, 'the serving region, where the models run (the U.S. average grid is assumed until then)', 'vendor support', 'the cloud console');
  const groups = new Map();
  for (const [name, a] of asks) {
    const key = a.what.join('|');
    const g = groups.get(key) ?? { names: [], kg: 0, what: a.what, who: new Set() };
    g.names.push(name); g.kg += a.kg; a.who.forEach(w => g.who.add(w)); groups.set(key, g);
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const dataRequests = [...groups.values()].sort((a, b) => b.kg - a.kg).map(g => ({
    tool: list(g.names),
    ask: `${cap(g.what.join('; and '))}${g.names.length > 1 ? `. Together ${pct(g.kg / total)} of the total` : ''}`,
    who: cap(list([...g.who]).replace(/ and ([^,]*)$/, ' or $1')),
  }));

  const actions = [];
  const heavy = activity.filter(x => share(x) >= 0.05 && /chat|developer/i.test(x.channel ?? ''));
  if (heavy.length) actions.push({ lever: 'Right-size the model', tools: list(heavy.map(x => x.name)), what: 'Default to smaller, faster models for routine drafting, summaries and coding; keep the largest models for hard problems.', why: `${pct(sum(heavy) / total)} of emissions` });
  const auto = activity.filter(x => share(x) >= 0.05 && /API/.test(x.channel ?? ''));
  if (auto.length) actions.push({ lever: 'Tune automations', tools: list(auto.map(x => x.name)), what: 'Check how often automated workflows run, trim long prompts and cache repeated context.', why: `${pct(sum(auto) / total)} of emissions, running without anyone starting them` });
  const feats = counted.filter(x => x.kind === 'feat' && share(x) >= 0.05);
  if (feats.length) actions.push({ lever: 'Drop unused AI add-ons', tools: list(feats.map(x => x.name)), what: 'Check whether staff use the AI features; remove AI plans or add-ons nobody uses.', why: `${pct(sum(feats) / total)} of emissions` });
  if (sum(big) / total >= 0.05) actions.push({ lever: 'Get better data', tools: list(big.map(x => x.name)), what: 'See "Better data to ask for": token data from these vendors narrows the range next year.', why: `${pct(sum(big) / total)} of emissions, estimated from spend` });
  if (activity.length) actions.push({ lever: 'Choose lower-carbon regions', tools: list(activity.map(x => x.name)), what: 'Ask providers where models run, and pick regions with cleaner grids where they offer a choice.', why: 'Grid intensity scales these emissions directly' });

  const caveats = [
    'Local grid electricity factors (location-based): renewable energy contracts are not reflected.',
    'The spend factor is provisional and can misestimate AI emissions by several times (Watershed 2026).',
  ];
  const noSource = counted.filter(x => x.noSource);
  if (noSource.length) caveats.push(`No source was recorded for the numbers typed in for ${list(noSource.map(x => x.name))}.`);
  const undecided = result.tools.filter(x => x.undecided);
  if (undecided.length) caveats.unshift(`${undecided.length} tool${undecided.length > 1 ? 's' : ''} still need${undecided.length > 1 ? '' : 's'} a decision and ${undecided.length > 1 ? 'are' : 'is'} not counted: ${list(undecided.map(x => x.name))}.`);
  if (activity.some(x => x.region?.startsWith('country:'))) caveats.push('Grid factors outside the U.S. come from Ember (2025 data) and likely include lifecycle emissions, so they are not strictly like-for-like with eGRID.');
  if (result.files.some(f => f.scale > 1)) caveats.push('Some usage covers part of the period and was scaled up; if use grew over the year, this overstates earlier months.');

  const draft = undecided.length ? `Draft: ${undecided.length} tool${undecided.length > 1 ? 's' : ''} still need${undecided.length > 1 ? '' : 's'} a decision (${list(undecided.map(x => x.name))}) and ${undecided.length > 1 ? 'are' : 'is'} not in the total.` : '';
  const left = result.tools.filter(x => !x.included && !x.undecided).map(x => ({ name: x.name, reason: x.flags.at(-1) ?? '', spend: x.spend }));
  return { draft, headline, cfo, tools: counted, drivers, dataRequests, actions, caveats, left, methodology: methodology() };
}

export function reportText(r) {
  const usd = n => `$${Math.round(n).toLocaleString('en-US')}`;
  return [
    ...(r.draft ? [r.draft, ''] : []),
    'Headline', r.headline, '',
    'Summary for finance', r.cfo, '',
    'Tools counted', ...r.tools.map(x => `- ${x.name}: ${t(x.kg)} tCO2e (${t(x.low)} to ${t(x.high)}); spend ${usd(x.spend)}, AI share ${Math.round(x.aiShare * 100)}%`), '',
    'What drives the emissions', ...r.drivers.map(d => `- ${d}`), '',
    'Better data to ask for', ...r.dataRequests.map(d => `- ${d.tool}: ${d.ask}. Who to ask: ${d.who}.`), '',
    'Action plan', ...r.actions.map(a => `- ${a.lever}: ${a.tools}. ${a.what} Why: ${a.why}.`), '',
    'Limits of this estimate', ...r.caveats.map(c => `- ${c}`), '',
    methodologyText(r.methodology),
  ].join('\n');
}

// How every number is worked out. Built from the factor tables, so it always matches the calculation.
export function methodology() {
  const h = ACTIVITY.hyperscaler, u = ACTIVITY.unknown;
  return {
    sections: [
      { title: 'Spend data (estimated from spend)', lines: [
        'AI spend = spend for the period × AI share (100% for AI products; set by you for tools that only have AI features).',
        `Emissions (kg CO2e) = AI spend (USD) × ${SPEND_KG_PER_USD} kg CO2e per USD (${FACTORS_SOURCE}, from Open CEDA 2023; provisional).`,
        'Spend entered per month is multiplied by the months in the period. Yearly plans are spread over the months they cover, and only the share inside the period is counted.',
        'Range: a third to three times the estimate, because Watershed warns the spend factor can be off by several times.',
      ] },
      { title: 'Token data (measured from tokens)', lines: [
        'Energy (Wh) = input tokens ÷ 1,000 × input energy + output tokens ÷ 1,000 × output energy. When only a total is known: total tokens ÷ 1,000 × blended energy.',
        'Electricity (kWh) = energy (Wh) × data-centre overhead for cooling and power (PUE) ÷ 1,000.',
        'Emissions (kg CO2e) = electricity (kWh) × grid factor + tokens ÷ 1,000,000 × hardware factor (making the chips and servers; "embodied").',
        'Range: low uses the factors for big cloud providers (AWS, Azure, Google; "hyperscalers"), high uses those for an unknown data centre. The central estimate uses the provider\'s own type.',
        'Anthropic: input = uncached input + cache reads; cache writes are excluded. OpenAI: cached tokens are already inside input, so they are not added again.',
        'Usage files that cover part of the period are scaled up to the whole period.',
        'Model training = tokens ÷ 1,000,000 × training factor. Reported separately and not in the total, as Watershed recommends.',
      ] },
      { title: 'Grid factors', lines: [
        `U.S. average ${GRID.us_average.kg} kg CO2e per kWh (Watershed default) until the serving region is set.`,
        'U.S. regions: EPA eGRID2023. Other countries: Ember (2025 data). Local grid electricity (location-based): renewable energy contracts are not reflected.',
      ] },
    ],
    table: {
      head: ['Factor', 'Big cloud', 'Unknown'],
      rows: [
        ['Energy per 1,000 input tokens (Wh)', h.inWh, u.inWh],
        ['Energy per 1,000 output tokens (Wh)', h.outWh, u.outWh],
        ['Energy per 1,000 tokens, total only (Wh)', h.blendedWh, u.blendedWh],
        ['Data-centre overhead (PUE)', h.pue, u.pue],
        ['Making the hardware, kg CO2e per million tokens', h.embodiedKgPerM, u.embodiedKgPerM],
        ['Training, kg CO2e per million tokens', h.trainingKgPerM, u.trainingKgPerM],
      ],
    },
  };
}

export function methodologyText(m) {
  return ['Methodology', ...m.sections.flatMap(x => [x.title, ...x.lines.map(l => `- ${l}`)]),
    m.table.head.join(' | '), ...m.table.rows.map(r => `- ${r.join(' | ')}`)].join('\n');
}
