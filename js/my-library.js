// ── My games: a signed-in person's own list of games ──
// libraries/{uid}/{bggId} = { at } (js/account.js signs them in). A game the
// site has never seen is saved to importedGames, like a game from a BGStats
// file, so every page knows it and the BGG sync fetches its cover. The
// Library shows the list as a shelf of its own (shell.js, owner 'mine'),
// next to the shelves of the people whose friend they are.

// at below zero: a game they said they don't have any more, on that day (it
// may still be on their BGG collection, or on the shelf the site keeps).

let _myLib = null;        // bggId → when it was added (or, below zero, when it went), for the signed-in person (null: nobody)
let _myLibUid = null;

// Signed in with a list of their own (Στιβ and Δημητρης have their shelves instead).
function myLibActive() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  return !!(a && !acctIsOwner(a));
}
// Their BGG collection joins the list by itself, kept in step by the BGG sync
// (tools/sync-collections.py): the username they linked in Profile settings,
// or the one the site knows for their player (js/players.js). Γιαννης's and
// LGeorge's are the shelves the site has kept for them all along.
const MY_HAND_WIRED = { johnnydgame: () => (typeof GIANNIS_GAMES !== 'undefined' ? GIANNIS_GAMES : {}), kukugames: () => (typeof LGEORGE_GAMES !== 'undefined' ? LGEORGE_GAMES : {}) };
function myBggUser() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  // not signed in: the collection the site knows for their player, to look at (adding needs an account)
  if (!a) return (typeof BGG_USERS !== 'undefined' && typeof _navPlayer === 'function' && BGG_USERS[_navPlayer()]) || '';
  return a.bgg || (typeof BGG_USERS !== 'undefined' && (BGG_USERS[_navPlayer()] || BGG_USERS[a.player])) || '';
}
function _myBggGames() {
  const u = myBggUser().toLowerCase();
  if (!u) return {};
  if (MY_HAND_WIRED[u]) return MY_HAND_WIRED[u]() || {};
  const C = typeof BGG_COLLECTIONS !== 'undefined' ? BGG_COLLECTIONS : {};
  const key = Object.keys(C).find(k => k.toLowerCase() === u);
  if (key) return C[key];
  // linked since the last sync: the collection as fetched when it was linked
  const local = myBggLocal();
  return local && String(local.user).toLowerCase() === u ? local.games || {} : {};
}

