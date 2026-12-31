// Standalone ES module. All-day events use civil dates, never a UTC conversion
// of local midnight. Only the creation timestamp is an actual instant.
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const enc = new TextEncoder();
const pad = n => String(n).padStart(2, '0');

export function localDate(date = new Date()) {
  if (!Number.isFinite(date.getTime())) throw new RangeError('Invalid date');
  return [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

function civil(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(iso)) throw new RangeError('Expected YYYY-MM-DD');
  const d = new Date(iso + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== iso) {
    throw new RangeError('Invalid calendar date');
  }
  return d;
}

export function shiftDay(iso, offset) {
  if (!Number.isInteger(offset)) throw new TypeError('Expected an integer day offset');
  const date = civil(iso);
  date.setUTCDate(date.getUTCDate() + offset);
  if (!(date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999)) throw new RangeError('Year out of bounds');
  return date.toISOString().slice(0, 10);
}

export function mondayOf(iso) {
  return shiftDay(iso, -((civil(iso).getUTCDay() + 6) % 7));
}

export function escapeText(text) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu, '')
    .replace(/[\\;,]/gu, '\\$&').replace(/\r\n?|\n/gu, '\\n');
}

// RFC 5545 §3.1 counts bytes, including the space that starts a continuation.
export function foldLine(value) {
  let line = '', bytes = 0;
  for (const point of value) {
    const n = enc.encode(point).length;
    if (bytes + n > 75) { line += '\r\n '; bytes = 1; }
    line += point;
    bytes += n;
  }
  return line;
}

/**
 * Export open weekly tasks as one-off transparent VEVENTs.
 * Input rows: {id: string, title: string, day: 'mon' ... 'sun', done?: boolean}.
 * Private notes and goal metadata are deliberately excluded.
 */
export function calendar(tasks, { weekOf = localDate(), now = new Date() } = {}) {
  const monday = mondayOf(weekOf);
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//galex5x//Plans 1.0//EN',
    'CALSCALE:GREGORIAN'];
  const ids = new Set();
  for (const item of tasks) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)
      || typeof item.title !== 'string' || !escapeText(item.title).trim()
      || !days.includes(item.day) || (item.done !== undefined && typeof item.done !== 'boolean')) {
      throw new TypeError('Invalid or duplicate weekly task');
    }
    ids.add(item.id);
    if (item.done) continue;
    const day = shiftDay(monday, days.indexOf(item.day));
    const uid = Array.from(enc.encode(item.id), n => n.toString(16).padStart(2, '0')).join('');
    lines.push('BEGIN:VEVENT', 'UID:' + monday + '-' + uid + '@galex5x.github.io',
      'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day.replaceAll('-', ''),
      'DTEND;VALUE=DATE:' + shiftDay(day, 1).replaceAll('-', ''),
      'SUMMARY:' + escapeText(item.title), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  if (lines.length === 4) throw new RangeError('No open tasks to export');
  return [...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';
}
