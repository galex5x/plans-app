import { DAYS, HORIZONS, MAX_BYTES, STORAGE_KEY, codePoints, emptyPlan, openPlan, readBackup, writeBackup, summary } from './lib/backup.js';
import { localDate, mondayOf, shiftDay, calendar } from './lib/calendar.js';
import { copy } from './lib/strings.js';

const $ = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const demo = params.get('demo') === '1' || document.documentElement.hasAttribute('data-preview');
const preferred = params.get('lang') ?? navigator.language;
let lang = preferred.toLowerCase().startsWith('ru') ? 'ru' : 'en';
let s = copy[lang];
let view = 'week', horizon = '1';
let currentDate = localDate(), draft = null, previousDay = null;
let day = demo ? 'thu' : todayKey();
let offlineStatus = 'local', demoChanged = false, memory = false, store;
const dialog = $('#dialog'), form = $('#form');

function todayKey() { return DAYS[(new Date().getDay() + 6) % 7]; }
function inMemory(text = null) {
  let value = text;
  return { getItem: () => value, setItem: (_, v) => { value = v; }, removeItem: () => { value = null; } };
}
function sample() {
  const plan = emptyPlan();
  plan.horizons['1'] = s.demoGoals.map((title, i) => ({ id: 'g' + i, title, desc: s.demoDesc[i], done: false }));
  const schedule = [0, 1, 1, 2, 3, 3, 3, 3, 4, 4, 5, 6];
  const goals = [0, 1, 0, 0, 0, 0, 2, 1, 0, 2, 1, 0];
  plan.week = s.demoTasks.map((title, i) => ({
    id: 'w' + i, title, day: DAYS[schedule[i]], goalId: 'g' + goals[i], done: i < 5
  }));
  plan.today = s.demoToday.map((title, i) => ({ id: 't' + i, title, done: !i }));
  plan.notes = s.demoNote;
  return plan;
}
function startStore() {
  if (demo) return openPlan(inMemory(writeBackup(sample())));
  try { return openPlan(localStorage); }
  catch { memory = true; return openPlan(inMemory()); }
}
store = startStore();

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function group(cls, ...nodes) {
  const box = el('div', cls);
  box.append(...nodes);
  return box;
}
const glyphs = {
  today: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  week: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  goals: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 6-6m0 0 3-.5 1-3.5-4 1z',
  notes: 'M6 3h12q2 0 2 2v10l-6 6H6q-2 0-2-2V5q0-2 2-2m8 18v-5q0-1 1-1h5M8 8h8m-8 4h5',
  plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M6 18 18 6', check: 'M5 12l4 4L19 6',
  data: 'M3 7l3-4h12l3 4v13H3zM3 8h18M9 12h6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  arrow: 'M4 12h16m-6-6 6 6-6 6', external: 'M6 18 18 6M7 6h11v11',
  edit: 'M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zM14 6l4 4',
  remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  restore: 'M8 6 3 11l5 5M3 11h11a6 6 0 0 1 6 6v2',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M8 10V7a4 4 0 0 1 8 0v3M12 14v3'
};
function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'glyph');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', glyphs[kind]);
  svg.append(path);
  return svg;
}
function button(label, fn, cls = '', kind = '') {
  const b = el('button', cls);
  b.type = 'button';
  if (kind) b.append(icon(kind));
  if (label) b.append(el('span', '', label));
  b.addEventListener('click', fn);
  return b;
}
function describe(node, label) {
  node.title = label;
  node.setAttribute('aria-label', label);
  return node;
}
function anchor(label, href, cls = '') {
  const a = el('a', cls, label);
  a.href = href;
  return a;
}
function toggleLang() {
  lang = lang === 'ru' ? 'en' : 'ru';
  s = copy[lang];
  if (!location.protocol.startsWith('file')) {
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    history.replaceState(null, '', url.href);
  }
  if (demo && !demoChanged) store = startStore();
  render();
}
function formatDay(iso, options) {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', { ...options, timeZone: 'UTC' })
    .format(new Date(iso + 'T12:00:00Z'));
}
function onDay(key) { return shiftDay(mondayOf(currentDate), DAYS.indexOf(key)); }
function dayName(key, length = 'long') {
  const label = formatDay(onDay(key), { weekday: length });
  return label[0].toLocaleUpperCase(lang) + label.slice(1);
}
function range(iso = currentDate) {
  const monday = mondayOf(iso), sunday = shiftDay(monday, 6);
  const a = { day: 'numeric' };
  if (monday.slice(0, 7) !== sunday.slice(0, 7)) a.month = 'short';
  if (monday.slice(0, 4) !== sunday.slice(0, 4)) a.year = 'numeric';
  return formatDay(monday, a) + ' – ' + formatDay(sunday, { day: 'numeric', month: 'short', year: 'numeric' });
}
function humanError(error) {
  return (s[error.code] || s.fileRead) + (error.field ? ' “' + error.field + '”' : '');
}
function warn(text) {
  if (dialog.open) {
    $('#warning').textContent = text;
    $('#warning').hidden = false;
  } else {
    const box = group('notice caution', el('span', '', text));
    box.role = 'alert';
    $('#notices').replaceChildren(box);
  }
}
function persist(next, options = {}) {
  try {
    store.save(next, options);
    if (demo) demoChanged = true;
    return true;
  } catch (error) { warn(humanError(error)); return false; }
}
function change(edit, after) {
  const next = structuredClone(store.plan);
  edit(next);
  if (!persist(next)) return;
  if (dialog.open) dialog.close();
  if (after) after();
  render();
}

