import { EXERCISES, PARTS } from './exercises.js';
import { shrink, estimate } from './food.js';
import { shame } from './shame.js';

// ---------- Saved data (stays on this phone) ----------
// log:    { "2026-12-22": [{ id, exId, name, fields, sets: [{ reps: 10, kg: 40 }] }] }
// foods:  { "2026-12-22": [{ id, dish, calories, protein_g }] }
// race:   "2027-03-14"
// custom: exercises you added yourself, same shape as in exercises.js
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { alert("Couldn't save: storage is full or blocked."); return false; }
};
let log = load('ns.log', {});
let custom = load('ns.custom', []);
let foods = load('ns.food', {});
let race = load('ns.race', null);

// ---------- Small helpers ----------
const $ = (sel) => document.querySelector(sel);
const view = $('#view');
const sheet = $('#sheet');

// h('p', { class: 'dim' }, 'text') builds an element. Text is never parsed as HTML.
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => toKey(new Date());
const dayLabel = (key) => key === today() ? 'Today'
  : fromKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

const daysBetween = (from, to) => Math.round((fromKey(to) - fromKey(from)) / 864e5);

const UNITS = { reps: 'reps', kg: 'kg', m: 'm', km: 'km', min: 'min', sec: 'sec' };
const setText = (set, fields) =>
  fields.filter((f) => set[f] != null).map((f) => `${set[f]} ${UNITS[f]}`).join(' × ');
const setsText = (entry) => {
  const texts = entry.sets.map((s) => setText(s, entry.fields));
  return texts.length > 1 && texts.every((t) => t === texts[0])
    ? `${texts.length} sets of ${texts[0]}` : texts.join(', ');
};

const foodTotal = (key) => {
  const sum = (f) => (foods[key] || []).reduce((n, x) => n + x[f], 0);
  return `~${sum('calories')} calories, ~${sum('protein_g')} g protein`;
};
function trainingDaysThisWeek() {
  const d = new Date();
  return Array.from({ length: d.getDay() + 1 }, (_, i) => toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)))
    .filter((key) => log[key]?.length).length;
}

function raceText() {
  if (!race) return 'Set your race date';
  const left = daysBetween(today(), race);
  if (left < 0) return 'Race done. Set the next one';
  if (left === 0) return 'Race day. Go!';
  return `${left} ${left === 1 ? 'day' : 'days'} to HYROX`;
}

function shameMeter() {
  const last = Object.keys(log).filter((k) => k <= today() && log[k].length).sort().at(-1);
  if (!last) return h('p', {}, 'No workouts yet. The shame meter is watching.');
  const { level, line } = shame(daysBetween(last, today()), daysBetween('2026-01-01', today()));
  const n = trainingDaysThisWeek();
  return h('div', { class: 'shame', 'data-level': level },
    h('div', { class: 'meter', role: 'img', 'aria-label': `Shame level ${level} of 5` },
      Array.from({ length: 5 }, (_, i) => h('i', { class: i < level && 'on' }))),
    h('p', {}, line),
    level === 0 && n > 0 && h('p', { class: 'week' }, `${n} training ${n === 1 ? 'day' : 'days'} this week`));
}

const pool = () => [...EXERCISES, ...custom];
function lastTime(exId, before) {
  for (const key of Object.keys(log).filter((k) => k <= before).sort().reverse()) {
    const entry = log[key].findLast((e) => e.exId === exId);
    if (entry) return { key, entry };
  }
  return null;
}

// ---------- Screens ----------
let tab = 'home';
let day = today();              // selected day; new exercises are saved to it
let month = fromKey(day);       // any date inside the month on screen
let place = 'all';
let part = 'All';
let food = { photo: null, hint: '', result: null, error: '', busy: false };

function render() {
  view.replaceChildren(...SCREENS[tab]());
  document.body.classList.toggle('on-home', tab === 'home');
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.dataset.normal ||= m.content;
    m.content = tab === 'home' ? '#0b0d0c' : m.dataset.normal;
  });
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}
function go(next) { tab = next; render(); scrollTo(0, 0); }

