// ── Game page insights (Plays tab) ──
// Characters: how each role logged in BGStats (a character, hero, spirit,
// faction…) has done, and your favourite and best. Your scores: your score
// in the game play by play, and whether you're getting better.

// "Leadership／Hawkeye" (an aspect and a hero) counts for both.
function _giRoleTags(r) { return String(r || '').split('／').map(x => x.trim()).filter(Boolean); }

// Two tables (the user, 7 Dec 2026, after the 7 Wonders Architects board: a
// row with everyone's numbers, your favourite above it and your rows lit up
// was messy): your characters, from your plays, and everyone's.
// A game whose own board has its characters leaves them to it.
const GI_ROLES_ON_BOARD = new Set([346703, 284653]);   // 7 Wonders Architects' wonders, Mind MGMT's two sides
// Parts of a combined character that are a kind of their own, listed apart.
const GI_ROLE_GROUPS = { 285774: { label: 'Aspects', tags: ['Aggression', 'Justice', 'Leadership', 'Protection', 'Basic', 'Pool'] } };   // Marvel Champions

function buildRolesHtml(game, plays) {
  if (!plays || plays.length < 3 || GI_ROLES_ON_BOARD.has(Number(game.bggId))) return '';
  const noResult = isNoResultGame(game.bggId);
  const me = _ptViewer();
  const meC = me && typeof _origCanon === 'function' ? _origCanon(me) : me;
  const isMe = (n) => !!me && (n === me || (typeof _origCanon === 'function' && _origCanon(n) === meC));
  const group = GI_ROLE_GROUPS[Number(game.bggId)];
  const inGroup = group ? new Set(group.tags.map(t => t.toLowerCase())) : null;
  const tags = new Map();   // lower case → {spell: {name: n}, plays, wins, dec, mine, myWins, myDec}
  const sets = new Set();   // which roles were at the table, play by play
  let withRoles = 0, myPlays = 0, myWithRoles = 0;
  for (const p of plays) {
    let any = false;
    const mine = p.sc.some(s => s && isMe(s.n));
    if (mine) myPlays++;
    const dec = isNoResultPlay(p, game.bggId) ? 0 : 1;  // no result: neither won nor lost
    sets.add(p.sc.flatMap(s => s ? _giRoleTags(s.r).map(t => t.toLowerCase()) : []).sort().join('\u0000'));
    let myRole = false;
    for (const s of p.sc) {
      if (!s) continue;
      for (const t of _giRoleTags(s.r)) {
        any = true;
        const k = t.toLowerCase();   // one character however it was typed
        const r = tags.get(k) || { spell: {}, plays: 0, wins: 0, dec: 0, mine: 0, myWins: 0, myDec: 0 };
        r.spell[t] = (r.spell[t] || 0) + 1;
        r.plays++;
        const d = isNoResultSeat(s) ? 0 : dec;   // the Storyteller neither wins nor loses
        r.dec += d;
        if (s.w) r.wins++;
        if (isMe(s.n)) { r.mine++; r.myDec += d; if (s.w) r.myWins++; myRole = true; }
        tags.set(k, r);
      }
    }
    if (any) withRoles++;
    if (myRole) myWithRoles++;
  }
  if (withRoles < 3 || tags.size < 2) return '';
  sets.delete('');
  for (const r of tags.values()) r.name = Object.entries(r.spell).sort((a, b) => b[1] - a[1])[0][0];
  const list = [...tags.values()];
  const pct = (w, n) => (n ? Math.round((w / n) * 100) : 0);
  const esc = _escapeHtml;
  const coop = !noResult && _recIsCoop(game, plays);
  const n = (k, w) => `${k} ${w}${k !== 1 ? 's' : ''}`;

  // Seats, not characters: a co-op game where every play has the same roles
  // (Sky Team's pilot and co-pilot) wins or loses together, so every seat has
  // the same record. Only how you did in each seat says anything.
  if (!noResult && sets.size === 1 && coop) {
    const mine = list.filter(r => r.mine > 0).sort((a, b) => b.mine - a.mine);
    if (!mine.length) return '';
    return `
        <div class="gi-block">
          <div class="gr-title">Your seat</div>
          <div class="gi-sub">Written down in ${myWithRoles} of your ${n(myPlays, 'play')}. Everyone at the table wins or loses together, so here's how you did in each seat.</div>
          ${_giRoleTable(mine, { mine: true, noResult, head: 'Seat' })}
        </div>`;
  }

  const split = (rows) => group ? [rows.filter(r => !inGroup.has(r.name.toLowerCase())), rows.filter(r => inGroup.has(r.name.toLowerCase()))] : [rows, []];
  const yours = list.filter(r => r.mine > 0).sort((a, b) => b.mine - a.mine || b.myWins - a.myWins);
  const all = list.slice().sort((a, b) => b.plays - a.plays || b.wins - a.wins);
  const [yMain, yGroup] = split(yours), [aMain, aGroup] = split(all);
  const what = noResult ? '' : coop ? ' A character&rsquo;s wins are its team&rsquo;s.' : '';
  return `
        <div class="gi-block">
          ${yours.length ? `<div class="gr-title">Your characters</div>
          <div class="gi-sub">From the ${n(myWithRoles, 'play')} of yours with them written down${myWithRoles < myPlays ? ` (of ${myPlays})` : ''}.</div>
          ${_giRoleTable(yMain, { mine: true, noResult, group: group && yGroup.length ? { label: group.label, rows: yGroup } : null })}` : ''}
          <div class="gr-title${yours.length ? ' gi-gap' : ''}">Everyone&rsquo;s characters</div>
          <div class="gi-sub">From all ${n(withRoles, 'play')} with them written down.${what}</div>
          ${_giRoleTable(aMain, { mine: false, noResult, group: group && aGroup.length ? { label: group.label, rows: aGroup } : null })}
        </div>`;
}
// A table of characters: yours (o.mine) or everyone's; the first 8, the rest
// behind "Show all"; a group (Marvel Champions' aspects) under its own heading.
function _giRoleTable(rows, o) {
  const esc = _escapeHtml;
  const SHOW = 8;
  const pct = (w, d) => (d ? Math.round((w / d) * 100) : null);
  const row = (r, hide) => {
    const k = o.mine ? r.mine : r.plays, w = o.mine ? r.myWins : r.wins, d = o.mine ? r.myDec : r.dec, x = pct(w, d);
    return `<tr${hide ? ' class="gi-more" hidden' : ''}><th scope="row">${esc(r.name)}</th><td>${k}</td>${o.noResult ? '' : `<td>${d ? w : '–'}</td><td class="w7-rate"><span>${o.mine ? '' : `<span class="w7-bar"><i style="width:${x ? Math.max(4, x) : 0}%"></i></span>`}<b>${x == null ? '–' : `${x}%`}</b></span></td>`}</tr>`;
  };
  const cols = o.noResult ? 2 : 4;
  const body = rows.map((r, i) => row(r, i >= SHOW)).join('')
    + (o.group ? `<tr class="gi-grouph"><th colspan="${cols}">${esc(o.group.label)}</th></tr>${o.group.rows.map(r => row(r, false)).join('')}` : '');
  const more = rows.length - SHOW;
  return `<div class="gi-wrap"><table class="w7-table gi-table"><thead><tr><th scope="col">${o.head || 'Character'}</th><th scope="col">Played</th>${o.noResult ? '' : '<th scope="col">Won</th><th scope="col">Win rate</th>'}</tr></thead><tbody>${body}</tbody></table></div>
          ${more > 0 ? `<button type="button" class="gi-showall" onclick="const t=this.previousElementSibling;const h=t.querySelector('tr.gi-more[hidden]');t.querySelectorAll('tr.gi-more').forEach(r=>r.hidden=!h);this.textContent=h?'Show fewer':'Show all ${rows.length}'">Show all ${rows.length}</button>` : ''}`;
}