function notice(text, action, cls = '') {
  const n = group('notice ' + cls, el('span', '', text));
  if (action) n.append(action);
  $('#notices').append(n);
}
function downloadDraft() {
  if (draft !== null) download('plans-draft-' + localDate() + '.txt', draft, 'text/plain');
}
function showNotices() {
  $('#notices').replaceChildren();
  if (demo) {
    const preview = document.documentElement.hasAttribute('data-preview');
    notice(s.demoHint, preview ? button(s.restart, () => location.reload(), 'bare', 'restore')
      : anchor(s.exitDemo + ' →', '?lang=' + lang));
  }
  if (memory) notice(s.memory, null, 'caution');
  if (draft !== null) notice(s.draftHint, button(s.draft, downloadDraft, 'bare', 'download'), 'caution');
  if (store.problem || store.legacy) {
    notice(store.problem ? s.locked : s.legacy, button(s.original, originalFile, 'bare', 'download'), 'caution');
  }
  if (store.canUndo) notice(s.replaced, button(s.undo, () => {
    try { store.undo(); if (previousDay) day = previousDay; render(); } catch (e) { warn(humanError(e)); }
  }, 'bare', 'restore'));
}
function chrome() {
  document.documentElement.lang = lang;
  document.title = s[view] + ' · ' + s.brand + (demo ? ' / ' + s.demo : '');
  const logo = el('div', 'brand', s.brand);
  const img = el('img');
  img.src = './icons/icon-192.png';
  img.alt = '';
  logo.prepend(img);
  if (demo) logo.append(el('small', 'demo', s.demo));
  const nav = el('nav');
  nav.setAttribute('aria-label', s.nav);
  for (const key of ['today', 'week', 'goals', 'notes']) {
    const b = button(s[key], () => { view = key; render(); window.scrollTo(0, 0); }, 'tab', key);
    if (view === key) b.setAttribute('aria-current', 'page');
    nav.append(b);
  }
  const status = el('span', 'status ' + offlineStatus, s[offlineStatus]);
  const language = describe(button(lang === 'ru' ? 'EN' : 'RU', toggleLang, 'bare language'), s.language);
  const data = describe(button(s.data, dataDialog, 'subtle data', 'data'), s.data);
  $('#top').replaceChildren(group('frame', logo, nav, group('cluster user', language, data)));
  const repo = anchor(s.code, 'https://github.com/galex5x/plans-app', 'repo');
  repo.target = '_blank';
  repo.rel = 'noopener noreferrer';
  repo.append(icon('external'));
  const aside = group('cluster footlinks');
  if (!demo) aside.append(anchor(s.tryDemo, '?demo=1&lang=' + lang));
  aside.append(repo);
  $('#bottom').replaceChildren(group('foot-status', status, el('span', 'quiet', s.noSync)), aside);
  showNotices();
}

