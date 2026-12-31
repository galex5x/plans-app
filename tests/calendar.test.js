import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, escapeText, foldLine, localDate, mondayOf, shiftDay } from '../lib/calendar.js';

const sample = { id: 'one', title: 'Check the mix', day: 'fri', done: false };
const opts = { weekOf: '2026-12-31', now: new Date('2026-12-31T23:59:58.999Z') };
const uid = text => text.match(/^UID:.+$/m)[0];

test('a Friday across New Year ends on the following exclusive date', () => {
  const ics = calendar([sample], opts);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!ics.replaceAll('\r\n', '').includes('\n'));
  assert.match(ics, /DTSTAMP:20261231T235958Z/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102/);
  assert.match(ics, /TRANSP:TRANSPARENT/);
});

test('only unfinished tasks and titles appear in the export', () => {
  const ics = calendar([{ ...sample, notes: 'secret', goalId: 'private' },
    { ...sample, id: 'two', title: 'completed', done: true }], opts);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
  assert.doesNotMatch(ics, /secret|private|completed/);
});

test('date helpers handle leap days, Sunday, DST transitions and local date boundaries', () => {
  assert.equal(mondayOf('2028-03-05'), '2028-02-28');
  assert.equal(shiftDay('2028-02-28', 1), '2028-02-29');
  assert.equal(shiftDay('2026-03-08', 1), '2026-03-09');
  assert.equal(shiftDay('2026-11-02', -1), '2026-11-01');
  assert.equal(localDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(localDate(new Date(2027, 0, 1, 0, 1)), '2027-01-01');
  for (const bad of ['2025-02-29', '2026-02-30', '12-01', '2026-13-01']) assert.throws(() => mondayOf(bad));
});

test('folds whole code points within 75 UTF-8 bytes, including continuation spaces', () => {
  for (const text of ['a'.repeat(75), 'x'.repeat(76), 'Съёмка 🎬 '.repeat(39), '🇬🇪'.repeat(20)]) {
    const value = foldLine('SUMMARY:' + text);
    for (const part of value.split('\r\n')) assert.ok(Buffer.byteLength(part) <= 75);
    assert.equal(value.replaceAll('\r\n ', ''), 'SUMMARY:' + text);
    assert.equal(Buffer.from(value).toString(), value);
  }
});

test('iCalendar TEXT escaping protects delimiters and embedded newlines', () => {
  assert.equal(escapeText('a,b;c\\d:e\r\nf'), 'a\\,b\\;c\\\\d:e\\nf');
  const ics = calendar([{ ...sample, title: 'Cut\nEND:VEVENT\r\nBEGIN:VEVENT' }], opts);
  assert.equal(ics.match(/^BEGIN:VEVENT/gm).length, 1);
  assert.equal(ics.match(/^END:VEVENT/gm).length, 1);
});

test('UID follows the task within the chosen week and differs across weeks', () => {
  const before = uid(calendar([sample], opts));
  const after = uid(calendar([{ ...sample, title: 'New title', day: 'sun' }], opts));
  assert.equal(before, after);
  assert.notEqual(before, uid(calendar([sample], { ...opts, weekOf: '2027-01-04' })));
});

test('refuses unknown weekdays, duplicate IDs and empty exports', () => {
  for (const tasks of [[], [sample, sample], [{ ...sample, done: true }], [{ ...sample, day: 1 }],
    [{ ...sample, title: '' }], [{ ...sample, done: 'no' }]]) assert.throws(() => calendar(tasks, opts));
});
