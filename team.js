// Sharing between two phones, through a small Firebase Realtime Database.
// The team link is the database address plus a long secret. It is typed in Settings and never part of the code.
// Online:  <link>/people/<id> = { name, rev, data: "<everything that person logged, as JSON>" },  <link>/key = Gemini key
// Each phone only writes its own person, and keeps a copy of the friend's data for when there's no internet.
const LINK = /^https:\/\/[a-z0-9.-]+\.(firebasedatabase\.app|firebaseio\.com)\/[\w-]{20,}$/;
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

let team = read('ns.team');       // { url, me, name, revs: [versions this phone wrote], dirty, key }
let friend = read('ns.friend');   // { id, rev, name, log, foods, custom, race }
let hooks;                        // { mine, merge, valid, updated }, from app.js
let problem = '';
let busy = false, again = false, changes = 0, timer;

const store = () => {
  try {
    localStorage.setItem('ns.team', JSON.stringify(team));
    localStorage.setItem('ns.friend', JSON.stringify(friend));
  } catch { problem = 'Storage on this phone is full.'; }
};

export const getTeam = () => team;
export const getFriend = () => friend;
export const getProblem = () => problem;
export const apiKey = () => localStorage.getItem('ns.key') || team?.key || null;

async function call(url, path, options) {
  const [name, query = ''] = path.split('?');
  let res;
  try { res = await fetch(`${url}/${name}.json${query && `?${query}`}`, { ...options, cache: 'no-store', signal: AbortSignal.timeout(15000) }); }
  catch { throw new Error('No connection. It will try again by itself.'); }
  if (res.status === 401 || res.status === 403) throw new Error('The database refused this team link.');
  if (!res.ok) throw new Error(`The database answered with an error (${res.status}).`);
  return res.json();
}
const put = (url, path, value) => call(url, path, { method: 'PUT', body: JSON.stringify(value) });

function unpack(person) {
  try {
    const data = JSON.parse(person.data);
    return hooks.valid(data) ? data : null;
  } catch { return null; }
}

export function start(h) {
  hooks = h;
  setInterval(() => { if (!document.hidden) sync(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  addEventListener('online', sync);
  sync();
}

// Called after every save. Waits a moment, so several saves in a row go up together.
export function changed() {
  if (!team) return;
  changes++;
  team.dirty = true;
  store();
  clearTimeout(timer);
  timer = setTimeout(sync, 800);
}

export async function sync() {
  if (!team) return;
  if (busy) { again = true; return; }
  busy = true;
  const t = team;
  const before = JSON.stringify([friend?.rev, problem, t.key]);
  let merged = false;
  try {
    // My data. A version this phone didn't write came from another device of mine, so combine them.
    const rev = await call(t.url, `people/${t.me}/rev`);
    if (rev && !t.revs.includes(rev)) {
      const data = unpack(await call(t.url, `people/${t.me}`));
      if (team !== t) return;
      if (data) { hooks.merge(data); merged = true; }
      t.revs = [rev, ...t.revs].slice(0, 20);
      t.dirty = true;
      store();
    }
    if (!rev || t.dirty) {
      const seen = changes, next = crypto.randomUUID();
      t.revs = [next, ...t.revs].slice(0, 20);   // saved first, in case the answer gets lost on the way
      store();
      await put(t.url, `people/${t.me}`, { name: t.name, rev: next, data: JSON.stringify(hooks.mine()) });
      if (seen === changes) t.dirty = false;
    }

    // One Gemini key for both
    t.key = await call(t.url, 'key');
    const own = localStorage.getItem('ns.key');
    if (!t.key && own) { await put(t.url, 'key', own); t.key = own; }

    // My friend's data, downloaded only when it changed
    const ids = Object.keys(await call(t.url, 'people?shallow=true') || {});
    const id = ids.find((x) => x !== t.me);
    let other = null;
    if (id) {
      const latest = await call(t.url, `people/${id}/rev`);
      if (friend?.id === id && friend.rev === latest) other = friend;
      else {
        const person = await call(t.url, `people/${id}`);
        const data = person && unpack(person);
        other = data ? { id, rev: person.rev, name: String(person.name).slice(0, 20), ...data } : friend;
      }
    }
    if (team !== t) return;
    friend = other;
    problem = '';
  } catch (e) {
    problem = e.message;
  } finally {
    busy = false;
    if (team === t) store();
    if (merged || before !== JSON.stringify([friend?.rev, problem, team?.key])) hooks.updated();
    if (again) { again = false; sync(); }
  }
}

// Step 1 of joining: check the link and see who is already there.
export async function look(link) {
  const url = link.trim().replace(/\/+$/, '');
  if (!LINK.test(url) && !/^http:\/\/localhost:\d+\/[\w-]{20,}$/.test(url)) throw new Error("That isn't a team link.");
  const ids = Object.keys(await call(url, 'people?shallow=true') || {});
  const people = await Promise.all(ids.map(async (id) => ({ id, name: String(await call(url, `people/${id}/name`)) })));
  return { url, people };
}

// Step 2: be someone who is already there (new phone), or a new person.
export function join(url, { id, name }) {
  team = { url, me: id || crypto.randomUUID(), name, revs: [], dirty: !id, key: null };
  friend = null;
  problem = '';
  store();
  return sync();
}

export async function leave() {
  await put(team.url, `people/${team.me}`, null);
  team = friend = null;
  problem = '';
  localStorage.removeItem('ns.team');
  localStorage.removeItem('ns.friend');
}

export async function removeKey() {
  const own = localStorage.getItem('ns.key');
  if (team?.key && (!own || own === team.key)) {
    await put(team.url, 'key', null);
    team.key = null;
    store();
  }
  localStorage.removeItem('ns.key');
}