// Your scores in this game, oldest to newest, and the trend.
function buildScoreTrendHtml(game, plays) {
  const me = _ptViewer();
  if (!me || !plays || plays.length < 3) return '';
  const asc = plays.slice().reverse().sort(byPlayOrder);
  const pts = [];
  for (const p of asc) {
    const s = p.sc.find(x => x && x.n === me);
    if (!s) continue;
    const v = _recScore(s.s);
    if (v !== null) pts.push({ v, w: !!s.w, date: p.date });
  }
  if (pts.length < 3 || pts.every(x => x.v === 0)) return '';   // all zeros: no score kept
  const low = _recLowBest(asc, _recIsCoop(game, plays));
  const better = (a, b) => (low ? a < b : a > b);
  const avgOf = xs => xs.reduce((a, x) => a + x.v, 0) / xs.length;
  const num = n => _recNum(Math.round(n * 10) / 10);

  // the chart: the last 40 plays, better always up
  const shown = pts.slice(-40);
  const vals = shown.map(x => x.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const W = 300, H = 90, P = 7;
  const x = i => (shown.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (shown.length - 1));
  const y = v => { const f = (v - lo) / (hi - lo); return P + (low ? f : 1 - f) * (H - 2 * P); };
  const all = avgOf(pts);
  const line = shown.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const dots = shown.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.4" class="${p.w ? 'w' : 'l'}"><title>${_fmtDateShort(p.date)}: ${num(p.v)}${p.w ? ' (won)' : ''}</title></circle>`).join('');
  const avgY = y(all).toFixed(1);

  let best = pts[0];
  for (const p of pts) if (better(p.v, best.v)) best = p;

  // trend: the last five against everything before them
  let trend = '';
  if (pts.length >= 8) {
    const recent = avgOf(pts.slice(-5)), before = avgOf(pts.slice(0, -5));
    const gain = low ? before - recent : recent - before;
    const step = Math.max(1, Math.abs(before) * 0.06);
    trend = gain >= step
      ? `<span class="gi-trend up">&#9650; Getting better</span> your last 5 average ${num(recent)}, ${low ? 'down' : 'up'} from ${num(before)}`
      : gain <= -step
        ? `<span class="gi-trend down">&#9660; Slipping</span> your last 5 average ${num(recent)}, ${low ? 'up' : 'down'} from ${num(before)}`
        : `<span class="gi-trend">Steady</span> your last 5 average ${num(recent)}, much like before (${num(before)})`;
  }

  return `
        <div class="gi-block">
          <div class="gr-title">Your scores</div>
          <div class="gi-sub">${pts.length} scored play${pts.length !== 1 ? 's' : ''}${pts.length > shown.length ? `, the last ${shown.length} shown` : ''}${low ? '. Lowest wins here, so lower sits higher' : ''}. Filled dots are wins.</div>
          <svg class="gi-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your scores over time">
            <line x1="${P}" x2="${W - P}" y1="${avgY}" y2="${avgY}" class="avg"/>
            <polyline points="${line}"/>
            ${dots}
          </svg>
          <div class="gi-stats">
            <span>Best <b>${num(best.v)}</b> <small>${_fmtDateShort(best.date)}</small></span>
            ${pts.length >= 5 ? `<span>Last 5 <b>${num(avgOf(pts.slice(-5)))}</b></span>` : ''}
            <span>Average <b>${num(all)}</b></span>
          </div>
          ${trend ? `<div class="gi-trend-line">${trend}</div>` : ''}
        </div>`;
}
