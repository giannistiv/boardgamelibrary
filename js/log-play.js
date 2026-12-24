// ── Log a play: a signed-in person records a play in the app ──
// plays/{id} = { bggId, date, t, d, l, b, c, sc: [{n, s, w, r}], by, at }
// (by: their uid; the database rules let only them, or Στιβ, change it).
// The plays join PLAY_HISTORY like a BGStats import's, so every page counts
// them, unless the same play is there already from a BGStats file (same
// game, day and players): the file's copy wins. Names are saved as the
// players' original names, so a rename in Profile settings follows them.
// Without signal the play is kept on the phone (LP_QUEUE) and shows as
// waiting to send until it goes up; saving one says what it did (js/play-moments.js).

let manualPlaysCache = {};   // id → the play as saved (and any waiting to send: pending)

async function loadManualPlays() {
  try {
    const res = await fetch(`${FIREBASE_DB}/plays.json`);   // on a slow connection the last copy (sw.js); js/live.js brings what changed
    manualPlaysCache = (res.ok && await res.json()) || {};
  } catch (e) {
    manualPlaysCache = {};
  }
  if (typeof liveRemember === 'function') liveRemember('plays', manualPlaysCache);   // as it came (js/live.js)
  for (const it of _lpQueue()) manualPlaysCache[it.key] = { ...it.rec, pending: true };   // logged without signal
}
// After the BGStats plays have merged (boot.js), and again after an upload
// brings more: oldest first, so each pairs with its own BGStats copy.
function mergeManualPlays() {
  for (const id in manualPlaysCache) _lpUnmerge(id);
  Object.keys(manualPlaysCache)
    .sort((x, y) => String(manualPlaysCache[x].t || '').localeCompare(String(manualPlaysCache[y].t || '')))
    .forEach(id => _lpMerge(id, manualPlaysCache[id]));
}
// A logged play hidden because a BGStats file has the same play: that copy,
// so each BGStats play stands in for one logged play only.
const _lpTwin = new Map();      // logged play id → the BGStats play it matched
const _lpTaken = new Set();     // BGStats plays already matched

function _lpEntry(id, p) {
  const sc = (Array.isArray(p.sc) ? p.sc : Object.values(p.sc || {})).filter(s => s && s.n).map(s => {
    const o = { n: NAME_MAP[s.n] || s.n, s: s.s == null ? '' : String(s.s), w: !!s.w };
    if (s.r) o.r = typeof canonRole === 'function' ? canonRole(p.bggId, s.r) : s.r;
    if (s.tm) o.tm = String(s.tm);
    return o;
  });
  // (a time before 6 on its own day is the night after it: plays saved before lpPlayMoment)
  const t = p.t && String(p.t).slice(0, 10) === p.date ? lpPlayMoment(p.date, String(p.t).slice(11, 19)) : p.t || `${p.date} 20:00:00`;
  const e = { date: p.date, t, e: t, sc, mp: id, by: p.by };
  if (p.d) e.d = p.d;
  if (p.b) e.b = p.b;
  if (p.l) e.l = typeof canonLocation === 'function' ? canonLocation(p.l, p.date) : p.l;
  if (p.c) e.c = p.c;
  const x = Array.isArray(p.x) ? p.x : Object.values(p.x || {});
  if (x.length) e.x = x.map(Number);   // the expansions (js/play-extras.js)
  if (p.ss) e.ss = p.ss;               // the score sheet, for the points by category
  if (p.pending) e.pending = true;
  return e;
}
function _lpUnmerge(id) {
  const tw = _lpTwin.get(id);
  if (tw) { _lpTaken.delete(tw); _lpTwin.delete(id); }
  for (const g in PLAY_HISTORY) {
    const i = PLAY_HISTORY[g].findIndex(e => e.mp === id);
    if (i >= 0) PLAY_HISTORY[g].splice(i, 1);
  }
}
function _lpMerge(id, p) {
  _lpUnmerge(id);
  if (!p || !(Number(p.bggId) > 0) || !p.date) return;
  const arr = PLAY_HISTORY[p.bggId] || (PLAY_HISTORY[p.bggId] = []);
  const entry = _lpEntry(id, p);
  // the same play from a BGStats file (samePlay: scores, results, scenarios
  // agree), one not already standing in for another logged play; the nearest
  // in time when several fit. Two games in one evening stay two.
  const when = (x) => Date.parse(String(x.t || x.date).replace(' ', 'T')) || 0;
  const twin = arr.filter(e => !e.mp && !_lpTaken.has(e) && samePlay(e, entry))
    .sort((x, y) => Math.abs(when(x) - when(entry)) - Math.abs(when(y) - when(entry)))[0];
  if (twin) { _lpTaken.add(twin); _lpTwin.set(id, twin); return; }
  arr.push(entry);
}

// Who may change a logged play here: whoever logged it, and Στιβ (the rules decide in the end).
function _lpCanEdit(play) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  return !!(a && play && play.mp && (play.by === a.uid || _acctDisplay(a.player) === ACCT_OWNERS.stiv));
}

// ── Buttons ──
function logPlayBtnHtml(game, where) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a || (game && !(Number(game.bggId) > 0))) return '';   // a play is saved by the game's BGG id
  return `<button type="button" class="lp-open${where ? ' lp-open-' + where : ''}" data-lp-open="${game ? game.bggId : ''}">+ Log a play</button>`;
}
// ↻ on a play you were in: the same game and people again, today.
function logPlayAgainBtnHtml(bggId, idx, play) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  const me = a && _navPlayer();
  if (!me || !(Number(bggId) > 0) || idx < 0 || !play || !play.sc.some(s => s.n === me)) return '';
  return `<button type="button" class="lp-edit lp-again" data-lp-again="${Number(bggId)}|${idx}" title="Log this again" aria-label="Log this again"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/></svg></button>`;
}
function logPlayEditBtnHtml(play) {
  if (!_lpCanEdit(play)) return '';
  return `<button type="button" class="lp-edit" data-lp-edit="${_escapeHtml(play.mp)}" title="Edit this play" aria-label="Edit this play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>`;
}

// ── The form ──
let _lp = null;          // what's being logged: { id, bggId, date, time, d, lenSet, l, b, c, sc: [{n, s, w, r}], roles, gameWon }
let _lpOpen = false;

const _lpPad = (n) => String(n).padStart(2, '0');
function _lpToday() { const d = new Date(); return `${d.getFullYear()}-${_lpPad(d.getMonth() + 1)}-${_lpPad(d.getDate())}`; }
// The day a play counts for: after midnight and before 6 in the morning it's
// still the night before (the user, 28 Nov 2026: "games at 1am logged as the
// previous date").
const LP_NIGHT_ENDS = 6;
function _lpPlayDay() {
  const d = new Date();
  if (d.getHours() < LP_NIGHT_ENDS) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${_lpPad(d.getMonth() + 1)}-${_lpPad(d.getDate())}`;
}
function _lpNextDay(date) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${_lpPad(d.getMonth() + 1)}-${_lpPad(d.getDate())}`;
}
// A play's moment: its day and the time, a time before 6 being the night
// after that day, so a 1 am game sorts after the evening's (Bomb Busters,
// 27 Nov 2026: missions logged at 00:27 and 1:19 sorted before 23:45's).
function lpPlayMoment(date, time) {
  return `${String(time) < `${_lpPad(LP_NIGHT_ENDS)}:00:00` ? _lpNextDay(date) : date} ${time}`;
}

// What was logged here last, by whoever's logging, if it was in the last few
// hours: a new play starts with its people, place and day (the user, 28 Nov
// 2026: "when I log a new play and I just logged a previous one, the people
// and the place is the same").
const LP_SAME_SITTING = 4 * 3600000;
function _lpLastSitting() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) return null;
  let last = null;
  for (const id in manualPlaysCache) {
    const p = manualPlaysCache[id];
    if (!p || p.by !== a.uid || !(Number(p.at) > 0)) continue;
    if (!last || p.at > last.at) last = p;
  }
  return last && Date.now() - last.at < LP_SAME_SITTING ? last : null;
}
function _lpNow() { const d = new Date(); return `${_lpPad(d.getHours())}:${_lpPad(d.getMinutes())}:${_lpPad(d.getSeconds())}`; }

