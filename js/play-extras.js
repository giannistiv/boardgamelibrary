// ── More than the result: points by category and expansions, per play ──
// The user, 6 Nov 2026. A play's points by category come from its score
// sheet: a BG Stats export's (data/play-extras.js, tools/build-play-extras.py)
// or the app's own (plays/{id}.ss, js/score-sheet.js). Its expansions come from
// the export's expansionPlays or the app's plays/{id}.x. A game's page shows
// where the points come from and how it goes with each expansion; both are
// the viewer's own where they've played (everyone's otherwise).

// data/play-extras.js knows a play by its entry time (e): two plays of a day
// can share a play time, never an entry time.
const _pxIndex = new Map();   // bggId → the entry times as numbers, for near matches
function _pxFind(bggId, p) {
  const all = typeof PLAY_EXTRAS !== 'undefined' && PLAY_EXTRAS[bggId];
  const e = p && (p.e || p.t);
  if (!all || !e) return null;
  // the players have to fit: a play copied in BG Stats keeps its entry time
  const names = new Set((p.sc || []).map(s => s.n));
  const fits = (k) => {
    const ss = all[k].ss;
    return !ss || Object.values(ss).every(c => Object.keys(c).every(n => names.has((typeof NAME_MAP !== 'undefined' && NAME_MAP[n]) || n)));
  };
  if (all[e] && fits(e)) return all[e];
  // a copy can be a few seconds out: the nearest within ten minutes (one with
  // no sheet, within a minute) that isn't another play's own
  let idx = _pxIndex.get(bggId);
  if (!idx) { idx = Object.keys(all).map(k => ({ k, ms: Date.parse(k.replace(' ', 'T')) })); _pxIndex.set(bggId, idx); }
  const ms = Date.parse(String(e).replace(' ', 'T'));
  const theirs = new Set((PLAY_HISTORY[bggId] || []).filter(q => q !== p).map(q => q.e || q.t));
  const near = idx.filter(x => x.k !== e && !theirs.has(x.k) && Math.abs(x.ms - ms) <= (all[x.k].ss ? 600000 : 60000))
    .sort((a, b) => Math.abs(a.ms - ms) - Math.abs(b.ms - ms)).find(x => fits(x.k));
  return near ? all[near.k] : null;
}
// The expansions a play was played with (BGG ids). A play logged in the app,
// or uploaded since uploads keep these (det), says itself; any other is
// looked up in data/play-extras.js.
function playExpansionsOf(bggId, p) {
  if (p.mp || p.det) return (p.x || []).map(Number);
  const e = _pxFind(bggId, p);
  return (e && e.x) || [];
}
// A play's points by category: { category: { player: points } }, or null.
function playPointsOf(bggId, p) {
  if (p.mp) return p.ss && typeof scoreSheetBreakdown === 'function' ? scoreSheetBreakdown(p.ss, p.sc, bggId) : null;
  if (p.pts || p.det) return p.pts || null;
  const e = _pxFind(bggId, p);
  if (!e || !e.ss) return null;
  const out = {};
  for (const cat in e.ss) {
    out[cat] = {};
    for (const n in e.ss[cat]) out[cat][(typeof NAME_MAP !== 'undefined' && NAME_MAP[n]) || n] = e.ss[cat][n];
  }
  return out;
}
// The expansions known for a game: [[id, name], ...] (owned by anyone here,
// played with, or on its score sheet).
function expansionsOf(bggId) {
  return (typeof EXPANSIONS_OF !== 'undefined' && EXPANSIONS_OF[bggId]) || [];
}

