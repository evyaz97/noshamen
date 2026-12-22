import { EXERCISES, PARTS } from './exercises.js';
import { shrink, estimate } from './food.js';
import { shame } from './shame.js';
import { DEFAULT_RACE, countdown } from './countdown.js';
import { surprise } from './surprise.js';
import { steps, total, clock, toSplits } from './sim.js';
import * as team from './team.js';

// ---------- Saved data (on this phone, and shared with your friend if you connected one: team.js) ----------
// log:    { "2026-12-22": [{ id, exId, name, fields, sets: [{ reps: 10, kg: 40 }] }] }
//         A finished race simulation is an entry that also has sim: { mode, size, splits: [ms, ...] }
// foods:  { "2026-12-22": [{ id, dish, calories, protein_g }] }
// race:   "2027-03-19", or "" if you removed it
// custom: exercises you added yourself, same shape as in exercises.js
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const SHARED = ['ns.log', 'ns.custom', 'ns.food', 'ns.race'];
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); if (SHARED.includes(key)) queueMicrotask(team.changed); return true; }
  catch { alert("Couldn't save: storage is full or blocked."); return false; }
};
let log = load('ns.log', {});
let custom = load('ns.custom', []);
let foods = load('ns.food', {});
let race = load('ns.race', DEFAULT_RACE);
let running = load('ns.sim', null);   // race simulation in progress: { mode, size, start, marks }

// Opening photo, loaded from Red Bull's site. sw.js keeps a copy on the phone and has the same address.
const HERO = 'https://img.redbull.com/images/c_crop,x_1723,y_0,h_2560,w_1440/c_fill,w_1290,h_2293/q_auto:good,f_webp/redbullcom/2025/6/5/xomkobe2gyp50i8z7kj2/joanna-wietrzyk-hyrox-major-hong-kong-2024';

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
  if (entry.sim) return clock(total(entry.sim.splits));
  const texts = entry.sets.map((s) => setText(s, entry.fields));
  return texts.length > 1 && texts.every((t) => t === texts[0])
    ? `${texts.length} sets of ${texts[0]}` : texts.join(', ');
};

// The two people in the app. The friend is null until someone joins.
const me = () => ({ id: 'me', name: team.getTeam()?.name || 'You', log, foods });
const friend = () => { const f = team.getFriend(); return f && { ...f, id: 'friend', foods: f.foods || {} }; };
let who = load('ns.who', 'both');   // whose calendar is on screen: me, friend or both
const shownPeople = () => {
  const f = friend();
  return !f || who === 'me' ? [me()] : who === 'friend' ? [f] : [me(), f];
};
const whoSwitch = () => friend() && h('div', { class: 'segments' },
  [['me', me().name], ['friend', friend().name], ['both', 'Both']].map(([value, label]) =>
    h('button', { 'aria-pressed': String(value === who), onclick: () => { who = value; save('ns.who', who); render(); } }, label)));
const nameTag = (p) => h('span', { class: `who ${p.id}` }, p.name);

const foodTotal = (key, from = foods) => {
  const sum = (f) => (from[key] || []).reduce((n, x) => n + x[f], 0);
  return `~${sum('calories')} calories, ~${sum('protein_g')} g protein`;
};
function trainingDaysThisWeek(log) {
  const d = new Date();
  return Array.from({ length: d.getDay() + 1 }, (_, i) => toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)))
    .filter((key) => log[key]?.length).length;
}

function raceCountdown() {
  const left = race && countdown(race);
  const text = !race ? 'Set your race date'
    : race === today() ? 'Race day. Go!' : 'Race done. Set the next one';
  const unit = (name) => h('span', {}, h('b', { 'data-left': name }), name);
  return h('button', { class: 'countdown', onclick: openRace }, left
    ? [h('span', { class: 'days' }, h('b', { 'data-left': 'days' }), 'days to HYROX'),
       h('span', { class: 'time' }, ['hours', 'mins', 'secs'].map(unit))]
    : h('span', { class: 'message' }, text));
}

function shameOf(person) {
  const { log } = person;
  const last = Object.keys(log).filter((k) => k <= today() && log[k].length).sort().at(-1);
  if (!last) return null;
  const { level, line } = shame(daysBetween(last, today()), daysBetween('2026-01-01', today()) + (person.id === 'me' ? 0 : 1));   // not the same line for both
  return { level, line, days: trainingDaysThisWeek(log) };
}