const SCREENS = {
  home() {
    return [h('div', { class: 'home' },
      h('img', { src: 'hero.jpg', alt: '' }),
      h('div', { class: 'home-text' },
        h('h1', {}, 'NoShamen'),
        h('button', { class: 'race-date', onclick: openRace }, raceText()),
        shameMeter(),
        h('button', { class: 'primary', onclick: () => { day = today(); month = new Date(); go('exercises'); } }, 'Log a workout')))];
  },

  calendar() {
    const y = month.getFullYear(), m = month.getMonth();
    const move = (by) => { month = new Date(y, m + by, 1); render(); };
    const blanks = new Date(y, m, 1).getDay();
    const count = new Date(y, m + 1, 0).getDate();
    const entries = log[day] || [];
    const eaten = foods[day] || [];

    return [h('div', { class: 'stack' },
      h('div', { class: 'bar' },
        h('h1', {}, month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })),
        h('div', { class: 'arrows' },
          h('button', { 'aria-label': 'Previous month', onclick: () => move(-1) }, '‹'),
          h('button', { 'aria-label': 'Next month', onclick: () => move(1) }, '›'))),
      h('div', { class: 'card month' },
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('span', {}, d)),
        Array.from({ length: blanks }, () => h('i')),
        Array.from({ length: count }, (_, i) => {
          const key = toKey(new Date(y, m, i + 1));
          const done = log[key]?.length;
          return h('button', {
            class: `${key === today() ? 'today' : ''} ${done ? 'done' : ''}`,
            'aria-pressed': String(key === day),
            'aria-label': `${dayLabel(key)}${done ? `, ${done} logged` : ''}`,
            onclick: () => { day = key; render(); },
          }, String(i + 1));
        })),
      h('div', { class: 'bar' },
        h('h2', {}, dayLabel(day)),
        (day !== today() || toKey(month).slice(0, 7) !== today().slice(0, 7)) &&
          h('button', { class: 'text', onclick: () => { day = today(); month = new Date(); render(); } }, 'Go to today')),
      entries.length
        ? h('ul', { class: 'card list' }, entries.map((e) => h('li', {},
            h('button', { onclick: () => openLog(e, e) },
              h('span', { class: 'name' }, e.name), h('span', { class: 'dim' }, setsText(e))))))
        : !eaten.length && h('p', { class: 'card empty dim' }, 'Nothing logged on this day.'),
      h('button', { class: 'primary', onclick: () => go('exercises') }, 'Add exercise'),
      eaten.length > 0 && [
        h('div', {}, h('h2', {}, 'Food'), h('p', { class: 'dim' }, foodTotal(day))),
        h('ul', { class: 'card list' }, eaten.map((f) => h('li', { class: 'row' },
          h('div', {}, h('span', { class: 'name' }, f.dish), h('span', { class: 'dim' }, `~${f.calories} calories, ~${f.protein_g} g protein`)),
          h('button', { class: 'remove', 'aria-label': `Delete ${f.dish}`, onclick: () => removeFood(day, f) }, '✕'))))])];
  },

  exercises() {
    const shown = pool().filter((e) =>
      (place === 'all' || e.place === place || e.place === 'both') &&
      (part === 'All' || (part === 'HYROX' ? e.race : e.part === part)));
    const chips = h('div', { class: 'chips' }, ['All', 'HYROX', ...PARTS].map((p) =>
      h('button', { 'aria-pressed': String(p === part), onclick: () => {
        part = p;
        const x = $('.chips').scrollLeft;
        render();
        $('.chips').scrollLeft = x;   // keep the row where it was
      } }, p)));
    const groups = PARTS.map((p) => [p, shown.filter((e) => e.part === p)]).filter(([, list]) => list.length);

    return [h('div', { class: 'stack' },
      h('h1', {}, 'Exercises'),
      day !== today() && h('div', { class: 'bar notice' },
        h('span', {}, `Adding to ${dayLabel(day)}`),
        h('button', { class: 'text', onclick: () => { day = today(); month = new Date(); render(); } }, 'Use today')),
      h('div', { class: 'segments' }, [['all', 'All'], ['gym', 'Gym'], ['out', 'No gym']].map(([value, label]) =>
        h('button', { 'aria-pressed': String(place === value), onclick: () => { place = value; render(); } }, label))),
      chips,
      shown.length
        ? groups.map(([p, list]) => h('section', {},
            h('h2', { class: 'group' }, p),
            h('ul', { class: 'card list' }, list.map((e) => h('li', {},
              h('button', { class: 'row', onclick: () => openLog(e) },
                h('span', { class: 'name' }, e.name),
                e.race && h('span', { class: 'race' }, `Race ${e.race}`)))))))
        : h('p', { class: 'dim' }, 'No exercises match. Change the filters or add your own.'),
      h('button', { class: 'secondary', onclick: openNewExercise }, 'Create your own exercise'))];
  },

  food() {
    const key = localStorage.getItem('ns.key');
    const pick = async (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      try { food = { photo: await shrink(file), hint: '', result: null, error: '', busy: false }; }
      catch (e) { food = { photo: null, hint: '', result: null, error: e.message, busy: false }; }
      if (tab === 'food') render();
    };
    const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: pick });
    const library = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: pick });
    const run = async () => {
      const current = food;
      Object.assign(current, { busy: true, error: '', result: null });
      render();
      try {
        current.result = await estimate(current.photo, current.hint.trim(), key);
        keepFood(current);
      }
      catch (e) { current.error = e.message; }
      current.busy = false;
      if (tab === 'food' && food === current) render();
    };
    const r = food.result;

    return [h('div', { class: 'stack' },
      h('div', {}, h('h1', {}, 'Food'),
        foods[today()]?.length > 0 && h('p', { class: 'dim' }, `Today: ${foodTotal(today())}`)),
      !key && h('p', {}, 'To get estimates, first add a free Gemini key. ',
        h('button', { class: 'text', onclick: () => go('settings') }, 'Open Settings')),
      food.photo && h('img', { class: 'photo', src: food.photo, alt: 'Your food' }),
      food.error && h('p', { class: 'error', role: 'alert' }, food.error),
      r && h('div', { class: 'card pad stack', role: 'status' },
        h('h2', {}, r.dish),
        h('div', { class: 'totals' },
          h('div', {}, h('b', {}, `~${r.calories}`), 'calories'),
          h('div', {}, h('b', {}, `~${r.protein_g} g`), 'protein')),
        h('ul', { class: 'items' }, r.items.map((i) =>
          h('li', {}, h('span', {}, i.name), h('span', {}, `${i.calories} cal, ${i.protein_g} g`)))),
        h('p', { class: 'dim' }, r.note),
        food.saved && h('p', { class: 'dim' }, 'Saved. You can find it, or delete it, in the calendar.')),
      food.photo && key && [
        h('label', { class: 'field' }, 'Anything the photo doesn’t show? (optional)',
          (() => {
            const input = h('input', { type: 'text', placeholder: 'e.g. fried in butter, 200 g chicken', disabled: food.busy,
              oninput: (ev) => { food.hint = ev.target.value; } });
            input.value = food.hint;
            return input;
          })()),
        h('button', { class: 'primary', disabled: food.busy, onclick: run },
          food.busy ? 'Estimating…' : r ? 'Estimate again' : 'Estimate calories and protein')],
      camera, library,
      h('button', { class: food.photo ? 'secondary' : 'primary', disabled: food.busy, onclick: () => camera.click() },
        food.photo ? 'Take a new picture' : 'Take a picture'),
      h('button', { class: 'secondary', disabled: food.busy, onclick: () => library.click() }, 'Choose from photos'))];
  },

  settings() {
    const input = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Paste your key here' });
    input.value = localStorage.getItem('ns.key') || '';
    const status = h('p', { class: 'dim', role: 'status' });
    const restore = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (ev) => importBackup(ev.target.files[0]) });

    return [h('div', { class: 'stack' },
      h('h1', {}, 'Settings'),
      h('label', { class: 'field' }, 'API key for food pictures', input),
      h('p', { class: 'dim' }, 'Use a free Gemini key from ',
        h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Google AI Studio'),
        '. A Claude key works too. The key is saved on this phone and sent only to the service it belongs to.'),
      h('button', { class: 'primary', onclick: () => {
        const value = input.value.trim();
        if (value) localStorage.setItem('ns.key', value); else localStorage.removeItem('ns.key');
        status.textContent = value ? 'Key saved.' : 'Key removed.';
      } }, 'Save key'),
      status,
      h('h2', {}, 'Backup'),
      h('p', { class: 'dim' }, 'Your workouts exist only on this phone. Save a backup now and then. The API key is not included.'),
      h('button', { class: 'secondary', onclick: exportBackup }, 'Save a backup'),
      restore,
      h('button', { class: 'secondary', onclick: () => restore.click() }, 'Restore a backup'))];
  },
};