// ── From a BG Stats file being uploaded (js/boot.js) ──
// The play's expansions and its points by category, taken as
// tools/build-play-extras.py takes them, so an upload in the app brings them
// too. nameOf(playerScore, i): the name the play is saved with. Firebase keys
// can't hold every category or name ("1/2 per Grain"), so the points go up as
// a list: pts = [{ c: category, n: [names], v: [points] }].
const PX_ROUNDS = /\{(row|round|roundLabel)\}|^Round \d+$/;
// a number as typed: "41", "2,5", or a sum like "14+10" (js/records.js reads scores so)
const _pxNumOf = (v) => {
  const t = String(v == null ? '' : v).replace(',', '.');
  if (typeof _recScore === 'function') return _recScore(t);
  const x = parseFloat(t);
  return isFinite(x) ? x : null;
};
function bgsPlayExtras(play, gamesById, nameOf) {
  const out = { det: 1 };
  const xs = (play.expansionPlays || []).map(x => Number((gamesById[x.gameRefId] || {}).bggId)).filter(x => x > 0);
  if (xs.length) out.x = [...new Set(xs)].sort((a, b) => a - b);
  let ss = null;
  try { ss = play.scoresheet ? JSON.parse(play.scoresheet) : null; } catch (_) { ss = null; }
  if (!ss) return out;
  const byUuid = {};
  (play.playerScores || []).forEach((ps, i) => {
    let meta = {};
    try { meta = JSON.parse(ps.metaData || '{}'); } catch (_) { /* no sheet link */ }
    if (meta.scoreUuid) byUuid[meta.scoreUuid] = nameOf(ps, i);
  });
  const pts = new Map();
  for (const g of ss.groups || ss.rounds || []) {
    for (const r of g.rows || []) {
      const label = String(r.label || '').trim(), t = r.type;
      if (!label || PX_ROUNDS.test(label) || t === 'radioOverall' || t === 'ignoredForTotal') continue;
      for (const uuid in r.scores || {}) {
        const name = byUuid[uuid], v = r.scores[uuid];
        if (!name || v === '' || v == null || v === false || String(v).toLowerCase() === 'false') continue;
        let x = _pxNumOf(t === 'checkbox' || t === 'radio' ? r.value : v);
        if (x === null) continue;
        if (r.negative) x = -Math.abs(x);
        const c = pts.get(label) || new Map();
        c.set(name, Math.round(((c.get(name) || 0) + x) * 100) / 100);
        pts.set(label, c);
      }
    }
  }
  if (pts.size) out.pts = [...pts].map(([c, m]) => ({ c, n: [...m.keys()], v: [...m.values()] }));
  return out;
}

const _pxMe = (n, me, meCanon) => n === me || (typeof _origCanon === 'function' && _origCanon(n) === meCanon);
const _pxNum = (x) => (Math.round(x * 10) / 10).toLocaleString('en');