function shameMeter() {
  const people = [me(), friend()].filter(Boolean).map((p) => ({ p, s: shameOf(p) }));
  if (!people.some(({ s }) => s)) return null;
  const meter = ({ p, s }) => h('div', { class: 'shame', 'data-level': s?.level ?? 0 },
    people.length > 1 && h('b', {}, p.name),
    h('div', { class: 'meter', role: 'img', 'aria-label': s ? `Shame level ${s.level} of 5` : 'No shame level yet' },
      Array.from({ length: 5 }, (_, i) => h('i', { class: s && i < s.level && 'on' }))),
    h('p', {}, s ? s.line : 'Nothing logged yet.'),
    s?.days > 0 && (people.length > 1 || s.level === 0)
      && h('p', { class: 'week' }, `${s.days} training ${s.days === 1 ? 'day' : 'days'} this week`));
  return people.length > 1 ? h('div', { class: 'duo' }, people.map(meter)) : meter(people[0]);
}

const pool = () => [...EXERCISES, ...custom];
function lastTime(exId, before, from = log) {
  for (const key of Object.keys(from).filter((k) => k <= before).sort().reverse()) {
    const entry = from[key].findLast((e) => e.exId === exId);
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
  tick();
  keepAwake();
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
      h('img', { src: HERO, crossorigin: 'anonymous', alt: '' }),
      h('div', { class: 'home-text' },
        raceCountdown(),
        shameMeter(),
        h('button', { class: 'primary', onclick: () => { day = today(); month = new Date(); go('exercises'); } }, 'Log a workout'),
        h('div', { class: 'pair' },
          h('button', { class: 'secondary', onclick: () => go('sim') }, running ? 'Resume race' : 'Race simulation'),
          h('button', { class: 'secondary', onclick: () => go('surprise') }, 'Surprise me'))))];
  },

  surprise: () => [surpriseScreen()],

  sim() { return [running ? simRunning() : simSetup()]; },

  calendar() {
    const y = month.getFullYear(), m = month.getMonth();
    const move = (by) => { month = new Date(y, m + by, 1); render(); };
    const blanks = new Date(y, m, 1).getDay();
    const count = new Date(y, m + 1, 0).getDate();
    const people = shownPeople();

    return [h('div', { class: 'stack' },
      h('div', { class: 'bar' },
        h('h1', {}, month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })),
        h('div', { class: 'arrows' },
          h('button', { 'aria-label': 'Previous month', onclick: () => move(-1) }, '‹'),
          h('button', { 'aria-label': 'Next month', onclick: () => move(1) }, '›'))),
      whoSwitch(),
      h('div', { class: 'card month' },
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('span', {}, d)),
        Array.from({ length: blanks }, () => h('i')),
        Array.from({ length: count }, (_, i) => {
          const key = toKey(new Date(y, m, i + 1));
          const trained = people.filter((p) => p.log[key]?.length);
          return h('button', {
            class: `${key === today() ? 'today' : ''} ${trained.length ? 'done' : ''}`,
            'aria-pressed': String(key === day),
            'aria-label': `${dayLabel(key)}${trained.length ? `, ${people.length > 1 ? `${trained.map((p) => p.name).join(' and ')} trained` : 'trained'}` : ''}`,
            onclick: () => { day = key; render(); },
          }, String(i + 1), trained.length > 0 && h('span', { class: 'dots' }, trained.map((p) => h('i', { class: p.id }))));
        })),
      h('div', { class: 'bar' },
        h('h2', {}, dayLabel(day)),
        (day !== today() || toKey(month).slice(0, 7) !== today().slice(0, 7)) &&
          h('button', { class: 'text', onclick: () => { day = today(); month = new Date(); render(); } }, 'Go to today')),
      people.length > 1
        ? h('div', { class: 'duo' }, people.map((p) => h('div', { class: 'column' }, nameTag(p), dayOf(p))))
        : dayOf(people[0]),
      people[0].id === 'me' && h('button', { class: 'primary', onclick: () => go('exercises') }, 'Add exercise'))];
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
    const key = team.apiKey();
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
        !friend() && foods[today()]?.length > 0 && h('p', { class: 'dim' }, `Today: ${foodTotal(today())}`)),
      friend() && h('div', { class: 'duo' }, [me(), friend()].map((p) => h('div', { class: 'card pad' },
        nameTag(p), h('p', { class: 'dim' }, p.foods[today()]?.length ? `Today: ${foodTotal(today(), p.foods)}` : 'Nothing today')))),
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
    const key = team.apiKey();
    // Not type="password", or iPhone offers to save it as a login
    const input = h('input', { type: 'text', class: 'secret', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', placeholder: 'Paste API key', 'aria-label': 'API key' });
    const restore = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (ev) => importBackup(ev.target.files[0]) });

    return [h('div', { class: 'stack' },
      h('h1', {}, 'Settings'),
      teamCard(),
      h('section', { class: 'card pad stack' },
        h('h2', {}, 'Food pictures'),
        key
          ? h('div', { class: 'bar' },
              h('span', {}, `${key.startsWith('sk-ant') ? 'Claude' : 'Gemini'} key saved`),
              h('button', { class: 'danger', onclick: async () => {
                if (!confirm(friend() ? `Remove the API key? ${friend().name} may be using it too.` : 'Remove the API key?')) return;
                try { await team.removeKey(); } catch (e) { alert(e.message); }
                render();
              } }, 'Remove'))
          : [input,
             h('button', { class: 'primary', onclick: () => {
               const value = input.value.trim();
               if (value) { localStorage.setItem('ns.key', value); team.sync(); render(); } else input.focus();
             } }, 'Save key'),
             h('a', { class: 'link', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Get a free Gemini key')]),
      h('section', { class: 'card pad stack' },
        h('h2', {}, 'Backup'),
        restore,
        h('button', { class: 'secondary', onclick: exportBackup }, 'Save a backup'),
        h('button', { class: 'secondary', onclick: () => restore.click() }, 'Restore a backup')))];
  },
};

// ---------- Training together ----------
function teamCard() {
  const t = team.getTeam();
  const card = (...content) => h('section', { class: 'card pad stack' }, h('h2', {}, 'Train with a friend'), ...content);
  if (!t) {
    const input = h('input', { type: 'text', class: 'secret', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', placeholder: 'Paste team link', 'aria-label': 'Team link' });
    const error = h('p', { class: 'error', role: 'alert' });
    const connect = h('button', { class: 'primary', onclick: async () => {
      if (!input.value.trim()) { input.focus(); return; }
      error.textContent = '';
      connect.disabled = true;
      try { openJoin(await team.look(input.value)); } catch (e) { error.textContent = e.message; }
      connect.disabled = false;
    } }, 'Connect');
    return card(input, error, connect);
  }
  const f = friend();
  return card(
    f ? h('p', {}, nameTag(me()), ' and ', nameTag(f)) : h('p', {}, `You're in, ${t.name}. Now send the link to your friend.`),
    team.getProblem() && h('p', { class: 'error', role: 'status' }, team.getProblem()),
    h('button', { class: f ? 'secondary' : 'primary', onclick: () => shareLink(t.url) }, 'Share the team link'),
    h('button', { class: 'danger', onclick: async () => {
      if (!confirm(`Stop sharing? ${f ? f.name : 'Your friend'} won't see your workouts anymore. Everything stays on this phone.`)) return;
      try { await team.leave(); } catch (e) { alert(e.message); }
      render();
    } }, 'Stop sharing'));
}

async function shareLink(url) {
  if (navigator.share) {
    try { await navigator.share({ text: url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); alert('Link copied.'); } catch { prompt('Copy the team link:', url); }
}

function openJoin({ url, people }) {
  const enter = async (person) => {
    sheet.close();
    await team.join(url, person);
    render();
  };
  const name = h('input', { type: 'text', maxlength: '20', autocomplete: 'off', 'aria-label': 'Your name', placeholder: 'Your name' });
  const error = h('p', { class: 'error', role: 'alert' });
  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, 'Who are you?'),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Cancel')),
    people.map((p) => h('button', { class: 'secondary', onclick: () => {
      if (confirm(`Continue as ${p.name}? Only do this if you are ${p.name}.`)) enter(p);
    } }, `I'm ${p.name}`)),
    people.length < 2 && [
      people.length > 0 && h('p', { class: 'dim' }, 'Or join as someone new:'),
      name, error,
      h('button', { class: 'primary', onclick: () => {
        const value = name.value.trim();
        if (!value) error.textContent = 'Type your name.';
        else if (people.some((p) => p.name.toLowerCase() === value.toLowerCase())) error.textContent = 'That name is taken.';
        else enter({ name: value });
      } }, 'Join')]));
  showSheet();
}

// Another phone of mine had different data: keep everything from both.
function mergeMine(data) {
  const join = (own, other) => {
    const all = structuredClone(own);
    for (const [key, list] of Object.entries(other || {})) {
      const ids = new Set((all[key] || []).map((e) => e.id));
      const extra = list.filter((e) => !ids.has(e.id));
      if (extra.length) all[key] = [...(all[key] || []), ...extra];
    }
    return all;
  };
  const nextLog = join(log, data.log), nextFoods = join(foods, data.foods);
  const nextCustom = [...custom, ...data.custom.filter((e) => !custom.some((c) => c.id === e.id))];
  if (save('ns.log', nextLog)) log = nextLog;
  if (save('ns.food', nextFoods)) foods = nextFoods;
  if (save('ns.custom', nextCustom)) custom = nextCustom;
  if (race === DEFAULT_RACE && typeof data.race === 'string' && save('ns.race', data.race)) race = data.race;
}

// New data arrived. Don't redraw under someone who is typing or has a window open.
let stale = false;
function refresh() {
  if (sheet.open || document.activeElement?.matches('input, select')) { stale = true; return; }
  stale = false;
  if (tab !== 'exercises') render();
}
sheet.addEventListener('close', () => { if (stale) refresh(); });

// What one person did and ate on the selected day. Only your own things can be changed.
function dayOf(person) {
  const mine = person.id === 'me';
  const entries = person.log[day] || [];
  const eaten = person.foods[day] || [];
  const open = (e) => (e.sim ? openResult(e, person) : mine ? openLog(e, e) : openEntry(e, person));
  return [
    entries.length
      ? h('ul', { class: 'card list' }, entries.map((e) => h('li', {},
          h('button', { onclick: () => open(e) },
            h('span', { class: 'name' }, e.name), h('span', { class: 'dim' }, setsText(e))))))
      : !eaten.length && h('p', { class: 'card empty dim' }, 'Nothing logged.'),
    eaten.length > 0 && h('div', {}, h('h2', {}, 'Food'), h('p', { class: 'dim' }, foodTotal(day, person.foods))),
    eaten.length > 0 && h('ul', { class: 'card list' }, eaten.map((f) => h('li', { class: 'row' },
      h('div', {}, h('span', { class: 'name' }, f.dish), h('span', { class: 'dim' }, `~${f.calories} calories, ~${f.protein_g} g protein`)),
      mine && h('button', { class: 'remove', 'aria-label': `Delete ${f.dish}`, onclick: () => removeFood(day, f) }, '✕')))),
  ].filter(Boolean);
}

// A friend's exercise, to look at
function openEntry(entry, person) {
  const own = lastTime(entry.exId, today());
  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, entry.name),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Close')),
    nameTag(person),
    h('ol', { class: 'items' }, entry.sets.map((s, i) => h('li', {}, h('span', {}, `Set ${i + 1}`), h('span', {}, setText(s, entry.fields))))),
    own && h('p', { class: 'dim' }, `Your last time (${dayLabel(own.key)}): ${setsText(own.entry)}`)));
  showSheet();
}