// ── A BGG collection the moment it's linked (Profile settings) ──
// The service fetches it from BGG at once; it's kept on this phone until the
// 6-hourly sync (tools/sync-collections.py) has it in data/collections.js,
// which then keeps it in step with BGG.
const MY_BGG_LOCAL = 'bgl-bggcoll';
function myBggLocal() { try { return JSON.parse(localStorage.getItem(MY_BGG_LOCAL) || 'null'); } catch (_) { return null; } }
function myBggForget() { try { localStorage.removeItem(MY_BGG_LOCAL); } catch (_) {} _myBggChanged(); }
function _myBggChanged() {
  _myShelf.cache = null;
  if (typeof _collectionGame === 'function') _collectionGame.idx = null;
  if (typeof _myLibRedraw === 'function') _myLibRedraw();
  if (typeof _libRefresh === 'function') { _libRefresh.key = null; _libRefresh(); }
  if (typeof _navSync === 'function') _navSync();
}
// → { count } | { pending: true } | { error }
async function myBggFetch(user) {
  for (let tries = 0; tries < 4; tries++) {
    const res = await fetch(`${BGG_PROXY}/collection?user=${encodeURIComponent(user)}`);
    const data = await res.json().catch(() => ({}));
    if (res.status === 202 || data.pending) { await new Promise(r => setTimeout(r, 4000)); continue; }   // BGG is still preparing it
    if (!res.ok) return { error: data.error || `HTTP ${res.status}` };
    if (data.error) return { error: data.error };
    try { localStorage.setItem(MY_BGG_LOCAL, JSON.stringify({ user, at: Date.now(), games: data.games || {} })); } catch (_) {}
    _myBggChanged();
    return { count: Object.keys(data.games || {}).length };
  }
  return { pending: true };
}
// The ratings they gave on BGG, for the games the site knows that they haven't
// rated here (tools/sync-ratings.py brings later ones every 6 hours). Marked
// src 'bgg': they follow BGG's until rated here. Returns how many came.
async function myBggRatings(user) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a || !a.player || typeof ratingsCache === 'undefined') return 0;
  let data = null;
  for (let tries = 0; tries < 4 && !data; tries++) {
    const res = await fetch(`${BGG_PROXY}/ratings?user=${encodeURIComponent(user)}`);
    const d = await res.json().catch(() => ({}));
    if (res.status === 202 || d.pending) { await new Promise(r => setTimeout(r, 4000)); continue; }
    if (!res.ok || d.error) return 0;
    data = d;
  }
  if (!data) return 0;
  const canon = a.player, shown = typeof _acctDisplay === 'function' ? _acctDisplay(canon) : canon;
  const patch = {};
  for (const id in data.ratings || {}) {
    if (!findGameByBggId(id) && !PLAY_HISTORY[id]) continue;
    const cur = ratingsCache[id] && ratingsCache[id][shown];
    if (cur != null && !(cur && cur.src === 'bgg')) continue;   // rated (or cleared) here: that one stays
    if (cur && cur.value === data.ratings[id]) continue;
    patch[`${id}/${canon}`] = { value: data.ratings[id], updatedAt: 0, src: 'bgg' };
  }
  const keys = Object.keys(patch);
  if (!keys.length) return 0;
  await fbWrite('ratings', 'PATCH', patch, 'main');
  for (const k of keys) {
    const id = k.slice(0, k.indexOf('/'));
    (ratingsCache[id] = ratingsCache[id] || {})[shown] = patch[k];
  }
  return keys.length;
}
function myLibSynced(bggId) { return !!_myBggGames()[Number(bggId)]; }
const _myMark = (bggId) => (_myLib && _myLib[Number(bggId)]) || 0;
function myLibHas(bggId) { const m = _myMark(bggId); return m > 0 || (m >= 0 && myLibSynced(bggId)); }
function myLibIds() { return [...new Set([...Object.keys(_myLib || {}), ...Object.keys(_myBggGames())].map(Number))].filter(myLibHas); }

