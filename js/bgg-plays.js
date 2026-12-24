// ── Your plays on BoardGameGeek ──
// The user, 24 Dec 2026: "make it so that plays immediately get uploaded in
// bgg… I am thinking to stop using the BGStats app and just use my app". BGG
// has no way for an app to write: its API only reads, its servers turn away
// other servers' posts on purpose, and it has said its private pages aren't
// for use outside browsing the site. What does work is the way SPLU, BGG
// players' own logging bookmark, has worked for years: a bookmark tapped on
// boardgamegeek.com, in the person's own signed-in browser, that logs the
// plays there as they would by hand. So:
//   - turned on in You → Settings, with the day to start from (earlier plays
//     went to BGG some other way);
//   - every play logged here with you in it, from that day on, waits in a
//     list till it's on BGG;
//   - "Send to BGG" opens BGG with the list in the link's # (which browsers
//     never send to a server); the bookmark (bgg-helper.js) shows it, skips
//     what BGG has already, logs the rest one by one, and comes back here
//     (?bgg=…) with what's done.
// Nobody's BGG password is ever asked for, kept or seen here.
const BP_KEY = 'bgl-bgg-plays';   // { [player]: { from: 'YYYY-MM-DD', sent: { playId: BGG's play id } } }, on this device
const BP_PAGE = 'https://boardgamegeek.com/wiki/page/logging';   // a light BGG page that leaves the # alone
const BP_MAX = 20;                // plays in one go: the link stays short, and it's no more than a person would log
const _bpAll = () => { try { return JSON.parse(localStorage.getItem(BP_KEY) || '{}') || {}; } catch (_) { return {}; } };
const _bpWho = () => (typeof _navPlayer === 'function' ? _navPlayer() : '') || '';
function _bpMine() { const m = _bpAll()[_bpWho()]; return m && m.from ? { from: m.from, sent: m.sent || {} } : null; }
function _bpSave(mine) {
  const all = _bpAll();
  if (mine) all[_bpWho()] = mine; else delete all[_bpWho()];
  try { localStorage.setItem(BP_KEY, JSON.stringify(all)); } catch (_) {}
}
const _bpBggUser = (n) => { const c = typeof _origCanon === 'function' ? _origCanon(n) : n; return (typeof BGG_USERS !== 'undefined' && BGG_USERS[c]) || ''; };
function _bpMyUser() { return (typeof myBggUser === 'function' && myBggUser()) || _bpBggUser(_bpWho()); }

