// Both historical layouts called themselves v1 and shared the same storage key.
// Keep the shape used by the original index.html so old exports still round-trip.
export const HORIZONS = ['1', '3', '5', '10', '15', '20'];
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const STORAGE_KEY = 'plan_pwa_v1';
export const MAX_BYTES = 4 * 1024 * 1024;
const encoder = new TextEncoder();
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string';
const label = value => string(value) && value.trim().length > 0;
const date = value => (string(value) || Number.isFinite(value)) && Number.isFinite(new Date(value).getTime());
const size = text => encoder.encode(text).byteLength;

export function emptyPlan() {
  return {
    version: 1,
    horizons: Object.fromEntries(HORIZONS.map(h => [h, []])),
    week: [], today: [], notes: ''
  };
}

export class PlanError extends Error {
  constructor(code, field = '') {
    super(code + (field ? ' (' + field + ')' : ''));
    this.code = code;
    this.field = field;
  }
}

function check(condition, field) {
  if (!condition) throw new PlanError('invalid', field);
}

function fields(item, allowed, path) {
  check(record(item) && Object.keys(item).every(k => allowed.includes(k)), path);
}

function mapList(items, path, convert) {
  check(Array.isArray(items), path);
  return items.map((item, index) => convert(item, path + '[' + index + ']'));
}

const BASE = ['id', 'title', 'done', 'createdAt', 'updatedAt'];
function task(item, path, extra, ids) {
  fields(item, [...BASE, ...extra], path);
  check(label(item.id) && item.id.length <= 256 && !/[\u0000-\u001f]/u.test(item.id)
    && !ids.has(item.id), path + '.id');
  ids.add(item.id);
  check(label(item.title), path + '.title');
  check(typeof item.done === 'boolean', path + '.done');
  for (const key of ['createdAt', 'updatedAt']) {
    if (key in item) check(date(item[key]), path + '.' + key);
  }
  return Object.fromEntries(BASE.filter(k => k in item).map(k => [k, item[k]]));
}

/** Validate the whole backup without mutating its input, storage or UI. */
export function decodePlan(input) {
  if (!record(input)) throw new PlanError('invalid', 'plan');
  if (input.version !== 1) throw new PlanError('version');
  const legacy = 'goalsByHorizon' in input;
  fields(input, legacy
    ? ['version', 'updatedAt', 'selectedHorizonId', 'goalsByHorizon', 'weekTasks', 'today', 'notes']
    : ['version', 'horizons', 'week', 'today', 'notes'], 'plan');
  const result = emptyPlan();
  const ids = new Set();
  const goals = new Set();
  const source = legacy ? input.goalsByHorizon : input.horizons;
  const keys = HORIZONS.map(h => legacy ? 'h' + h : h);
  fields(source, keys, 'horizons');
  for (const [i, key] of keys.entries()) {
    result.horizons[HORIZONS[i]] = mapList(source[key], 'horizons.' + key, (item, path) => {
      const row = task(item, path, ['desc', 'targetDate'], ids);
      check(!('desc' in item) || string(item.desc), path + '.desc');
      if ('targetDate' in item) {
        check(item.targetDate === null || date(item.targetDate), path + '.targetDate');
        row.targetDate = item.targetDate;
      }
      goals.add(row.id);
      row.desc = item.desc ?? '';
      return row;
    });
  }
  result.week = mapList(legacy ? input.weekTasks : input.week, 'week', (item, path) => {
    const row = task(item, path, legacy ? ['dayIndex', 'notes', 'horizonId']
      : ['day', 'goalId', 'notes', 'horizonId'], ids);
    if (legacy) check(Number.isInteger(item.dayIndex), path + '.dayIndex');
    row.day = legacy ? DAYS[item.dayIndex] : item.day;
    check(DAYS.includes(row.day), path + '.day');
    row.goalId = item.goalId ?? null;
    check(row.goalId === null || goals.has(row.goalId), path + '.goalId');
    if ('notes' in item) {
      check(string(item.notes), path + '.notes');
      row.notes = item.notes;
    }
    if ('horizonId' in item) {
      check(item.horizonId === null || HORIZONS.some(h => 'h' + h === item.horizonId), path + '.horizonId');
      row.horizonId = item.horizonId;
    }
    return row;
  });
  if (legacy) fields(input.today, ['date', 'items'], 'today');
  result.today = mapList(legacy ? input.today.items : input.today, 'today',
    (item, path) => task(item, path, [], ids));
  if (legacy) {
    // The deployed app has one scratchpad. Never discard a note body.
    result.notes = mapList(input.notes, 'notes', (note, path) => {
      fields(note, ['id', 'title', 'body', 'createdAt', 'updatedAt'], path);
      check(string(note.title) && string(note.body), path);
      return [note.title, note.body].filter(Boolean).join('\n');
    }).join('\n\n');
  } else {
    check(string(input.notes), 'notes');
    result.notes = input.notes;
  }
  return { plan: result, legacy };
}

export function readBackup(raw) {
  if (!string(raw)) throw new PlanError('invalid', 'file');
  if (size(raw) > MAX_BYTES) throw new PlanError('large');
  let input;
  try { input = JSON.parse(raw.replace(/^\uFEFF/u, '')); }
  catch { throw new PlanError('syntax'); }
  return decodePlan(input);
}

export function writeBackup(plan) {
  const raw = JSON.stringify(decodePlan(plan).plan);
  if (size(raw) > MAX_BYTES) throw new PlanError('large');
  return raw;
}

export function codePoints(text) {
  let total = 0;
  for (const point of text) total += 1;
  return total;
}

export function summary(plan) {
  return [Object.values(plan.horizons).flat().length, plan.week.length, plan.today.length,
    codePoints(plan.notes)];
}

/** Retain the source string for conflict detection and exact rollback of an import. */
export function openPlan(storage, key = STORAGE_KEY) {
  const read = () => {
    try { return storage.getItem(key); }
    catch { throw new PlanError('storage'); }
  };
  let saved = read();
  let current = null;
  let problem = null;
  let previous;
  try { current = saved === null ? { plan: emptyPlan(), legacy: false } : readBackup(saved); }
  catch (error) { problem = error; }

  function replace(raw) {
    if (read() !== saved) throw new PlanError('conflict');
    try {
      if (raw === null) storage.removeItem(key);
      else storage.setItem(key, raw);
    } catch { throw new PlanError('storage'); }
    saved = raw;
  }

  return {
    get plan() { return current?.plan ?? null; },
    get legacy() { return current?.legacy ?? false; },
    get problem() { return problem; },
    get raw() { return saved; },
    get canUndo() { return previous !== undefined; },
    save(next, { restore = false } = {}) {
      if (problem && !restore) throw new PlanError('locked');
      if (current?.legacy && !restore) throw new PlanError('legacy');
      const raw = writeBackup(next);
      const old = saved;
      replace(raw);
      previous = restore ? old : undefined;
      current = readBackup(raw);
      problem = null;
      return current.plan;
    },
    undo() {
      if (previous === undefined) throw new PlanError('unavailable');
      replace(previous);
      previous = undefined;
      problem = null;
      current = null;
      try { current = saved === null ? { plan: emptyPlan(), legacy: false } : readBackup(saved); }
      catch (error) { problem = error; }
      return current?.plan ?? null;
    }
  };
}