// ── Do I own it? ──
// (the user, 24 Dec 2026: "Do I own a game? Does it appear to my library? Can
// you change the ownership status from the app") Every game page says so, and
// changes it, for everyone. Στιβ's shelf (GAMES) and Δημητρης's (his BGG
// collection) are the site's own lists: a change shows at once here, and the
// 6-hourly sync (tools/sync-collections.py) makes Στιβ's stick for good.
const _ownWho = () => (typeof _libOwner === 'function' ? _libOwner() : 'mine');
// The marks count while the person on screen is the one signed in.
function _ownMine() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  return !!(a && typeof _navPlayer === 'function' && (typeof _acctDisplay === 'function' ? _acctDisplay(a.player) : a.player) === _navPlayer());
}
function _ownBase(id) {   // on the list the site keeps for them
  id = Number(id);
  const who = _ownWho();
  if (who === 'stiv') return GAMES.some(g => g.bggId === id && !g.pendingArrival);
  if (who === 'dimitris') return typeof DIMITRIS_GAMES !== 'undefined' && !!DIMITRIS_GAMES[id];
  return myLibSynced(id);
}
// → { own, sold }
function ownState(id) {
  const mark = _ownMine() ? _myMark(id) : 0;
  if (mark < 0) return { own: false, sold: true };
  return { own: mark > 0 || _ownBase(id) || (_ownWho() === 'stiv' && GAMES.some(g => g.bggId === Number(id))), sold: false };
}
// A shelf with those marks in it (js/shell.js, _libGames).
function ownShelf(list) {
  if (!_ownMine() || !_myLib) return list;
  const gone = Object.keys(_myLib).filter(id => _myLib[id] < 0).map(Number);
  const out = gone.length ? list.filter(g => !gone.includes(g.bggId)) : list;
  if (_ownWho() !== 'dimitris') return out;   // (Στιβ's additions are put in GAMES: _ownToShelf)
  const more = Object.keys(_myLib).filter(id => _myLib[id] > 0 && !out.some(g => g.bggId === Number(id))).map(Number);
  return more.length ? [...out, ..._ownEntries(more)].sort((a, b) => a.name.localeCompare(b.name)) : out;
}
// Στιβ's own additions the sync hasn't brought yet: on the shelf as new
// arrivals (as "It arrived" does, js/backing.js), whichever phone he's on.
async function _ownToShelf() {
  if (_ownWho() !== 'stiv' || !_ownMine() || typeof _bkShelfEntry !== 'function') return;
  let added = false;
  for (const id in _myLib || {}) {
    if (!(_myLib[id] > 0) || GAMES.some(g => g.bggId === Number(id))) continue;
    const e = await _bkShelfEntry(Number(id), findGameByBggId(id) || {});
    if (!GAMES.some(g => g.bggId === Number(id))) { GAMES.push(e); added = true; }
  }
  if (added && typeof _libRedraw === 'function') _libRedraw();
}
async function ownSet(id, on) {
  id = Number(id);
  const a = acctMe();
  if (!a || !(id > 0)) return;
  if (on) await ensureKnownGame(id, findGameByBggId(id) || {});
  // on the site's own list already: no mark needed; off a list it was only put on by hand: gone without a trace
  const at = on ? (_ownBase(id) ? 0 : Date.now()) : _ownBase(id) ? -Date.now() : 0;
  if (at) await acctWrite(`libraries/${a.uid}/${id}`, 'PUT', { at });
  else if (_myMark(id)) await acctWrite(`libraries/${a.uid}/${id}`, 'DELETE');
  _myLib = _myLib || {};
  if (at) _myLib[id] = at; else delete _myLib[id];
  _myLibStore(a.uid, _myLib);
  _myShelf.cache = null;
  if (_ownWho() === 'stiv') {
    if (on) await _ownToShelf();
    else { const i = GAMES.findIndex(g => g.bggId === id && g.pendingArrival); if (i >= 0) GAMES.splice(i, 1); }
  }
  if (typeof _libRedraw === 'function') _libRedraw();
  _myLibRedraw();
}
// What BGG lists as theirs, read when it's needed (BGG only lets the site
// read it: changing it is done on BGG's own page).
const OWN_BGG_KEY = 'bgl-own-bgg';
function _ownBggUser() { const p = typeof _navPlayer === 'function' ? _navPlayer() : ''; return myBggUser() || (typeof BGG_USERS !== 'undefined' && BGG_USERS[typeof _origCanon === 'function' ? _origCanon(p) : p]) || ''; }
function _ownBggSeen() {
  try { const o = JSON.parse(localStorage.getItem(OWN_BGG_KEY) || 'null'); return o && o.user === _ownBggUser() ? o : null; } catch (_) { return null; }
}
async function ownBggRead(maxAge) {
  const user = _ownBggUser(), had = _ownBggSeen();
  if (!user) return null;
  if (had && Date.now() - had.at < (maxAge || 0)) return had;
  for (let tries = 0; tries < 3; tries++) {
    const res = await fetch(`${BGG_PROXY}/collection?user=${encodeURIComponent(user)}`, { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.status === 202 || d.pending) { await new Promise(r => setTimeout(r, 3500)); continue; }
    if (!res.ok || d.error) return had;
    const o = { user, at: Date.now(), ids: Object.keys(d.games || {}).map(Number) };
    try { localStorage.setItem(OWN_BGG_KEY, JSON.stringify(o)); } catch (_) {}
    return o;
  }
  return had;
}

function _myLibStore(uid, lib) {
  try { localStorage.setItem('bgl-mylib', JSON.stringify({ uid, lib })); } catch (_) {}
}
// The list as this device last saw it, then fresh from the database.
async function myLibLoad() {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) { _myLib = null; _myLibUid = null; _myShelf.cache = null; return; }
  if (_myLibUid !== a.uid) {
    let kept = null;
    try { kept = JSON.parse(localStorage.getItem('bgl-mylib') || 'null'); } catch (_) {}
    _myLib = kept && kept.uid === a.uid ? kept.lib || {} : {};
    _myLibUid = a.uid;
    _myShelf.cache = null;
  }
  try {
    const res = await fetch(`${FIREBASE_DB}/libraries/${a.uid}.json`, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) || {};
      _myLib = {};
      for (const id in data) _myLib[Number(id)] = (data[id] && data[id].at) || 1;
      _myLibStore(a.uid, _myLib);
      _myShelf.cache = null;
    }
  } catch (_) {}
  _myLibRedraw();
  _ownToShelf().catch(() => {});
}