// Plays logged here, with you in them, from that day on, that aren't on BGG yet: oldest first.
function bggPlaysWaiting() {
  const mine = _bpMine(), me = _bpWho();
  if (!mine || !me) return [];
  const out = [];
  for (const id in PLAY_HISTORY) {
    if (!(Number(id) > 0)) continue;
    for (const p of PLAY_HISTORY[id]) {
      if (!p.mp || String(p.mp).startsWith('local-') || p.date < mine.from || mine.sent[p.mp]) continue;
      if ((p.sc || []).some(s => s && s.n === me)) out.push({ bggId: Number(id), p });
    }
  }
  return out.sort((a, b) => String(a.p.t || a.p.date).localeCompare(String(b.p.t || b.p.date)));
}
// One play as the helper takes it. nth: how many the same (game, day, people,
// scores, winners) came before it, so two co-op games in one evening stay two.
function _bpPack(list) {
  const seen = new Map();
  return list.map(({ bggId, p }) => {
    const g = findGameByBggId(bggId) || {};
    const players = (p.sc || []).filter(s => s && s.n).map(s => {
      const o = { n: s.n };
      const u = _bpBggUser(s.n);
      if (u) o.u = u;
      if (s.s != null && s.s !== '') { const v = typeof _recScore === 'function' ? _recScore(s.s) : null; o.s = String(v === null ? s.s : v); }
      if (s.w) o.w = 1;
      const c = [s.r, s.tm ? `Team ${s.tm}` : ''].filter(Boolean).join(', ');
      if (c) o.c = c.slice(0, 60);
      return o;
    });
    const sig = [bggId, p.date, players.map(x => `${x.n}:${x.s || ''}:${x.w || 0}`).sort().join('|')].join('/');
    const nth = seen.get(sig) || 0;
    seen.set(sig, nth + 1);
    const o = { id: p.mp, g: bggId, name: g.name || `Game #${bggId}`, d: p.date, p: players };
    if (nth) o.k = nth;
    if (p.l) o.l = p.l;
    if (p.d) o.m = Number(p.d);
    const c = [p.b, p.c].filter(Boolean).join('\n');
    if (c) o.c = c.slice(0, 600);
    return o;
  });
}
function _bpLink(list) {
  const json = JSON.stringify({ v: 1, u: _bpMyUser(), plays: _bpPack(list) });
  const bytes = new TextEncoder().encode(json);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return `${BP_PAGE}#bgl=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
// The bookmark: it loads the helper from this site, so it can be mended
// without anyone saving the bookmark again.
function _bpBookmark() {
  const src = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}bgg-helper.js`;
  return `javascript:(function(){var s=document.createElement('script');s.src='${src}?'+Date.now();document.body.appendChild(s);})();`;
}
function bggPlaysSend() {
  const list = bggPlaysWaiting().slice(0, BP_MAX);
  if (!list.length) return;
  window.open(_bpLink(list), '_blank', 'noopener');
}
// Back from BGG: ?bgg=playId~bggPlayId.playId~bggPlayId (js/boot.js)
function bggPlaysBack(str) {
  const mine = _bpMine();
  if (!mine) return;
  let n = 0;
  for (const part of String(str).split('.')) {
    const [id, on] = part.split('~');
    if (!/^[-\w]{4,60}$/.test(id || '') || mine.sent[id]) continue;
    mine.sent[id] = /^\d{1,12}$/.test(on || '') ? Number(on) : 1;
    n++;
  }
  _bpSave(mine);
  const left = bggPlaysWaiting().length;
  if (n && typeof _acctToast === 'function') _acctToast(`${n} play${n !== 1 ? 's' : ''} on BoardGameGeek.${left ? ` ${left} still to go.` : ''}`, 5000);
  bggPlaysRedraw();
}