// People the viewer would rather see less of (You → Settings): never among Log
// a play's suggestions (the user, 4 Dec 2026: still shown, only lower), last
// when typing a name finds them, and suggested as usual on a day they've
// played together; the Year in Review leaves them
// out (js/wrapped.js). Kept on this device only (localStorage), never in the
// database or the code.
const LP_LESS_KEY = 'bgl-lp-less';
const _lpCanonN = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
function lpLessList() {
  try { const a = JSON.parse(localStorage.getItem(LP_LESS_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; }
  catch (_) { return []; }
}
function lpLessSave(list) {
  try { localStorage.setItem(LP_LESS_KEY, JSON.stringify([...new Set(list)])); } catch (_) {}
}
function _lpLess() { return new Set(lpLessList().map(_lpCanonN)); }

// The people you play with, most often first; then everyone else.
function _lpPeople() {
  const me = _navPlayer();
  const withMe = new Map(), all = new Map();
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) {
    const mine = p.sc.some(s => s.n === me);
    for (const s of p.sc) {
      if (!s.n || s.n === me || (typeof HIDDEN_PLAYERS !== 'undefined' && HIDDEN_PLAYERS.has(s.n))) continue;
      all.set(s.n, (all.get(s.n) || 0) + 1);
      if (mine) withMe.set(s.n, (withMe.get(s.n) || 0) + 1);
    }
  }
  const less = _lpLess();
  const rank = (n) => (withMe.get(n) || 0) * 1000 + (all.get(n) || 0) - (less.has(_lpCanonN(n)) ? 1e9 : 0);
  return [...all.keys()].sort((a, b) => rank(b) - rank(a));
}
// ── Where ──
// The user, 24 Dec 2026: "some of them may be too specific or redundant to
// other people". Everyone was offered all 37 places anyone had ever played
// at; now it's the ones you've played at, and those of the people at the
// table, ranked for this play the way the people are (_lpSuggest): whoever's
// at the table counts LP_TOGETHER times more, then how lately and how often.
// The ones you'd rather not see are hidden on this device (You → Settings).
const LP_PLACES_HIDE = 'bgl-lp-places-hide';
function lpPlacesHidden() { try { const a = JSON.parse(localStorage.getItem(LP_PLACES_HIDE) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function lpPlacesHide(list) { try { localStorage.setItem(LP_PLACES_HIDE, JSON.stringify([...new Set(list)])); } catch (_) {} }
function _lpPlaces(all) {
  const me = _navPlayer(), now = Date.now();
  const table = new Set((_lp && _lp.sc ? _lp.sc : []).map(p => p.n).filter(n => n && n !== me));
  const score = new Map();
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) {
    if (!p.l || !p.date) continue;
    const mine = (p.sc || []).some(s => s.n === me), together = table.size ? (p.sc || []).filter(s => table.has(s.n)).length : 0;
    if (!mine && !together) continue;
    const gap = Math.max(0, (now - Date.parse(p.date)) / 864e5);
    const w = (Math.exp(-gap / 60) * 4 + Math.exp(-gap / 500)) * (mine ? 1 : 0.15) * Math.pow(LP_TOGETHER, Math.min(3, together));
    const l = p.l.trim();
    score.set(l, (score.get(l) || 0) + w);
  }
  let places = [...score.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  if (!all) { const hide = new Set(lpPlacesHidden()); places = places.filter(l => !hide.has(l)); }
  // Board South only when someone from Board South is at the table (the user, 28 Nov 2026)
  return all || _lpWithBoardSouth() ? places : places.filter(l => l !== LP_BOARD_SOUTH);
}
// Your own place, under one name: "Home" is somewhere else for everyone.
const LP_HOMES = { 'Στιβ': "Stiv's Home", 'Δημητρης': "Dimitri's Home", 'George-Alex': "George Alex's" };
function _lpHome() {
  const me = _navPlayer();
  if (!me) return '';
  return LP_HOMES[typeof _origCanon === 'function' ? _origCanon(me) : me] || `${String(me).split(/\s+/)[0]}'s Home`;
}
// A place as typed, under the name it already has ("george alex" → "George
// Alex's"), so one place doesn't end up as three.
function _lpPlaceName(v) {
  v = String(v || '').trim().replace(/\s+/g, ' ');
  if (!v) return '';
  if (/^(home|my (home|house|place)|σπιτι|σπίτι)$/i.test(v)) return _lpHome() || v;
  // "stivs home", "Stiv’s home" and "stiv home" are all "Stiv's Home"
  const keys = (x) => { const t = String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), bare = (y) => y.replace(/[^\p{L}\p{N}]+/gu, ''); return [bare(t.replace(/[’'`]/g, '')), bare(t.replace(/[’'`]s?(?=\s|$)/g, ''))]; };
  const k = keys(v), known = new Map();
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) if (p.l) { const l = p.l.trim(); known.set(l, (known.get(l) || 0) + 1); }
  const same = [...known.entries()].filter(([l]) => keys(l).some(x => k.includes(x))).sort((a, b) => b[1] - a[1])[0];
  return same ? same[0] : v;
}
// One tap for the usual ones; anywhere else is typed.
function _lpRenderPlaces() {
  const box = document.getElementById('lp-places'), inp = document.getElementById('lp-l');
  if (!box || !inp) return;
  const esc = _escapeHtml, home = _lpHome();
  let list = _lpPlaces();
  // the place nobody chose follows who's at the table, till it's tapped or typed
  if (_lp.placeAuto && list[0]) inp.value = list[0];
  const cur = inp.value.trim();
  if (home && !list.includes(home) && !lpPlacesHidden().includes(home)) list = list.length > 3 ? list : [...list, home];
  const chips = list.slice(0, 5);
  if (cur && !chips.includes(cur)) { chips.unshift(cur); if (chips.length > 5) chips.pop(); }
  box.innerHTML = chips.map(l => `<button type="button" class="lp-place${l === cur ? ' on' : ''}" data-lp-place="${esc(l)}" aria-pressed="${l === cur}">${l === home ? `${esc(l)} <small>yours</small>` : esc(l)}</button>`).join('')
    + `<button type="button" class="lp-place lp-place-else" data-lp-place="" aria-expanded="${!!_lp.placeOpen}">${chips.length ? 'Somewhere else' : 'Type a place'}</button>`;
  const other = document.getElementById('lp-place-other');
  if (other) other.hidden = !_lp.placeOpen;
}
function _lpPickPlace(l) {
  const inp = document.getElementById('lp-l');
  if (!inp) return;
  _lp.placeAuto = false;
  if (l) {   // the one picked again: no place
    inp.value = inp.value.trim() === l ? '' : l;
    _lp.placeOpen = false;
    _lpRenderPlaces();
    _lpRenderSugg();
    return;
  }
  _lp.placeOpen = true;
  _lpRenderPlaces();
  inp.value = '';
  inp.focus();   // they asked to type one
}
const LP_BOARD_SOUTH = 'Board South';
let _lpBsPeople = null;
// The people who've played at Board South, the viewer apart.
function _lpBoardSouthPeople() {
  if (_lpBsPeople) return _lpBsPeople;
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  _lpBsPeople = new Set();
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) {
    if (p.l !== LP_BOARD_SOUTH) continue;
    for (const s of p.sc || []) if (s && s.n) _lpBsPeople.add(canon(s.n));
  }
  return _lpBsPeople;
}
function _lpWithBoardSouth() {
  const me = _navPlayer();
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  const bs = _lpBoardSouthPeople();
  return !!(_lp && (_lp.sc || []).some(p => p && p.n && p.n !== me && bs.has(canon(p.n))));
}

// One tap for the people (the user, 5 Nov 2026: finding them was the slow,
// boring part): the tables you usually play at, a button each, and the people
// you play with as faces. Both are ranked for this play: whoever you played
// with that day first, then this game, this place, and how near the day your
// plays together were. Typing is for anyone else.
// And who's already at the table (the user, 4 Dec 2026: "make these
// recommendations change as I input more players"): a play counts
// LP_TOGETHER times more for each of them it had, so the people they play
// with come up as each one is added; and that day's plays come first only
// if they had one of them.
const LP_TOGETHER = 4;
let _lpCrews = [];   // the tables on show, for their buttons
function _lpSuggest() {
  const me = _navPlayer();
  const hidden = (n) => typeof HIDDEN_PLAYERS !== 'undefined' && HIDDEN_PLAYERS.has(n);
  const inPlay = new Set(_lp.sc.map(p => p.n.toLowerCase()));
  const dateEl = document.getElementById('lp-date'), placeEl = document.getElementById('lp-l');
  const day = (dateEl && dateEl.value) || _lp.date;
  const place = String((placeEl ? placeEl.value : _lp.l) || '').trim().toLowerCase();
  const dayNo = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  const today = dayNo(day);
  const people = new Map(), crews = new Map();
  const less = _lpLess();
  const isLess = (n) => less.has(_lpCanonN(n));
  const meL = String(me || '').toLowerCase();
  const chosen = new Set([...inPlay].filter(n => n && n !== meL));
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) {
    if (!p.date || (me && !p.sc.some(s => s.n === me))) continue;
    const others = p.sc.map(s => s.n).filter(n => n && n !== me && !hidden(n));
    if (!others.length) continue;
    // recent plays count most; this game's and this place's are remembered longer
    const gap = Math.abs(dayNo(p.date) - today);
    const long = Math.exp(-gap / 730);
    const together = chosen.size ? others.filter(n => chosen.has(n.toLowerCase())).length : 0;
    const w = (Math.exp(-gap / 120) + (Number(id) === _lp.bggId ? 8 * long : 0)
      + (place && String(p.l || '').toLowerCase() === place ? 2 * long : 0)
      + (gap === 0 && (!chosen.size || together) ? 1000 : 0)) * Math.pow(LP_TOGETHER, together);
    // the people to see less of: only on a day they played together
    for (const n of others) if (!isLess(n) || gap === 0) people.set(n, (people.get(n) || 0) + w);
    if (others.length < 2 || (gap !== 0 && others.some(isLess))) continue;
    const key = [...new Set(others)].sort().join('\n');
    const c = crews.get(key) || { names: key.split('\n'), score: 0, plays: 0, sameDay: false };
    c.score += w; c.plays++; c.sameDay = c.sameDay || gap === 0;
    crews.set(key, c);
  }
  const outCrews = [...crews.values()]
    .filter(c => c.plays >= 2 || c.sameDay)
    .filter(c => c.names.some(n => !inPlay.has(n.toLowerCase())))
    // with people at the table already: the tables they sit at
    .filter(c => !chosen.size || [...chosen].every(n => c.names.some(x => x.toLowerCase() === n)))
    .sort((a, b) => b.score - a.score).slice(0, 2);
  const outPeople = [...people.entries()].filter(([n]) => !inPlay.has(n.toLowerCase()))
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
  if (me && !inPlay.has(me.toLowerCase())) outPeople.unshift(me);
  return { crews: outCrews, people: outPeople, day };
}
function _lpRenderSugg() {
  if (document.activeElement !== document.getElementById('lp-l')) _lpRenderPlaces();   // the places follow the table too
  const box = document.getElementById('lp-sugg');
  if (!box) return;
  const esc = _escapeHtml;
  const { crews, people, day } = _lpSuggest();
  _lpCrews = crews;
  const face = (n) => `<span class="lp-avatar" aria-hidden="true">${avatarInner(n)}</span>`;
  box.innerHTML = crews.map((c, i) => `<button type="button" class="lp-crew" data-lp-crew="${i}">
      <span class="lp-crew-faces">${c.names.slice(0, 3).map(face).join('')}</span>
      <span class="lp-crew-names"><b>${esc(c.names.length > 4 ? c.names.slice(0, 3).join(', ') + ` +${c.names.length - 3}` : c.names.join(', '))}</b>
        <span>${c.sameDay ? (day === _lpPlayDay() ? 'Earlier today' : 'Same day') : `${c.plays} plays together`}</span></span>
      <span class="lp-crew-add" aria-hidden="true">+</span>
    </button>`).join('')
    + (people.length ? `<div class="lp-who">${people.map(n => `<button type="button" class="lp-who-chip" data-lp-who="${esc(n)}">${face(n)}<span>${esc(n === _navPlayer() ? `${n} (you)` : n)}</span></button>`).join('')}</div>` : '');
  box.hidden = !crews.length && !people.length;
}
function _lpAddNames(names) {
  _lpSyncPlayers();
  for (const n of names) if (!_lp.sc.some(p => p.n.toLowerCase() === n.toLowerCase())) _lp.sc.push({ n, s: '', w: false, r: '' });
  _lpRenderPlayers();
  _lpRenderLen();
  _lpSay('');
}

function logPlayOpen(bggId) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }
  const me = _navPlayer();
  const last = _lpLastSitting();
  const names = last ? (Array.isArray(last.sc) ? last.sc : Object.values(last.sc || {})).map(s => (s && s.n ? NAME_MAP[s.n] || s.n : '')).filter(Boolean) : [];
  if (me && !names.includes(me)) names.unshift(me);
  _lp = { id: null, bggId: Number(bggId) || 0, date: (last && last.date) || _lpPlayDay(), time: _lpNow(), d: '', lenSet: false, l: '', b: '', c: '',
    sc: names.map(n => ({ n, s: '', w: false, r: '', tm: '' })), roles: false, teams: false, gameWon: false, x: [] };
  _lp.l = (last && last.l) || _lpPlaces()[0] || '';
  _lp.placeAuto = !(last && last.l);
  _lpUsualSeats();
  _lpShow();
}
// A play with its game, people, characters and scenario filled in: a
// campaign's next game (js/clank-legacy.js). tab: the game page's tab to go
// back to once it's saved.
function logPlayWith(o) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }
  const roles = o.roles || {};
  // o.won: a co-op's result known already (Magic Maze's timer: escaped or caught)
  const known = typeof o.won === 'boolean';
  const last = _lpLastSitting();
  _lp = { id: null, bggId: Number(o.bggId), date: (last && last.date) || _lpPlayDay(), time: _lpNow(), d: '', lenSet: false, l: '', b: o.b || '', c: o.c || '',
    sc: (o.names || []).map(n => ({ n, s: '', w: known && o.won, r: roles[n] || '', tm: '' })), roles: Object.values(roles).some(Boolean), teams: false,
    gameWon: known && !o.won, winSet: known, x: [], tab: o.tab || '', after: typeof o.after === 'function' ? o.after : null };
  _lp.l = o.l || (last && last.l) || _lpPlaces()[0] || '';
  _lp.placeAuto = !(o.l || (last && last.l));
  _lpUsualSeats();
  _lpShow();
}
// The same game, people, characters, place and scenario as a past play;
// today, and no scores or winners yet.
function logPlayAgain(bggId, idx) {
  const play = (PLAY_HISTORY[bggId] || [])[idx];
  if (!play) return logPlayOpen(bggId);
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }
  const sc = play.sc.filter(s => s && s.n).map(s => ({ n: s.n, s: '', w: false, r: s.r || '', tm: s.tm || '' }));
  const last = _lpLastSitting();
  _lp = { id: null, bggId: Number(bggId), date: (last && last.date) || _lpPlayDay(), time: _lpNow(), d: '', lenSet: false, l: '',
    b: play.b || '', c: '', sc, roles: sc.some(s => s.r), teams: sc.some(s => s.tm), gameWon: false,
    x: typeof playExpansionsOf === 'function' ? playExpansionsOf(Number(bggId), play) : [] };
  _lp.l = play.l || _lpPlaces()[0] || '';
  _lpShow();
}
// Your last few plays, one per game and group: the picks at the top of a new log.
function _lpRecentCombos() {
  const me = _navPlayer();
  if (!me) return [];
  const mine = [];
  for (const id in PLAY_HISTORY) PLAY_HISTORY[id].forEach((p, i) => { if (p.sc.some(s => s.n === me)) mine.push({ id: Number(id), i, p }); });
  mine.sort((x, y) => String(y.p.t || y.p.date).localeCompare(String(x.p.t || x.p.date)));
  const seen = new Set(), out = [];
  for (const m of mine) {
    const key = m.id + '|' + m.p.sc.map(s => s.n).sort().join(',');
    if (seen.has(key) || !findGameByBggId(m.id)) continue;
    seen.add(key);
    out.push(m);
    if (out.length === 3) break;
  }
  return out;
}
function logPlayEdit(id) {
  const p = manualPlaysCache[id];
  if (!p) return;
  const sc = (Array.isArray(p.sc) ? p.sc : Object.values(p.sc || {})).map(s => ({ n: NAME_MAP[s.n] || s.n, s: s.s == null ? '' : String(s.s), w: !!s.w, r: s.r || '', tm: s.tm || '' }));
  _lp = { id, bggId: Number(p.bggId), date: p.date, time: String(p.t || '').slice(11, 19) || _lpNow(), d: p.d || '', lenSet: !!p.d,
    l: p.l || '', b: p.b || '', c: p.c || '', sc, roles: sc.some(s => s.r), teams: sc.some(s => s.tm), gameWon: sc.length > 0 && !sc.some(s => s.w), winSet: true,
    ss: p.ss && typeof scoreSheetUnpack === 'function' ? scoreSheetUnpack(p.ss, sc) : null,
    x: (Array.isArray(p.x) ? p.x : Object.values(p.x || {})).map(Number) };
  _lpShow();
}

function _lpEl() {
  let ov = document.getElementById('lp-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'lp-overlay';
    ov.className = 'acct-overlay lp-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    ov.addEventListener('click', _lpClick);
    ov.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target.id === 'lp-pname') { e.preventDefault(); _lpAddPlayer(); }
      else if (e.target.id === 'lp-gq') { e.preventDefault(); _lpGameSearch(); }
      // Return in a field puts the keyboard away; only Save saves (the user, 28 Nov
      // 2026: a place typed and Return saved the play half-edited, before the day)
      else if (e.target.matches('input:not([type=checkbox]):not([type=radio])')) { e.preventDefault(); e.target.blur(); }
    });
    ov.addEventListener('submit', (e) => { e.preventDefault(); _lpSave(); });
    // tapping an empty character field brings its choices back
    ov.addEventListener('focusin', (e) => { if (e.target.classList.contains('lp-role') && !e.target.value.trim()) _lpRoleChipsFor(e.target); });
    ov.addEventListener('input', (e) => {
      if (e.target.classList.contains('lp-score')) {
        const p = _lp.sc[Number(e.target.closest('.lp-prow').dataset.i)];
        if (p) { p.s = e.target.value.trim(); _lpAutoWinner(); }
        return;
      }
      if (e.target.classList.contains('lp-role')) {   // typed: the one-tap characters step aside; emptied, they're back
        _lpRoleChipsFor(e.target);
        return;
      }
      const n = e.target.closest('[data-sc-num]');
      if (!n) return;
      const v = n.value.trim().replace(',', '.');
      if (/^\d{1,3}(\.\d+)?$/.test(v)) _lp.pick[n.dataset.scNum] = `${n.dataset.word} ${Number(v)}`; else delete _lp.pick[n.dataset.scNum];
      _lp.scenGuessed = false;
      const hint = document.getElementById('lp-scen-hint');
      if (hint) hint.hidden = true;
    });
    ov.addEventListener('change', (e) => {
      if (e.target.id === 'lp-l') { e.target.value = _lpPlaceName(e.target.value); _lpRenderPlaces(); }
      if (e.target.id === 'lp-date' || e.target.id === 'lp-l') { _lpRenderSugg(); return; }
      const s = e.target.closest('[data-sc]');
      if (!s) return;
      if (s.value) _lp.pick[s.dataset.sc] = s.value; else delete _lp.pick[s.dataset.sc];
      _lp.scenGuessed = false;
      _lpRenderScen();
    });
  }
  return ov;
}

// A score sheet left unfinished (js/score-sheet.js), at the top of a new log.
function _lpDraftHtml() {
  const w = !_lp.id && !_lp.ss && typeof scoreSheetDraft === 'function' ? scoreSheetDraft() : null;
  if (!w || (_lp.bggId && _lp.bggId !== w.draft.lp.bggId)) return '';
  const esc = _escapeHtml, id = w.draft.lp.bggId, names = w.names.filter(n => n !== _navPlayer());
  return `<section class="lp-part" id="lp-draft">
          <h3 class="lp-h">Not saved yet</h3>
          <button type="button" class="lp-gpick lp-draft" data-lp="draft">
            <img class="lp-gcover" src="images/${id}.jpg" alt="" onerror="__imgFallback(this, ${id})">
            <span class="lp-gname"><b>${esc(w.game.name)}</b><span>The score sheet you started${w.what ? `, ${w.what}` : ''}${names.length ? ` &middot; with ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` +${names.length - 3}` : ''}` : ''}</span></span>
            <span class="lp-again-ico" aria-hidden="true">&rsaquo;</span>
          </button>
          <button type="button" class="lp-textbtn" data-lp="undraft">Throw it away</button>
        </section>`;
}
function _lpShow() {
  const ov = _lpEl();
  const esc = _escapeHtml;
  ov.innerHTML = `<form class="lp-sheet" novalidate>
      <header class="lp-head">
        <span class="lp-headside"></span>
        <div class="lp-title">${_lp.id ? 'Edit the play' : 'Log a play'}</div>
        <button type="button" class="lp-close" data-lp="close" aria-label="Close">&times;</button>
      </header>
      <div class="lp-body">
        ${_lpDraftHtml()}
        ${!_lp.id && !_lp.bggId && _lpRecentCombos().length ? `<section class="lp-part">
          <h3 class="lp-h">Play it again</h3>
          <div class="lp-again-list">${_lpRecentCombos().map(m => {
            const g = findGameByBggId(m.id);
            const others = m.p.sc.map(s => s.n).filter(n => n !== _navPlayer());
            return `<button type="button" class="lp-gpick" data-lp-again="${m.id}|${m.i}">
              <img class="lp-gcover" src="images/${m.id}.jpg" alt="" loading="lazy" onerror="__imgFallback(this, ${m.id})">
              <span class="lp-gname"><b>${esc(g.name)}</b><span>${others.length ? 'with ' + esc(others.slice(0, 3).join(', ')) + (others.length > 3 ? ` +${others.length - 3}` : '') : 'solo'} &middot; ${_fmtDateShort(m.p.date)}</span></span>
              <span class="lp-again-ico" aria-hidden="true">&#8635;</span>
            </button>`;
          }).join('')}</div>
        </section>` : ''}
        <section class="lp-part">
          <h3 class="lp-h">Game</h3>
          <div id="lp-game"></div>
          <div id="lp-handoff"></div>
          <div id="lp-exp" class="lp-exp" hidden></div>
        </section>
        <section class="lp-part" id="lp-scen-part" hidden>
          <h3 class="lp-h">Scenario</h3>
          <div id="lp-scen" class="lp-scen"></div>
          <div class="lp-hint" id="lp-scen-hint" hidden>The next one for you, from your plays so far.</div>
        </section>
        <section class="lp-part">
          <h3 class="lp-h">When and where</h3>
          <label class="lp-field"><span>Day</span><input class="lp-input" type="date" id="lp-date" value="${esc(_lp.date)}" max="${_lpToday()}" required></label>
          <div class="lp-field"><span id="lp-l-label">Where</span>
            <div id="lp-places" class="lp-places" role="group" aria-labelledby="lp-l-label"></div>
            <div id="lp-place-other" hidden><input class="lp-input" id="lp-l" value="${esc(_lp.l)}" maxlength="80" placeholder="Somebody's home, a café…" aria-labelledby="lp-l-label" enterkeyhint="done"></div>
          </div>
          <div id="lp-len" class="lp-len"></div>
        </section>
        <section class="lp-part">
          <div class="lp-hrow"><h3 class="lp-h">Players</h3><span class="lp-hbtns" id="lp-hbtns"></span></div>
          <div id="lp-ssbtn" class="lp-ssrow" hidden></div>
          <div class="lp-all">
            <button type="button" class="lp-chip" data-lp="allwon"><span aria-hidden="true">&#9733;</span> Everyone won</button>
            <button type="button" class="lp-chip" data-lp="alllost"><span aria-hidden="true">&#9760;&#65038;</span> Everyone lost</button>
          </div>
          <div id="lp-players" class="lp-players"></div>
          <div id="lp-sugg" class="lp-sugg" hidden></div>
          <div class="lp-addp">
            <input class="lp-input" id="lp-pname" placeholder="Add a player" maxlength="60" enterkeyhint="done">
            <button type="button" class="lp-btn" data-lp="addp">Add</button>
          </div>
          <div class="lp-hint">Tap &#9733; for each winner.</div>
        </section>
        <details class="lp-part lp-more"${_lp.b || _lp.c ? ' open' : ''}>
          <summary class="lp-h" id="lp-more-h">Scenario and notes</summary>
          <label class="lp-field"><span id="lp-b-label">Scenario, map or variant</span><input class="lp-input" id="lp-b" value="${esc(_lp.b)}" maxlength="300" autocomplete="off"></label>
          <label class="lp-field"><span>Notes</span><textarea class="lp-input" id="lp-c" rows="3" maxlength="1000">${esc(_lp.c)}</textarea></label>
        </details>
        ${_lp.id ? '<button type="button" class="lp-textbtn lp-del" data-lp="delete">Delete this play</button>' : ''}
      </div>
      <footer class="lp-foot">
        <div class="acct-msg lp-msg" id="lp-msg" hidden></div>
        <button type="submit" class="lp-save">${_lp.id ? 'Save the changes' : 'Save the play'}</button>
      </footer>
    </form>`;
  _lpRenderGame();
  _lpRenderPlayers();
  _lpRenderLen();
  if (typeof comboAttach === 'function') {
    comboAttach(document.getElementById('lp-pname'), {
      options: () => { const inPlay = new Set(_lp.sc.map(p => p.n)); return _lpPeople().filter(n => !inPlay.has(n)); },
      onPick: () => _lpAddPlayer(),
    });
    comboAttach(document.getElementById('lp-l'), { options: () => _lpPlaces(), add: 'Add', onPick: (v) => {
      document.getElementById('lp-l').value = _lpPlaceName(v);
      _lp.placeAuto = false; _lp.placeOpen = false;
      _lpRenderPlaces();
      _lpRenderSugg();
    } });
  }
  if (!_lpOpen) {
    _lpOpen = true;
    ov.classList.add('open');
    ov._navClose = _lpClose;
    if (typeof navOverlayOpened === 'function') navOverlayOpened('lp');
  }
  const body = ov.querySelector('.lp-body');
  if (body) body.scrollTop = 0;
}
function _lpClose() {
  const ov = document.getElementById('lp-overlay');
  if (!ov || !_lpOpen) return;
  _lpOpen = false;
  if (typeof scoreSheetEnd === 'function') scoreSheetEnd();   // a sheet counted together is over
  ov.classList.remove('open');
  ov._navClose = null;
  if (typeof navOverlayClosed === 'function') navOverlayClosed('lp');
}

// The game: the one picked, or a search for one (run by the Search button).
let _lpPicked = null;   // the game picked from the search, while the site may not know it yet
function _lpRenderGame() {
  const box = document.getElementById('lp-game');
  if (!box) return;
  const esc = _escapeHtml;
  if (_lp.fitFor !== _lp.bggId) _lpApplyFit();
  _lpRenderHeadBtns();
  _lpRenderHandoff();
  _lpRenderSugg();   // the people who play this game come up
  _lpRenderSheetBtn();
  _lpRenderExp();
  if (_lp.bggId) {
    const g = findGameByBggId(_lp.bggId) || (_lpPicked && _lpPicked.id === _lp.bggId ? _lpPicked : { name: `Game #${_lp.bggId}` });
    const sub = [g.year, g.players ? `${g.players} players` : ''].filter(Boolean).join(' &middot; ');
    box.innerHTML = `<div class="lp-gamecard">
        <img class="lp-gcover" src="images/${_lp.bggId}.jpg" alt="" data-img="${esc(g.urlImage || g.img || '')}" onerror="__myLibImg(this)">
        <div class="lp-gname"><b>${esc(g.name)}</b>${sub ? `<span>${sub}</span>` : ''}</div>
        <button type="button" class="lp-textbtn" data-lp="game">Change</button>
      </div>`;
    _lpRenderScen();
    return;
  }
  _lpRenderScen();
  box.innerHTML = `<div class="lp-gsearch">
      <input type="search" class="lp-input" id="lp-gq" placeholder="A game's name" autocomplete="off" enterkeyhint="search">
      <button type="button" class="lp-btn lp-btn-main" data-lp="gsearch">Search</button>
    </div>
    <div class="lp-hint" id="lp-ghint"></div>
    <div class="lp-gresults" id="lp-gresults"></div>`;
  _lpGameList(null);
  if (typeof _loadHot === 'function' && (typeof _hot === 'undefined' || !_hot)) _loadHot().catch(() => {});
}
// The scenario: lists, for a game that has a fixed set of them
// (js/scenarios.js); anything else goes in the box under "Scenario and notes".
function _lpRenderScen() {
  const part = document.getElementById('lp-scen-part'), box = document.getElementById('lp-scen');
  const bIn = document.getElementById('lp-b'), bLabel = document.getElementById('lp-b-label');
  if (!part || !box) return;
  const cfg = _lp.bggId && typeof scenarioPicker === 'function' ? scenarioPicker(_lp.bggId) : null;
  if (_lp.scenFor !== _lp.bggId) {   // another game: what was written so far, read for this one
    const typed = bIn ? bIn.value : _lp.b;
    const raw = _lp.scenCfg ? scenarioCompose(_lp.scenCfg, _lp.pick || {}, typed) : typed;
    const p = cfg ? scenarioParse(cfg, raw) : { vals: {}, rest: raw };
    const guess = cfg && !raw && !_lp.id ? scenarioGuess(_lp.bggId, _navPlayer()) : null;
    if (guess) Object.assign(p.vals, guess);
    Object.assign(_lp, { pick: p.vals, scenFor: _lp.bggId, scenCfg: cfg, scenGuessed: !!guess });
    if (bIn) bIn.value = p.rest;
    const more = document.querySelector('#lp-overlay .lp-more');
    if (more && cfg) more.open = !!(p.rest || _lp.c);
  }
  part.hidden = !cfg;
  if (bLabel) bLabel.textContent = cfg ? 'Anything else (a variant, modules…)' : 'Scenario, map or variant';
  const moreH = document.getElementById('lp-more-h');
  if (moreH) moreH.textContent = cfg ? 'Variant and notes' : 'Scenario and notes';
  const hint = document.getElementById('lp-scen-hint');
  if (hint) hint.hidden = !(cfg && _lp.scenGuessed);
  if (!cfg) { box.innerHTML = ''; return; }
  const esc = _escapeHtml;
  box.innerHTML = cfg.fields.filter(f => !f.show || f.show(_lp.pick)).map(f => {
    if (f.num) {   // the word, and the number to fill in
      const n = (String(_lp.pick[f.key] || '').match(/(\d+(?:\.\d+)?)$/) || [])[1] || '';
      return `<label class="lp-field"><span class="lp-num"><span class="lp-num-word">${esc(f.num)}</span>
          <input class="lp-input" data-sc-num="${f.key}" data-word="${esc(f.num)}" value="${esc(n)}" inputmode="decimal" maxlength="6" autocomplete="off" placeholder="No."></span></label>`;
    }
    const opts = f.options(_lp.pick);
    // a pick this list no longer has (another airport's difficulty) goes; a single choice is made
    if (_lp.pick[f.key] && !opts.some(o => o[0] === _lp.pick[f.key])) delete _lp.pick[f.key];
    if (!_lp.pick[f.key] && !f.optional && opts.length === 1) _lp.pick[f.key] = opts[0][0];
    let html = '', group = null;
    for (const [v, text, g] of opts) {
      if ((g || null) !== group) { html += `${group ? '</optgroup>' : ''}${g ? `<optgroup label="${esc(g)}">` : ''}`; group = g || null; }
      html += `<option value="${esc(v)}"${_lp.pick[f.key] === v ? ' selected' : ''}>${esc(text)}</option>`;
    }
    if (group) html += '</optgroup>';
    const sel = `<select class="lp-input" data-sc="${f.key}">
        <option value="">${esc(f.optional ? f.none || 'None' : 'Pick…')}</option>${html}</select>`;
    // a field that can be left to chance (Toy Battle's Terrain): the dice next to it
    return `<label class="lp-field"><span>${esc(f.label)}</span>${f.random
      ? `<span class="lp-sc-row">${f.preview && _lp.pick[f.key] && f.preview(_lp.pick[f.key]) ? `<img class="lp-sc-img" src="${esc(f.preview(_lp.pick[f.key]))}" alt="">` : ''}${sel}<button type="button" class="lp-dice" data-sc-rand="${f.key}" aria-label="A random ${esc(f.label.toLowerCase())}" title="A random one">&#127922;</button></span>` : sel}</label>`;
  }).join('');
}

// Your games and the games you've played lately: what's shown before a search.
function _lpRecentGames() {
  const me = _navPlayer();
  const recent = [];
  for (const id in PLAY_HISTORY) {
    const last = PLAY_HISTORY[id].find(p => p.sc.some(s => s.n === me));
    if (last) recent.push([Number(id), last.t || last.date]);
  }
  recent.sort((a, b) => b[1].localeCompare(a[1]));
  const mine = typeof myLibIds === 'function' ? myLibIds() : [];
  // the games you played lately first, then the rest of your games
  const ids = [...new Set([...recent.map(r => r[0]), ...mine])].slice(0, 12);
  const idx = new Map(_myLibIndex().map(g => [g.id, g]));
  return ids.map(id => idx.get(id)).filter(Boolean);
}
function _lpGameSearch() {
  const q = ((document.getElementById('lp-gq') || {}).value || '').trim();
  const input = document.getElementById('lp-gq');
  if (input) input.blur();
  _lpGameList(q || null);
}
let _lpList = [], _lpSeq = 0;   // the games on show, and which search they came from
function _lpGameList(q) {
  if (!q) { _lpShowGames(_lpRecentGames(), _lpRecentGames().length ? 'Your games and the ones you played lately:' : 'Type a game\'s name and tap Search.'); return; }
  const seq = ++_lpSeq;
  searchGames(q, (list, state) => { if (seq === _lpSeq) _lpShowGames(list, searchHint(q, list, state)); });
}
function _lpShowGames(list, hintText) {
  const box = document.getElementById('lp-gresults');
  const hint = document.getElementById('lp-ghint');
  if (!box) return;
  _lpList = list;
  if (hint) hint.textContent = hintText;
  box.innerHTML = list.slice(0, 40).map(g => `<button type="button" class="lp-gpick" data-lp-game="${g.id}">
      <img class="lp-gcover" src="images/${g.id}.jpg" alt="" loading="lazy" data-img="${_escapeHtml(g.img || '')}" onerror="__myLibImg(this)">
      <span class="lp-gname"><b>${_escapeHtml(g.name)}</b><span>${gameRowMeta(g)}</span></span>
    </button>`).join('');
}

// The length: worked out like every play without one (BGG's time, the
// players, first plays), unless you set it.
function _lpEstimate() {
  if (!_lp.bggId || !_lp.sc.length || typeof _ptEstimate !== 'function') return 0;
  // a game just picked from BoardGameGeek isn't saved yet: its players and time come with the pick
  const picked = _lpPicked && _lpPicked.id === _lp.bggId ? _lpPicked : {};
  const game = findGameByBggId(_lp.bggId) || { bggId: _lp.bggId, players: picked.players || '', playTime: picked.time || picked.playTime || '' };
  const before = new Set();
  const others = (PLAY_HISTORY[_lp.bggId] || []).filter(p => p.mp !== _lp.id);
  for (const p of others) for (const s of p.sc) before.add(s.n);
  const date = (document.getElementById('lp-date') || {}).value || _lp.date;
  try {
    const e = _ptEstimate(game, { sc: _lp.sc, d: 0 }, _lp.sc.filter(s => !before.has(s.n)).length, others.some(p => p.date === date));
    return Math.round(e.est || 0);
  } catch (_) { return 0; }
}
function _lpRenderLen() {
  const box = document.getElementById('lp-len');
  if (!box) return;
  if (_lp.lenSet) {
    box.innerHTML = `<span class="lp-lenico" aria-hidden="true">&#9201;&#65038;</span>
      <input class="lp-input lp-mins" type="number" id="lp-d" value="${_escapeHtml(String(_lp.d || ''))}" min="1" max="10000" inputmode="numeric" placeholder="${_lpEstimate() || ''}" aria-label="Length in minutes"><span class="lp-lentext">minutes</span>
      <button type="button" class="lp-textbtn" data-lp="lenauto">Work it out</button>`;
    return;
  }
  const est = _lpEstimate();
  box.innerHTML = `<span class="lp-lenico" aria-hidden="true">&#9201;&#65038;</span>
    <span class="lp-lentext">${est ? `About <b>${fmtPlayTime(est)}</b>, from BGG's time and who played` : 'The length is worked out once the game and players are in'}</span>
    <button type="button" class="lp-textbtn" data-lp="lenset">Set it</button>`;
}

function _lpSyncPlayers() {
  document.querySelectorAll('#lp-players .lp-prow').forEach(row => {
    const p = _lp.sc[Number(row.dataset.i)];
    if (!p) return;
    const sIn = row.querySelector('.lp-score');
    if (sIn) p.s = sIn.value.trim();
    const r = row.querySelector('.lp-role');
    if (r) p.r = r.value.trim();
  });
  const d = document.getElementById('lp-d');
  if (d) _lp.d = d.value;
}
function _lpRenderPlayers() {
  const box = document.getElementById('lp-players');
  if (!box) return;
  const esc = _escapeHtml;
  const lost = _lp.gameWon && _lp.sc.length && !_lp.sc.some(p => p.w);
  const st = STORYTELLER_GAMES.get(Number(_lp.bggId));   // a seat that neither wins nor loses
  // the winner: a star by the name (the user, 15 Nov 2026: "Winner?" was too long)
  box.innerHTML = (_lp.sc.map((p, i) => `<div class="lp-prow${p.w ? ' won' : ''}" data-i="${i}">
      <div class="lp-pmain">
        <span class="lp-avatar" aria-hidden="true">${avatarInner(p.n)}</span>
        <span class="lp-pn">${esc(p.n)}</span>
        ${st && isNoResultSeat(p) ? '' : `<button type="button" class="lp-star${p.w ? ' on' : ''}" data-lp-win="${i}" aria-pressed="${p.w}" aria-label="${esc(p.n)} won" title="${p.w ? 'Won' : 'Tap if they won'}">&#9733;</button>`}
        <button type="button" class="lp-x" data-lp-del="${i}" aria-label="Remove ${esc(p.n)}">&times;</button>
      </div>
      ${_lp.scores === false && !st ? '' : `<div class="lp-pscore">
        ${_lp.scores === false ? '' : `<input class="lp-input lp-score" value="${esc(p.s)}" placeholder="Score" maxlength="40" inputmode="decimal" aria-label="${esc(p.n)}'s score">`}
        ${st ? `<button type="button" class="lp-win lp-st${isNoResultSeat(p) ? ' on' : ''}" data-lp-st="${i}" aria-pressed="${isNoResultSeat(p)}" title="Plays, but neither wins nor loses">${esc(st)}</button>` : ''}
      </div>`}
      ${_lp.teams ? `<div class="lp-teams">${_lpTeamNos().map(t => `<button type="button" class="lp-tchip${String(p.tm) === t ? ' on' : ''}" data-lp-team="${i}|${t}" aria-pressed="${String(p.tm) === t}">Team ${t}</button>`).join('')}</div>` : ''}
      ${_lp.roles ? `<input class="lp-input lp-role" value="${esc(p.r || '')}" placeholder="Character, faction, colour…" maxlength="120" aria-label="${esc(p.n)}'s character">${_lpRoleChips(i)}` : ''}
    </div>`).join('') || '<div class="lp-hint">Add the players below.</div>')
    + (lost ? '<div class="lp-gamewon">&#9760;&#65038; The game won</div>' : '')
    + (_lpRoleDeck() && _lp.sc.length ? `<button type="button" class="lp-textbtn lp-deal" data-lp-deal>&#127922; ${_lp.sc.some(p => p.r && !isNoResultSeat(p)) ? `Deal the ${_lpRoleDeck().what} again` : `Random ${_lpRoleDeck().what}`}</button>` : '');
  _lpRenderSugg();
  _lpRenderSheetBtn();
  if (_lp.bggId) _lpAutoWinner();   // a player gone or added: the stars follow the scores
}
// Characters dealt at random (the user, 7 Dec 2026: 7 Wonders Architects,
// then "the other games too, but not those that need a combination of fields
// (Marvel Champions)"): a 🎲 under the players gives each a different one.
// The list: a game's own, written out here when it's known whole (most
// boxes); otherwise the characters it's been played with here, one each.
// Left out: a character made of several picks (hero and aspect, two
// factions…: a "／" in it), the campaigns that keep a character from game to
// game, and the games whose roles are secret.
const LP_ROLE_DECKS = {
  346703: { what: 'wonders', list: () => (typeof W7A_WONDERS !== 'undefined' ? W7A_WONDERS.map(w => w[0]) : []) },   // 7 Wonders Architects
  338960: { list: ['The Ironclad', 'The Silent', 'The Defect', 'The Watcher'] },                                      // Slay the Spire
  307305: { what: 'heroines', list: () => (typeof BULLET_HEROINES !== 'undefined' ? BULLET_HEROINES : []) },          // Bullet♥︎ (every box's heroines)
  343844: { what: 'heroines', list: () => (typeof BULLET_HEROINES !== 'undefined' ? BULLET_HEROINES : []) },          // Bullet★
  373106: { what: 'seats', list: ['Pilot', 'Co-Pilot'] },                                                             // Sky Team
  30549: { what: 'roles', list: ['Contingency Planner', 'Dispatcher', 'Medic', 'Operations Expert', 'Quarantine Specialist', 'Researcher', 'Scientist'] },   // Pandemic
  348220: { what: 'classes', list: ['Driller', 'Engineer', 'Gunner', 'Scout'] },                                       // Deep Rock Galactic
  209010: { what: 'champions', list: ['Corki', 'Heimerdinger', 'Tristana', 'Ziggs'] },                                // Mechs vs. Minions
  199042: { what: 'heroes', list: ['Harry Potter', 'Ron Weasley', 'Hermione Granger', 'Neville Longbottom'] },        // Harry Potter: Hogwarts Battle
  12333: { what: 'sides', list: ['USA', 'Soviet Union'] },                                                            // Twilight Struggle
  421006: { what: 'sides', list: ['Free People', 'Sauron'] },                                                         // LotR: Duel for Middle-earth
  374173: { what: 'sides', list: ['Empire', 'Rebels'] },                                                              // Star Wars: The Deckbuilding Game
  374595: { what: 'sides', list: ['Shark', 'Octopus'] },                                                              // Kelp: Shark vs Octopus
  274364: { what: 'sides', list: ['Nixon Administration', 'Washington Post Journalist'] },                           // Watergate
  233078: { what: 'factions', list: ['The Arborec', 'The Barony of Letnev', 'The Clan of Saar', 'The Embers of Muaat', 'The Emirates of Hacan',
    'The Federation of Sol', 'The Ghosts of Creuss', 'The L1Z1X Mindnet', 'The Mentak Coalition', 'The Naalu Collective', 'The Nekro Virus',
    "Sardakk N'orr", 'The Universities of Jol-Nar', 'The Winnu', 'The Xxcha Kingdom', 'The Yin Brotherhood', 'The Yssaril Tribes',
    'The Argent Flight', 'The Empyrean', 'The Mahact Gene-Sorcerers', 'The Naaz-Rokha Alliance', 'The Nomad', 'The Titans of Ul', "The Vuil'raith Cabal"] },   // Twilight Imperium 4 + Prophecy of Kings
};
// what the button calls them, for a list taken from the plays
const LP_ROLE_WHAT = { 162886: 'spirits', 256382: 'villains', 361545: 'factions', 216132: 'clans', 270844: 'clans', 331106: 'schools',
  62219: 'species', 316554: 'leaders', 312484: 'leaders', 321608: 'classes', 360899: 'sides', 403150: 'powers', 175155: 'factions' };
const LP_ROLE_SKIP = new Set([
  295770, 291457, 393672, 161936, 245655, 266507, 241451, 390092, 280794, 205637, 359609, 358320, 365670, 180263,
  285192, 268504, 251661, 262201, 403495, 340325,   // campaigns: a character kept from game to game
  240980, 3955, 143741, 37111, 284653, 218074, 291847, 402276,   // secret roles, or one against the rest
]);
const _lpDeckCache = {};
function _lpRoleDeck() {
  const id = Number(_lp && _lp.bggId);
  if (!id || LP_ROLE_SKIP.has(id)) return null;
  const own = LP_ROLE_DECKS[id];
  if (own) {
    const list = typeof own.list === 'function' ? own.list() : own.list;
    return list.length ? { what: own.what || 'characters', list } : null;
  }
  if (_lpDeckCache[id] && _lpDeckCache[id].n === (PLAY_HISTORY[id] || []).length) return _lpDeckCache[id].deck;
  const st = STORYTELLER_GAMES.get(id);
  const by = new Map();   // spelling → times played
  let seats = 0, combos = 0;
  for (const p of PLAY_HISTORY[id] || []) for (const s of p.sc || []) {
    const r = String((s && s.r) || '').trim();
    if (!r || r === st) continue;
    seats++;
    if (/[／/+&]/.test(r)) { combos++; continue; }
    by.set(r, (by.get(r) || 0) + 1);
  }
  // one character however it was typed: "Panuk" and "Panuk Clan", "Mist" and "Myst"
  const key = (r) => r.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(the|clan|of)\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
  const near = (a, b) => {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const ra = a.slice(i), rb = b.slice(i);
    return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1);
  };
  const groups = [];   // { k, n, spell: {name: n} }
  for (const [r, n] of [...by.entries()].sort((a, b) => b[1] - a[1])) {
    const k = key(r), g = groups.find(x => near(x.k, k));
    if (g) { g.n += n; g.spell[r] = n; } else groups.push({ k, n, spell: { [r]: n } });
  }
  const list = groups.sort((a, b) => b.n - a.n)
    .map(e => Object.entries(e.spell).sort((a, b) => b[1] - a[1] || (/[A-Z]/.test(b[0][0]) ? 1 : 0) - (/[A-Z]/.test(a[0][0]) ? 1 : 0))[0][0]);
  const deck = seats >= 4 && list.length >= 2 && combos <= seats * 0.2 ? { what: LP_ROLE_WHAT[id] || 'characters', list } : null;
  _lpDeckCache[id] = { n: (PLAY_HISTORY[id] || []).length, deck };
  return deck;
}
function _lpDealRoles() {
  const d = _lpRoleDeck();
  if (!d) return;
  _lpSyncPlayers();
  const deck = d.list.slice();
  const rnd = (n) => { const a = new Uint32Array(1); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : (a[0] = Math.random() * 2 ** 32); return a[0] % n; };
  for (let i = deck.length - 1; i > 0; i--) { const j = rnd(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let k = 0;
  for (const p of _lp.sc) if (!isNoResultSeat(p)) p.r = deck[k++ % deck.length];
  _lp.roles = true;
  const rb = document.querySelector('#lp-overlay [data-lp="roles"]');
  if (rb) rb.textContent = 'Hide characters';
  _lpRenderPlayers();
}
// Characters in one tap (the user, 6 Nov 2026): the ones this game has been
// played with, the player's own most used first, then everyone's; a character
// someone else in the play has already is left out.
function _lpRoleChips(i) {
  const p = _lp.sc[i];
  if (!p || p.r || !_lp.bggId) return '';
  const st = STORYTELLER_GAMES.get(Number(_lp.bggId));
  const all = new Map(), theirs = new Map();
  for (const q of PLAY_HISTORY[_lp.bggId] || []) {
    for (const s of q.sc || []) {
      const r = String((s && s.r) || '').trim();
      if (!r || r === st) continue;
      all.set(r, (all.get(r) || 0) + 1);
      if (s.n === p.n) theirs.set(r, (theirs.get(r) || 0) + 1);
    }
  }
  const taken = new Set(_lp.sc.map(q => q.r).filter(Boolean));
  const list = [...all.keys()].filter(r => !taken.has(r))
    .sort((a, b) => (theirs.get(b) || 0) - (theirs.get(a) || 0) || all.get(b) - all.get(a)).slice(0, 12);
  return list.length ? `<div class="lp-rchips">${list.map(r => `<button type="button" class="lp-rchip" data-lp-role="${i}" data-role="${_escapeHtml(r)}">${_escapeHtml(r)}</button>`).join('')}</div>` : '';
}
// A character field's choices: hidden while something's typed in it, back
// when it's emptied or tapped empty (the user, 29 Nov 2026: a choice removed
// and the field tapped again should offer the choices again).
function _lpRoleChipsFor(input) {
  const row = input && input.closest('.lp-prow');
  const p = row && _lp && _lp.sc[Number(row.dataset.i)];
  if (!p) return;
  const typed = input.value.trim();
  let chips = input.parentElement.querySelector('.lp-rchips');
  if (!typed) {
    p.r = '';
    if (!chips) {
      input.insertAdjacentHTML('afterend', _lpRoleChips(Number(row.dataset.i)));
      chips = input.parentElement.querySelector('.lp-rchips');
    }
  }
  if (chips) chips.hidden = !!typed;
}
// Teams 1, 2, and one more than the highest in use (up to 4).
function _lpTeamNos() {
  const hi = Math.max(0, ..._lp.sc.map(p => Number(p.tm) || 0));
  return Array.from({ length: Math.min(4, Math.max(2, hi + 1)) }, (_, k) => String(k + 1));
}
// A game usually played with characters or in teams starts with them on.
function _lpUsualSeats() {
  if (!_lp || _lp.id || !_lp.bggId) return;
  const recent = (PLAY_HISTORY[_lp.bggId] || []).slice(0, 20);
  if (recent.length < 2) return;
  const share = (f) => recent.filter(q => (q.sc || []).some(f)).length / recent.length;
  if (!_lp.roles && share(s => s && s.r && !isNoResultSeat(s)) >= 0.5) _lp.roles = true;
  // (not Blood on the Clocktower's Good and Evil: its Town Square keeps those)
  if (!_lp.teams && !STORYTELLER_GAMES.has(Number(_lp.bggId)) && share(s => s && s.tm) >= 0.5) {
    _lp.teams = true;
    _lp.sc.forEach((p, i) => { if (!p.tm) p.tm = String((i % 2) + 1); });
  }
  _lpRenderHeadBtns();
}

// ── What a game's play needs (the user, 15 Nov 2026: it asked for a score in
// games without scores, and for teams in games without teams) ──
// Scores: where the game has a score sheet, or where its plays so far have
// them (a quarter at least); with no plays to go by, unless BGG calls it
// co-operative or a Storyteller runs it. Teams: where its plays have had
// them, or BGG calls it team-based. A small "+ Scores" stays for the odd one.
function _lpFit(bggId) {
  const id = Number(bggId);
  const plays = (PLAY_HISTORY[id] || []).slice(0, 30);
  const g = findGameByBggId(id) || {};
  const mechNames = (g.mechanics || []).map(String);
  const mech = typeof bggMechanics === 'function' ? bggMechanics(id) : new Set();
  const coop = (typeof bggIsCoop === 'function' && bggIsCoop(id)) || (typeof isCoop === 'function' && !!g.categories && isCoop(g)) || mechNames.includes('Cooperative Game');
  const sheet = typeof SCORESHEETS !== 'undefined' && !!SCORESHEETS[id];
  const scored = plays.filter(p => (p.sc || []).some(s => s && /\d/.test(String(s.s == null ? '' : s.s)))).length;
  const scores = sheet ? true : plays.length >= 2 ? scored / plays.length >= 0.25 : !coop && !STORYTELLER_GAMES.has(id);
  const teams = mech.has(2019) || mechNames.includes('Team-Based Game') || plays.some(p => (p.sc || []).some(s => s && s.tm));
  return { scores, teams };
}
function _lpApplyFit() {
  _lp.fitFor = _lp.bggId;
  if (!_lp.bggId) { _lp.scores = true; _lp.teamsFit = true; return; }
  const f = _lpFit(_lp.bggId);
  _lp.scores = f.scores || _lp.sc.some(p => String(p.s || '').trim() !== '');   // a play already scored keeps its boxes
  _lp.teamsFit = f.teams || !!_lp.teams || _lp.sc.some(p => p.tm);
}
function _lpRenderHeadBtns() {
  const box = document.getElementById('lp-hbtns');
  if (!box || !_lp) return;
  box.innerHTML = `${_lp.scores === false ? '<button type="button" class="lp-textbtn" data-lp="scores">+ Scores</button>' : ''}${
    _lp.teamsFit !== false || _lp.teams ? `<button type="button" class="lp-textbtn" data-lp="teams">${_lp.teams ? 'No teams' : '+ Teams'}</button>` : ''}<button type="button" class="lp-textbtn" data-lp="roles">${_lp.roles ? 'Hide characters' : '+ Characters'}</button>`;
}

// ── Games with a logger of their own (the user, 15 Nov 2026: the nice screen
// inside the game, from Log a play too) ──
// Picking one shows a card that hands the play over to its tab, with the
// people, the day and the place so far. Not from that tab itself, nor when
// changing a play already logged.
function _lpHandoff(bggId) {
  const id = Number(bggId);
  const tab = (title, what, start) => ({ title, what, start });
  const open = (gid) => () => { _modalTab = 'campaign'; _modalTabFor = gid; const g = findGameByBggId(gid); if (g) openModal(g); };
  if (typeof BOTC_BGGID !== 'undefined' && id === BOTC_BGGID && typeof botcLogFrom === 'function')
    return tab('Log it on the Town Square', 'A character a tap from the script, then Good or Evil won: the stars and the teams follow.', botcLogFrom);
  if (typeof DTM_BGGID !== 'undefined' && id === DTM_BGGID && typeof dtmLogFrom === 'function')
    return tab('Play a Mission', 'The Mission, how hard, each hero: the Perk Points are worked out for everyone.', dtmLogFrom);
  if (typeof CL_BGGID !== 'undefined' && id === CL_BGGID)
    return tab('Log it in the campaign', 'Game N for your franchise, with its Employee Reviews after.', open(id));
  if (typeof MR_BGGID !== 'undefined' && (id === MR_BGGID || id === MRC_BGGID))
    return tab('Play it in the campaign', 'Each chapter is logged from the campaign as you play it.', open(id));
  if (typeof CNCR_BGGID !== 'undefined' && id === CNCR_BGGID)
    return tab('Play it in the campaign', 'Each mission is logged from the campaign’s map.', open(id));
  if (typeof BB_BGGID !== 'undefined' && id === BB_BGGID)
    return tab('Play it in the campaign', 'Each scenario is logged from the campaign.', open(id));
  if (typeof DCC_BGGID !== 'undefined' && id === DCC_BGGID)
    return tab('Play it in the campaign', 'Each floor is logged from the campaign, and an Arcade run from its high scores.', open(id));
  return null;
}
function _lpRenderHandoff() {
  const box = document.getElementById('lp-handoff');
  if (!box) return;
  const h = _lp && _lp.bggId && !_lp.id && !_lp.tab ? _lpHandoff(_lp.bggId) : null;
  const esc = _escapeHtml;
  box.innerHTML = h ? `<button type="button" class="lp-handoff" data-lp="handoff">
      <img src="images/${Number(_lp.bggId)}.jpg" alt="" onerror="this.style.visibility='hidden'">
      <span><b>${esc(h.title)}</b><small>${esc(h.what)}</small></span><span class="lp-handoff-go" aria-hidden="true">&rsaquo;</span></button>` : '';
}
function _lpHandOver() {
  const h = _lpHandoff(_lp.bggId);
  if (!h) return;
  _lpSyncPlayers();
  const ctx = {
    bggId: _lp.bggId,
    names: _lp.sc.filter(p => !isNoResultSeat(p)).map(p => p.n),
    st: (_lp.sc.find(p => isNoResultSeat(p)) || {}).n || '',
    date: (document.getElementById('lp-date') || {}).value || _lpPlayDay(),
    l: ((document.getElementById('lp-l') || {}).value || '').trim(),
  };
  // the form's own back entry goes first, then the game's page opens
  let done = false;
  const go = () => { if (!done) { done = true; h.start(ctx); } };
  window.addEventListener('popstate', () => setTimeout(go, 0), { once: true });
  setTimeout(go, 450);
  _lpClose();
}
// The expansions played with (the user, 6 Nov 2026): one tap each, for the
// ones you own for the game and the ones it's been played with before.
function _lpRenderExp() {
  const box = document.getElementById('lp-exp');
  if (!box) return;
  const id = _lp.bggId;
  const known = new Map((typeof expansionsOf === 'function' ? expansionsOf(id) : []).map(([x, name]) => [Number(x), name]));
  const owned = typeof _gnOwned === 'function' ? _gnOwned() : new Set();
  const used = new Map();
  if (id && typeof playExpansionsOf === 'function') {
    for (const p of PLAY_HISTORY[id] || []) for (const x of playExpansionsOf(id, p)) used.set(x, (used.get(x) || 0) + 1);
  }
  const ids = [...new Set([..._lp.x || [], ...[...known.keys()].filter(x => owned.has(x)), ...used.keys()])];
  box.hidden = !id || !ids.length;
  if (box.hidden) { box.innerHTML = ''; return; }
  const game = findGameByBggId(id);
  const nameOf = (x) => {
    const n = known.get(x) || ((findGameByBggId(x) || {}).name) || `Expansion #${x}`;
    return typeof _gnShort === 'function' && game ? _gnShort(n, game.name) : n;
  };
  ids.sort((a, b) => (owned.has(b) - owned.has(a)) || ((used.get(b) || 0) - (used.get(a) || 0)) || nameOf(a).localeCompare(nameOf(b)));
  box.innerHTML = `<div class="lp-exp-h">Played with</div><div class="lp-exp-list">${ids.map(x => {
    const on = (_lp.x || []).includes(x);
    return `<button type="button" class="lp-xchip${on ? ' on' : ''}" data-lp-x="${x}" aria-pressed="${on}">${on ? '&#10003; ' : ''}${_escapeHtml(nameOf(x))}</button>`;
  }).join('')}</div>`;
}
// The score sheet (js/score-sheet.js), once there are players to count for.
function _lpRenderSheetBtn() {
  const box = document.getElementById('lp-ssbtn');
  if (!box) return;
  const s = typeof scoreSheetFor === 'function' ? scoreSheetFor(_lp.bggId) : null;
  box.hidden = !s || !_lp.sc.length || (s.key === 'rounds' && _lp.scores === false);
  box.innerHTML = box.hidden ? '' : `<button type="button" class="lp-chip lp-ssbtn" data-lp="sheet"><span aria-hidden="true">&#9638;</span> ${
    scoreSheetFilled() ? 'Back to the score sheet' : s.key === 'rounds' ? 'Score it round by round' : 'Score sheet'}</button>`;
}
// The best score gets the star as the scores are typed (the user, 6 Nov 2026:
// no tapping ★ as well), the lowest where the lowest wins, until someone
// picks the winners themselves. Not for a co-op, and not before two scores.
function _lpAutoWinner() {
  if (_lp.winSet) return;
  const g = findGameByBggId(_lp.bggId);
  if (g && isCoop(g)) return;
  const seats = _lp.sc.map((p, i) => ({ i, v: isNoResultSeat(p) ? null : _recScore(p.s) })).filter(x => x.v !== null);
  const low = typeof ssLowWins === 'function' && ssLowWins(_lp.bggId);
  const best = seats.length >= 2 ? (low ? Math.min : Math.max)(...seats.map(x => x.v)) : null;
  const win = new Set(seats.filter(x => x.v === best).map(x => x.i));
  if (_lp.teams) {   // a team wins together
    const teams = new Set([...win].map(i => String(_lp.sc[i].tm || '')).filter(Boolean));
    _lp.sc.forEach((p, i) => { if (p.tm && teams.has(String(p.tm))) win.add(i); });
  }
  _lp.sc.forEach((p, i) => { p.w = win.has(i); });
  _lp.gameWon = false;
  document.querySelectorAll('#lp-players .lp-prow').forEach(row => {
    const p = _lp.sc[Number(row.dataset.i)];
    const btn = row.querySelector('[data-lp-win]');
    if (!p) return;
    row.classList.toggle('won', p.w);
    if (btn) { btn.classList.toggle('on', p.w); btn.setAttribute('aria-pressed', String(p.w)); btn.title = p.w ? 'Won' : 'Tap if they won'; }
  });
  const gw = document.querySelector('#lp-players .lp-gamewon');
  if (gw) gw.remove();
}

function _lpAddPlayer() {
  const input = document.getElementById('lp-pname');
  let name = (input.value || '').trim().replace(/\s+/g, ' ');
  if (!name) return;
  const known = [..._knownPlayerNames()].find(n => n.toLowerCase() === name.toLowerCase());
  if (known) name = known;
  _lpSyncPlayers();
  if (_lp.sc.some(p => p.n.toLowerCase() === name.toLowerCase())) { _lpSay(`${name} is already in this play.`); return; }
  _lp.sc.push({ n: name, s: '', w: false, r: '' });
  input.value = '';
  input.blur();   // keyboard away: the next tap is usually a score or the next player
  _lpRenderPlayers();
  _lpRenderLen();
  _lpSay('');
}

function _lpSay(text) {
  const m = document.getElementById('lp-msg');
  if (!m) return;
  m.hidden = !text;
  m.textContent = text;
}

async function _lpClick(e) {
  const ov = document.getElementById('lp-overlay');
  if (e.target === ov) { _lpClose(); return; }
  const b = e.target.closest('[data-lp], [data-lp-game], [data-lp-win], [data-lp-st], [data-lp-del], [data-lp-who], [data-lp-crew], [data-lp-x], [data-lp-team], [data-lp-role], [data-sc-rand], [data-lp-deal], [data-lp-place]');
  if (!b) return;
  if (b.dataset.scRand) {   // the dice: a random pick for this field
    e.preventDefault();
    const f = ((_lp.scenCfg && _lp.scenCfg.fields) || []).find(x => x.key === b.dataset.scRand);
    const opts = f ? f.options(_lp.pick || {}) : [];
    const v = f && (typeof f.random === 'function' ? f.random(opts) : (opts[Math.floor(Math.random() * opts.length)] || [])[0]);
    if (v) { _lp.pick[f.key] = v; _lp.scenGuessed = false; _lpRenderScen(); }
    return;
  }
  if (b.dataset.lpRole != null) { _lpSyncPlayers(); const p = _lp.sc[Number(b.dataset.lpRole)]; if (p) p.r = b.dataset.role; _lpRenderPlayers(); return; }
  if (b.dataset.lpTeam) {
    _lpSyncPlayers();
    const [i, t] = b.dataset.lpTeam.split('|');
    const p = _lp.sc[Number(i)];
    if (p) p.tm = String(p.tm) === t ? '' : t;
    _lpRenderPlayers();
    return;
  }
  if (b.dataset.lpX) {
    const x = Number(b.dataset.lpX);
    _lp.x = (_lp.x || []).includes(x) ? _lp.x.filter(y => y !== x) : [...(_lp.x || []), x];
    _lpRenderExp();
    return;
  }
  if (b.dataset.lpWho != null) { _lpAddNames([b.dataset.lpWho]); return; }
  if (b.dataset.lpCrew != null) { const c = _lpCrews[Number(b.dataset.lpCrew)]; if (c) _lpAddNames(c.names); return; }
  const what = b.dataset.lp;
  if (what === 'close') { _lpClose(); return; }
  if (what === 'game') { _lp.bggId = 0; _lp.x = []; _lpRenderGame(); _lpRenderLen(); if (!_isTouchDevice()) setTimeout(() => { const q = document.getElementById('lp-gq'); if (q) q.focus(); }, 30); return; }
  if (what === 'gsearch') { _lpGameSearch(); return; }
  if (what === 'roles') { _lpSyncPlayers(); _lp.roles = !_lp.roles; _lpRenderHeadBtns(); _lpRenderPlayers(); return; }
  if (what === 'scores') { _lpSyncPlayers(); _lp.scores = true; _lpRenderHeadBtns(); _lpRenderPlayers(); _lpRenderSheetBtn(); return; }
  if (what === 'handoff') { _lpHandOver(); return; }
  if (what === 'teams') {
    _lpSyncPlayers();
    _lp.teams = !_lp.teams;
    if (_lp.teams && !_lp.sc.some(p => p.tm)) _lp.sc.forEach((p, i) => { p.tm = String((i % 2) + 1); });   // split by seat to start with
    _lpRenderHeadBtns();
    _lpRenderPlayers();
    return;
  }
  if (what === 'addp') { _lpAddPlayer(); return; }
  if (what === 'sheet') { _lpSyncPlayers(); scoreSheetOpen(); return; }
  if (what === 'draft') { scoreSheetResume(); return; }
  if (b.dataset.lpPlace != null) { _lpPickPlace(b.dataset.lpPlace); return; }
  if (what === 'undraft') { scoreSheetDraftClear(); const d = document.getElementById('lp-draft'); if (d) d.remove(); return; }
  if (what === 'allwon' || what === 'alllost') {
    _lpSyncPlayers();
    _lp.winSet = true;
    _lp.sc.forEach(p => { p.w = what === 'allwon' && !isNoResultSeat(p); });
    _lp.gameWon = what === 'alllost';
    _lpRenderPlayers();
    return;
  }
  if (what === 'lenset') { _lpSyncPlayers(); _lp.lenSet = true; _lpRenderLen(); const d = document.getElementById('lp-d'); if (d) d.focus(); return; }
  if (what === 'lenauto') { _lpSyncPlayers(); _lp.lenSet = false; _lp.d = ''; _lpRenderLen(); return; }
  if (what === 'delete') { await _lpDelete(); return; }
  if (b.dataset.lpGame) {
    const id = Number(b.dataset.lpGame);
    _lpPicked = _lpList.find(g => g.id === id) || _myLibIndex().find(g => g.id === id) || { id, name: b.querySelector('b').textContent };
    _lp.bggId = id;
    _lp.x = [];
    _lpRenderGame();
    _lpRenderLen();
    _lpUsualSeats();
    _lpRenderPlayers();
    return;
  }
  if (b.dataset.lpWin) {
    _lpSyncPlayers();
    // the first tap after the automatic star picks the winner instead of it
    if (!_lp.winSet) _lp.sc.forEach((q, i) => { if (i !== Number(b.dataset.lpWin)) q.w = false; });
    _lp.winSet = true;
    const p = _lp.sc[Number(b.dataset.lpWin)];
    p.w = !p.w;
    if (_lp.teams && p.tm) _lp.sc.forEach(q => { if (String(q.tm) === String(p.tm)) q.w = p.w; });   // a team wins together
    _lp.gameWon = false;
    _lpRenderPlayers();
    return;
  }
  if (b.dataset.lpSt) {
    // the Storyteller: in the play, out of its result (kept as the role, as BG Stats has it)
    _lpSyncPlayers();
    _lp.winSet = true;
    const p = _lp.sc[Number(b.dataset.lpSt)];
    if (isNoResultSeat(p)) p.r = '';
    else { p.r = STORYTELLER_GAMES.get(Number(_lp.bggId)); p.w = false; _lp.roles = true; }
    const rb = document.querySelector('#lp-overlay [data-lp="roles"]');
    if (rb) rb.textContent = _lp.roles ? 'Hide characters' : '+ Characters';
    _lpRenderPlayers();
    return;
  }
  if (b.dataset.lpDel) { _lpSyncPlayers(); _lp.sc.splice(Number(b.dataset.lpDel), 1); _lpRenderPlayers(); _lpRenderLen(); }
  if (b.hasAttribute('data-lp-deal')) _lpDealRoles();
}

async function _lpSave() {
  const a = acctMe();
  if (!a) { _lpSay('Sign in first.'); return; }
  _lpSyncPlayers();
  const date = document.getElementById('lp-date').value;
  const d = _lp.lenSet ? Number(_lp.d) || 0 : 0;
  const l = _lpPlaceName(document.getElementById('lp-l').value);
  const extra = document.getElementById('lp-b').value.trim();
  const b = (_lp.scenCfg ? scenarioCompose(_lp.scenCfg, _lp.pick || {}, extra) : extra).slice(0, 300);
  const c = document.getElementById('lp-c').value.trim();
  if (!_lp.bggId) { _lpSay('Pick the game.'); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { _lpSay('Pick the day.'); return; }
  if (date > _lpToday()) { _lpSay('That day hasn\'t come yet.'); return; }
  if (!_lp.sc.length) { _lpSay('Add the players.'); return; }
  const rec = {
    bggId: _lp.bggId, date, t: lpPlayMoment(date, _lp.time),
    sc: _lp.sc.map(p => {
      const o = { n: typeof _origCanon === 'function' ? _origCanon(p.n) : p.n, w: !!p.w };
      if (p.s) o.s = p.s.slice(0, 40);
      if (_lp.roles && p.r) o.r = (typeof canonRole === 'function' ? canonRole(_lp.bggId, p.r) : p.r).slice(0, 120);
      if (_lp.teams && p.tm) o.tm = String(p.tm).slice(0, 30);
      return o;
    }),
    by: _lp.id ? (manualPlaysCache[_lp.id] || {}).by || a.uid : a.uid,
    at: _lp.id ? (manualPlaysCache[_lp.id] || {}).at || Date.now() : Date.now(),
  };
  if (d) rec.d = Math.min(10000, Math.round(d));
  if (l) rec.l = l;
  if (b) rec.b = b;
  if (c) rec.c = c;
  if (_lp.x && _lp.x.length) rec.x = _lp.x.slice(0, 20).map(Number);
  const sheet = typeof scoreSheetFor === 'function' && _lp.ss ? scoreSheetFor(rec.bggId) : null;
  if (sheet && sheet.key === _lp.ss.key) { const ss = scoreSheetPack(); if (ss) rec.ss = ss; }
  const picked = _lpPicked && _lpPicked.id === rec.bggId ? _lpPicked : null;
  // one still waiting to send is changed on the phone, and goes up as it is now
  if (_lp.id && _lp.id.startsWith('local-')) { _lpKeep(rec, _lp.id, picked); lpFlushQueue(); return; }
  _lpSay('Saving…');
  try {
    if (typeof ensureKnownGame === 'function') await ensureKnownGame(rec.bggId, picked);
    let id = _lp.id;
    if (id) await _lpWrite(`plays/${id}`, 'PUT', rec);
    else id = (await _lpWrite('plays', 'POST', rec)).name;
    manualPlaysCache[id] = rec;
    _lpMerge(id, rec);
    _sortPlayHistory();
    const moments = _lp.id ? [] : _lpMoments(id, rec);
    const after = _lp.id ? null : _lp.after;   // logPlayWith's caller, told about a new play
    if (!_lp.id && _lp.ss && typeof scoreSheetDraftClear === 'function') scoreSheetDraftClear();
    // the others in it hear about it (js/notify.js), with what it did
    if (!_lp.id && typeof notifyPlayLogged === 'function') notifyPlayLogged(id, (findGameByBggId(rec.bggId) || {}).name || '', moments[0] && moments[0].text);
    _lpClose();
    _lpRefresh(rec.bggId);
    if (typeof _acctToast === 'function') {
      if (moments.length) _acctToast(['Play saved.', ...moments.map(m => `${m.icon} ${m.text}`)].join('\n'), 8000);
      else _acctToast(_lp.id ? 'Saved the changes.' : 'Play saved. It counts everywhere now.');
      // their plays go to BoardGameGeek too: how many are waiting (js/bgg-plays.js)
      const wait = !_lp.id && typeof bggPlaysWaiting === 'function' ? bggPlaysWaiting().length : 0;
      if (wait) setTimeout(() => _acctToast(`${wait} play${wait !== 1 ? 's' : ''} to send to BoardGameGeek: Play → Latest plays.`, 4500), moments.length ? 8200 : 4200);
    }
    if (after) setTimeout(() => after(id), 0);
  } catch (err) {
    if (_lpOffline(err)) { _lpKeep(rec, _lp.id, picked); return; }
    _lpSay(err.message || 'The save failed. Try again.');
  }
}
// A play the database refuses for a field its rules don't have yet goes up
// without it: the expansions (plays/{id}.x) first, then the score sheet (.ss),
// then the teams (sc/{i}.tm).
async function _lpWrite(path, method, rec) {
  for (;;) {
    try {
      return await acctWrite(path, method, rec);
    } catch (err) {
      const drop = ['x', 'ss'].find(k => k in rec) || (rec.sc.some(s => 'tm' in s) ? 'tm' : '');
      if (err.code !== 'denied' || !drop) throw err;
      if (drop === 'tm') rec.sc.forEach(s => delete s.tm); else delete rec[drop];
    }
  }
}
// A play saved from elsewhere in the app, without the form (a campaign's
// mission, js/cncr-campaign.js): saved, counted and announced like one from
// the form. rec: { bggId, date, t, sc: [{n, w, s?, r?}], d?, l?, b?, c? }.
// Resolves to { id, pending } (pending: kept on the phone, no signal).
async function logPlaySave(rec) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) throw new Error('Sign in to have the play logged.');
  rec = { ...rec, sc: rec.sc.map(p => ({ ...p, n: typeof _origCanon === 'function' ? _origCanon(p.n) : p.n })), by: a.uid, at: Date.now() };
  try {
    if (typeof ensureKnownGame === 'function') await ensureKnownGame(rec.bggId, null);
    const id = (await _lpWrite('plays', 'POST', rec)).name;
    manualPlaysCache[id] = rec;
    _lpMerge(id, rec);
    _sortPlayHistory();
    const moments = _lpMoments(id, rec);
    if (typeof notifyPlayLogged === 'function') notifyPlayLogged(id, (findGameByBggId(rec.bggId) || {}).name || '', moments[0] && moments[0].text);
    return { id, moments };
  } catch (err) {
    if (!_lpOffline(err)) throw err;
    return { id: _lpKeep(rec, null, null, true), pending: true };
  }
}
// What a play just saved did: a record, a first win, a streak… (js/play-moments.js)
function _lpMoments(id, rec) {
  if (typeof playMoments !== 'function') return [];
  const entry = (PLAY_HISTORY[rec.bggId] || []).find(e => e.mp === id);
  try { return playMoments(rec.bggId, entry); } catch (_) { return []; }
}

// ── Without signal: kept on the phone, sent when it's back ──
// LP_QUEUE = [{ key, put, rec, game }]: key is the play's id for a change to
// one already saved (put), or a 'local-…' one for a new play.
const LP_QUEUE = 'bgl-lp-queue';
function _lpQueue() { try { return JSON.parse(localStorage.getItem(LP_QUEUE) || '[]'); } catch (_) { return []; } }
function _lpQueueSave(q) { try { localStorage.setItem(LP_QUEUE, JSON.stringify(q)); } catch (_) {} }
function _lpOffline(err) {
  // fetch's own failures (Chrome "Failed to fetch", Safari "Load failed", Firefox "NetworkError…"), Firebase's auth/network-request-failed
  return (typeof navigator !== 'undefined' && navigator.onLine === false)
    || /network|failed to fetch|load failed|offline|internet/i.test(String((err && (err.code || err.message)) || ''));
}
function _lpKeep(rec, id, game, quiet) {
  const key = id || `local-${Date.now()}`;
  if (rec.ss && typeof scoreSheetDraftClear === 'function') scoreSheetDraftClear();   // it's in the play now
  _lpQueueSave(_lpQueue().filter(x => x.key !== key).concat([{ key, put: !!id && !id.startsWith('local-'), rec, game: game || null }]));
  manualPlaysCache[key] = { ...rec, pending: true };
  _lpMerge(key, manualPlaysCache[key]);
  _sortPlayHistory();
  if (quiet) return key;   // saved from elsewhere (logPlaySave): that says it
  _lpClose();
  _lpRefresh(rec.bggId);
  if (typeof _acctToast === 'function') _acctToast('No signal, so the play is kept on this phone.\nIt goes up by itself when you\'re back online.', 7000);
}
let _lpFlushing = false;
async function lpFlushQueue() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (_lpFlushing || !a || !_lpQueue().length || navigator.onLine === false) return;
  _lpFlushing = true;
  const sent = [];
  try {
    for (const item of _lpQueue()) {
      if (item.rec.by !== a.uid) continue;   // someone else's, from before they signed out here
      if (typeof ensureKnownGame === 'function') await ensureKnownGame(item.rec.bggId, item.game);
      const id = item.put ? (await _lpWrite(`plays/${item.key}`, 'PUT', item.rec), item.key) : (await _lpWrite('plays', 'POST', item.rec)).name;
      _lpQueueSave(_lpQueue().filter(x => x.key !== item.key));
      _lpUnmerge(item.key);
      delete manualPlaysCache[item.key];
      manualPlaysCache[id] = item.rec;
      _lpMerge(id, item.rec);
      sent.push({ id, item });
    }
  } catch (err) {
    if (!_lpOffline(err) && typeof _acctToast === 'function') _acctToast(`A play logged without signal couldn't be sent yet: ${err.message || 'try again later'}.`, 7000);
  } finally {
    _lpFlushing = false;
  }
  if (!sent.length) return;
  _sortPlayHistory();
  for (const { id, item } of sent) {
    if (item.put || typeof notifyPlayLogged !== 'function') continue;
    const m = _lpMoments(id, item.rec);
    notifyPlayLogged(id, (findGameByBggId(item.rec.bggId) || {}).name || '', m[0] && m[0].text);
  }
  _lpRefresh(sent[0].item.rec.bggId);
  if (typeof _acctToast === 'function') _acctToast(sent.length === 1 ? 'The play you logged without signal is up now.' : `The ${sent.length} plays you logged without signal are up now.`);
}
window.addEventListener('online', () => lpFlushQueue());

async function _lpDelete() {
  if (!_lp.id || !confirm('Delete this play? This can\'t be undone.')) return;
  _lpSay('Deleting…');
  try {
    const bggId = (manualPlaysCache[_lp.id] || {}).bggId;
    const queued = _lpQueue().find(x => x.key === _lp.id);
    if (queued) _lpQueueSave(_lpQueue().filter(x => x.key !== _lp.id));   // not sent yet: it just goes
    if (!_lp.id.startsWith('local-')) await acctWrite(`plays/${_lp.id}`, 'DELETE');
    delete manualPlaysCache[_lp.id];
    _lpUnmerge(_lp.id);
    _lpClose();
    _lpRefresh(bggId);
    if (typeof _acctToast === 'function') _acctToast('The play is deleted.');
  } catch (err) { _lpSay(err.message || 'The delete failed. Try again.'); }
}

// ── One tap: the next mission logged (the user, 7 Dec 2026: Take Time 102
// times this year, Bomb Busters 82, Fellowship 60, each through the form) ──
// A mission board (js/progress-boards.js) or Sky Team's boarding pass
// (js/trackers.js) shows the next one with Won and Lost. It's logged with the
// people of your last game of it (their characters and expansions too), on
// tonight's day and where you are tonight (or where you last played it). A
// game whose plays have scores opens the form instead. Undo for a few minutes.
let _lpQuick = null;   // the last one logged this way: { bggId, id, text, at }
const LP_QUICK_UNDO = 5 * 60000;
// Your last play of a game, if you're the one signed in.
function lpQuickLast(bggId) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  if (!a || !me) return null;
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  if (canon(typeof _acctDisplay === 'function' ? _acctDisplay(a.player) : a.player) !== canon(me)) return null;   // another player picked on this phone
  const mine = (PLAY_HISTORY[bggId] || []).filter(p => p && Array.isArray(p.sc) && p.sc.some(s => s && canon(s.n) === canon(me)));
  return mine.length ? mine.slice().sort(byPlayOrder)[mine.length - 1] : null;
}
// The block: what's next, with whom, and the buttons. label: "Mission 26".
// opts.bare: no "Next: …" line (Sky Team's boarding pass says it already).
function lpQuickHtml(bggId, b, label, words, opts) {
  const esc = _escapeHtml;
  const done = _lpQuick && _lpQuick.bggId === Number(bggId) && Date.now() - _lpQuick.at < LP_QUICK_UNDO
    ? `<div class="lp-qdone">&#10003; Logged: ${esc(_lpQuick.text)}. <button type="button" class="lp-textbtn" data-lp-qundo>Undo</button></div>` : '';
  const last = lpQuickLast(Number(bggId));
  if (!last || !b) return done ? `<div class="lp-quick">${done}</div>` : '';
  const w = words || ['Won', 'Lost'];
  const names = last.sc.filter(s => s && s.n).map(s => s.n);
  const me = _navPlayer();
  const others = names.filter(n => n !== me);
  // (your three latest plays of it: scores in them, and it's a game for the form)
  const scored = (PLAY_HISTORY[bggId] || []).filter(p => p.sc.some(s => s.n === me)).sort(byPlayOrder).slice(-3).some(p => p.sc.some(s => String(s.s || '').trim()));
  const data = `data-lp-qid="${Number(bggId)}" data-lp-qb="${esc(b)}" data-lp-qlabel="${esc(label)}" data-lp-qw="${esc(w.join('|'))}"`;
  return `<div class="lp-quick">
      ${done}
      ${opts && opts.bare ? '' : `<div class="lp-qnext">Next: <b>${esc(label)}</b>${others.length ? ` &middot; with ${others.map(n => esc(String(n).split(/[\s-]/)[0])).join(', ')}` : ' &middot; solo'}</div>`}
      <div class="lp-qbtns">${scored
        ? `<button type="button" class="lp-qbtn" data-lp-qform ${data}>Log ${esc(label)}&hellip;</button>`
        : `<button type="button" class="lp-qbtn won" data-lp-qwon="1" ${data}>&#10003; ${esc(w[0])}</button><button type="button" class="lp-qbtn lost" data-lp-qwon="0" ${data}>&#10007; ${esc(w[1])}</button>`}
        <button type="button" class="lp-textbtn" data-lp-qform ${data}>Other people&hellip;</button></div>
    </div>`;
}
async function lpQuickLog(bggId, b, won, label, word) {
  const last = lpQuickLast(bggId);
  if (!last) return;
  const sitting = _lpLastSitting();
  const date = (sitting && sitting.date) || _lpPlayDay();
  const rec = { bggId: Number(bggId), date, t: lpPlayMoment(date, _lpNow()), b,
    sc: last.sc.filter(s => s && s.n).map(s => { const o = { n: s.n, w: !!won }; if (s.r) o.r = s.r; return o; }) };
  const l = (sitting && sitting.l) || last.l;
  if (l) rec.l = l;
  const x = typeof playExpansionsOf === 'function' ? playExpansionsOf(Number(bggId), last) : [];
  if (x.length) rec.x = x.slice(0, 20).map(Number);
  const r = await logPlaySave(rec);
  _lpQuick = { bggId: Number(bggId), id: r.id, text: `${label}, ${(word || (won ? 'won' : 'lost')).toLowerCase()}`, at: Date.now() };
  _lpQuickRedraw(bggId);
  if (typeof _acctToast === 'function') {
    if (r.pending) _acctToast('No signal, so it\'s kept on this phone.\nIt goes up by itself when you\'re back online.', 6000);
    else if (r.moments && r.moments.length) _acctToast([`${label} logged.`, ...r.moments.map(m => `${m.icon} ${m.text}`)].join('\n'), 7000);
  }
}
async function lpQuickUndo() {
  const q = _lpQuick;
  if (!q) return;
  if (q.id.startsWith('local-')) _lpQueueSave(_lpQueue().filter(x => x.key !== q.id));
  else await acctWrite(`plays/${q.id}`, 'DELETE');
  delete manualPlaysCache[q.id];
  _lpUnmerge(q.id);
  _lpQuick = null;
  _lpQuickRedraw(q.bggId);
  if (typeof _acctToast === 'function') _acctToast(`Undone: ${q.text}.`);
}
function _lpQuickRedraw(bggId) {
  const modalOpen = document.getElementById('modal-overlay').classList.contains('open');
  const g = findGameByBggId(bggId);
  if (modalOpen && g) { _modalTab = 'plays'; _modalTabFor = g.bggId; openModal(g); }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-lp-qwon], [data-lp-qform], [data-lp-qundo]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  if (b.hasAttribute('data-lp-qundo')) {
    b.disabled = true;
    try { await lpQuickUndo(); } catch (err) { b.disabled = false; if (typeof _acctToast === 'function') _acctToast(err.message || 'Couldn\'t undo it. Try again.'); }
    return;
  }
  const id = Number(b.dataset.lpQid), sb = b.dataset.lpQb, label = b.dataset.lpQlabel;
  if (b.hasAttribute('data-lp-qform')) {
    const last = lpQuickLast(id);
    const names = last ? last.sc.filter(s => s && s.n).map(s => s.n) : [_navPlayer()];
    const roles = {};
    if (last) last.sc.forEach(s => { if (s && s.r) roles[s.n] = s.r; });
    logPlayWith({ bggId: id, names, roles, b: sb, tab: 'plays' });
    return;
  }
  const box = b.closest('.lp-quick');
  box.querySelectorAll('button').forEach(x => { x.disabled = true; });
  b.textContent = 'Saving…';
  const words = String(b.dataset.lpQw || 'Won|Lost').split('|');
  try { await lpQuickLog(id, sb, b.dataset.lpQwon === '1', label, words[b.dataset.lpQwon === '1' ? 0 : 1]); }
  catch (err) {
    _lpQuickRedraw(id);
    if (typeof _acctToast === 'function') _acctToast(err.message || 'Not saved. Try again.');
  }
}, true);

// Redraw what's on screen with the new play in it.
function _lpRefresh(bggId) {
  const modalOpen = document.getElementById('modal-overlay').classList.contains('open');
  if (modalOpen && bggId) {
    const g = findGameByBggId(bggId);
    if (g) { _modalTab = (_lp && _lp.tab) || 'plays'; _modalTabFor = g.bggId; openModal(g); }
  }
  const stats = document.getElementById('stats-view');
  if (stats && stats.classList.contains('open') && typeof showStatsView === 'function') {
    showStatsView((typeof _viewingProfile !== 'undefined' && _viewingProfile) || _navPlayer());
  }
}

document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-lp-open]');
  if (o) { e.preventDefault(); e.stopPropagation(); logPlayOpen(o.dataset.lpOpen); return; }
  const ed = e.target.closest('[data-lp-edit]');
  if (ed) { e.preventDefault(); e.stopPropagation(); logPlayEdit(ed.dataset.lpEdit); return; }
  const ag = e.target.closest('[data-lp-again]');
  if (ag) { e.preventDefault(); e.stopPropagation(); const [id, i] = ag.dataset.lpAgain.split('|').map(Number); logPlayAgain(id, i); }
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _lpOpen) _lpClose(); });