// ---------- Food log ----------
// Estimating the same picture again replaces the earlier estimate instead of adding a second one.
function keepFood(current) {
  const at = current.saved || { key: today(), id: crypto.randomUUID() };
  const { dish, calories, protein_g } = current.result;
  const next = structuredClone(foods);
  const list = (next[at.key] ||= []);
  const entry = { id: at.id, dish, calories, protein_g };
  const i = list.findIndex((f) => f.id === at.id);
  if (i < 0) list.push(entry); else list[i] = entry;
  if (!save('ns.food', next)) return;
  foods = next;
  current.saved = at;
}

function removeFood(key, entry) {
  if (!confirm(`Delete ${entry.dish}?`)) return;
  const next = structuredClone(foods);
  next[key] = next[key].filter((f) => f.id !== entry.id);
  if (!next[key].length) delete next[key];
  if (!save('ns.food', next)) return;
  foods = next;
  render();
}

// ---------- Log sheet ----------
// Sets being typed are kept as a draft, so they survive iPhone closing the app between sets.
const clearDraft = () => localStorage.removeItem('ns.draft');
sheet.addEventListener('close', clearDraft);
function reopenDraft() {
  const draft = load('ns.draft', null);
  if (!draft) return;
  const entry = draft.editId && log[draft.day]?.find((e) => e.id === draft.editId);
  const source = draft.editId ? entry : pool().find((e) => e.id === draft.exId);
  if (!source || !Array.isArray(draft.sets)) { clearDraft(); return; }
  day = draft.day;
  month = fromKey(day);
  go('calendar');
  openLog(source, entry || undefined, draft.sets);
}