// ── Where it shows ──
// A line over Latest plays, while something waits.
function bggPlaysBarHtml() {
  const n = bggPlaysWaiting().length;
  return n ? `<div class="bp-bar" data-bp-bar><span><b>${n}</b> play${n !== 1 ? 's' : ''} not on BoardGameGeek yet</span><button type="button" class="bgs-btn bgs-main" data-bp="send">Send to BGG</button></div>` : '';
}
function bggPlaysRedraw() {
  document.querySelectorAll('[data-bp-bar]').forEach(e => { const h = bggPlaysBarHtml(); if (h) e.outerHTML = h; else e.remove(); });
  const box = document.getElementById('bp-set');
  if (box) box.innerHTML = _bpSetHtml();
}
function bggPlaysSettingsHtml() {
  return _bpMyUser() ? `<div class="stats-section you-set"><div class="stats-section-title">Your plays on BoardGameGeek</div><div id="bp-set">${_bpSetHtml()}</div></div>` : '';
}
let _bpHow = false;
function _bpSetHtml() {
  const esc = _escapeHtml, mine = _bpMine();
  if (!mine) {
    return `<div class="stats-player-sub">Log your plays here and have them on BGG too, as <b>${esc(_bpMyUser())}</b>. BGG doesn&rsquo;t let apps do it by themselves, so it takes a tap: this app lists the plays that aren&rsquo;t there yet, and a bookmark logs them in your own BGG page. Your BGG password is never asked for here.</div>
      <div class="bp-row"><label class="lp-field"><span>Plays from</span><input type="date" class="lp-input" id="bp-from" value="${_bpToday()}" max="${_bpToday()}"></label>
      <button type="button" class="profile-edit-save" data-bp="on">Turn it on</button></div>
      <div class="acct-bgg-note">Pick the day you stopped (or will stop) sending them from BG Stats, so nothing goes twice.</div>`;
  }
  const list = bggPlaysWaiting(), sent = Object.keys(mine.sent).length;
  const rows = list.slice(-5).reverse().map(({ bggId, p }) => `<li>${esc((findGameByBggId(bggId) || {}).name || `Game #${bggId}`)} <small>${typeof _fmtDateShort === 'function' ? _fmtDateShort(p.date) : p.date}</small> <button type="button" class="lp-textbtn" data-bp-skip="${esc(p.mp)}">It&rsquo;s there already</button></li>`).join('');
  return `<div class="bp-state"><b>${list.length ? `${list.length} waiting` : sent ? 'All of them are on BGG' : 'Nothing waiting'}</b><small>From ${typeof _fmtDateShort === 'function' ? _fmtDateShort(mine.from) : mine.from}${sent ? ` &middot; ${sent} sent` : ''}</small></div>
    ${rows ? `<ul class="bp-list">${rows}</ul>` : ''}
    ${list.length ? `<button type="button" class="profile-edit-save" data-bp="send">Send ${Math.min(list.length, BP_MAX)} to BGG</button>` : ''}
    <button type="button" class="lp-textbtn" data-bp="how" aria-expanded="${_bpHow}">${_bpHow ? 'Hide the bookmark' : 'Set up the bookmark (once)'}</button>
    ${_bpHow ? _bpHowHtml() : ''}
    <button type="button" class="lp-textbtn bp-off" data-bp="off">Turn it off</button>`;
}
const _bpToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function _bpHowHtml() {
  const touch = typeof _isTouchDevice === 'function' && _isTouchDevice(), ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const name = 'To BGG';
  return `<div class="bp-how">
      <button type="button" class="profile-edit-save" data-bp="copy">Copy the bookmark&rsquo;s address</button>
      <ol>${touch ? `
        <li>Copy the address with the button above.</li>
        <li>In ${ios ? 'Safari' : 'Chrome'}, bookmark any page (${ios ? 'Share &rarr; Add Bookmark' : '&#8942; &rarr; &#9734;'}).</li>
        <li>Edit that bookmark: name it <b>${name}</b>, and paste the address you copied over its own.</li>
        <li>Be signed in on boardgamegeek.com in the same browser.</li>` : `
        <li>Show the bookmarks bar (&#8984;/Ctrl + Shift + B) and drag this to it: <a class="bp-drag" href="${_escapeHtml(_bpBookmark())}" onclick="event.preventDefault()">${name}</a></li>
        <li>Be signed in on boardgamegeek.com in this browser.</li>`}
      </ol>
      <div class="acct-bgg-note"><b>Then, each time:</b> tap <b>Send to BGG</b> here. On the BGG page that opens, ${touch && !ios ? `tap the address bar, type <b>${name}</b> and pick the bookmark` : `tap the <b>${name}</b> bookmark`}. It shows the plays, and you tap Send.</div>
    </div>`;
}
document.addEventListener('click', async (e) => {
  const skip = e.target.closest('[data-bp-skip]');
  if (skip) { const m = _bpMine(); if (m) { m.sent[skip.dataset.bpSkip] = 1; _bpSave(m); bggPlaysRedraw(); } return; }
  const b = e.target.closest('[data-bp]');
  if (!b) return;
  const what = b.dataset.bp;
  if (what === 'send') bggPlaysSend();
  else if (what === 'on') { const d = document.getElementById('bp-from'); _bpSave({ from: (d && d.value) || _bpToday(), sent: {} }); _bpHow = true; bggPlaysRedraw(); }
  else if (what === 'off') { if (confirm('Stop listing the plays that aren’t on BGG? What’s on BGG stays.')) { _bpSave(null); _bpHow = false; bggPlaysRedraw(); } }
  else if (what === 'how') { _bpHow = !_bpHow; bggPlaysRedraw(); }
  else if (what === 'copy') {
    try { await navigator.clipboard.writeText(_bpBookmark()); b.textContent = 'Copied'; }
    catch (_) { window.prompt('Copy this address:', _bpBookmark()); }
  }
});