function removeEntry(key, entry) {
  if (!confirm(`Delete ${entry.name} from this day?`)) return;
  const next = structuredClone(log);
  next[key] = next[key].filter((e) => e.id !== entry.id);
  if (!next[key].length) delete next[key];
  if (!save('ns.log', next)) return;
  log = next;
  sheet.close();
  render();
}

// ---------- Surprise workout ----------
// Kept until it's done or the day ends, so closing the app doesn't lose it.
function rollSurprise(mode) {
  const made = { ...surprise(mode), day: today() };
  save('ns.surprise', made);
  return made;
}

function surpriseScreen() {
  let plan = load('ns.surprise', null);
  if (plan?.day !== today()) plan = rollSurprise(plan?.mode || 'gym');
  // Weights come from the last time you did the exercise
  const items = plan.items.map((item) => {
    const info = infoOf(item);
    const kg = info.fields.includes('kg') ? lastTime(item.id, today())?.entry.sets.at(-1).kg : undefined;
    return { ...item, info, kg };
  });
  const roll = (mode) => { rollSurprise(mode); render(); };
  const amount = (i) => (i.unit === 'km' && i.amount < 1 ? `${i.amount * 1000} m` : `${i.amount} ${i.unit}`) + (i.kg ? ` × ${i.kg} kg` : '');

  return h('div', { class: 'stack' },
    h('h1', {}, 'Surprise workout'),
    h('div', { class: 'segments' }, [['gym', 'Gym'], ['out', 'No gym']].map(([value, label]) =>
      h('button', { 'aria-pressed': String(value === plan.mode), onclick: () => { if (value !== plan.mode) roll(value); } }, label))),
    h('h2', {}, plan.rounds > 1 ? `${plan.rounds} rounds` : 'Once through, in order'),
    h('ol', { class: 'card list' }, items.map((i) => h('li', {},
      h('button', { class: 'row', onclick: () => openHow(i.info) },
        h('span', { class: 'name' }, i.info.name), h('span', { class: 'dim' }, amount(i)))))),
    h('button', { class: 'primary', onclick: () => finishSurprise(plan, items) }, 'I did it'),
    h('button', { class: 'secondary', onclick: () => roll(plan.mode) }, 'Give me another one'));
}