// source: an exercise from the pool, or a saved entry when editing
function openLog(source, editing, draftSets) {
  const exId = editing ? editing.exId : source.id;
  const info = pool().find((e) => e.id === exId);
  const fields = source.fields;
  const targetDay = day;
  const last = lastTime(exId, targetDay);
  // Start from last time's numbers, so usually only small changes are needed.
  const start = draftSets || (editing ? editing.sets : last?.entry.sets);
  let sets = (start?.length ? start : [{}]).map((s) => ({ ...s }));
  const keepDraft = () => {
    try { localStorage.setItem('ns.draft', JSON.stringify({ day: targetDay, exId, editId: editing?.id, sets })); } catch { /* only a draft */ }
  };

  const error = h('p', { class: 'error', role: 'alert' });
  const rows = h('div', { class: 'stack' });
  const drawRows = () => rows.replaceChildren(...sets.map((set, i) => h('div', { class: 'set' },
    h('b', {}, String(i + 1)),
    fields.map((f) => {
      const input = h('input', { type: 'text', inputmode: f === 'reps' ? 'numeric' : 'decimal', placeholder: '0',
        'aria-label': `Set ${i + 1} ${UNITS[f]}`,
        onfocus: (ev) => ev.target.select(),
        oninput: (ev) => { set[f] = ev.target.value; keepDraft(); } });
      input.value = set[f] ?? '';
      return h('label', {}, input, h('span', {}, UNITS[f]));
    }),
    sets.length > 1 && h('button', { 'aria-label': `Remove set ${i + 1}`, class: 'danger',
      onclick: () => { sets.splice(i, 1); drawRows(); keepDraft(); } }, '✕'))));
  drawRows();

  const commit = () => {
    const clean = [];
    for (const set of sets) {
      const out = {};
      for (const f of fields) {
        const raw = String(set[f] ?? '').trim().replace(',', '.');
        if (raw === '') continue;
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) { error.textContent = `"${set[f]}" is not a number.`; return; }
        if (n > 0) out[f] = n;
      }
      if (Object.keys(out).some((f) => f !== 'kg')) clean.push(out);
      else if (out.kg) { error.textContent = `Fill in the ${UNITS[fields[0]]} too.`; return; }
    }
    if (!clean.length) { error.textContent = 'Fill in at least one set.'; return; }
    const next = structuredClone(log);
    if (editing) next[targetDay].find((e) => e.id === editing.id).sets = clean;
    else (next[targetDay] ||= []).push({ id: crypto.randomUUID(), exId, name: source.name, fields, sets: clean });
    if (!save('ns.log', next)) return;
    log = next;
    sheet.close();
    month = fromKey(targetDay);
    go('calendar');
  };

  const remove = () => {
    if (!confirm(`Delete ${source.name} from this day?`)) return;
    const next = structuredClone(log);
    next[targetDay] = next[targetDay].filter((e) => e.id !== editing.id);
    if (!next[targetDay].length) delete next[targetDay];
    if (!save('ns.log', next)) return;
    log = next;
    sheet.close();
    render();
  };

  const removeCustom = () => {
    if (!confirm(`Remove ${source.name} from your exercises? Saved workouts stay.`)) return;
    const next = custom.filter((e) => e.id !== exId);
    if (!save('ns.custom', next)) return;
    custom = next;
    sheet.close();
    render();
  };

  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' },
      h('h2', {}, source.name),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Cancel')),
    info?.how && h('p', {}, info.how),
    info?.race && h('p', {}, h('span', { class: 'race' }, `Race ${info.race}`)),
    !editing && last && h('p', { class: 'dim' }, `Last time (${dayLabel(last.key)}): ${setsText(last.entry)}`),
    rows,
    h('button', { class: 'secondary', onclick: () => { sets.push({ ...sets.at(-1) }); drawRows(); keepDraft(); } }, 'Add set'),
    error,
    h('button', { class: 'primary', onclick: commit }, editing ? 'Save changes' : `Save to ${dayLabel(targetDay)}`),
    editing && h('button', { class: 'danger', onclick: remove }, 'Delete'),
    !editing && custom.some((e) => e.id === exId) && h('button', { class: 'danger', onclick: removeCustom }, 'Remove from my exercises')));
  sheet.showModal();
}