// ── Where the points come from ──
// The winners' points only (the user, 4 Dec 2026): in each play with a score
// sheet, what share of the winner's points each row gave, then the average
// of those shares over the plays. A row a winner didn't score in counts as
// 0%, so the shares add up to 100%; one that takes points away is a share
// below 0 (of the points scored). A play no one wins (Dorfromantik, a
// Storyteller's seat…) counts everyone at the table; a shared sheet
// ("Together") is the table's own score. A co-op loss has no winner, so
// it's left out.
// A game with a different sheet for each scenario (Welcome to the Moon's
// Adventures) gets this per scenario on its own board (opts.scenario: the
// plays given are one scenario's; opts.min: fewest scored plays to show).
function buildPointsHtml(game, plays, opts) {
  const one = !!(opts && opts.scenario), min = (opts && opts.min) || 2;
  if (!one && typeof SCORESHEET_VARS !== 'undefined' && SCORESHEET_VARS[game.bggId]) return '';
  if (!plays || plays.length < min) return '';
  const id = game.bggId;
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  const cats = new Map();   // category → { share: sum of shares, pts: sum of points, best: {v, n, date} }
  let n = 0, wins = 0;
  for (const p of plays) {
    const pts = playPointsOf(id, p);
    if (!pts) continue;
    const people = new Set();
    for (const cat in pts) for (const who in pts[cat]) people.add(who);
    let whose;
    if (people.has('Together')) whose = ['Together'];
    else {
      const open = typeof isNoResultPlay === 'function' && isNoResultPlay(p);
      const won = new Set((p.sc || []).filter(s => s && (open || s.w)).map(s => canon(s.n)));
      whose = [...people].filter(who => won.has(canon(who)));
    }
    let used = 0;
    for (const who of whose) {
      let scored = 0;
      for (const cat in pts) { const v = Number(pts[cat][who]); if (isFinite(v) && v > 0) scored += v; }
      if (scored <= 0) continue;
      used++;
      for (const cat in pts) {
        const v = Number(pts[cat][who]);
        if (!isFinite(v) || !v) continue;
        const c = cats.get(cat) || { share: 0, pts: 0, best: null };
        c.share += v / scored;
        c.pts += v;
        if (!c.best || Math.abs(v) > Math.abs(c.best.v)) c.best = { v, n: who, date: p.date };
        cats.set(cat, c);
      }
    }
    if (used) { n++; wins += used; }
  }
  if (n < min || !cats.size) return '';
  const rows = [...cats.entries()]
    .map(([cat, c]) => ({ cat, share: c.share / wins, pts: c.pts / wins, best: c.best }))
    .sort((a, b) => Math.abs(b.share) - Math.abs(a.share));
  const top = Math.max(...rows.map(r => Math.abs(r.share)), 0.01);
  const pct = (x) => { const v = Math.round(Math.abs(x) * 100); return `${x < 0 ? '&minus;' : ''}${v || (x ? '&lt;1' : 0)}%`; };
  const esc = _escapeHtml;
  const SHOW = 12;
  const whom = `${n} play${n !== 1 ? 's' : ''} with a score sheet${wins > n ? ` (${wins} winners)` : ''}`;
  return `
        <div class="gi-block">
          <div class="gr-title">Where the points come from</div>
          <div class="gi-sub">Only the winners, in ${whom}: the average share of a winner&rsquo;s points from each, then the average points.</div>
          ${rows.slice(0, SHOW).map(r => {
            const tip = `${r.cat}: ${pct(r.share).replace('&minus;', '-').replace('&lt;', '<')} of a winner's points on average, ${_pxNum(r.pts)} points${r.best ? ` · most in one win: ${_pxNum(r.best.v)} (${r.best.n})` : ''}`;
            return `
          <div class="pt-p sp-row${r.share < 0 ? ' neg' : ''}" title="${esc(tip)}">
            <span class="pt-p-name">${esc(r.cat)}</span>
            <span class="pt-p-bar"><i style="width:${Math.max(3, Math.round((Math.abs(r.share) / top) * 100))}%"></i></span>
            <span class="pt-p-val">${pct(r.share)}<small> &middot; ${_pxNum(r.pts)}</small></span>
          </div>`;
          }).join('')}
          ${rows.length > SHOW ? `<div class="pt-game-more">+${rows.length - SHOW} more</div>` : ''}
        </div>`;
}

// ── With each expansion ──
function buildExpansionsHtml(game, plays) {
  if (!plays || plays.length < 2) return '';
  const id = game.bggId;
  const named = new Map(expansionsOf(id).map(([x, name]) => [Number(x), name]));
  // a figure, not progress: the viewer's plays, or everyone's (said so) when they have none
  const own = typeof progressPlaysOf === 'function' ? progressPlaysOf(plays) : { plays, mine: false };
  const mineOnly = own.mine ? own : { plays, mine: false };
  const use = mineOnly.plays;
  const me = typeof _ptViewer === 'function' ? _ptViewer() : null;
  const meCanon = me && typeof _origCanon === 'function' ? _origCanon(me) : me;
  const coop = typeof _recIsCoop === 'function' && _recIsCoop(game, plays);
  const by = new Map();   // expansion id (0: none) → { plays, wins, decided }
  let any = 0;
  for (const p of use) {
    const xs = playExpansionsOf(id, p);
    if (xs.length) any++;
    const seat = mineOnly.mine ? p.sc.find(s => _pxMe(s.n, me, meCanon)) : null;
    const decided = typeof isNoResultPlay === 'function' ? !isNoResultPlay(p) : true;
    const won = seat ? !!seat.w : coop ? p.sc.some(s => s.w) : false;
    for (const x of (xs.length ? xs : [0])) {
      const r = by.get(x) || { plays: 0, wins: 0, decided: 0 };
      r.plays++;
      if (decided && (seat || coop)) { r.decided++; if (won) r.wins++; }
      by.set(x, r);
    }
  }
  if (!any) return '';
  const esc = _escapeHtml;
  const rows = [...by.entries()].sort((a, b) => (a[0] === 0) - (b[0] === 0) || b[1].plays - a[1].plays);
  const top = Math.max(...rows.map(([, r]) => r.plays));
  const nameOf = (x) => x === 0 ? 'Base game only' : named.get(x) || ((typeof findGameByBggId === 'function' && findGameByBggId(x)) || {}).name || `Expansion #${x}`;
  const short = (s) => typeof _gnShort === 'function' ? _gnShort(s, game.name) : s;
  return `
        <div class="gi-block">
          <div class="gr-title">With expansions</div>
          <div class="gi-sub">${mineOnly.mine ? 'Your' : 'Everyone&rsquo;s'} ${use.length} play${use.length !== 1 ? 's' : ''}, ${any} with expansions${rows.some(([, r]) => r.decided) ? `, and how often ${mineOnly.mine ? 'you' : coop ? 'the table' : 'they'} won` : ''}.</div>
          ${rows.map(([x, r]) => `
          <div class="pt-p${x ? '' : ' xp-base'}">
            <span class="pt-p-name">${esc(x ? short(nameOf(x)) : nameOf(x))}</span>
            <span class="pt-p-bar"><i style="width:${Math.max(3, Math.round((r.plays / top) * 100))}%"></i></span>
            <span class="pt-p-val">${r.plays}${r.decided ? `<small> &middot; ${Math.round((r.wins / r.decided) * 100)}% won</small>` : ''}</span>
          </div>`).join('')}
        </div>`;
}