function finishSurprise(plan, items) {
  const entries = new Map();   // the same exercise twice becomes one entry with more sets
  for (const { id, amount, unit, kg, info } of items) {
    if (!entries.has(id)) entries.set(id, { id: crypto.randomUUID(), exId: id, name: info.name, fields: info.fields, sets: [] });
    for (let n = 0; n < plan.rounds; n++) entries.get(id).sets.push({ [unit]: amount, ...(kg && { kg }) });
  }
  const next = structuredClone(log);
  (next[today()] ||= []).push(...entries.values());
  if (!save('ns.log', next)) return;
  log = next;
  localStorage.removeItem('ns.surprise');
  day = today();
  month = new Date();
  go('calendar');
}

function openHow(info) {
  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, info.name),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Close')),
    h('p', {}, info.how)));
  showSheet();
}

// ---------- Race simulation ----------
let simMode = 'gym';
let simSize = 'full';
const infoOf = (step) => EXERCISES.find((e) => e.id === step.id);

function bestSim(mode, size, exceptId, from = log) {
  return Object.values(from).flat()
    .filter((e) => e.sim?.mode === mode && e.sim.size === size && e.id !== exceptId)
    .sort((a, b) => total(a.sim.splits) - total(b.sim.splits))[0]?.sim.splits;
}