function openNewExercise() {
  const name = h('input', { type: 'text', maxlength: '60' });
  const partSelect = h('select', {}, PARTS.map((p) => h('option', { selected: p === part }, p)));
  const placeSelect = h('select', {}, [['both', 'Anywhere'], ['gym', 'Gym only'], ['out', 'No gym']]
    .map(([value, label]) => h('option', { value }, label)));
  const checks = Object.keys(UNITS).map((f) => h('input', { type: 'checkbox', value: f, checked: f === 'reps' || f === 'kg' }));
  const error = h('p', { class: 'error', role: 'alert' });

  const commit = () => {
    const fields = checks.filter((c) => c.checked).map((c) => c.value);
    if (!name.value.trim()) { error.textContent = 'Give it a name.'; return; }
    if (!fields.some((f) => f !== 'kg')) { error.textContent = 'Pick at least one thing to track besides kg.'; return; }
    // kg goes last, so sets read "200 m × 20 kg"
    fields.sort((a, b) => (a === 'kg') - (b === 'kg'));
    const next = [...custom, { id: `my-${crypto.randomUUID()}`, name: name.value.trim(), part: partSelect.value, place: placeSelect.value, fields }];
    if (!save('ns.custom', next)) return;
    custom = next;
    part = partSelect.value;
    place = 'all';
    sheet.close();
    render();
  };

  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, 'New exercise'),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Cancel')),
    h('label', { class: 'field' }, 'Name', name),
    h('label', { class: 'field' }, 'Body part', partSelect),
    h('label', { class: 'field' }, 'Where', placeSelect),
    h('div', {}, 'What to track', h('div', { class: 'checks' }, checks.map((c) => h('label', {}, c, UNITS[c.value])))),
    error,
    h('button', { class: 'primary', onclick: commit }, 'Create')));
  sheet.showModal();
}