function _myLibRedraw() {
  if (typeof _libOwnerNow !== 'undefined' && _libOwnerNow === 'mine' && typeof _libRedraw === 'function') _libRedraw();
  document.querySelectorAll('[data-own]').forEach(_ownDraw);
}

// The list as shelf entries, filled in from what the site knows of each game.
function _myShelf() {
  // whose: another player picked on this phone has other games
  const who = `${typeof _navPlayer === 'function' ? _navPlayer() : ''}|${_myLibUid || ''}`;
  if (_myShelf.cache && _myShelf.cacheFor === who) return _myShelf.cache;
  _myShelf.cacheFor = who;
  return (_myShelf.cache = _ownEntries(myLibIds()).sort((a, b) => a.name.localeCompare(b.name)));
}
function _ownEntries(ids) {
  return ids.map(id => {
    const g = findGameByBggId(id) || { name: `Game #${id}`, bggId: id, players: '', playTime: '' };
    const rich = GAMES.find(x => x.bggId === id) || EXTRA_GAMES[id] || {};
    const cats = (rich.categories && rich.categories.length) ? rich.categories
      : (g.categories && g.categories.length) ? g.categories
      : (typeof bggShelfCategories === 'function' ? bggShelfCategories(id, g.players) : []);
    return { ...g, id: 'my_' + id, bggId: id, libOwner: 'mine', categories: cats,
      mechanics: rich.mechanics || g.mechanics || [],
      spineColor: g.spineColor || rich.spineColor || '#555', boxSize: g.boxSize || rich.boxSize || 'md' };
  });
}