function setRunning(next) {
  if (!save('ns.sim', next)) return false;
  running = next;
  return true;
}

function simSetup() {
  const pick = (options, current, set) => h('div', { class: 'segments' }, options.map(([value, label]) =>
    h('button', { 'aria-pressed': String(value === current), onclick: () => { set(value); render(); } }, label)));
  const list = steps(simMode, simSize);
  const best = bestSim(simMode, simSize);
  const theirs = friend() && bestSim(simMode, simSize, null, friend().log);
  return h('div', { class: 'stack' },
    h('h1', {}, 'Race simulation'),
    pick([['gym', 'Gym'], ['out', 'No gym']], simMode, (v) => { simMode = v; }),
    pick([['full', 'Full race'], ['half', 'Half race']], simSize, (v) => { simSize = v; }),
    h('p', { class: 'dim' }, `Run ${list[0].amount} before each station. Use a watch or treadmill for the distance.`),
    h('ol', { class: 'card list' }, list.filter((s) => s.id !== 'run').map((s) =>
      h('li', { class: 'row' }, h('span', { class: 'name' }, infoOf(s).name), h('span', { class: 'dim' }, s.amount)))),
    best && h('p', {}, `Your best: ${clock(total(best))}`),
    theirs && h('p', {}, `${friend().name}'s best: ${clock(total(theirs))}`),
    h('button', { class: 'primary', onclick: () => {
      if (setRunning({ mode: simMode, size: simSize, start: Date.now(), marks: [] })) go('sim');
    } }, 'Start'));
}

