// Keeps the user's work in this browser (localStorage) so a refresh or closed tab loses nothing.
// Nothing is sent anywhere. If files are too big to keep, typed-in tools and decisions are still saved.
const KEY = 'ai-emissions-tracker:v1';
const KEEP = ['company', 'period', 'manual', 'files', 'overrides', 'view', 'demo'];

export function save(state, store = globalThis.localStorage) {
  const data = Object.fromEntries(KEEP.map(k => [k, state[k]]));
  try { store.setItem(KEY, JSON.stringify(data)); return 'all'; }
  catch {
    try { store.setItem(KEY, JSON.stringify({ ...data, files: [] })); return 'no-files'; }
    catch { return 'none'; }
  }
}

// Keeps only fields of the right shape, so a damaged save or client file can't break the page.
const isDate = v => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v);
const OK = {
  company: v => typeof v === 'string',
  period: v => isDate(v?.start) && isDate(v?.end),
  manual: v => Array.isArray(v) && v.every(m => typeof m?.name === 'string'),
  files: v => Array.isArray(v) && v.every(f => typeof f?.name === 'string' && (typeof f.text === 'string' || Array.isArray(f.rows))),
  overrides: v => v && typeof v === 'object' && !Array.isArray(v),
  view: v => v === 'results' || v === 'report',
  demo: v => typeof v === 'boolean',
};
const clean = d => Object.fromEntries(KEEP.filter(k => d && k in d && OK[k](d[k])).map(k => [k, d[k]]));

export function load(store = globalThis.localStorage) {
  try { const d = JSON.parse(store.getItem(KEY)); return d ? clean(d) : null; } catch { return null; }
}

export function clear(store = globalThis.localStorage) { store.removeItem(KEY); }

// Client files: the same work, saved as a file on the user's computer so it can be reopened later.
const APP = 'ai-emissions-tracker';
export const toFile = state => JSON.stringify({ app: APP, savedAt: new Date().toISOString(), ...Object.fromEntries(KEEP.map(k => [k, state[k]])) }, null, 1);
export function fromFile(text) {
  const d = JSON.parse(text);
  if (d?.app !== APP) throw new Error('This is not a client file from the AI Emissions Tracker.');
  const ok = clean(d);
  if (KEEP.some(k => k in d && !(k in ok))) throw new Error('This client file is damaged and could not be opened.');
  return ok;
}