function openRace() {
  const input = h('input', { type: 'date', min: today() });
  input.value = race || '';
  const error = h('p', { class: 'error', role: 'alert' });
  const store = (value) => {
    if (!save('ns.race', value)) return;
    race = value;
    sheet.close();
    render();
  };
  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, 'Race date'),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Cancel')),
    h('label', { class: 'field' }, 'When is your HYROX?', input),
    error,
    h('button', { class: 'primary', onclick: () => {
      if (!input.value) error.textContent = 'Pick a date.';
      else if (input.value < today()) error.textContent = 'That date has passed. Pick a later one.';
      else store(input.value);
    } }, 'Save'),
    race && h('button', { class: 'danger', onclick: () => store(null) }, 'Remove race date')));
  sheet.showModal();
}

// ---------- Backup ----------
async function exportBackup() {
  const file = new File([JSON.stringify({ app: 'NoShamen', log, custom, foods, race }, null, 1)],
    `noshamen-${today()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const validFields = (f) => Array.isArray(f) && f.length > 0 && f.every((x) => Object.hasOwn(UNITS, x));
const validBackup = (d) => d?.app === 'NoShamen' && d.log && typeof d.log === 'object' && Array.isArray(d.custom)
  && Object.entries(d.log).every(([key, list]) => /^\d{4}-\d\d-\d\d$/.test(key) && Array.isArray(list)
    && list.every((e) => e?.id && e.name && validFields(e.fields) && Array.isArray(e.sets)))
  && d.custom.every((e) => e?.id && e.name && validFields(e.fields))
  && (d.race == null || /^\d{4}-\d\d-\d\d$/.test(d.race))
  && Object.values(d.foods ?? {}).every((list) => Array.isArray(list)
    && list.every((f) => f?.id && f.dish && Number.isFinite(f.calories) && Number.isFinite(f.protein_g)));

async function importBackup(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { /* handled below */ }
  if (!validBackup(data)) { alert("That file isn't a NoShamen backup."); return; }
  if (!confirm(`Replace everything on this phone with this backup (${Object.keys(data.log).length} training days)?`)) return;
  if (!save('ns.log', data.log)) return;
  log = data.log;
  if (save('ns.custom', data.custom)) custom = data.custom;
  // Backups made before food was saved don't have this part
  if (data.foods && save('ns.food', data.foods)) foods = data.foods;
  if (data.race && save('ns.race', data.race)) race = data.race;
  go('calendar');
}

// ---------- Start ----------
$('#tabs').addEventListener('click', (ev) => {
  const next = ev.target.closest('button')?.dataset.tab;
  if (!next) return;
  // Opening Exercises from the tab bar always means "log for today".
  if (next === 'exercises') { day = today(); month = new Date(); }
  go(next);
});

// If the app was left open overnight, move on to the new day.
let openedOn = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || openedOn === today()) return;
  if (day === openedOn && !sheet.open) { day = today(); month = new Date(); }
  openedOn = today();
  if (!sheet.open) render();
});

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.warn);
render();
reopenDraft();