function simRunning() {
  const list = steps(running.mode, running.size);
  const i = running.marks.length;
  const step = list[i], next = list[i + 1];
  const info = infoOf(step);
  const best = bestSim(running.mode, running.size);
  const theirs = friend() && bestSim(running.mode, running.size, null, friend().log);
  return h('div', { class: 'stack sim' },
    h('div', { class: 'bar' },
      h('button', { class: 'danger', onclick: () => {
        if (confirm('Stop this simulation? It will not be saved.') && setRunning(null)) render();
      } }, 'Stop'),
      h('span', { class: 'dim' }, `${i + 1} of ${list.length}`),
      h('button', { class: 'text', disabled: i === 0, onclick: () => {
        if (setRunning({ ...running, marks: running.marks.slice(0, -1) })) render();
      } }, 'Undo')),
    h('div', { class: 'progress', 'aria-hidden': 'true' }, list.map((_, n) => h('i', { class: n < i ? 'on' : n === i && 'now' }))),
    h('div', {}, h('h1', {}, info.name), h('p', { class: 'amount' }, step.amount)),
    h('p', { id: 'split' }),
    h('p', {}, 'Total ', h('b', { id: 'total' }), best && ` · Best here ${clock(best[i])}`, theirs && ` · ${friend().name} ${clock(theirs[i])}`),
    h('button', { class: 'primary done', onclick: markDone }, next ? 'Done' : 'Finish'),
    h('p', { class: 'dim' }, next ? `Next: ${infoOf(next).name}, ${next.amount}` : 'Last one. Empty the tank.'),
    step.id !== 'run' && h('p', { class: 'dim' }, info.how));
}

function markDone() {
  const now = Date.now();
  // A second tap within 2 seconds is a slip, not a finished station
  if (now - (running.marks.at(-1) ?? running.start) < 2000) return;
  const marks = [...running.marks, now];
  if (marks.length < steps(running.mode, running.size).length) {
    if (setRunning({ ...running, marks })) { render(); scrollTo(0, 0); }
    return;
  }
  const { mode, size, start } = running;
  const splits = toSplits({ start, marks });
  const key = toKey(new Date(start));
  const entry = {
    id: crypto.randomUUID(), exId: 'race-sim',
    name: `Race simulation${size === 'half' ? ', half' : ''}${mode === 'out' ? ', no gym' : ''}`,
    fields: ['min'], sets: [{ min: Math.max(0.1, Math.round(total(splits) / 6000) / 10) }],
    sim: { mode, size, splits },
  };
  const next = structuredClone(log);
  (next[key] ||= []).push(entry);
  if (!save('ns.log', next)) return;
  log = next;
  setRunning(null);
  day = key;
  month = fromKey(key);
  go('calendar');
  openResult(entry);
}

function openResult(entry, person = me()) {
  const { mode, size, splits } = entry.sim;
  const key = day;
  const list = steps(mode, size);
  const sum = total(splits);
  const mine = person.id === 'me';
  const best = bestSim(mode, size, entry.id, person.log);
  // Next to the other person's best race of the same kind
  const other = mine ? friend() : me();
  const theirs = other && bestSim(mode, size, null, other.log);
  // Compare whole seconds, so the difference matches the times on screen
  const seconds = (ms) => Math.floor(ms / 1000) * 1000;
  const diff = best && seconds(sum) - seconds(total(best));
  const whose = mine ? 'Your' : 'Their';
  const runs = total(splits.filter((_, i) => i % 2 === 0));
  sheet.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'bar' }, h('h2', {}, entry.name),
      h('button', { class: 'text', onclick: () => sheet.close() }, 'Close')),
    h('div', {}, h('p', { class: 'result' }, clock(sum)),
      best && h('p', {}, diff < 0 ? `${whose} best, by ${clock(-diff)}` : diff === 0 ? `Same as ${whose.toLowerCase()} best` : `${clock(diff)} behind ${whose.toLowerCase()} best`)),
    h('p', { class: 'dim' }, `Runs ${clock(runs)} · Stations ${clock(sum - runs)}`),
    h('ol', { class: `items ${theirs ? 'versus' : ''}` },
      theirs && h('li', {}, h('span'), nameTag(person), nameTag(other)),
      theirs && h('li', {}, h('b', {}, 'Total'), h('b', {}, clock(sum)), h('b', {}, clock(total(theirs)))),
      list.map((s, i) => h('li', {}, h('span', {}, infoOf(s).name), h('span', {}, clock(splits[i])), theirs && h('span', {}, clock(theirs[i]))))),
    theirs && h('p', { class: 'dim' }, `${other.name}: best race of this kind`),
    mine && h('button', { class: 'danger', onclick: () => removeEntry(key, entry) }, 'Delete')));
  showSheet();
}