// ── BoardGameGeek, through the site's search service ──
// worker/ (a Cloudflare Worker) holds the BGG token, which the site can't:
// it searches BGG and gives a game's details. The site's own games come
// first; BGG adds the rest.
const BGG_PROXY = 'https://bgl-bgg.giannistiv.workers.dev';   // worker/, deployed with wrangler
const _bggMemo = new Map();
function _myPlaysOf(id) {
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  return me ? (PLAY_HISTORY[id] || []).filter(p => p.sc.some(s => s.n === me)).length : 0;
}
async function bggSearch(q) {
  const key = q.trim().toLowerCase();
  if (_bggMemo.has(key)) return _bggMemo.get(key);
  const res = await fetch(`${BGG_PROXY}/search?q=${encodeURIComponent(q.trim())}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  const list = (data.results || []).map(g => ({ id: g.id, name: g.name, year: g.year || '', img: g.img || '', players: g.players || '',
    time: g.time || '', exp: !!g.exp, rated: g.rated || 0, plays: (PLAY_HISTORY[g.id] || []).length, mine: _myPlaysOf(g.id), bgg: true }));
  _bggMemo.set(key, list);
  return list;
}
async function bggThing(id) {
  const res = await fetch(`${BGG_PROXY}/thing?id=${Number(id)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return (data.items || [])[0] || null;
}
// A search: the site's games at once, then BoardGameGeek's (those not listed
// already). onUpdate(list, state): state 'searching' | 'done' | 'failed'.
async function searchGames(q, onUpdate) {
  const local = _myLibSearch(q);
  onUpdate(local, 'searching');
  try {
    const remote = await bggSearch(q);
    const have = new Set(local.map(g => g.id));
    // the closest names first, wherever they come from: the same name, then
    // names starting with it, then a word starting with it; among equals the
    // app's own games, then the ones you played, then BGG's most rated
    const nq = _myNorm(q);
    const tier = (g) => { const n = _myNorm(g.name); return n === nq ? 0 : n.startsWith(nq) ? 1 : n.split(' ').some(w => w.startsWith(nq)) ? 2 : 3; };
    const all = local.map((g, i) => ({ g, i, own: 0 })).concat(remote.filter(g => !have.has(g.id)).map((g, i) => ({ g, i, own: 1 })));
    all.sort((a, b) => tier(a.g) - tier(b.g) || (b.g.mine || 0) - (a.g.mine || 0) || a.own - b.own || a.i - b.i);
    onUpdate(all.map(x => x.g), 'done');
  } catch (e) {
    onUpdate(local, 'failed');
  }
}
function searchHint(q, list, state) {
  if (state === 'searching') return list.length ? 'Searching BoardGameGeek for more…' : 'Searching BoardGameGeek…';
  if (state === 'failed') return list.length ? 'BoardGameGeek didn\'t answer, so these are only the games the app knows.' : 'BoardGameGeek didn\'t answer. Try again in a moment.';
  return list.length ? '' : `No game called “${q}” on BoardGameGeek either.`;
}
function gameRowMeta(g) {
  return [g.year, g.exp ? 'expansion' : '', g.players ? `${g.players} players` : '', g.mine ? `you played ${g.mine}&times;` : ''].filter(Boolean).join(' &middot; ');
}

// Add a game: unknown to the site, it's saved for everyone first, with
// BoardGameGeek's name, year, players, length, weight and cover.
async function ensureKnownGame(id, info) {
  id = Number(id);
  if (!(id > 0) || findGameByBggId(id)) return;
  let b = null;
  try { b = await bggThing(id); } catch (_) {}
  info = info || {};
  const entry = {
    id: 'imported_' + id, name: (b && b.name) || info.name || `Game #${id}`, bggId: id,
    year: (b && b.year) || Number(info.year) || null, designer: b && b.designers ? b.designers.join(', ') : '',
    players: (b && b.players) || info.players || '', playTime: (b && b.playTime) || info.playTime || info.time || '',
    categories: [], mechanics: (b && b.mechanics) || [], description: '',
    bggRating: b && b.rating ? b.rating.toFixed(1) : null, complexity: (b && b.weight) || 0,
    urlImage: (b && (b.image || b.img)) || info.img || null, imported: true,
  };
  EXTRA_GAMES[id] = entry;
  await persistImportedGame(entry);
}
async function myLibAdd(id, info) {
  id = Number(id);
  const a = acctMe();
  if (!a || !(id > 0)) return;
  await ensureKnownGame(id, info);
  const at = Date.now();
  await acctWrite(`libraries/${a.uid}/${id}`, 'PUT', { at });
  (_myLib = _myLib || {})[id] = at;
  _myLibStore(a.uid, _myLib);
  _myShelf.cache = null;
  _myLibRedraw();
}
async function myLibRemove(id) {
  id = Number(id);
  const a = acctMe();
  if (!a) return;
  await ownSet(id, false);
}

// ── The game page's button: yours or not ──
function myLibModalBtnHtml(game) {
  if (!game || !(game.bggId > 0) || !(typeof _navPlayer === 'function' && _navPlayer())) return '';
  return `<div class="own" data-own="${game.bggId}">${_ownHtml(game.bggId)}</div>`;
}
function _ownHtml(id, open) {
  const { own, sold } = ownState(id), user = _ownBggUser(), seen = _ownBggSeen();
  const btn = own
    ? `<button type="button" class="mylib-btn on" data-own-open aria-expanded="${!!open}">&#10003; In your library <span aria-hidden="true">&#8250;</span></button>`
    : `${sold ? '<span class="own-was">You had it</span>' : ''}<button type="button" class="mylib-btn" data-own-add>+ ${sold ? 'I have it again' : 'Add to your library'}</button>`;
  // where BGG says something else, the way to its page: only its owner can change a BGG collection
  const there = seen && user ? seen.ids.includes(Number(id)) : null;
  const differs = there !== null && there !== own && (open || (_myMark(id) !== 0 && _ownMine()));
  const link = `<a href="https://boardgamegeek.com/boardgame/${id}" target="_blank" rel="noopener">${there ? 'Take it off on BGG' : 'Add it on BGG'} &#8599;</a>`;
  const bgg = !user ? '' : differs ? `<div class="own-bgg">Your BGG collection ${there ? 'still has it' : 'doesn&rsquo;t have it yet'}. ${link}</div>`
    : open && there !== null ? `<div class="own-bgg">On your BGG collection too.</div>` : '';
  return `${btn}${open && own ? `<div class="own-menu"><button type="button" class="lp-textbtn" data-own-del>I don&rsquo;t have it any more</button></div>` : ''}${bgg}`;
}
function _ownDraw(box) { const open = !!box.querySelector('.own-menu'); box.innerHTML = _ownHtml(box.dataset.own, open); }

// ── Here and on BGG, side by side (You → Settings) ──
function ownCompareSettingsHtml() {
  return _ownBggUser() ? `<div class="stats-section you-set"><div class="stats-section-title">Your games on BoardGameGeek</div>
      <div class="stats-player-sub">BGG lets apps read a collection, not change it. This finds where your library here and your BGG collection differ, with each game&rsquo;s BGG page a tap away.</div>
      <button type="button" class="profile-edit-save" data-own-compare>Compare with BGG</button><div id="own-compare"></div></div>` : '';
}
function _ownCompareList(title, ids, say) {
  const esc = _escapeHtml, name = (id) => (findGameByBggId(id) || {}).name || `Game #${id}`;
  const list = ids.map(id => [id, name(id)]).sort((a, b) => a[1].localeCompare(b[1]));
  return `<details class="own-cmp"${list.length && list.length <= 12 ? ' open' : ''}><summary>${title} <b>${list.length}</b></summary>${list.length ? `<div class="acct-bgg-note">${say}</div><ul class="bp-list">${
    list.map(([id, n]) => `<li><a href="https://boardgamegeek.com/boardgame/${id}" target="_blank" rel="noopener">${esc(n)} &#8599;</a></li>`).join('')}</ul>` : ''}</details>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-own-compare]');
  if (!b) return;
  const box = document.getElementById('own-compare');
  b.disabled = true;
  box.innerHTML = '<div class="acct-bgg-note">Asking BGG…</div>';
  const seen = await ownBggRead(0).catch(() => null);
  b.disabled = false;
  if (!box.isConnected) return;
  if (!seen) { box.innerHTML = '<div class="acct-bgg-note">BGG didn’t answer. Try again in a moment.</div>'; return; }
  const here = new Set((_ownWho() === 'mine' ? _myShelf() : ownShelf(_ownWho() === 'stiv' ? GAMES : _dimitrisShelf())).map(g => Number(g.bggId)).filter(id => id > 0 && id < 9000000));
  const there = new Set(seen.ids);
  box.innerHTML = `<div class="bp-state"><b>${here.size} here, ${there.size} on BGG</b></div>`
    + _ownCompareList('Here, not on BGG', [...here].filter(id => !there.has(id)), 'On its BGG page: Add to Collection &rarr; Own.')
    + _ownCompareList('On BGG, not here', [...there].filter(id => !here.has(id)), 'Expansions often sit here. A game you own shows up here by itself if you add it on its page in the app.');
});

// ── Finding a game to add ──
// Every game the site knows: the shelves, the games played, BGG's top 100
// and the games on Trending; a game it doesn't know comes by its BGG link.
function _myLibIndex() {
  const out = new Map();
  // how often the person looking played each game (not everyone's plays)
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  const mine = (id) => me ? (PLAY_HISTORY[id] || []).filter(p => p.sc.some(s => s.n === me)).length : 0;
  const add = (id, name, year, img, players) => {
    id = Number(id);
    if (!(id > 0) || !name) return;
    const g = out.get(id);
    if (!g) out.set(id, { id, name, year: year || '', img: img || '', players: players || '', plays: (PLAY_HISTORY[id] || []).length, mine: mine(id) });
    else { g.year = g.year || year || ''; g.img = g.img || img || ''; g.players = g.players || players || ''; }
  };
  GAMES.forEach(g => add(g.bggId, g.name, g.year, '', g.players));
  for (const k in EXTRA_GAMES) { const g = EXTRA_GAMES[k] || {}; add(g.bggId || k, g.name, g.year, g.urlImage, g.players); }
  [typeof GIANNIS_GAMES !== 'undefined' && GIANNIS_GAMES, typeof LGEORGE_GAMES !== 'undefined' && LGEORGE_GAMES,
   typeof DIMITRIS_GAMES !== 'undefined' && DIMITRIS_GAMES].forEach(L => L && Object.values(L).forEach(g => add(g.bggId, g.name, g.year, '', g.players)));
  if (typeof BGG_TOP100 !== 'undefined') (BGG_TOP100.games || []).forEach(g => add(g.id, g.name, g.year));
  if (typeof _hot !== 'undefined' && _hot) (_hot.games || []).forEach(g => add(g.id, g.name, g.year, g.img, g.minp ? (g.minp === g.maxp ? String(g.minp) : `${g.minp}-${g.maxp}`) : ''));
  return [...out.values()];
}
const _myNorm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function _myLibSearch(q) {
  const all = _myLibIndex();
  const nq = _myNorm(q);
  if (!nq) {
    // nothing typed: the games you've played that aren't on your list yet
    const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
    return all.filter(g => !myLibHas(g.id) && me && g.mine)
      .sort((a, b) => b.mine - a.mine).slice(0, 30);
  }
  // a BoardGameGeek link (or its number) pasted in finds that game, known or not
  const link = _myLibParseLink(q);
  if (link) {
    const g = all.find(x => x.id === link.id);
    return [g || { id: link.id, name: (findGameByBggId(link.id) || {}).name || link.name || `Game #${link.id}`, year: '', img: '', players: '', plays: 0, mine: 0 }];
  }
  const words = nq.split(' ');
  return all.map(g => {
    const n = _myNorm(g.name);
    if (!words.every(w => n.includes(w))) return null;
    const rank = n === nq ? 0 : n.startsWith(nq) ? 1 : n.split(' ').some(x => x.startsWith(words[0])) ? 2 : 3;
    return { g, rank };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank || b.g.mine - a.g.mine || b.g.plays - a.g.plays || a.g.name.localeCompare(b.g.name))
    .slice(0, 40).map(x => x.g);
}

// A BoardGameGeek link: the game's id, and a name from the link.
function _myLibParseLink(text) {
  const t = String(text || '').trim();
  const m = /boardgamegeek\.com\/(?:boardgame|boardgameexpansion|thing)\/(\d+)(?:\/([^/?#]+))?/i.exec(t);
  if (!m) return null;
  const slug = decodeURIComponent(m[2] || '').replace(/-/g, ' ').trim();
  return { id: Number(m[1]), name: slug ? slug.replace(/\b\w/g, c => c.toUpperCase()) : '' };
}

let _myAddOpen = false;
function myLibOpenAdd() {
  if (!myLibActive()) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }
  let ov = document.getElementById('mylib-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'mylib-overlay';
    ov.className = 'acct-overlay mylib-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    ov.addEventListener('click', _myAddClick);
    ov.addEventListener('submit', (e) => { e.preventDefault(); _myAddSearch(); });
  }
  ov.innerHTML = `<div class="acct-sheet mylib-sheet">
      <button type="button" class="acct-x" data-mylib="close" aria-label="Close">&times;</button>
      <div class="acct-title">Add a game</div>
      <form class="lp-gsearch">
        <input type="search" class="acct-input" id="mylib-q" placeholder="A game's name" autocomplete="off" enterkeyhint="search">
        <button type="submit" class="acct-btn acct-main">Search</button>
      </form>
      <div class="mylib-hint" id="mylib-hint"></div>
      <div class="mylib-results" id="mylib-results"></div>
      <div class="acct-msg" id="mylib-msg" hidden></div>
    </div>`;
  if (!_myAddOpen) {
    _myAddOpen = true;
    ov.classList.add('open');
    ov._navClose = _myAddClose;
    if (typeof navOverlayOpened === 'function') navOverlayOpened('mylib');
  }
  _myAddQuery = '';
  _myAddResults();
  // Trending's games join the search once they've loaded
  if (typeof _loadHot === 'function' && (typeof _hot === 'undefined' || !_hot)) _loadHot().catch(() => {});
  setTimeout(() => { const q = document.getElementById('mylib-q'); if (q && !_isTouchDevice()) q.focus(); }, 60);
}
function _myAddClose() {
  const ov = document.getElementById('mylib-overlay');
  if (!ov || !_myAddOpen) return;
  _myAddOpen = false;
  ov.classList.remove('open');
  ov._navClose = null;
  if (typeof navOverlayClosed === 'function') navOverlayClosed('mylib');
}

let _myAddQuery = '';   // what was last searched (results change on the Search button, not while typing)
let _myAddList = [], _myAddState = '', _myAddSeq = 0;
function _myAddSearch() {
  const input = document.getElementById('mylib-q');
  _myAddQuery = ((input || {}).value || '').trim();
  if (input) input.blur();
  if (!_myAddQuery) { _myAddList = []; _myAddState = ''; _myAddResults(); return; }
  const seq = ++_myAddSeq;
  searchGames(_myAddQuery, (list, state) => {
    if (seq !== _myAddSeq) return;
    _myAddList = list; _myAddState = state;
    _myAddResults();
  });
}
function _myAddResults() {
  const box = document.getElementById('mylib-results');
  if (!box) return;
  const q = _myAddQuery;
  const list = q ? _myAddList : _myLibSearch('');
  const hint = document.getElementById('mylib-hint');
  if (hint) hint.textContent = q ? searchHint(q, list, _myAddState) : (list.length ? 'Games you\'ve played:' : 'Type a game\'s name and tap Search.');
  box.innerHTML = list.map(g => {
    const on = myLibHas(g.id);
    return `<div class="mylib-row">
      <img class="mylib-cover" src="images/${g.id}.jpg" alt="" loading="lazy" data-img="${_escapeHtml(g.img || '')}" onerror="__myLibImg(this)">
      <div class="mylib-info"><b>${_escapeHtml(g.name)}</b><span>${gameRowMeta(g)}</span></div>
      <button type="button" class="mylib-add${on ? ' on' : ''}" data-mylib-add="${g.id}">${on ? '&#10003; Added' : 'Add'}</button>
    </div>`;
  }).join('');
}
window.__myLibImg = function (img) {
  if (img.dataset.img && !img.dataset.tried) { img.dataset.tried = '1'; img.src = img.dataset.img; return; }
  img.onerror = null;
  img.src = 'images/game-placeholder.svg';
};

async function _myAddClick(e) {
  const ov = document.getElementById('mylib-overlay');
  if (e.target === ov || e.target.closest('[data-mylib="close"]')) { _myAddClose(); return; }
  const b = e.target.closest('[data-mylib-add]');
  if (!b || b.disabled) return;
  const id = Number(b.dataset.mylibAdd);
  b.disabled = true;
  try {
    if (myLibHas(id)) await myLibRemove(id);
    else {
      const g = _myAddList.find(x => x.id === id) || _myLibIndex().find(x => x.id === id) || {};
      await myLibAdd(id, g);
    }
  } catch (err) { _myAddSay(err.message); }
  b.disabled = false;
  _myAddResults();
}

function _myAddSay(text) {
  const m = document.getElementById('mylib-msg');
  if (m) { m.hidden = false; m.textContent = text; }
}

document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-mylib-open]')) { e.preventDefault(); myLibOpenAdd(); return; }
  const box = e.target.closest('[data-own]');
  const t = box && e.target.closest('[data-own-open], [data-own-add], [data-own-del]');
  if (!t || t.disabled) return;
  e.preventDefault();
  const id = Number(box.dataset.own);
  if (t.hasAttribute('data-own-open')) {
    const open = !box.querySelector('.own-menu');
    box.innerHTML = _ownHtml(id, open);
    if (open) ownBggRead(10 * 60e3).then(() => { if (box.isConnected && box.querySelector('.own-menu')) box.innerHTML = _ownHtml(id, true); }).catch(() => {});
    return;
  }
  if (!_ownMine()) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }   // it's kept with their account
  const on = t.hasAttribute('data-own-add');
  t.disabled = true;
  t.textContent = 'Saving…';
  try {
    await ownSet(id, on);
    if (typeof _acctToast === 'function') _acctToast(on ? 'It\'s in your library.' : 'Off your library. Its plays stay.', 3500);
    ownBggRead(0).then(() => { if (box.isConnected) box.innerHTML = _ownHtml(id, false); }).catch(() => {});
  } catch (err) { if (typeof _acctToast === 'function') _acctToast(err.message); }
  if (box.isConnected) box.innerHTML = _ownHtml(id, false);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _myAddOpen) _myAddClose(); });
