// Keeps the user's work in this browser (localStorage) so a refresh or closed tab loses nothing.
// Nothing is sent anywhere. If files are too big to keep, typed-in tools and decisions are still saved.
const KEY = 'ai-emissions-tracker:v1';
const KEEP = ['company', 'period', 'manual', 'files', 'overrides', 'view'];

export function save(state, store = globalThis.localStorage) {
  const data = Object.fromEntries(KEEP.map(k => [k, state[k]]));
  try { store.setItem(KEY, JSON.stringify(data)); return 'all'; }
  catch {
    try { store.setItem(KEY, JSON.stringify({ ...data, files: [] })); return 'no-files'; }
    catch { return 'none'; }
  }
}

export function load(store = globalThis.localStorage) {
  try { return JSON.parse(store.getItem(KEY)) ?? null; } catch { return null; }
}

export function clear(store = globalThis.localStorage) { store.removeItem(KEY); }

// Client files: the same work, saved as a file on the user's computer so it can be reopened later.
const APP = 'ai-emissions-tracker';
export const toFile = state => JSON.stringify({ app: APP, savedAt: new Date().toISOString(), ...Object.fromEntries(KEEP.map(k => [k, state[k]])) }, null, 1);
export function fromFile(text) {
  const d = JSON.parse(text);
  if (d?.app !== APP) throw new Error('This is not a client file from the AI Emissions Tracker.');
  return Object.fromEntries(KEEP.filter(k => k in d).map(k => [k, d[k]]));
}