function tick() {
  if (tab === 'home') {
    const left = race && countdown(race);
    const slots = document.querySelectorAll('[data-left]');
    if (Boolean(left) !== slots.length > 0) { render(); return; }   // the race just started
    slots.forEach((el) => {
      const n = left[el.dataset.left];
      el.textContent = el.dataset.left === 'days' ? n : pad(n);
    });
    return;
  }
  if (tab !== 'sim' || !running) return;
  const now = Date.now();
  $('#split').textContent = clock(now - (running.marks.at(-1) ?? running.start));
  $('#total').textContent = clock(now - running.start);
}
setInterval(tick, 250);

// Keep the screen on during a simulation, where the phone allows it.
let lock = null;
let asking = false;
async function keepAwake() {
  const wanted = () => tab === 'sim' && running && !document.hidden;
  if (wanted() && !asking && (!lock || lock.released)) {
    asking = true;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed, fine */ }
    asking = false;
  }
  if (!wanted() && lock) { lock.release(); lock = null; }
}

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

// #sheet covers the whole screen and its only child is the visible window. So a tap outside the
// window is a normal tap on #sheet. (iPhone doesn't reliably report taps on a dialog's ::backdrop.)
function showSheet() {
  const panel = sheet.firstElementChild;
  panel.tabIndex = -1;
  sheet.showModal();
  panel.focus({ preventScroll: true });   // otherwise the first button gets focus and an outline
}

// The press has to start outside too, so selecting text and letting go outside doesn't count.
let pressedOutside = false;
sheet.addEventListener('pointerdown', (ev) => { pressedOutside = ev.target === sheet; });
sheet.addEventListener('click', (ev) => {
  if (!pressedOutside || ev.target !== sheet) return;
  if (localStorage.getItem('ns.draft') && !confirm('Close without saving what you typed?')) return;
  sheet.close();
});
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
  const theirs = friend() && lastTime(exId, today(), friend().log);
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
    theirs && h('p', { class: 'dim' }, `${friend().name} (${dayLabel(theirs.key)}): ${setsText(theirs.entry)}`),
    rows,
    h('button', { class: 'secondary', onclick: () => { sets.push({ ...sets.at(-1) }); drawRows(); keepDraft(); } }, 'Add set'),
    error,
    h('button', { class: 'primary', onclick: commit }, editing ? 'Save changes' : `Save to ${dayLabel(targetDay)}`),
    editing && h('button', { class: 'danger', onclick: () => removeEntry(targetDay, editing) }, 'Delete'),
    !editing && custom.some((e) => e.id === exId) && h('button', { class: 'danger', onclick: removeCustom }, 'Remove from my exercises')));
  showSheet();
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
  showSheet();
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
    h('label', { class: 'field' }, 'When is your HYROX? It counts down to 10:00 that day.', input),
    error,
    h('button', { class: 'primary', onclick: () => {
      if (!input.value) error.textContent = 'Pick a date.';
      else if (input.value < today()) error.textContent = 'That date has passed. Pick a later one.';
      else store(input.value);
    } }, 'Save'),
    race && h('button', { class: 'danger', onclick: () => store('') }, 'Remove race date')));
  showSheet();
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
const validSim = (s) => ['gym', 'out'].includes(s.mode) && ['full', 'half'].includes(s.size)
  && Array.isArray(s.splits) && s.splits.length === 16 && s.splits.every(Number.isFinite);
const validBackup = (d) => d?.app === 'NoShamen' && d.log && typeof d.log === 'object' && Array.isArray(d.custom)
  && Object.entries(d.log).every(([key, list]) => /^\d{4}-\d\d-\d\d$/.test(key) && Array.isArray(list)
    && list.every((e) => e?.id && e.name && validFields(e.fields) && Array.isArray(e.sets) && (!e.sim || validSim(e.sim))))
  && d.custom.every((e) => e?.id && e.name && validFields(e.fields))
  && (!d.race || /^\d{4}-\d\d-\d\d$/.test(d.race))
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
  keepAwake();
  if (document.hidden || openedOn === today()) return;
  if (day === openedOn && !sheet.open) { day = today(); month = new Date(); }
  openedOn = today();
  if (!sheet.open) render();
});

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.warn);
if (running) tab = 'sim';
render();
team.start({
  mine: () => ({ app: 'NoShamen', log, custom, foods, race }),
  merge: mergeMine, valid: validBackup, updated: refresh,
});
reopenDraft();