function titleArea(subtitle, ...actions) {
  const h = el('h1', '', s[view]);
  h.id = 'heading';
  return group('heading', group('headline', h, el('span', 'range', subtitle)), group('cluster controls', ...actions));
}
function completed(items) { return items.filter(t => t.done).length; }
function progress(done, total, label) {
  const bar = el('progress');
  bar.max = total || 1;
  bar.value = done;
  bar.setAttribute('aria-label', label);
  return bar;
}
function landscape() {
  const art = el('div', 'landscape');
  art.setAttribute('aria-hidden', 'true');
  // Original static SVG. Never interpolate plan content into markup.
  art.innerHTML = '<svg viewBox="0 0 380 155" preserveAspectRatio="xMaxYMax slice" xmlns="http://www.w3.org/2000/svg">'
    + '<defs><linearGradient id="sky" x2="0.4" y2="1"><stop stop-color="#213756"/><stop offset="1" stop-color="#9d94c3"/></linearGradient>'
    + '<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffdfae"/><stop offset="1" stop-color="#ff8d8a"/></linearGradient></defs>'
    + '<rect width="380" height="155" fill="url(#sky)"/>'
    + '<circle cx="293" cy="69" r="44" fill="url(#sun)"/>'
    + '<g fill="none" stroke="#fddcc8" opacity=".22"><circle cx="293" cy="69" r="54"/><circle cx="293" cy="69" r="71"/></g>'
    + '<path d="M0 128 65 96 114 107 194 69 210 77 218 74 245 90 274 82 336 50 380 68V155H0" fill="#758dc6"/>'
    + '<path d="M0 135 81 110 147 117 211 88 232 97 268 81 281 87 310 66 329 79 354 65 380 70V155H0" fill="#435e96"/>'
    + '<path d="M0 127Q70 101 145 122T269 112L344 87 380 96V155H0" fill="#293d66"/>'
    + '<path d="M0 131Q52 118 130 134T266 125L334 105 380 108V155H0" fill="#172944"/>'
    + '<path d="M219 155C278 135 205 135 289 121Q343 112 316 102Q308 97 354 84" fill="none" stroke="#edb7ac" stroke-width="2.1" stroke-dasharray="4 4"/>'
    + '<path d="M354 85V59l17 5-17 6" fill="#ff968f" stroke="#ffd2b6" stroke-width="1.5"/>'
    + '<g fill="#e1e9fa"><circle cx="200" cy="22" r="1"/><circle cx="158" cy="67" r="1.5"/><path d="m222 44 1.4 4 4 1-4 1-1.4 4-1.4-4-4-1 4-1zM365 20l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></g></svg>';
  return art;
}
function overview(title, items) {
  const count = completed(items);
  const x = el('h2', '', title);
  const score = group('score', el('b', '', count), el('span', '', s.of + ' ' + items.length));
  return group('overview', landscape(), group('overviewText', x, score, progress(count, items.length, title)));
}
function goalFor(id) {
  for (const h of HORIZONS) {
    const row = store.plan.horizons[h].find(g => g.id === id);
    if (row) return { row, h };
  }
}
function accent(id) {
  const i = Object.values(store.plan.horizons).flat().findIndex(g => g.id === id);
  return 'tone' + ((i + 1) % 5);
}
function linkedGoals() {
  const rows = store.plan.week;
  const panel = group('panel links', el('h2', '', s.goalsOfWeek));
  for (const id of new Set(rows.map(t => t.goalId).filter(Boolean))) {
    const { row, h } = goalFor(id);
    const list = rows.filter(t => t.goalId === id);
    const count = completed(list);
    const line = button('', () => { view = 'goals'; horizon = h; render(); }, 'link-goal ' + accent(id));
    line.append(group('between', el('span', 'goal-caption', row.title), el('small', 'ratio', count + '/' + list.length)),
      progress(count, list.length, row.title));
    panel.append(line);
  }
  if (panel.childElementCount === 1) panel.append(el('p', 'muted', s.emptyLink), button(s.addGoal, () => editor('goal'), 'bare', 'plus'));
  return panel;
}
function itemArray(plan, type, h) {
  return type === 'goal' ? plan.horizons[h] : plan[type];
}
function entry(row, type, h = horizon) {
  const box = group('entry' + (row.done ? ' finished' : ''));
  const check = el('input', 'check');
  check.type = 'checkbox';
  check.checked = row.done;
  check.setAttribute('aria-label', s.done + ' · ' + row.title);
  check.addEventListener('change', () => {
    const desired = check.checked;
    check.checked = row.done;
    change(plan => { itemArray(plan, type, h).find(it => it.id === row.id).done = desired; });
    if (!box.isConnected) {
      const match = [...document.querySelectorAll('.entry')].find(x => x.dataset.row === row.id);
      if (match) match.querySelector('input').focus({ preventScroll: true });
    }
  });
  box.dataset.row = row.id;
  const target = button('', () => editor(type, row, h), 'entryText');
  target.append(el('span', 'row-title', row.title));
  if (type === 'goal') {
    if (row.desc) target.append(el('span', 'description', row.desc));
    const tasks = store.plan.week.filter(t => t.goalId === row.id);
    const meta = group('cluster');
    meta.append(el('span', 'tag ' + accent(row.id), s.linked + ' · ' + completed(tasks) + '/' + tasks.length));
    if (row.targetDate) meta.append(el('small', 'muted', s.target + ' · ' + new Date(row.targetDate).toISOString().slice(0, 10)));
    target.append(meta);
  }
  if (type === 'week') {
    if (row.notes) target.append(el('span', 'description', row.notes));
    const linked = goalFor(row.goalId);
    if (linked) target.append(el('span', 'tag ' + accent(row.goalId), linked.row.title));
    else if (row.horizonId) target.append(el('span', 'tag', s.years[HORIZONS.indexOf(row.horizonId.slice(1))]));
  }
  box.append(check, target);
  if (type === 'goal') box.append(describe(button('', () => editor('week', null, h, row.id), 'icon', 'plus'), s.schedule));
  box.append(describe(button('', () => editor(type, row, h), 'icon edit', 'edit'), s.edit + ' · ' + row.title));
  return box;
}
function list(title, rows, type, empty, add = null) {
  const panel = group('panel task-panel');
  const label = group('cluster', el('h2', '', title), el('span', 'count', rows.length));
  const top = group('between panelTitle', label);
  if (type === 'today' && rows.some(r => r.done)) top.append(button(s.reset, resetDialog, 'bare reset'));
  panel.append(top);
  if (rows.length === 0) panel.append(el('p', 'empty', empty));
  for (const row of rows) panel.append(entry(row, type));
  if (add) panel.append(button(add, () => editor(type), 'bare add', 'plus'));
  return panel;
}
function weekView(page) {
  const rows = store.plan.week;
  page.append(titleArea(range(), button(s.calendar, calendarDialog, 'subtle', 'download'),
    button(s.task, () => editor('week'), 'primary', 'plus')));
  const strip = group('week-strip');
  for (const key of DAYS) {
    const date = onDay(key);
    const tasks = rows.filter(t => t.day === key);
    const b = button('', () => { day = key; render(); $('#chosen').focus({ preventScroll: true }); },
      'weekday' + (key === todayKey() ? ' current' : ''));
    if (day === key) b.id = 'chosen';
    b.setAttribute('aria-pressed', String(day === key));
    b.setAttribute('aria-label', dayName(key) + ' · ' + formatDay(date, { day: 'numeric', month: 'long' })
      + ' · ' + completed(tasks) + ' ' + s.of + ' ' + tasks.length);
    b.append(el('span', 'weekday-label', dayName(key, 'short')),
      el('strong', '', String(Number(date.slice(-2)))));
    const dots = group('dots');
    for (const t of tasks.slice(0, 5)) dots.append(el('i', t.done ? 'filled' : ''));
    if (tasks.length > 5) dots.append(el('span', '', '+'));
    b.append(dots);
    strip.append(b);
  }
  page.append(strip);
  const section = dayName(day) + ', ' + formatDay(onDay(day), { month: 'long', day: 'numeric' });
  const selected = rows.filter(t => t.day === day);
  page.append(group('columns',
    group('stack', list(section, selected, 'week', s.noTask, s.addHere), el('small', 'tip', s.weekHint)),
    group('stack', overview(s.weekFocus, rows), linkedGoals())));
}
function todayView(page) {
  const plan = store.plan;
  const tasks = plan.week.filter(t => t.day === todayKey());
  page.append(titleArea(formatDay(currentDate, { weekday: 'long', month: 'long', day: 'numeric' }),
    button(s.item, () => editor('today'), 'primary', 'plus')));
  page.append(group('columns', group('stack',
    list(s.weekTasks, tasks, 'week', s.noDay, s.addHere),
    list(s.daily, plan.today, 'today', s.noToday, s.addToday)),
    group('stack', overview(s.dailyFocus, [...tasks, ...plan.today]), linkedGoals())));
}
function goalsView(page) {
  page.append(titleArea(s.goalTip, button(s.goal, () => editor('goal'), 'primary', 'plus')));
  const switcher = group('horizons');
  for (const [i, h] of HORIZONS.entries()) {
    const b = button(s.years[i], () => { horizon = h; render(); }, 'horizon');
    b.setAttribute('aria-pressed', String(h === horizon));
    b.append(el('small', '', store.plan.horizons[h].length));
    switcher.append(b);
  }
  page.append(switcher);
  const goals = store.plan.horizons[horizon];
  page.append(group('columns',
    group('stack', list(s.years[HORIZONS.indexOf(horizon)], goals, 'goal', s.noGoal, s.addGoal),
      el('small', 'tip', s.aimHint)),
    group('stack', overview(s.allGoals, Object.values(store.plan.horizons).flat()), linkedGoals())));
}
function notesView(page) {
  page.append(titleArea(s.noteLabel));
  const area = el('textarea', 'notepad');
  area.setAttribute('aria-label', s.notes);
  area.placeholder = s.noteHint;
  area.value = draft ?? store.plan.notes;
  const status = el('span', 'muted');
  const count = el('span', 'ratio', s.letters + ' · ' + codePoints(area.value));
  area.addEventListener('input', () => {
    count.textContent = s.letters + ' · ' + codePoints(area.value);
    if (persist({ ...store.plan, notes: area.value })) {
      draft = null;
      status.textContent = (demo || memory) ? s.temporary : s.edited;
      showNotices();
    } else {
      draft = area.value;
      status.textContent = s.temporary;
      notice(s.draftHint, button(s.draft, downloadDraft, 'bare', 'download'), 'caution');
    }
  });
  page.append(group('columns', group('panel', area, group('between note-status', status, count)),
    group('stack', group('panel links', icon('lock'), el('h2', '', demo || memory ? s.temporary : s.privacy),
      el('p', 'muted', demo ? s.demoHint : memory ? s.memory : s.auto),
      button(s.download, downloadJSON, 'subtle', 'download')))));
}
function render() {
  chrome();
  const page = $('#workspace');
  page.replaceChildren();
  if (store.legacy) {
    const migrate = () => modal(s.migrateTitle, [
      el('p', 'muted', s.legacyShort),
      button(s.original, originalFile, 'bare', 'download')
    ], s.migrate, () => {
      if (!persist(store.plan, { restore: true })) return;
      previousDay = day;
      dialog.close();
      render();
    });
    page.append(titleArea(s.backup, button(s.migrate, migrate, 'primary', 'restore')),
      group('panel links', el('p', 'muted', s.legacyShort), el('p', 'quote', store.plan.notes)));
    return;
  }
  if (store.problem) {
    page.append(titleArea(s.backup, button(s.upload, pickFile, 'primary', 'upload')));
    return;
  }
  ({ week: weekView, today: todayView, goals: goalsView, notes: notesView })[view](page);
}
function modal(title, fields, submitText, done, { danger = false, secondary = null } = {}) {
  $('#dialog-title').textContent = title;
  $('#warning').hidden = true;
  $('#fields').replaceChildren(...fields);
  const close = $('#close');
  describe(close, s.close).replaceChildren(icon('close'));
  close.onclick = () => dialog.close();
  const actions = $('#actions');
  actions.replaceChildren();
  if (secondary) actions.append(secondary);
  actions.append(button(submitText ? s.cancel : s.close, close.onclick, 'subtle'));
  if (submitText) {
    const ok = el('button', danger ? 'danger' : 'primary', submitText);
    ok.type = 'submit';
    actions.append(ok);
  }
  form.onsubmit = e => { e.preventDefault(); if (done) done(); };
  if (!dialog.open) dialog.showModal();
  const focus = $('#fields input, #fields select, #fields textarea, #fields button') || $('#actions button');
  focus?.focus();
}
function field(name, input) {
  const wrapper = el('label', 'field', name);
  wrapper.append(input);
  return wrapper;
}
function picker(options, value) {
  const select = el('select');
  for (const [key, name] of options) select.append(new Option(name, key));
  select.value = value;
  return select;
}
function editor(type, item = null, h = horizon, goal = '') {
  const name = el('input');
  name.required = true;
  name.autocomplete = 'off';
  name.value = item?.title ?? '';
  const fields = [field(s.title, name)];
  const description = el('textarea');
  description.rows = 3;
  let weekday, binding, years;
  if (type === 'week') {
    weekday = picker(DAYS.map(d => [d, dayName(d)]), item?.day ?? (view === 'today' ? todayKey() : day));
    const choices = [['', s.other]];
    HORIZONS.forEach((key, index) => {
      for (const g of store.plan.horizons[key]) choices.push([g.id, s.years[index] + ' · ' + g.title]);
    });
    binding = picker(choices, item?.goalId || goal);
    fields.push(field(s.day, weekday), field(s.bind, binding));
  }
  if (type === 'goal') {
    years = picker(HORIZONS.map((key, i) => [key, s.years[i]]), h);
    fields.push(field(s.horizon, years));
  }
  if (type !== 'today') {
    description.value = item?.desc ?? item?.notes ?? '';
    fields.push(field(s.details, description));
  }
  function save() {
    const title = name.value.trim();
    if (!title) return warn(s.untitled);
    const obj = item ? { ...item, title } : { id: crypto.randomUUID(), title, createdAt: Date.now(), done: false };
    if (type === 'week') {
      obj.day = weekday.value;
      obj.goalId = binding.value || null;
      if (obj.goalId) delete obj.horizonId;
      obj.notes = description.value.trim();
    }
    if (type === 'goal') obj.desc = description.value.trim();
    change(plan => {
      const current = itemArray(plan, type, h);
      if (item && (!years || years.value === h)) current[current.findIndex(t => t.id === item.id)] = obj;
      else {
        if (item) current.splice(current.findIndex(t => t.id === item.id), 1);
        itemArray(plan, type, years?.value ?? h).push(obj);
      }
    }, () => {
      if (type === 'week') {
        day = obj.day;
        if (view === 'goals' || (view === 'today' && day !== todayKey())) view = 'week';
      }
      if (type === 'goal') { horizon = years.value; view = 'goals'; }
    });
  }
  const secondary = item ? button(s.remove, () => {
    const desc = [el('p', 'quote', item.title)];
    if (type === 'goal' && store.plan.week.some(r => r.goalId === item.id)) desc.push(el('p', 'muted', s.keepTasks));
    modal(s.removeTitle, desc, s.remove, () => change(plan => {
      const rows = itemArray(plan, type, h);
      rows.splice(rows.findIndex(t => t.id === item.id), 1);
      if (type === 'goal') for (const t of plan.week) if (t.goalId === item.id) t.goalId = null;
    }), { danger: true });
  }, 'delete', 'remove') : null;
  modal(item ? s.edit : ({ goal: s.goal, week: s.task, today: s.item })[type],
    fields, item ? s.save : s.create, save, { secondary });
}
function resetDialog() {
  modal(s.resetTitle, [el('p', 'muted', s.resetHint)], s.reset, () =>
    change(plan => { for (const row of plan.today) row.done = false; }));
}
function download(name, text, type = 'application/json') {
  const link = el('a');
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function downloadJSON() {
  try { download('plans-backup-' + localDate() + '.json', writeBackup(store.plan)); }
  catch (e) { warn(humanError(e)); }
}
function originalFile() { download('plans-original-' + localDate() + '.json', store.raw); }
function pickFile() {
  $('#upload').value = '';
  $('#upload').click();
}
function dataDialog() {
  const nodes = [el('p', 'muted', s.safe)];
  if (store.problem || store.legacy) nodes.push(button(s.original, originalFile, 'subtle', 'download'));
  if (draft !== null) nodes.push(button(s.draft, downloadDraft, 'subtle', 'download'));
  if (store.plan) nodes.push(button(s.download, downloadJSON, 'subtle', 'download'));
  nodes.push(button(s.upload, pickFile, 'subtle', 'upload'));
  if (store.plan) nodes.push(button(s.calTitle, calendarDialog, 'subtle', 'week'));
  modal(s.data, nodes);
}
function comparison(plan) {
  const table = el('table');
  const a = store.plan ? summary(store.plan) : ['—', '—', '—', '—'];
  const b = summary(plan);
  const header = table.createTHead().insertRow();
  for (const caption of ['', s.before, s.after]) header.append(el('th', '', caption));
  const body = table.createTBody();
  [s.goals, s.week, s.daily, s.noteLength].forEach((label, index) => {
    body.insertRow().append(el('th', '', label), el('td', '', a[index]), el('td', '', b[index]));
  });
  return table;
}
$('#upload').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > MAX_BYTES) return warn(s.large);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const { plan, legacy } = readBackup(text);
    const fields = [el('p', 'filename', file.name), comparison(plan)];
    if (draft !== null) fields.push(el('p', 'caution', s.draftHint), button(s.draft, downloadDraft, 'bare', 'download'));
    if (legacy) fields.push(el('p', 'caution', s.legacyShort));
    fields.push(el('p', 'muted', s.replaceInfo));
    if (store.raw !== null) fields.push(button(s.original, originalFile, 'bare', 'download'));
    modal(s.restoreTitle, fields, s.restore, () => {
      if (persist(plan, { restore: true })) {
        dialog.close();
        view = 'week';
        previousDay = day;
        draft = null;
        day = plan.week[0]?.day ?? todayKey();
        render();
      }
    });
  } catch (error) { warn(humanError(error)); }
});
function calendarDialog() {
  const open = store.plan.week.filter(t => !t.done);
  if (!open.length) {
    modal(s.calTitle, [el('p', 'muted', s.calEmpty)]);
    return;
  }
  const date = el('input');
  date.type = 'date';
  date.required = true;
  date.min = '0001-01-08';
  date.max = '9999-12-24';
  date.value = localDate();
  const summaryLine = el('p', 'filename');
  const update = () => {
    summaryLine.textContent = date.value && date.validity.valid ? range(date.value) + ' · ' + s.open + ' ' + open.length : '';
  };
  update();
  date.addEventListener('input', update);
  modal(s.calTitle, [field(s.weekOf, date), summaryLine, el('p', 'muted', s.calCopy),
    el('small', 'muted', s.calNote)], s.calDownload, () => {
    try {
      download('plans-' + mondayOf(date.value) + '.ics', calendar(open, { weekOf: date.value }), 'text/calendar');
      dialog.close();
    } catch { warn(s.calendarFail); }
  });
}
function status(next) {
  offlineStatus = next;
  const node = $('.status');
  node.className = 'status ' + next;
  node.textContent = s[next];
}
async function offline() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:' || document.documentElement.hasAttribute('data-preview')) return;
  status('checking');
  const timeout = setTimeout(() => status('failed'), 15000);
  try {
    await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    status('offline');
  } catch { status('failed'); }
  finally { clearTimeout(timeout); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || dialog.open || localDate() === currentDate || view === 'notes') return;
  const wasToday = onDay(day) === currentDate;
  currentDate = localDate();
  if (wasToday) day = todayKey();
  render();
});
window.addEventListener('storage', event => {
  if (demo || memory || (event.key !== null && event.key !== STORAGE_KEY)) return;
  if (dialog.open) warn(s.conflict);
  notice(s.conflict, button(s.reload, () => location.reload(), 'bare', 'restore'), 'caution');
});
window.addEventListener('beforeunload', event => {
  if (draft !== null) { event.preventDefault(); event.returnValue = true; }
});
render();
offline();
