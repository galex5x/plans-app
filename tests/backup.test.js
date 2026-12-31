import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HORIZONS, DAYS, emptyPlan, decodePlan, readBackup, writeBackup,
  summary, openPlan, STORAGE_KEY, MAX_BYTES
} from '../lib/backup.js';

const row = { id: 'one', title: 'Пробный эпизод 🎬', done: false, createdAt: 1768532400000 };
function example() {
  const p = emptyPlan();
  p.horizons['3'].push({ ...row, desc: 'Сделать субтитры' });
  p.week.push({ ...row, id: 'two', day: 'sun', goalId: row.id });
  p.today.push({ ...row, id: 'three', done: true });
  p.notes = 'Звук\n🎤';
  return p;
}

function vault(initial = null) {
  return {
    value: initial,
    blocked: false,
    getItem(k) { assert.equal(k, STORAGE_KEY); return this.value; },
    setItem(k, v) {
      assert.equal(k, STORAGE_KEY);
      if (this.blocked) throw new Error('Storage quota');
      this.value = v;
    },
    removeItem(k) { assert.equal(k, STORAGE_KEY); this.value = null; }
  };
}

test('published v1 data round-trips with links and text preserved', () => {
  const plan = example();
  assert.deepEqual(readBackup('\uFEFF' + writeBackup(plan)), { plan, legacy: false });
  assert.deepEqual(summary(plan), [1, 1, 1, 6]);
  assert.deepEqual(emptyPlan().week, []);
});

test('second v1 layout converts weekday indexes, notes, metadata and checklists', () => {
  const goalsByHorizon = Object.fromEntries(HORIZONS.map(h => ['h' + h, []]));
  const iso = '2026-01-16T08:30:12Z';
  goalsByHorizon.h3 = [{ ...row, targetDate: iso, createdAt: iso, updatedAt: iso, desc: 'Script' }];
  const src = { version: 1, selectedHorizonId: 'h3', updatedAt: iso, goalsByHorizon,
    weekTasks: DAYS.map((d, dayIndex) => ({ ...row, id: d, notes: 'Take 2', horizonId: 'h3', dayIndex })),
    today: { date: 'Fri Jan 16 2026', items: [{ ...row, id: 'today' }] },
    notes: [{ id: 'n', title: 'Sound', body: 'Outside' }, { title: 'Video', body: '24 fps' }] };
  const raw = JSON.stringify(src);
  const storage = vault(raw);
  const store = openPlan(storage);
  assert.equal(storage.value, raw, 'open does not rewrite user data');
  assert.equal(store.legacy, true);
  assert.throws(() => store.save(store.plan), /legacy/);
  assert.equal(storage.value, raw);
  store.save(store.plan, { restore: true });
  assert.equal(store.legacy, false);
  store.undo();
  assert.equal(storage.value, raw);
  assert.equal(store.legacy, true);
  assert.deepEqual(store.plan.week.map(t => t.day), DAYS);
  assert.equal(store.plan.horizons['3'][0].targetDate, iso);
  assert.equal(store.plan.week[1].notes, 'Take 2');
  assert.equal(store.plan.week[1].horizonId, 'h3');
  assert.equal(store.plan.today[0].id, 'today');
  assert.equal(store.plan.notes, 'Sound\nOutside\n\nVideo\n24 fps');
  assert.deepEqual(readBackup(writeBackup(store.plan)).plan, store.plan);
  assert.equal(JSON.stringify(src), raw);
  src.weekTasks[0].dayIndex = 7;
  assert.throws(() => decodePlan(src), /day/);
});

for (const [label, change] of [
  ['unrecognized version', p => { p.version = 2; }],
  ['absent horizon', p => { delete p.horizons[20]; }],
  ['unknown horizon', p => { p.horizons[11] = []; }],
  ['duplicate identifiers', p => { p.today[0].id = p.week[0].id; }],
  ['invalid day', p => { p.week[0].day = 'friday'; }],
  ['dangling reference', p => { p.week[0].goalId = 'gone'; }],
  ['wrong notes type', p => { p.notes = ['x']; }],
  ['lost future field', p => { p.extra = 'keep this'; }],
  ['bad date', p => { p.today[0].createdAt = 'not-a-date'; }],
  ['wrong completion type', p => { p.today[0].done = 'false'; }],
  ['empty title', p => { p.week[0].title = ' '; }],
  ['missing task list', p => { p.today = null; }]
]) {
  test('refuses ' + label + ' before touching the previous plan', () => {
    const original = writeBackup(example());
    const storage = vault(original);
    const store = openPlan(storage);
    const copy = example();
    change(copy);
    assert.throws(() => store.save(copy, { restore: true }));
    assert.equal(storage.value, original);
    assert.equal(store.canUndo, false);
  });
}

test('rejects invalid text, foreign objects and oversized UTF-8 data', () => {
  for (const raw of ['{', '[]', '{}', 'true', 'null', '"abc"']) assert.throws(() => readBackup(raw));
  assert.throws(() => readBackup('я'.repeat(MAX_BYTES / 2 + 1)), /large/);
  const p = example();
  p.notes = 'x'.repeat(MAX_BYTES);
  assert.throws(() => writeBackup(p), /large/);
});

test('a failed storage write neither swaps the UI model nor advances undo', () => {
  const storage = vault(writeBackup(example()));
  const store = openPlan(storage);
  storage.blocked = true;
  assert.throws(() => store.save(emptyPlan(), { restore: true }), /storage/);
  assert.deepEqual(store.plan, example());
  assert.equal(store.canUndo, false);
});

test('an unreadable source stays locked, can be downloaded and can be restored exactly', () => {
  const storage = vault('not JSON');
  const store = openPlan(storage);
  assert.equal(store.problem.code, 'syntax');
  assert.equal(store.plan, null);
  assert.equal(store.raw, 'not JSON');
  assert.throws(() => store.save(example()), /locked/);
  store.save(example(), { restore: true });
  assert.equal(store.canUndo, true);
  store.undo();
  assert.equal(storage.value, 'not JSON');
  assert.equal(store.problem.code, 'syntax');
  assert.throws(() => store.undo(), /unavailable/);
});

test('an import can be reversed until the next edit, including on an empty device', () => {
  const storage = vault();
  const store = openPlan(storage);
  store.save(example(), { restore: true });
  assert.deepEqual(store.undo(), emptyPlan());
  assert.equal(storage.value, null);
  store.save(example(), { restore: true });
  store.save({ ...example(), notes: 'revised' });
  assert.equal(store.canUndo, false);
});

test('an older tab cannot overwrite changes already saved elsewhere', () => {
  const storage = vault();
  const first = openPlan(storage);
  const second = openPlan(storage);
  first.save(example());
  assert.throws(() => second.save(emptyPlan()), /conflict/);
  assert.deepEqual(openPlan(storage).plan, example());
});

test('denied access is distinguishable from a new empty plan', () => {
  assert.throws(() => openPlan({ getItem() { throw new Error('Denied'); } }), /storage/);
});
