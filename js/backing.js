// ── Crowdfunding together ──
// backing/{bggId}/{uid} = { s: 'backed' | 'interested', at, name, img, url, on, ends, ver, rel, arrived }
// A signed-in person marks a live campaign Interested or Backed (Trending), so
// the group sees who's in before it ends. Each player's profile lists what
// they backed, with when it should arrive: BGG's release month for the
// campaign's edition (tools/fetch-hot.py keeps it fresh in data/bgg-hot.js
// 'backed'), or the month the backer set when BGG has none. It counts as
// arrived once the backer says so, or once it's in their collection.
// data/backed.js adds backings given as a list (fixed: true until changed).

let _backing = null;        // bggId → { uid → entry }
let _backNames = {};        // uid → name, from users/
let _backPlayer = {};       // uid → the player they are (users/), for their profile
let _backFixed = {};        // uid → bggId → its line in data/backed.js (for the pledge note)
let _backRel = {};          // bggId → the campaign's delivery month (data/backed.js _rel)
let _backingLoading = null;
const BACKING_NOT_BGG = 9000000;   // ids from here up are made up (data/backed.js): no BGG page

function loadBacking(force) {
  if (_backing && !force) return Promise.resolve(_backing);
  if (!_backingLoading || force) {
    _backingLoading = Promise.all([
      fetch(`${FIREBASE_DB}/backing.json`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${FIREBASE_DB}/users.json`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('data/backed.js', { cache: 'no-cache' }).then(r => (r.ok ? r.text() : '')).then(src => JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1))).catch(() => null),
    ]).then(([b, users, fixed]) => {
      _backing = b || {};
      _backNames = {};
      _backPlayer = {};
      for (const uid in users || {}) {
        if (users[uid] && users[uid].name) _backNames[uid] = users[uid].name;
        if (users[uid] && users[uid].player) _backPlayer[uid] = users[uid].player;
      }
      _backRel = (fixed && fixed._rel) || {};
      _backingAddFixed(fixed, users);
      return _backing;
    }).finally(() => { _backingLoading = null; });
  }
  return _backingLoading;
}

// The listed backings count as their player's until that player changes one
// in the app (then Firebase has it, and that wins).
function _backingAddFixed(fixed, users) {
  _backFixed = {};
  for (const player in fixed || {}) {
    if (!Array.isArray(fixed[player])) continue;
    const uid = Object.keys(users || {}).find(u => users[u] && users[u].player === player) || `player:${player}`;
    if (!_backNames[uid]) _backNames[uid] = player;
    if (!_backPlayer[uid]) _backPlayer[uid] = player;
    for (const f of fixed[player]) {
      (_backFixed[uid] = _backFixed[uid] || {})[f.id] = f;
      const people = (_backing[f.id] = _backing[f.id] || {});
      if (!people[uid]) people[uid] = { s: 'backed', at: Date.parse(f.at) || 0, name: f.name, img: f.img, url: f.url, on: f.on, relMine: f.rel, fixed: true };
    }
  }
}
// A listed backing isn't in Firebase yet: its first change saves all of it.
async function _backingPutWhole(id, a, mine, change) {
  const e = { ...mine };
  delete e.fixed;
  change(e);
  await acctWrite(`backing/${id}/${a.uid}`, 'PUT', e);
  _backing[id][a.uid] = e;
}
function backingOnBgg(id) { return Number(id) < BACKING_NOT_BGG; }

// Everyone in on a game: [{ uid, who, s, ... }], backers first.
function backingFor(id) {
  const people = (_backing && _backing[id]) || {};
  return Object.entries(people).filter(([, e]) => e && e.s)
    .map(([uid, e]) => ({ ...e, uid, who: _backNames[uid] || 'Someone' }))
    .sort((a, b) => (a.s === 'backed' ? 0 : 1) - (b.s === 'backed' ? 0 : 1) || a.at - b.at);
}
function myBacking(id) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  return a && _backing && _backing[id] ? _backing[id][a.uid] || null : null;
}

// ── On a campaign: the two buttons, and who's in ──
function backingWhoHtml(id) {
  const all = backingFor(id);
  if (!all.length) return '';
  const esc = _escapeHtml;
  const backed = all.filter(e => e.s === 'backed').map(e => esc(e.who));
  const watching = all.filter(e => e.s === 'interested').map(e => esc(e.who));
  return `<div class="bk-who">${backed.length ? `<span class="bk-pill bk-backed">&#10003; Backed: ${backed.join(', ')}</span>` : ''}${watching.length ? `<span class="bk-pill">&#9734; Interested: ${watching.join(', ')}</span>` : ''}</div>`;
}
function backingButtonsHtml(g) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  const who = backingWhoHtml(g.id);
  if (!a) return who;
  const mine = myBacking(g.id);
  const s = mine && mine.s;
  return `<div class="bk-row">
      <button type="button" class="bk-btn${s === 'interested' ? ' on' : ''}" data-bk="${g.id}|interested">${s === 'interested' ? '&#9733; Interested' : '&#9734; Interested'}</button>
      <button type="button" class="bk-btn bk-btn-back${s === 'backed' ? ' on' : ''}" data-bk="${g.id}|backed">${s === 'backed' ? '&#10003; Backed' : 'I backed it'}</button>
    </div>${who}`;
}

// Tap again to take it back.
async function setBacking(id, state) {
  const a = acctMe();
  if (!a) { if (typeof acctOpenSheet === 'function') acctOpenSheet(); return; }
  const g = (typeof _hot !== 'undefined' && _hot && (_hot.games || []).find(x => x.id === id)) || {};
  const mine = myBacking(id);
  const path = `backing/${id}/${a.uid}`;
  if (mine && mine.s === state) {
    if (mine.fixed) throw new Error('It\'s on your list of backed games in the app, so it stays in Backed.');
    await acctWrite(path, 'DELETE');
    delete _backing[id][a.uid];
    return;
  }
  const c = g.camp || {};
  const e = { s: state, at: (mine && mine.at) || Date.now(), name: g.name || (mine && mine.name) || `Game #${id}` };
  const opt = { img: g.img || (mine && mine.img), url: c.url || (mine && mine.url), on: c.on || (mine && mine.on), ends: c.ends || (mine && mine.ends),
    ver: c.ver || (mine && mine.ver), rel: (mine && mine.rel) || c.rel };
  for (const k in opt) if (opt[k]) e[k] = String(opt[k]).slice(0, k === 'name' ? 200 : 500);
  if (mine && mine.arrived) e.arrived = true;
  if (mine && mine.relMine) e.relMine = mine.relMine;
  await acctWrite(path, 'PUT', e);
  ((_backing[id] = _backing[id] || {}))[a.uid] = e;
}

// ── When it should arrive ──
// The backer's own month, else BGG's month for the edition (fresh), else the
// campaign's (data/backed.js _rel), else BGG's year, else the month saved with
// the backing. BGG's "released" only counts with BGG's month: a game in shops
// can still be on its way to backers.
function backingRelease(id, e) {
  const fresh = typeof _hot !== 'undefined' && _hot && _hot.backed && _hot.backed[id];
  const g = typeof _hot !== 'undefined' && _hot && (_hot.games || []).find(x => x.id === Number(id));
  const bgg = (fresh && fresh.rel) || (g && g.camp && g.camp.rel) || '';
  const rel = (e && e.relMine) || (bgg.length > 4 ? bgg : '') || _backRel[id] || bgg || (e && e.rel) || '';
  const st = e && e.relMine ? '' : (fresh && fresh.relst) || (g && g.camp && g.camp.relst) || '';
  return { rel, st };
}
const _bkMonth = (y, m) => new Date(y, m - 1, 1).toLocaleString('en', { month: 'short', year: 'numeric' });
// bar: whether it has a bar (any date). The bars share one scale (the user, 30
// Dec 2026: they were "messed up"): full is due now, empty is `span` months
// away, so the sooner a game comes the fuller its bar. They used to run from
// each game's own campaign, and two games due the same month looked nothing alike.
const BK_SPAN = 12;
const _bkAway = (rel) => { const [y, m] = rel.split('-').map(Number), now = new Date(); return y * 12 + (m ? m - 1 : 11) - (now.getFullYear() * 12 + now.getMonth()); };
function backingCountdown(rel, st, span = BK_SPAN) {
  if (st === 'released') return { text: 'Out now', cls: 'out', pct: 100, bar: true };
  if (!rel) return { text: 'No release date yet', cls: '', pct: 0 };
  const [y, m] = rel.split('-').map(Number);
  const now = new Date();
  const diff = _bkAway(rel);   // a year alone: its December
  const pct = diff <= 0 ? 100 : Math.max(4, Math.round((1 - diff / (span + 1)) * 100));
  if (!m) {
    const text = y > now.getFullYear() ? `Due in ${y}` : y === now.getFullYear() ? 'Due this year' : `Was due in ${y}`;
    return { text, cls: y < now.getFullYear() ? 'late' : '', pct, bar: true };
  }
  const label = _bkMonth(y, m);
  if (diff > 1) return { text: `Due ${label} &middot; in ${diff} months`, cls: '', pct, bar: true };
  if (diff === 1) return { text: `Due ${label} &middot; next month`, cls: 'soon', pct, bar: true };
  if (diff === 0) return { text: `Due this month (${label})`, cls: 'due', pct: 100, bar: true };
  return { text: `Was due ${label} &middot; ${-diff} month${-diff > 1 ? 's' : ''} late`, cls: 'late', pct: 100, bar: true };
}
// In the backer's collection by now (their shelf, BGG collection or My games).
function _backingHas(e, id) {
  if (e.arrived) return true;
  const name = _bkPlayerOf(e.uid) || e.who;
  const lists = { 'Στιβ': () => GAMES.some(g => g.bggId === Number(id)), 'Δημητρης': () => typeof DIMITRIS_GAMES !== 'undefined' && !!DIMITRIS_GAMES[id],
    'Γιαννης Φωτοπουλος': () => typeof GIANNIS_GAMES !== 'undefined' && !!GIANNIS_GAMES[id], 'LGeorge': () => typeof LGEORGE_GAMES !== 'undefined' && !!LGEORGE_GAMES[id] };
  if (lists[name] && lists[name]()) return true;
  const user = typeof BGG_USERS !== 'undefined' && BGG_USERS[name];
  const C = typeof BGG_COLLECTIONS !== 'undefined' ? BGG_COLLECTIONS : {};
  if (user && C[user] && C[user][id]) return true;
  const a = typeof acctMe === 'function' ? acctMe() : null;
  return !!(a && e.uid === a.uid && typeof myLibHas === 'function' && myLibHas(id));
}

// In the signed-in person's BGG collection as the site knows it (Στιβ's isn't
// kept here: only his shelf, so the link stays for him).
function _bkInBggCollection(id) {
  const a = typeof acctMe === 'function' ? acctMe() : null;
  if (!a) return false;
  const user = (typeof myBggUser === 'function' && myBggUser()) || '';
  const C = typeof BGG_COLLECTIONS !== 'undefined' ? BGG_COLLECTIONS : {};
  const key = Object.keys(C).find(k => k.toLowerCase() === String(user).toLowerCase());
  return !!(key && C[key][Number(id)]);
}
// The player a backer is, as the app shows them now (a rename changes it).
function _bkPlayerOf(uid) {
  const p = _backPlayer[uid];
  return p && typeof _acctDisplay === 'function' ? _acctDisplay(p) : p;
}
// How far along a backed game is, for the backers given (all arrived, or the countdown).
function _bkStatusHtml(id, backed, rel, span) {
  const esc = _escapeHtml;
  const arrived = backed.filter(e => _backingHas(e, id));
  if (arrived.length === backed.length) return '<div class="bk-status arrived">&#10003; Arrived</div>';
  const cd = backingCountdown(rel.rel, rel.st, span);
  return `<div class="bk-status ${cd.cls}">${cd.text}${arrived.length ? ` &middot; arrived for ${arrived.map(e => esc(e.who)).join(', ')}` : ''}</div>
     ${cd.bar ? `<div class="bk-bar ${cd.cls}" aria-hidden="true"><i style="width:${cd.pct}%"></i></div>` : ''}`;
}
// The backer's own controls: the month (when BGG has none, or they set one) and "It arrived".
function _bkToolsHtml(id, mine) {
  if (!mine || mine.s !== 'backed') return '';
  // with a date set, the box for it waits behind a button (the date's said above the bar already)
  const can = !backingRelease(id, mine).rel || mine.relMine;
  return `<div class="bk-tools">
      ${can && mine.relMine ? `<button type="button" class="lp-textbtn" onclick="this.hidden = true; this.nextElementSibling.hidden = false">Change the date</button>` : ''}
      ${can ? `<label class="bk-month"${mine.relMine ? ' hidden' : ''}>Due <input type="month" value="${_escapeHtml(mine.relMine || '')}" data-bk-month="${id}" aria-label="When it's due"></label>` : ''}
      <button type="button" class="lp-textbtn" data-bk-arrived="${id}">${mine.arrived ? 'Not arrived yet' : 'It arrived'}</button>
      ${mine.arrived && Number(id) < BACKING_NOT_BGG && !_bkInBggCollection(id) ? `<a class="lp-textbtn bk-bgg" href="https://boardgamegeek.com/boardgame/${Number(id)}" target="_blank" rel="noopener">Add on BGG &#8599;</a>` : ''}
    </div>`;
}

// ── Library → Backed: what someone backed, and when it should arrive ──
// The tab is there for someone who backed something: their games, soonest
// due first and arrived last, each with its countdown; on their own (signed
// in) the month and "It arrived". Chips switch to the others who backed
// games. A row opens the game's page.
function _bkOfPlayer(name) {
  if (!_backing) return null;
  const uids = Object.keys(_backPlayer).filter(uid => _bkPlayerOf(uid) === name);
  const rows = [];
  for (const id in _backing) {
    const uid = uids.find(u => _backing[id][u] && _backing[id][u].s === 'backed');
    if (!uid) continue;
    const e = { ..._backing[id][uid], uid, who: _backNames[uid] || name };
    const rel = backingRelease(id, e);
    rows.push({ id, e, rel, came: _backingHas(e, id), due: rel.rel ? (rel.rel.length === 4 ? `${rel.rel}-12` : rel.rel) : '9999' });
  }
  if (!rows.length) return null;
  rows.sort((x, y) => (x.came - y.came) || x.due.localeCompare(y.due));
  const coming = rows.filter(r => !r.came), came = rows.filter(r => r.came);
  const next = coming.find(r => r.rel.rel && _bkAway(r.rel.rel) >= 0), late = coming.filter(r => r.rel.rel && r.rel.st !== 'released' && _bkAway(r.rel.rel) < 0).length;
  const summary = [coming.length ? `${coming.length} on the way` : '', next ? `next ${_bkShort(next.rel.rel)}` : '', late ? `${late} late` : '', came.length ? `${came.length} arrived` : ''].filter(Boolean).join(' &middot; ');
  return { uids, rows, coming, came, summary };
}
const _bkShort = (rel) => (rel.length === 4 ? rel : _bkMonth(...rel.split('-').map(Number)));
// The game's name and cover as the Backed lists show them.
function _bkGame(id, e) {
  const g = typeof _hot !== 'undefined' && _hot && ((_hot.games || []).find(x => x.id === Number(id)) || (_hot.backedGames || []).find(x => x.id === Number(id)));
  return { name: e.name || (g && g.name) || `Game #${id}`, img: e.img || (g && g.img) || '' };
}
// One backer's list.
function _bkListHtml(name, b) {
  const esc = _escapeHtml;
  const a = typeof acctMe === 'function' ? acctMe() : null;
  const own = !!(a && b.uids.includes(a.uid));
  // the scale of the bars: a year, or as far as the last one
  const span = Math.max(BK_SPAN, ...b.coming.filter(r => r.rel.rel).map(r => _bkAway(r.rel.rel)));
  const row = ({ id, e, rel }) => {
    const g = _bkGame(id, e);
    const note = _backFixed[e.uid] && _backFixed[e.uid][id] && _backFixed[e.uid][id].note;
    const others = backingFor(id).filter(o => o.s === 'backed' && !b.uids.includes(o.uid)).map(o => esc(o.who));
    const meta = [e.on ? HOT_PLATFORMS[e.on] || '' : '', others.length ? `also backed by ${others.join(', ')}` : ''].filter(Boolean).join(' &middot; ');
    return `<div class="bk-item" data-bk-prof-open="${id}">
        <img class="bk-cover" src="${esc(g.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <div class="bk-info">
          <b>${esc(g.name)}</b>
          ${note ? `<div class="bk-note">${esc(note)}</div>` : ''}
          ${meta ? `<div class="bk-meta">${meta}</div>` : ''}
          ${_bkStatusHtml(id, [e], rel, span)}
          ${own ? _bkToolsHtml(id, _backing[id][e.uid]) : ''}
        </div>
      </div>`;
  };
  return `${b.coming.map(row).join('')}
    ${b.came.length ? `<div class="hot-sec">Arrived &middot; ${b.came.length}</div>${b.came.map(row).join('')}` : ''}`;
}
let _bkWho = null;   // whose list the tab shows (a player)
const _bkMe = () => (typeof _libViewer === 'function' ? _libViewer() : localStorage.getItem('bgl-player'));
// Everyone who backed something, you first.
function _bkBackers() {
  const me = _bkMe(), names = new Set();
  for (const id in _backing || {}) for (const uid in _backing[id]) {
    const e = _backing[id][uid];
    if (e && e.s === 'backed' && _bkPlayerOf(uid)) names.add(_bkPlayerOf(uid));
  }
  return [...names].sort((x, y) => (y === me) - (x === me) || x.localeCompare(y));
}
// Whether the Library shows the tab: you've backed something.
function backingMine() { const me = _bkMe(); return !!(me && _bkOfPlayer(me)); }
function showBackedView() {
  const box = document.getElementById('backed-view');
  if (!box) return;
  if (!box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-gb="bkwho"]');
      if (chip) { _bkWho = chip.dataset.v; _bkViewRender(box); }
    });
  }
  if (!_backing) box.innerHTML = '<div class="stats-player-sub gb-empty">Loading&hellip;</div>';
  loadBacking().then(() => _bkViewRender(box)).catch(() => {
    box.innerHTML = '<div class="stats-player-sub gb-empty">The backed games couldn&rsquo;t be loaded. Try again in a moment.</div>';
  });
}
function _bkViewRender(box) {
  const esc = _escapeHtml;
  const me = _bkMe(), backers = _bkBackers();
  if (!backers.includes(_bkWho)) _bkWho = backers[0] || null;
  const b = _bkWho && _bkOfPlayer(_bkWho);
  box.innerHTML = b ? `<div class="bk-view">
      ${backers.length > 1 ? `<div class="gb-chips bk-view-who">${_gbChips('bkwho', backers.map(n => [esc(n), n === me ? 'Mine' : esc(n)]), v => v === esc(_bkWho))}</div>` : ''}
      <h2 class="bk-view-title">${_bkWho === me ? 'Your backed games' : `${esc(_bkWho)}&rsquo;s backed games`}</h2>
      <div class="bk-view-sum">${b.summary}${b.coming.some(r => r.rel.rel) ? '<br>The fuller the bar, the sooner it should arrive.' : ''}</div>
      ${_bkListHtml(_bkWho, b)}
    </div>` : '<div class="stats-player-sub gb-empty">Nothing backed yet. On a live campaign in Crowdfunding, tap <b>I backed it</b>.</div>';
}
// After a change (a month, "It arrived", a new backing): the tab, and whether it's there.
function _bkProfRedraw() {
  const box = document.getElementById('backed-view');
  if (box && box.classList.contains('open')) _bkViewRender(box);
  if (typeof _navSync === 'function') _navSync();
}
document.addEventListener('click', (e) => {
  const row = e.target.closest('[data-bk-prof-open]');
  if (row && !e.target.closest('input, label, a, button') && typeof openBackedGame === 'function') openBackedGame(Number(row.dataset.bkProfOpen));
});
// ── Trending → Interested: the campaigns you're watching ──
function backingInterestedIds() {
  const me = _bkMe();
  if (!_backing || !me) return [];
  return Object.keys(_backing)
    .filter(id => Object.entries(_backing[id]).some(([uid, e]) => e && e.s === 'interested' && _bkPlayerOf(uid) === me))
    .map(Number);
}
// One whose campaign is over (it's left the list): back it after all, or let it go.
function backingInterestedRowHtml(id) {
  const esc = _escapeHtml;
  const me = _bkMe(), mine = myBacking(id);
  const e = (mine && mine.s === 'interested' ? mine : null)
    || backingFor(id).find(x => x.s === 'interested' && _bkPlayerOf(x.uid) === me) || {};
  const g = _bkGame(id, e);
  const ended = e.ends && !isNaN(Date.parse(e.ends)) ? ` ${new Date(e.ends).toLocaleDateString('en', { day: 'numeric', month: 'short' })}` : '';
  return `<div class="bk-item" data-bk-prof-open="${id}">
      <img class="bk-cover" src="${esc(g.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="bk-info">
        <b>${esc(g.name)}</b>
        <div class="bk-meta"><span class="bk-ended">${HOT_PLATFORMS[e.on] || 'Campaign'} ended${ended}</span></div>
        ${backingWhoHtml(id)}
        ${mine && mine.s === 'interested' ? `<div class="bk-tools">
          <button type="button" class="lp-textbtn" data-bk="${id}|backed">I backed it</button>
          <button type="button" class="lp-textbtn" data-bk="${id}|interested">Not interested</button>
        </div>` : ''}
      </div>
    </div>`;
}

// Facts for a listed game BGG doesn't have (data/backed.js: about, cover).
function backingListed(id) {
  for (const uid in _backFixed) if (_backFixed[uid][id]) return _backFixed[uid][id];
  return null;
}

// The month a backer sets when BGG has none, and "it arrived".
async function setBackingMonth(id, month) {
  const a = acctMe();
  const mine = myBacking(id);
  if (!a || !mine) return;
  const v = /^\d{4}-\d{2}$/.test(month) ? month : '';
  if (mine.fixed) return _backingPutWhole(id, a, mine, e => { if (v) e.relMine = v; else delete e.relMine; });
  await acctWrite(`backing/${id}/${a.uid}/relMine`, v ? 'PUT' : 'DELETE', v || undefined);
  if (v) mine.relMine = v; else delete mine.relMine;
}
async function setBackingArrived(id) {
  const a = acctMe();
  const mine = myBacking(id);
  if (!a || !mine) return;
  const v = !mine.arrived;
  if (mine.fixed) await _backingPutWhole(id, a, mine, e => { if (v) e.arrived = true; else delete e.arrived; });
  else {
    await acctWrite(`backing/${id}/${a.uid}/arrived`, v ? 'PUT' : 'DELETE', v || undefined);
    if (v) mine.arrived = true; else delete mine.arrived;
  }
  let where = null;
  try { where = await _bkToShelf(id, mine, v); } catch (e) { console.warn('Backed game: not put on the shelf', e); }
  if (v && typeof _acctToast === 'function') {
    _acctToast(where === 'shelf' ? 'On your shelf as a new arrival.\nBGG doesn\'t let apps add to a collection: "Add on BGG" opens its page.'
      : where === 'mine' ? 'Added to My games.' : 'Marked as arrived.', 6000);
  }
}

// ── "It arrived": on the backer's shelf at once (the user, 4 Dec 2026) ──
// Στιβ's shelf is GAMES (data/games.js): the BGG sync (tools/sync-collections.py,
// every 6 hours) adds a game he marks arrived as a new arrival for good. Till
// then it's put there on this phone, kept until GAMES has it. Anyone signed
// in with a list of their own gets it in My games. (Δημητρης's shelf follows
// his BGG collection, so it's there once he adds it on BGG.)
const BK_SHELF_PENDING = 'bgl-arrived-shelf';
const _bkAddedHere = new Set();   // put in My games by "It arrived" this visit (undone by "Not arrived yet")
function _bkPending() { try { return JSON.parse(localStorage.getItem(BK_SHELF_PENDING) || '{}') || {}; } catch (_) { return {}; } }
function _bkPendingSave(o) {
  try { if (Object.keys(o).length) localStorage.setItem(BK_SHELF_PENDING, JSON.stringify(o)); else localStorage.removeItem(BK_SHELF_PENDING); } catch (_) {}
}
const _bkOnShelf = (id) => GAMES.some(g => g.bggId === Number(id));
// At load: the arrivals the sync hasn't brought yet.
(function backingShelfPending() {
  if (typeof GAMES === 'undefined') return;
  const o = _bkPending();
  let changed = false;
  for (const id in o) {
    if (!o[id] || _bkOnShelf(id)) { delete o[id]; changed = true; } else GAMES.push(o[id]);
  }
  if (changed) _bkPendingSave(o);
})();
// A GAMES entry like the sync's new arrivals (row 0: on no shelf yet).
async function _bkShelfEntry(id, mine) {
  let b = null;
  try { b = typeof bggThing === 'function' ? await bggThing(id) : null; } catch (_) { b = null; }
  const known = (typeof findGameByBggId === 'function' && findGameByBggId(id)) || backingListed(id) || {};
  const w = (b && b.weight) || Number(known.complexity) || 0;
  const d = new Date();
  const mech = (b && b.mechanics) || known.mechanics || [];
  return {
    id: `arrived_${id}`, name: (b && b.name) || mine.name || known.name || `Game #${id}`, bggId: id,
    year: (b && b.year) || known.year || null, designer: b && b.designers ? b.designers.slice(0, 3).join(', ') : (known.designer || ''),
    row: 0, col: 0, newArrival: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    categories: mech.includes('Cooperative Game') ? ['Co-op'] : [], players: (b && b.players) || known.players || '',
    playTime: (b && b.playTime) || known.playTime || '', complexity: w, bggRating: b && b.rating ? Math.round(b.rating * 10) / 10 : (known.bggRating || null),
    spineColor: ['#2e3a6e', '#2e5a7a', '#2e7a73', '#3a6e3a', '#3b7a4f', '#444b6e', '#5a2e7a', '#6e2e2e', '#6e4a2e', '#7a2e52', '#7a3b2e', '#7a6b2e'][id % 12],
    boxSize: w >= 3.5 ? 'xl' : w >= 2.5 ? 'lg' : w >= 1.8 ? 'md' : 'sm', mechanics: mech.slice(0, 6), description: '',
    urlImage: (b && (b.image || b.img)) || mine.img || known.urlImage || null, pendingArrival: true,
  };
}
// → 'shelf' | 'mine' | null: where it went (or came off, when on is false).
async function _bkToShelf(id, mine, on) {
  const a = acctMe();
  id = Number(id);
  if (!a || !(id > 0) || id >= BACKING_NOT_BGG) return null;
  if (_acctDisplay(a.player) === ACCT_OWNERS.stiv) {
    const o = _bkPending();
    if (on) {
      if (_bkOnShelf(id)) return 'shelf';
      const g = await _bkShelfEntry(id, mine);
      o[id] = g;
      GAMES.push(g);
    } else {
      if (!o[id]) return null;
      const i = GAMES.findIndex(g => g.bggId === id && g.pendingArrival);
      if (i >= 0) GAMES.splice(i, 1);
      delete o[id];
    }
    _bkPendingSave(o);
    if (typeof _libRedraw === 'function') _libRedraw();
    return 'shelf';
  }
  if (typeof myLibActive !== 'function' || !myLibActive()) return null;
  if (on && !myLibHas(id)) { await myLibAdd(id, { name: mine.name, img: mine.img }); _bkAddedHere.add(id); return 'mine'; }
  if (!on && _bkAddedHere.has(id)) { await myLibRemove(id); _bkAddedHere.delete(id); }
  return null;
}

// Clicks anywhere (Trending's list and the game sheet). Caught before the
// card's own click, which opens the sheet.
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-bk], [data-bk-arrived]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  if (b.disabled) return;
  b.disabled = true;
  try {
    if (b.dataset.bk) {
      const [id, state] = b.dataset.bk.split('|');
      await setBacking(Number(id), state);
    } else {
      await setBackingArrived(Number(b.dataset.bkArrived));
    }
  } catch (err) { if (typeof _acctToast === 'function') _acctToast(err.message); }
  b.disabled = false;
  if (typeof backingRedraw === 'function') backingRedraw();
  _bkProfRedraw();
}, true);
document.addEventListener('change', async (e) => {
  const m = e.target.closest('[data-bk-month]');
  if (!m) return;
  try { await setBackingMonth(Number(m.dataset.bkMonth), m.value); } catch (err) { if (typeof _acctToast === 'function') _acctToast(err.message); }
  if (typeof backingRedraw === 'function') backingRedraw();
  _bkProfRedraw();
});
