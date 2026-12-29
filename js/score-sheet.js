// ── Score sheet: count the points at the table, in Log a play ──
// The user, 6 Nov 2026: BG Stats has score sheets for a lot of games to
// count the points quickly. A game's own sheet is the one last used for it in
// BG Stats (data/scoresheets.js, from the exports: tools/build-scoresheets.py);
// any other game gets a sheet of rounds. Rows down, players across, a total
// under each; Done puts the totals in the players' scores and stars the best.
// The sheet goes up with the play (plays/{id}.ss, the seat order's values) so
// editing the play brings it back. Under each total: that player's average and
// best in the game. Counting together: the other players open the sheet on
// their own phones (a link or QR code, sheets/{code} in Firebase) and fill in
// their own columns; it all comes together live on the phone logging the play.

//
// The user, 24 Dec 2026, about Flip 7: in a game scored round by round the
// table is "kinda ugly… the boxes are tiny and you are afraid of clicking
// something wrong. You also lose track of where is each player". So a sheet
// has two views (_ssKind, _ssView):
//   - a game of rounds: a round at a time, the players down the page with one
//     big box each, in order of their standing when the round began;
//   - a game of categories: the table, or a player at a time (what a phone
//     shows first when the columns don't fit across it).
// Either can be switched to the whole table, and the phone remembers it.

const SS_ROUNDS = { g: [{ rows: [{ l: 'Round {round}' }], rep: 0, min: 3 }] };

// How a game played in rounds ends, where its rules were checked (the app's
// rules cards and the publishers' rules, 24 Dec 2026): to (the total that ends
// it, at the end of a round; or one per player count), rounds (how many;
// 'players': as many as there are players), low (the lowest wins), unit (what
// a round's called), zero (a one-tap 0, for games where it's common).
const SS_ENDS = {
  420087: { to: 200, zero: 'Bust' },                // Flip 7
  463441: { to: 200, zero: 'Bust' },                // Flip 7: With A Vengeance
  15512: { rounds: 5, zero: '0' },                  // Incan Gold
  454103: { rounds: 4, unit: 'Race', zero: '0' },   // Magical Athlete
  446497: { rounds: 3, unit: 'Race' },              // Hot Streak
  247367: { to: 12, unit: 'Battle', zero: '0' },    // Air, Land, and Sea
  300367: { rounds: 4 },                            // Boomerang: Europe
  291453: { rounds: 'players' },                    // SCOUT
  9220: { rounds: 3, zero: '0' },                   // Saboteur
  278553: { rounds: 4, low: true, zero: '0' },      // Silver
  329845: { rounds: 4 },                            // Stella: Dixit Universe
  432: { to: 66, low: true, zero: '0' },            // 6 nimmt!
  204135: { to: 100, low: true },                   // Skyjo
  266083: { to: 40, low: true, zero: '0' },         // L.L.A.M.A.
  406854: { to: 15, low: true, zero: '0' },         // Odin
  367220: { to: { 2: 40, 3: 35, 4: 30 } },          // Sea Salt & Paper
  150145: { rounds: 10 },                           // Skull King
};
// Games of bids, whose points follow from the bid and the tricks: only those
// two are asked. The tricks are kept beside the sheet's own rows (cell "0.3.t").
const SS_BIDS = {
  1465: { bid: 'Prediction', pts: 'Points', score: (b, t) => (b === t ? 20 + 10 * t : -10 * Math.abs(b - t)) },   // Wizard
};
const SS_MAX = 6000;   // the longest sheet the database takes (characters)
// A sheet with shared: 1 has one column for the whole table (Dorfromantik:
// one score together); Done gives its total to everyone.
const SS_TOGETHER = 'Together';
const _ssNamesFor = (sheet, names) => (sheet && sheet.shared ? [SS_TOGETHER] : names);

// The sheet on screen: { key, sheet, opt, reps: {gi: n}, v: {cell: {name: value}},
// names, bggId, x (its expansions), pace, join (opened from a link), me (that
// phone's column) }. Log a play keeps its own in _lp.ss.
let _ss = null;

// A sheet by its key: a game's id, or "id:variant" for a game with a sheet
// per scenario (Welcome to the Moon's "339789:adventure3").
function _ssSheet(key) {
  const [id, vid] = String(key).split(':');
  const vars = vid && typeof SCORESHEET_VARS !== 'undefined' && SCORESHEET_VARS[id];
  return (vars && vars[vid]) || (typeof SCORESHEETS !== 'undefined' && SCORESHEETS[id]) || SS_ROUNDS;
}
// The variant sheet for a scenario, by its number ("Adventure 3" → adventure3).
function _ssVariantOf(bggId, b) {
  const vars = typeof SCORESHEET_VARS !== 'undefined' && SCORESHEET_VARS[bggId];
  const m = vars && String(b || '').match(/(\d+)/);
  if (!m) return null;
  return Object.keys(vars).find(v => (v.match(/(\d+)$/) || [])[1] === String(Number(m[1]))) || null;
}
// The scenario Log a play has picked for this game, as written with the play.
function _ssBoardNow(bggId) {
  if (typeof _lp === 'undefined' || !_lp || Number(_lp.bggId) !== Number(bggId)) return '';
  const typed = document.getElementById('lp-b');   // what's in the box now, not as the play was opened
  return [...Object.values(_lp.pick || {}), typed ? typed.value : _lp.b || ''].filter(Boolean).join('／');
}
// Whether the lowest total wins this game (golf-style: Skyjo, Turing Machine),
// from which end the winners' scores sat at in its plays (js/records.js); its
// rules say so until someone has won one here. (6 nimmt! is counted down from
// 66 in this group's plays, so there the highest wins, whatever the rules say.)
function ssLowWins(bggId) {
  const plays = PLAY_HISTORY[bggId] || [];
  if (typeof _recLowBest !== 'function') return false;
  if (_recLowBest(plays, false)) return true;
  const e = SS_ENDS[bggId];
  if (!e || !e.low) return false;
  return !plays.some(p => {
    const vs = (p.sc || []).map(s => _recScore(s.s)).filter(v => v !== null);
    return vs.length > 1 && Math.max(...vs) !== Math.min(...vs) && p.sc.some(s => s.w);
  });
}
const _ssLowWins = () => ssLowWins(_ss.bggId);
// How this game ends, at this many players: { to, rounds, unit, zero }.
function _ssEnd() {
  const e = SS_ENDS[_ss.bggId] || {}, n = _ss.names.length;
  const pick = (x) => (x === 'players' ? n : x && typeof x === 'object' ? x[n] || 0 : x || 0);
  return { to: e.low && !_ssLowWins() ? 0 : pick(e.to), rounds: pick(e.rounds), unit: e.unit || 'Round', zero: e.zero || '' };
}
// Each player's average and best total in this game (2+ scored plays), for under their total;
// on a scenario's own sheet (key "id:variant"), in that scenario only.
function _ssPaceOf(bggId, names, key) {
  const vid = String(key || '').split(':')[1];
  const plays = (PLAY_HISTORY[bggId] || []).filter(p => !vid || _ssVariantOf(bggId, p.b) === vid);
  const low = typeof _recLowBest === 'function' && _recLowBest(plays, false);
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  return names.map(n => {
    const c = canon(n);
    const xs = [];
    for (const p of plays) {
      const s = (p.sc || []).find(q => q && (q.n === n || canon(q.n) === c));
      const v = s && typeof _recScore === 'function' ? _recScore(s.s) : null;
      if (v !== null && v !== undefined) xs.push(v);
    }
    if (xs.length < 2) return null;
    return { avg: Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10, best: (low ? Math.min : Math.max)(...xs), low };
  });
}
// A shared sheet's average and best: the table's score in each play.
function _ssPaceShared(bggId) {
  const xs = [];
  for (const p of PLAY_HISTORY[bggId] || []) {
    const v = Math.max(...(p.sc || []).map(s => (typeof _recScore === 'function' ? _recScore(s.s) : null)).filter(x => x !== null && x !== undefined));
    if (isFinite(v)) xs.push(v);
  }
  if (xs.length < 2) return null;
  return { avg: Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10, best: Math.max(...xs), low: false };
}
// The game's own sheet or the rounds one; none for a co-op (Everyone won / lost).
// A game with a sheet per scenario takes the one for the scenario picked (b,
// or Log a play's), its first one until one is.
function scoreSheetFor(bggId, b) {
  if (!bggId) return null;
  const g = findGameByBggId(bggId);
  if (g && isCoop(g) && !(typeof SCORESHEETS !== 'undefined' && SCORESHEETS[bggId])) return null;
  const vid = _ssVariantOf(bggId, b == null ? _ssBoardNow(bggId) : b);
  if (vid) return { key: `${bggId}:${vid}`, sheet: _ssSheet(`${bggId}:${vid}`) };
  return { key: (typeof SCORESHEETS !== 'undefined' && SCORESHEETS[bggId]) ? bggId : 'rounds', sheet: _ssSheet(bggId) };
}

// The blocks shown at this many players, each with its index in the sheet.
function _ssGroups(sheet, n) {
  return sheet.g.map((g, gi) => ({ g, gi })).filter(({ g }) => (!g.pmin || n >= g.pmin) && (!g.pmax || n <= g.pmax));
}
// How many rounds a repeating block has for sure (0: as many as it takes),
// the last one with anything in it, and how many the table shows.
function _ssRoundTotal(g) { const r = _ssEnd().rounds; return g.rep > 0 ? Math.min(g.rep, r || g.rep) : r; }
function _ssLastFilled(gi, v = _ss.v) {
  let last = 0;
  for (const key in v) {
    const [a, r] = key.split('.').map(Number);
    if (a === gi && r > last && Object.keys(v[key]).length) last = r;
  }
  return last;
}
function _ssReps(gi, g) { return g.rep == null ? 1 : Math.max(g.min || 1, _ss.reps[gi] || 0, _ssRoundTotal(g), _ssLastFilled(gi), _ssNamedMax(g)); }
const _ssCell = (gi, r, ri) => `${gi}.${r}.${ri}`;
// An expansion's row shows when the play has that expansion, or on "+ Expansion rows";
// a campaign's unlockable (row.u: Dorfromantik's section E) once the campaign at
// the table has it (js/dorf-campaign.js).
const _ssShows = (row) => !row.opt || _ss.opt || !!(row.x && row.x.some(id => (_ss.x || []).includes(Number(id))))
  || !!(row.u && _ssUnlocked().has(row.u));
function _ssUnlocked() {
  // a shared sheet's one column is "Together": the players are the play's
  const names = typeof _lp !== 'undefined' && _lp && Number(_lp.bggId) === Number(_ss.bggId) && Array.isArray(_lp.sc) ? _lp.sc.map(p => p.n) : _ss.names;
  const u = typeof dorfUnlockedFor === 'function' ? dorfUnlockedFor(_ss.bggId, names) : null;
  return u || new Set();
}
// a cell as typed: "12", "2,5", or a sum like "14+10" (js/records.js reads scores so)
const _ssNum = (v) => {
  const t = String(v || '').replace(',', '.');
  const x = typeof _recScore === 'function' ? _recScore(t) : parseFloat(t);
  return x === null || !isFinite(x) ? 0 : x;
};

// What a cell adds to the total: its number, or its tick's (an outright win
// or loss is worth nothing in points).
function _ssWorth(row, val) {
  if (val == null || val === '' || val === false || row.t === 'stat') return 0;
  if (row.t === 'check' || row.t === 'radio' || row.t === 'win') {
    return typeof row.v === 'number' ? (row.neg ? -1 : 1) * Math.abs(row.v) : 0;
  }
  const x = _ssNum(val);
  return row.neg ? -Math.abs(x) : x;
}
// Each player's total, and who won or lost outright on the sheet.
function _ssTotals(names) {
  const tot = names.map(() => 0), won = names.map(() => false), lost = names.map(() => false), filled = names.map(() => false), zero = names.map(() => false);
  let any = false;
  for (const { g, gi } of _ssGroups(_ss.sheet, names.length)) {
    for (let r = 1; r <= _ssReps(gi, g); r++) {
      g.rows.forEach((row, ri) => {
        if (!_ssShows(row)) return;
        const cell = _ss.v[_ssCell(gi, r, ri)] || {};
        names.forEach((n, i) => {
          const val = cell[n];
          if (val == null || val === '' || val === false) return;
          any = true;
          filled[i] = true;
          if (row.t === 'stat') return;
          if (row.v === 'win') won[i] = true;
          else if (row.v === 'lose') lost[i] = true;
          else if (row.v === 'zero') { lost[i] = true; zero[i] = true; }   // knocked out in Clank! Legacy: the total is 0
          tot[i] += _ssWorth(row, val);
        });
      });
    }
  }
  return { tot: tot.map((x, i) => (zero[i] ? 0 : Math.round(x * 100) / 100)), won, lost, any, filled };
}

// ── What a round scores: its own name ──
// The user, 28 Dec 2026: tap a round's title on the sheet and give it the name
// of what it scores; from then on that game's sheet says that instead of
// "Round 1", for everyone ("let everyone rename"). One set of names per game
// (per scenario, where each has its own sheet): roundNames/{game}/{r1} = name.
// '' is a name taken away (so an older one in the spare store stays gone).
let _ssNamed = {}, _ssNamedAt = 0;   // game → { r1: name }; when one last changed here
const SS_NAME_MAX = 40;
const _ssNamesId = (key, bggId) => (key === 'rounds' ? String(bggId) : String(key).replace(/[^\w-]/g, '_'));
function _ssNamedOf(key, bggId) { return _ssNamed[_ssNamesId(key, bggId)] || {}; }
async function loadRoundNames() {
  if (!FIREBASE_DB) return;
  const began = Date.now();
  const { main, spare } = await fbReadBoth('roundNames');
  if ((!main && !spare) || _ssNamedAt > began) return;   // nothing came, or renamed here meanwhile
  const all = {};
  for (const data of [spare || {}, main || {}]) for (const id in data) all[id] = Object.assign(all[id] || {}, data[id]);
  _ssNamed = all;
  _ssDraw(false);   // redraws an open sheet if its names changed
}
loadRoundNames();
// A block's round number (a repeating block's r-th, or a "Round N" block's), 0 when it isn't a round.
const _ssNoOf = (g, r) => (g.rep != null ? r : _ssRoundNo(g));
const _ssOwnName = (no) => (no && _ssNamedOf(_ss.key, _ss.bggId)[`r${no}`]) || '';
const _ssRoundName = (no) => _ssOwnName(no) || `${_ssEnd().unit} ${no}`;
// The last round with a name: the sheet opens with at least that many.
const _ssNamedMax = (g) => {
  const by = _ssNamedOf(_ss.key, _ss.bggId);
  const n = Math.max(0, ...Object.keys(by).filter(k => by[k]).map(k => Number(k.slice(1)) || 0));
  return g.rep > 0 ? Math.min(g.rep, _ssRoundTotal(g) || g.rep, n) : n;
};
// A row's label: a round's row is called what the round is.
function _ssRowLabel(g, r, row) {
  const no = _ssNoOf(g, r), l = String(row.l);
  if (no && g.rows.length === 1 && (/^\{round(Label)?\}$|^Round (\d+|\{round(Label)?\})$/.test(l))) return _ssRoundName(no);
  return l.replace(/\{round(Label)?\}/g, r);
}
const _ssIsTitle = (g, r, row) => !!_ssNoOf(g, r) && g.rows.length === 1 && _ssRowLabel(g, r, row) === _ssRoundName(_ssNoOf(g, r));
const SS_PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.2 4.3a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/></svg>';
const _ssTitleBtn = (no) => `<button type="button" class="ss-name" data-ss-name="${no}" title="Name this round after what it scores"><span>${_escapeHtml(_ssRoundName(no))}</span>${SS_PENCIL}</button>`;

// Renaming: a small box at the top of the screen (clear of the keyboard), on
// its own overlay, so points coming in from other phones don't redraw it away.
let _ssRn = null;   // { no, key, bggId }
function _ssRenameOpen(no) {
  let ov = document.getElementById('ss-rename');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'ss-rename';
    ov.className = 'acct-overlay ss-rename';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'ss-rn-h');
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-rn="close"]')) _ssRenameClose(); else if (e.target.closest('[data-rn="clear"]')) _ssRenameSave(''); });
    ov.addEventListener('submit', (e) => { e.preventDefault(); _ssRenameSave(ov.querySelector('input').value); });
  }
  const plain = `${_ssEnd().unit} ${no}`, own = _ssOwnName(no), game = findGameByBggId(_ss.bggId);
  _ssRn = { no, key: _ss.key, bggId: _ss.bggId };
  ov.innerHTML = `<form class="acct-sheet ss-rn" novalidate>
      <h3 id="ss-rn-h">What does ${_escapeHtml(plain.toLowerCase())} score?</h3>
      <input class="lp-input" type="text" maxlength="${SS_NAME_MAX}" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" value="${_escapeHtml(own)}" placeholder="Its name" aria-label="A name for ${_escapeHtml(plain.toLowerCase())}">
      <p class="ss-rn-say">${game ? `${_escapeHtml(game.name)} shows this name from now on, for everyone.` : 'This game shows this name from now on, for everyone.'}</p>
      <p class="ss-rn-err" role="alert" hidden></p>
      <div class="ss-rn-acts"><button type="button" class="ss-second" data-rn="close">Cancel</button><button type="submit" class="lp-save">Save</button></div>
      ${own ? `<button type="button" class="lp-textbtn" data-rn="clear">Back to &ldquo;${_escapeHtml(plain)}&rdquo;</button>` : ''}
    </form>`;
  ov.classList.add('open');
  ov._navClose = _ssRenameClose;
  if (typeof navOverlayOpened === 'function') navOverlayOpened('ssrn');
  const box = ov.querySelector('input');
  box.focus();   // in the tap itself, so the phone's keyboard comes up
  box.select();
}
function _ssRenameClose() {
  const ov = document.getElementById('ss-rename');
  if (!ov || !ov.classList.contains('open')) return;
  if (document.activeElement && ov.contains(document.activeElement)) document.activeElement.blur();
  ov.classList.remove('open');
  ov._navClose = null;
  _ssRn = null;
  if (typeof navOverlayClosed === 'function') navOverlayClosed('ssrn');
}
async function _ssRenameSave(text) {
  const rn = _ssRn, ov = document.getElementById('ss-rename');
  if (!rn || rn.busy) return;
  const id = _ssNamesId(rn.key, rn.bggId), slot = `r${rn.no}`;
  let name = String(text || '').replace(/\s+/g, ' ').trim().slice(0, SS_NAME_MAX);
  if (/^round \d+$/i.test(name) && Number(name.match(/\d+/)[0]) === rn.no) name = '';   // "Round 2" for round 2 is no name
  if (name === ((_ssNamed[id] || {})[slot] || '')) { _ssRenameClose(); return; }
  const save = ov.querySelector('.lp-save'), err = ov.querySelector('.ss-rn-err');
  rn.busy = true;
  save.disabled = true;
  save.textContent = 'Saving…';
  err.hidden = true;
  try {
    await fbWrite(`roundNames/${id}/${slot}`, 'PUT', name);
  } catch (_) {
    rn.busy = false;
    save.disabled = false;
    save.textContent = 'Save';
    err.textContent = 'It couldn\'t be saved. Check the connection and try again.';
    err.hidden = false;
    return;
  }
  _ssNamedAt = Date.now();
  (_ssNamed[id] = _ssNamed[id] || {})[slot] = name;
  if (_ssLive && _ss && _ss.key === rn.key && _ss.bggId === rn.bggId) {   // the other phones counting along
    if (_ssLive.data) _ssSet(_ssLive, `/m/${slot}`, name);
    fbWrite(_ssLivePath(`/m/${slot}`), 'PUT', name, _ssLive.store).catch(() => {});
  }
  if (_ssRn === rn) _ssRenameClose();
  _ssDraw(false);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _ssRn) { e.stopImmediatePropagation(); _ssRenameClose(); } }, true);

// ── How each row scores, from the game's rules card (js/rules.js) ──
// The card's end-of-game lines, and any other line about points, go on top
// ("How it scores"); under a row goes the line that names it (a word of the
// row's own: "Horizontal lines" → "…each complete horizontal line…").
let _ssHow = [];
const SS_STOP = new Set(['points', 'point', 'score', 'scoring', 'scored', 'track', 'total', 'each', 'your', 'with', 'from', 'game', 'player', 'players',
  'card', 'cards', 'token', 'tokens', 'tile', 'tiles', 'final', 'bonus', 'bonuses', 'victory', 'most', 'least', 'value', 'other', 'during', 'remaining', 'left']);
// a few words the sheets and the cards say differently
const SS_SAME = { horizontal: 'row', vertical: 'column', colour: 'color', dollar: 'money', coin: 'money', vp: 'point' };
const _ssStems = (t) => (String(t).toLowerCase().match(/[a-z\u0370-\u03ff]{3,}/g) || [])
  .filter(w => w.length >= 4 || w === 'row').map(w => w.replace(/(es|s)$/, ''))
  .filter(w => !SS_STOP.has(w) && !SS_STOP.has(w + 's')).map(w => SS_SAME[w] || w);
// a part worth showing says what it's worth, and isn't a tie-breaker or a "then …"
const SS_WORTH = /\d|½|\b(VP|OP)\b|point|per |each|value|minus|−/i, SS_NOT = /^(ties?|then|tiebreak)\b/i;
// The part of a card's line that names the row ("+7 per full column" out of
// Azul's one line for rows, columns and colours), or the whole line.
function _ssHint(label) {
  if (/^\{?round/i.test(label)) return '';   // "Round 3" names no part of the scoring
  const stems = _ssStems(String(label).replace(/\{round(Label)?\}/g, ''));
  if (!stems.length || !_ssHow.length) return '';
  const hits = (t) => { const w = new Set(_ssStems(t)); return stems.filter(s => w.has(s)).length; };
  let best = '', bestN = 0;
  for (const line of _ssHow) {
    const plain = line.replace(/\*\*/g, '');
    for (const part of [plain, ...plain.split(/[;,]\s+|\.\s+/)]) {
      if (SS_NOT.test(part.trim()) || !SS_WORTH.test(part)) continue;
      const n = hits(part);
      if (n > bestN || (n === bestN && n && part.length < best.length && part.length >= 12)) { best = part; bestN = n; }
    }
  }
  return bestN ? best.replace(/\.$/, '') : '';
}
function _ssLoadHints() {
  if (typeof _loadRules !== 'function') return;
  const id = _ss.bggId;
  _loadRules().then(all => {
    const r = all && all[id];
    if (!r || !_ss || _ss.bggId !== id) return;
    const pts = /\b(VP|OP|points?|scores?)\b/i;
    _ssHow = [...(r.end || []), ...[...(r.round || []), ...(r.forget || [])].filter(b => pts.test(b))];
    const ov = document.getElementById('ss-overlay');
    if (!_ssHow.length || !ov || !ov.classList.contains('open')) return;
    const keep = ov.querySelector('.ss-wrap').scrollTop;
    _ssRender();
    ov.querySelector('.ss-wrap').scrollTop = keep;
  }).catch(() => {});
}

// ── The sheet on screen ──
function scoreSheetOpen() {
  const s = scoreSheetFor(_lp.bggId);
  if (!s || !_lp.sc.length) return;
  if (!_lp.ss || _lp.ss.key !== s.key) {
    if (_ssLive && _ssLive.host) _ssLiveStop(true);   // another game: its sheet is over
    _lp.ss = { key: s.key, sheet: s.sheet, opt: false, reps: {}, v: {} };
  }
  _ss = _lp.ss;
  _ss.names = _ssNamesFor(_ss.sheet, _lp.sc.map(p => p.n));
  _ss.bggId = _lp.bggId;
  _ss.x = (_lp.x || []).map(Number);
  _ss.pace = _ss.sheet.shared ? [_ssPaceShared(_ss.bggId)] : _ssPaceOf(_ss.bggId, _ss.names, _ss.key);
  if (_ssLive && _ssLive.host) _ssLivePushAll();   // players added or gone meanwhile
  _ssShow();
}
function _ssShow() {
  let ov = document.getElementById('ss-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'ss-overlay';
    ov.className = 'acct-overlay lp-overlay ss-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    ov.addEventListener('click', _ssClick);
    // a round's title or number tapped while a score is being typed: the box is
    // left on the click, not before (the sheet grows back then, from under the tap)
    ov.addEventListener('mousedown', (e) => { if (e.target.closest('[data-ss-name], .ss-rounds [data-ss-go]')) e.preventDefault(); });
    ov.addEventListener('input', _ssInput);
    ov.addEventListener('focusout', (e) => { if (e.target.matches('.ss-in')) { _ssFlush(); ov.querySelectorAll('.cur').forEach(x => x.classList.remove('cur')); } });
    // whose box it is, and which row: lit up while it's typed in
    ov.addEventListener('focusin', (e) => {
      if (!e.target.matches('.ss-in')) return;
      ov.querySelectorAll('.cur').forEach(x => x.classList.remove('cur'));
      const line = e.target.closest('tr, .ss-row, .ss-line');
      if (line) line.classList.add('cur');
      const col = ov.querySelectorAll('.ss-table thead .ss-p')[Number(e.target.dataset.p)];
      if (col) col.classList.add('cur');
    });
    ov.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.matches('.ss-in')) return;
      e.preventDefault();
      const next = _ssNextBox(e.target);
      if (next) next.focus(); else e.target.blur();
    });
  }
  _ssHow = [];
  _ssRender();
  _ssLoadHints();
  loadRoundNames();   // the names as they are now: someone may have changed one
  ov.classList.add('open');
  ov._navClose = _ssClose;
  _ssAwake(_ssKind() === 'rounds');
  if (typeof navOverlayOpened === 'function') navOverlayOpened('ss');
}
// A game of rounds keeps the sheet open on the table till it's over: the
// screen stays on (where the phone allows it), and comes back on with the app.
let _ssLock = null;
async function _ssAwake(on) {
  try {
    if (on && navigator.wakeLock && !_ssLock) {
      _ssLock = await navigator.wakeLock.request('screen');
      _ssLock.addEventListener('release', () => { _ssLock = null; });
    } else if (!on && _ssLock) { const l = _ssLock; _ssLock = null; await l.release(); }
  } catch (_) { _ssLock = null; }
}
document.addEventListener('visibilitychange', () => {
  const ov = document.getElementById('ss-overlay');
  if (!document.hidden && _ss && ov && ov.classList.contains('open') && _ssKind() === 'rounds') _ssAwake(true);
});
function _ssClose() {
  const ov = document.getElementById('ss-overlay');
  if (!ov || !ov.classList.contains('open')) return;
  _ssFlush();
  _ssAwake(false);
  ov.classList.remove('open');
  ov._navClose = null;
  if (typeof navOverlayClosed === 'function') navOverlayClosed('ss');
  if (_ss && _ss.join) { _ssLiveStop(false); _ss = null; return; }   // a joined sheet: done on this phone
  if (typeof _lpRenderSheetBtn === 'function') _lpRenderSheetBtn();
}

function _ssRender() {
  const ov = document.getElementById('ss-overlay');
  const esc = _escapeHtml;
  const names = _ss.names;
  const game = findGameByBggId(_ss.bggId);
  const groups = _ssGroups(_ss.sheet, names.length);
  const hasOpt = groups.some(({ g }) => g.rows.some(r => r.opt && !(r.x && r.x.some(id => (_ss.x || []).includes(Number(id)))) && !(r.u && _ssUnlocked().has(r.u))));
  const ownHints = groups.some(({ g }) => g.rows.some(r => r.h));
  const optWhat = groups.some(({ g }) => g.rows.some(r => r.opt && r.u)) ? 'rows for what&rsquo;s still locked' : 'expansion rows';
  const cols = names.length;
  const steps = _ssView() === 'steps', kind = _ssKind();
  const me = (i) => (_ss.join && i === _ss.me ? ' me' : '');
  const head = names.map((n, i) => `<th class="ss-p${me(i)}" scope="col" title="${esc(n)}"><span class="lp-avatar" aria-hidden="true">${avatarInner(n)}</span><span class="ss-pn">${esc(_ssShort(n))}</span></th>`).join('');
  let body = '';
  for (const { g, gi } of steps ? [] : groups) {
    const reps = _ssReps(gi, g);
    if (!g.rows.some(_ssShows)) continue;   // another map's block (Ticket to Ride)
    const no1 = g.rep == null && g.h ? _ssRoundNo(g) : 0;
    if (g.h && !(g.rep != null && _ssRoundNo(g))) body += `<tr class="ss-h"><th colspan="${cols + 1}">${no1 ? _ssTitleBtn(no1) : esc(g.h)}</th></tr>`;
    for (let r = 1; r <= reps; r++) {
      if (g.rep != null && g.rows.length > 1) body += `<tr class="ss-h"><th colspan="${cols + 1}">${_ssTitleBtn(r)}</th></tr>`;
      g.rows.forEach((row, ri) => {
        if (!_ssShows(row)) return;
        const key = _ssCell(gi, r, ri);
        const cell = _ss.v[key] || {};
        const worth = typeof row.v === 'number' ? ` <small>${row.neg ? '−' : '+'}${row.v}</small>` : row.v === 'win' ? ' <small>wins</small>' : row.v === 'lose' || row.v === 'zero' ? ' <small>out</small>' : '';
        // a sheet with hints of its own (Dorfromantik's section E) gets no guessed ones
        const hint = row.h || (ownHints ? '' : _ssHint(row.l));
        const text = _ssRowLabel(g, r, row);
        const label = `${row.neg && row.t !== 'check' && row.t !== 'radio' ? '<span class="ss-neg">−</span>' : ''}${_ssIsTitle(g, r, row) ? _ssTitleBtn(_ssNoOf(g, r)) : esc(text)}${worth}${
          hint ? `<span class="ss-hint" title="${esc(hint)}">${esc(hint)}</span>` : ''}`;
        body += `<tr class="${row.t === 'stat' ? 'ss-stat' : ''}"><th class="ss-lab" scope="row">${label}</th>${names.map((n, i) => {
          if (row.t === 'check' || row.t === 'radio' || row.t === 'win') {
            const on = !!cell[n];
            return `<td class="${me(i).trim()}"><button type="button" class="ss-tick${on ? ' on' : ''}" data-ss-tick="${key}" data-p="${i}" aria-pressed="${on}" aria-label="${esc(n)}: ${esc(text)}">${on ? '&#10003;' : ''}</button></td>`;
          }
          return `<td class="${me(i).trim()}"><input class="ss-in" data-ss="${key}" data-p="${i}" value="${esc(cell[n] == null ? '' : cell[n])}" inputmode="decimal" enterkeyhint="next" autocomplete="off" aria-label="${esc(n)}: ${esc(text)}"${row.neg || row.t === 'stat' ? ' data-no-minus' : ''}></td>`;
        }).join('')}</tr>`;
      });
    }
    if (g.rep != null && (g.rep === 0 || reps < g.rep)) body += `<tr class="ss-more"><td colspan="${cols + 1}"><div class="ss-more-in"><button type="button" class="ss-addr" data-ss-more="${gi}"><span aria-hidden="true">+</span> Add ${_ssEnd().unit.toLowerCase()} ${reps + 1}</button>${reps > Math.max(g.min || 1, _ssRoundTotal(g), _ssNamedMax(g)) ? `<button type="button" class="ss-delr" data-ss-less="${gi}">Remove ${_ssEnd().unit.toLowerCase()} ${reps}</button>` : ''}</div></td></tr>`;
  }
  ov.innerHTML = `<div class="lp-sheet ss-sheet">
      <header class="lp-head">
        <span class="lp-headside"></span>
        <div class="lp-title">${esc(game ? game.name : 'Score sheet')}${_ss.sheet.var && String(_ss.key).includes(':') ? `<small class="ss-var">${esc(_ss.sheet.var.replace(/^[^:]*:\s*/, ''))}</small>` : ''}</div>
        <button type="button" class="lp-close" data-ss="close" aria-label="Close">&times;</button>
      </header>
      <div class="ss-wrap${steps ? ' ss-steps' : ''}">
        ${_ssToolsHtml()}
        ${_ssLiveHtml()}
        ${_ssHow.length ? `<details class="ss-how"><summary>How it scores</summary><ul>${_ssHow.map(b => `<li>${_rulesText(b)}</li>`).join('')}</ul></details>` : ''}
        ${steps ? (kind === 'rounds' ? _ssRoundHtml() : _ssPlayerHtml()) : `<table class="ss-table">
          <thead><tr><th class="ss-lab ss-corner">${_ss.key === 'rounds' ? 'Points' : ''}</th>${head}</tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr><th class="ss-lab" scope="row">Total${_ss.pace && _ss.pace.some(Boolean) ? '<small class="ss-pace-h">their average and best</small>' : ''}</th>${names.map((n, i) => `<td class="ss-tot${me(i)}" data-ss-tot="${i}"><b></b><small></small></td>`).join('')}</tr></tfoot>
        </table>`}
        ${hasOpt ? `<button type="button" class="lp-textbtn ss-opt" data-ss="opt">${_ss.opt ? `Hide the ${optWhat}` : `+ The ${optWhat}`}</button>` : ''}
        ${_ss.key !== 'rounds' && !_ss.sheet.own && kind !== 'rounds' ? '<div class="lp-hint ss-from">The rows of the score sheet you last used for it in BG Stats.</div>' : ''}
      </div>
      <footer class="lp-foot ss-foot"></footer>
    </div>`;
  _ss.drawn = _ssShape();
  _ssShowTotals();
}
// What a redraw depends on (more than the values): a change in it redraws the sheet.
function _ssShape() { return JSON.stringify([_ss.names, _ss.reps, _ss.opt, _ss.x, _ss.me, !!_ssLive, _ssView(), _ss.page, _ssNamedOf(_ss.key, _ss.bggId)]); }
// A name for a narrow column: the first one, with the next one's initial when two share it.
function _ssShort(n) {
  const first = (x) => String(x).split(/\s+/)[0];
  const more = String(n).split(/\s+/)[1];
  return more && _ss.names.filter(x => first(x) === first(n)).length > 1 ? `${first(n)} ${more[0]}.` : first(n);
}

// ── The views ──
// 'rounds': every block is a round (Flip 7, Wizard, Sushi Go!), with at most
// one more at the end (its Puddings). 'cats': anything else. '': one column.
const _ssRoundNo = (g) => Number((String(g.h || (g.rows.length === 1 ? g.rows[0].l : '')).match(/^Round (\d+)$/) || [])[1]) || 0;
function _ssKind() {
  if (_ss.sheet.shared) return '';
  const gs = _ssGroups(_ss.sheet, _ss.names.length);
  const rounds = gs.filter(({ g }) => g.rep != null || _ssRoundNo(g)).length;
  return (rounds > 1 || gs.some(({ g }) => g.rep != null)) && gs.length - rounds <= 1 ? 'rounds' : 'cats';
}
const SS_VIEW_KEY = 'bgl-ss-view';   // { rounds: 'steps' | 'table', cats: … }: this phone's choice
const SS_SORT_KEY = 'bgl-ss-sort';   // 'seats': the rounds view keeps the order they were added in
function _ssPref() { try { return JSON.parse(localStorage.getItem(SS_VIEW_KEY) || '{}') || {}; } catch (_) { return {}; } }
function _ssView() {
  const kind = _ssKind();
  if (!kind) return 'table';
  const pref = _ssPref()[kind];
  if (pref) return pref;
  if (kind === 'rounds' || (_ss.join && _ss.me >= 0)) return 'steps';   // a joined phone fills in its own
  // the table while everyone's column fits across the screen (118px of labels, 62px each)
  return _ss.names.length * 62 + 118 <= Math.min(window.innerWidth, 560) ? 'table' : 'steps';
}
function _ssToolsHtml() {
  const kind = _ssKind(), view = _ssView();
  const seg = !kind || _ss.names.length < 2 ? '' : `<div class="ss-seg" role="group" aria-label="How the sheet is laid out">${
    (kind === 'rounds' ? [['steps', 'Round by round'], ['table', 'Table']] : [['table', 'Table'], ['steps', 'Player by player']])
      .map(([v, l]) => `<button type="button" data-ss-view="${v}" class="${v === view ? 'on' : ''}" aria-pressed="${v === view}">${l}</button>`).join('')}</div>`;
  const live = _ss.join || _ssLive || _ss.names.length < 2 ? '' : `<button type="button" class="ss-live-btn" data-ss="live" title="Everyone fills in their own points, on their own phone"><span aria-hidden="true">&#128241;</span> Count together</button>`;
  return seg || live ? `<div class="ss-tools">${seg}${live}</div>` : '';
}

// The rounds view's pages: a repeating block's rounds (as many as were
// opened, or as there are), a "Round N" block each, then what's left.
function _ssSteps() {
  const out = [];
  for (const { g, gi } of _ssGroups(_ss.sheet, _ss.names.length)) {
    const rows = g.rows.map((row, ri) => ({ row, ri })).filter(x => _ssShows(x.row));
    if (!rows.length) continue;
    if (g.rep != null) {
      const n = Math.max(1, _ssRoundTotal(g), _ss.reps[gi] || 0, _ssLastFilled(gi), _ssNamedMax(g));
      for (let r = 1; r <= n; r++) out.push({ g, gi, r, rows, no: r, name: _ssRoundName(r), tag: String(r) });
    } else {
      const no = _ssRoundNo(g);
      out.push({ g, gi, r: 1, rows, no, name: no ? _ssRoundName(no) : g.h || rows.map(x => x.row.l).join(', '), tag: no ? String(no) : '&#9733;' });
    }
  }
  return out;
}
// A round's points, seat by seat: [{ x, has }].
function _ssStepPts(st) {
  return _ss.names.map(n => {
    let x = 0, has = false;
    for (const { row, ri } of st.rows) {
      const val = (_ss.v[_ssCell(st.gi, st.r, ri)] || {})[n];
      if (val == null || val === '' || val === false) continue;
      if (row.t !== 'stat') has = true;
      x += _ssWorth(row, val);
    }
    return { x: Math.round(x * 100) / 100, has };
  });
}
// Everyone's total after the first k rounds.
function _ssAfter(steps, k) {
  const t = _ss.names.map(() => 0);
  steps.slice(0, k).forEach(st => _ssStepPts(st).forEach((p, i) => { t[i] += p.x; }));
  return t.map(x => Math.round(x * 100) / 100);
}
const _ssFmt = (x) => String(x).replace('-', '−');
const _ssAhead = (a, b) => (_ssLowWins() ? a < b : a > b);
const _ssRanks = (t) => t.map(x => 1 + t.filter(y => _ssAhead(y, x)).length);
const _ssBySeat = () => { try { return localStorage.getItem(SS_SORT_KEY) === 'seats'; } catch (_) { return false; } };
// The players in a round's order: best first by what they had when it began,
// so nobody moves while the round is being typed in. Your own row first on a
// phone that joined.
function _ssOrder(steps, k) {
  const t = _ssAfter(steps, k);
  const seats = _ss.names.map((_, i) => i);
  if (k && !_ssBySeat()) seats.sort((a, b) => (_ssAhead(t[a], t[b]) ? -1 : _ssAhead(t[b], t[a]) ? 1 : a - b));
  if (_ss.join && _ss.me >= 0) seats.sort((a, b) => (b === _ss.me) - (a === _ss.me));
  return seats;
}
// Where the sheet opens: the last round with points in it, or the one just begun.
function _ssPage(steps) {
  const max = Math.max(0, steps.length - 1);
  if (_ss.page == null) {
    _ss.page = 0;
    steps.forEach((st, k) => { if (_ssStepPts(st).some(p => p.has) || (st.g.rep != null && st.r === _ss.reps[st.gi])) _ss.page = k; });
  }
  return (_ss.page = Math.min(_ss.page, max));
}
// The boxes of a round for one player: the block's rows, or a bid and its tricks.
function _ssFields(st) {
  const b = SS_BIDS[_ss.bggId], at = (l) => (st.rows.find(x => x.row.l === l) || {}).ri;
  if (b && at(b.bid) != null && at(b.pts) != null) {
    return [{ key: _ssCell(st.gi, st.r, at(b.bid)), label: 'Bid', row: { t: 'stat' } }, { key: `${st.gi}.${st.r}.t`, label: 'Tricks won', row: { t: 'stat' } }];
  }
  return st.rows.map(({ row, ri }) => ({ key: _ssCell(st.gi, st.r, ri), label: st.rows.length > 1 ? String(row.l).replace(/\{round(Label)?\}/g, st.r) : '', row }));
}
// A bid or its tricks typed: the points follow, once both are in.
function _ssBid(key, i) {
  const b = SS_BIDS[_ss.bggId];
  if (!b) return;
  const [gi, r] = key.split('.').map(Number), n = _ss.names[i];
  const rows = _ss.sheet.g[gi].rows, bi = rows.findIndex(x => x.l === b.bid), pi = rows.findIndex(x => x.l === b.pts);
  if (bi < 0 || pi < 0 || (key !== _ssCell(gi, r, bi) && key !== `${gi}.${r}.t`)) return;
  const bid = (_ss.v[_ssCell(gi, r, bi)] || {})[n], won = (_ss.v[`${gi}.${r}.t`] || {})[n];
  const pk = _ssCell(gi, r, pi), cell = _ss.v[pk] || (_ss.v[pk] = {});
  if (bid != null && won != null) cell[n] = String(b.score(_ssNum(bid), _ssNum(won)));
  else if (key.endsWith('.t')) delete cell[n];   // the tricks taken out again
  else return;
  _ssQueue(pk, i);
}
function _ssFieldHtml(f, i, lab) {
  const n = _ss.names[i], esc = _escapeHtml, cell = _ss.v[f.key] || {}, row = f.row;
  const what = [lab, f.label].filter(Boolean).join(' · ');
  if (row.t === 'check' || row.t === 'radio' || row.t === 'win') {
    const on = !!cell[n], other = row.t !== 'check' && !on && Object.keys(cell).find(k => cell[k]);
    return `<button type="button" class="ss-tick${on ? ' on' : ''}" data-ss-tick="${f.key}" data-p="${i}" aria-pressed="${on}" aria-label="${esc(n)}: ${esc(what || row.l)}">${on ? '&#10003;' : other ? `<span class="ss-has">${esc(_ssShort(other))}</span>` : ''}</button>`;
  }
  return `<input class="ss-in" data-ss="${f.key}" data-p="${i}" data-lab="${esc(what)}" value="${esc(cell[n] == null ? '' : cell[n])}" inputmode="decimal" enterkeyhint="next" autocomplete="off" aria-label="${esc(n)}: ${esc(what)}"${row.neg || row.t === 'stat' ? ' data-no-minus' : ''}>`;
}

// ── A round at a time ──
function _ssRoundHtml() {
  const esc = _escapeHtml, steps = _ssSteps(), k = _ssPage(steps), st = steps[k], end = _ssEnd();
  if (!st) return '';
  const seats = _ssOrder(steps, k), before = _ssAfter(steps, k), ranks = _ssRanks(before);
  const was = k > 1 ? _ssRanks(_ssAfter(steps, k - 1)) : null;
  const fields = _ssFields(st), one = fields.length === 1;
  const past = steps.slice(0, k).map(_ssStepPts);
  const low = _ssLowWins();
  const goal = end.to ? `${end.to} points end it${low ? ', the lowest wins' : ''}` : low ? 'The lowest total wins' : '';
  const rows = seats.map(i => {
    const n = _ss.names[i], up = was ? was[i] - ranks[i] : 0;
    const said = past.map(p => (p[i].has ? _ssFmt(p[i].x) : '–'));
    return `<li class="ss-row${one ? '' : fields.length === 2 ? ' multi duo' : ' multi'}${_ss.join && i === _ss.me ? ' me' : ''}" data-seat="${i}">
        <span class="ss-rank">${k ? `<b>${ranks[i]}</b>${up ? `<i class="${up > 0 ? 'up' : 'down'}" title="${up > 0 ? 'Up' : 'Down'} ${Math.abs(up)}">${up > 0 ? '&#9650;' : '&#9660;'}${Math.abs(up)}</i>` : ''}` : ''}</span>
        <span class="lp-avatar" aria-hidden="true">${avatarInner(n)}</span>
        <span class="ss-who"><b title="${esc(n)}">${esc(_ssShort(n))}</b><span class="ss-now"><strong data-ss-sum="${i}"></strong><em data-ss-add="${i}"></em></span>${
          said.length > 1 ? `<small title="Round by round">${said.length > 6 ? '… ' : ''}${said.slice(-6).join(' · ')}</small>` : ''}</span>
        ${one && end.zero ? `<button type="button" class="ss-zero" data-ss-zero="${fields[0].key}" data-p="${i}" aria-label="${esc(n)}: ${esc(end.zero)}, no points this round">${esc(end.zero)}</button>` : ''}
        ${one ? _ssFieldHtml(fields[0], i, st.name) : `<span class="ss-fields">${fields.map(f => `<label><span>${f.row.neg ? '<i class="ss-neg">−</i>' : ''}${esc(f.label)}</span>${_ssFieldHtml(f, i, st.name)}</label>`).join('')}</span>`}
        ${end.to ? `<span class="ss-goal" aria-hidden="true"><i data-ss-goal="${i}"></i></span>` : ''}
      </li>`;
  }).join('');
  return `<div class="ss-stick">
      <div class="ss-title"><h3>${st.no ? _ssTitleBtn(st.no) : esc(st.name)}</h3>${steps.length > 1 ? `<div class="ss-rounds" role="group" aria-label="The rounds">${steps.map((x, j) => {
        const pts = _ssStepPts(x);
        return `<button type="button" class="${j === k ? 'on' : ''}${pts.some(p => p.has) ? ' in' : ''}" data-ss-go="${j}" aria-label="${esc(x.name)}" title="${esc(x.name)}" aria-current="${j === k}">${x.tag}</button>`;
      }).join('')}</div>` : ''}</div>
      ${goal || k ? `<div class="ss-goal-say"><span>${goal}</span>${k ? `<button type="button" class="lp-textbtn" data-ss="sort">${_ssBySeat() ? 'Order: as added' : 'Order: best first'}</button>` : ''}</div>` : ''}
    </div>
    <ol class="ss-list">${rows}</ol>`;
}
// ── A player at a time ──
function _ssPlayerHtml() {
  const esc = _escapeHtml, names = _ss.names;
  if (_ss.page == null) _ss.page = _ss.join && _ss.me >= 0 ? _ss.me : 0;
  const i = (_ss.page = Math.min(_ss.page, names.length - 1)), n = names[i];
  const ownHints = _ss.sheet.g.some(g => g.rows.some(r => r.h));
  const pace = _ss.pace && _ss.pace[i];
  let body = '';
  for (const { g, gi } of _ssGroups(_ss.sheet, names.length)) {
    if (!g.rows.some(_ssShows)) continue;
    for (let r = 1; r <= _ssReps(gi, g); r++) {
      const no = _ssNoOf(g, r), titled = no && (g.h || g.rows.length > 1);
      body += `<div class="ss-block">${titled ? `<div class="ss-block-h">${_ssTitleBtn(no)}</div>` : g.h ? `<div class="ss-block-h">${esc(g.h)}</div>` : ''}${g.rows.map((row, ri) => {
        if (!_ssShows(row)) return '';
        const label = _ssRowLabel(g, r, row);
        const hint = row.h || (ownHints ? '' : _ssHint(row.l));
        const worth = typeof row.v === 'number' ? `${row.neg ? '−' : '+'}${Math.abs(row.v)}` : row.v === 'win' ? 'wins' : row.v === 'lose' || row.v === 'zero' ? 'out' : '';
        return `<div class="ss-line${row.t === 'stat' ? ' stat' : ''}"><span class="ss-line-l"><b>${row.neg && row.t !== 'check' && row.t !== 'radio' ? '<i class="ss-neg">−</i>' : ''}${!titled && _ssIsTitle(g, r, row) ? _ssTitleBtn(no) : esc(label)}${worth ? ` <small>${worth}</small>` : ''}</b>${hint ? `<span class="ss-hint" title="${esc(hint)}">${esc(hint)}</span>` : ''}</span>${
          _ssFieldHtml({ key: _ssCell(gi, r, ri), label: '', row }, i, label)}</div>`;
      }).join('')}</div>`;
    }
  }
  return `<div class="ss-stick">
      <div class="ss-faces" role="group" aria-label="The players">${names.map((x, j) => `<button type="button" class="${j === i ? 'on' : ''}" data-ss-go="${j}" aria-current="${j === i}" title="${esc(x)}"><span class="lp-avatar" aria-hidden="true">${avatarInner(x)}</span><span>${esc(_ssShort(x))}</span><b data-ss-sum="${j}"></b></button>`).join('')}</div>
      <div class="ss-title"><h3>${esc(n)}</h3><span class="ss-now"><strong data-ss-sum="${i}"></strong></span></div>
      ${pace ? `<div class="ss-goal-say">Average ${pace.avg}, best ${pace.best}.</div>` : ''}
    </div>
    <div class="ss-lines">${body}</div>`;
}

// ── Under the sheet: where to next ──
// The way on, big, with the other choice small beside it.
function _ssFootHtml() {
  const esc = _escapeHtml;
  const btn = (attr, text, o = {}) => `<button type="button" class="lp-save" ${attr}${o.off ? ' disabled' : ''}>${text}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`;
  const small = (attr, text) => `<button type="button" class="ss-second" ${attr}>${text}</button>`;
  const cut = (t) => (t.length > 20 ? `${t.slice(0, 19).trim()}…` : t);   // a long name, on one line
  const done = (o) => btn('data-ss="done"', _ss.join ? 'Done' : 'Done: put the totals in', o);
  if (_ssView() !== 'steps') return done();
  if (_ssKind() === 'cats') {
    if (_ss.join) return done();
    // the next player with nothing yet
    const { filled } = _ssTotals(_ss.names);
    const next = _ss.names.map((_, j) => (_ss.page + 1 + j) % _ss.names.length).find(j => j !== _ss.page && !filled[j]);
    if (next != null) return small('data-ss="done"', 'Finish') + btn(`data-ss-go="${next}"`, `Next: ${esc(_ssShort(_ss.names[next]))}`);
    return small('data-ss-view="table"', 'Table') + done();
  }
  const steps = _ssSteps(), k = _ssPage(steps), st = steps[k];
  if (!st) return done();
  let last = k;
  steps.forEach((x, j) => { if (j > k && _ssStepPts(x).some(p => p.has)) last = j; });
  if (last > k) return btn(`data-ss-go="${last}"`, `Back to ${esc(cut(steps[last].name))}`);   // an earlier round, being put right
  const pts = _ssStepPts(st), any = pts.some(p => p.has), blank = _ss.names.filter((_, i) => !pts[i].has);
  const sub = any && blank.length ? `${blank.length > 2 ? `${blank.length} players` : blank.map(n => esc(_ssShort(n))).join(' and ')} left blank: counted as 0` : '';
  const ahead = k < steps.length - 1;
  const on = ahead ? [`data-ss-go="${k + 1}"`, `Next: ${esc(cut(steps[k + 1].name))}`]
    : st.g.rep != null && (st.g.rep === 0 || st.r < st.g.rep) ? ['data-ss="more"', `Next: ${esc(_ssEnd().unit)} ${st.r + 1}`] : null;
  if (_ss.join) return small('data-ss="done"', 'Close') + (on ? btn(...on) : '');
  const t = _ssAfter(steps, k + 1), low = _ssLowWins(), to = _ssEnd().to, total = _ssRoundTotal(st.g);
  if (any && ((to && t.some(x => x >= to)) || (!ahead && (!on || (total && st.r >= total))))) {   // that was the end
    const best = (low ? Math.min : Math.max)(...t), who = _ss.names.filter((_, i) => t[i] === best);
    const says = who.length === 1 ? `${esc(_ssShort(who[0]))} wins with ${_ssFmt(best)}` : `a tie at ${_ssFmt(best)}`;
    return (on ? small(on[0], 'Play on') : '') + (sub ? done({ sub }) : btn('data-ss="done"', `Done: ${says}`));
  }
  // (a round just begun waits for its points: no big "Done" to tap by mistake)
  return (any || k ? small('data-ss="done"', 'Finish') : '') + btn(on[0], on[1], { off: !any, sub });
}
// To another round or player; the rows glide from where they were to where
// they stand now, so you can follow each one.
function _ssGo(page) {
  const ov = document.getElementById('ss-overlay');
  const from = new Map([...ov.querySelectorAll('.ss-row')].map(r => [r.dataset.seat, r.getBoundingClientRect().top]));
  if (document.activeElement && ov.contains(document.activeElement)) document.activeElement.blur();
  _ss.page = page;
  _ssRender();
  _ssDraftSave();
  const wrap = ov.querySelector('.ss-wrap'), stick = ov.querySelector('.ss-stick');
  // the top of the list, with the tools above it scrolled away: more players in sight
  if (wrap && stick) wrap.scrollTop = stick.getBoundingClientRect().top - wrap.getBoundingClientRect().top + wrap.scrollTop;
  const on = ov.querySelector('.ss-rounds .on, .ss-faces .on');
  if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft - on.parentElement.clientWidth / 2 + on.offsetWidth / 2;
  if (!from.size || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  ov.querySelectorAll('.ss-row').forEach(r => {
    const was = from.get(r.dataset.seat), d = was == null ? 0 : was - r.getBoundingClientRect().top;
    if (Math.abs(d) > 2 && r.animate) r.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}
// The numbers on the rounds and players views, as they're typed.
function _ssShowSteps(tot, lost) {
  const ov = document.getElementById('ss-overlay');
  if (!ov) return;
  const foot = ov.querySelector('.ss-foot');
  if (foot) { const h = _ssFootHtml(); if (foot._h !== h) { foot.innerHTML = h; foot._h = h; } }
  if (_ssView() !== 'steps') return;
  let sums = tot, add = null;
  if (_ssKind() === 'rounds') {
    const steps = _ssSteps(), k = _ssPage(steps);
    if (!steps[k]) return;
    add = _ssStepPts(steps[k]);
    sums = _ssAfter(steps, k + 1);   // as it stood after the round on screen
    ov.querySelectorAll('[data-ss-add]').forEach(e => { const p = add[Number(e.dataset.ssAdd)]; e.textContent = !p.has || !k ? '' : p.x < 0 ? _ssFmt(p.x) : `+${p.x}`; e.classList.toggle('minus', p.x < 0); });
    const to = _ssEnd().to;
    ov.querySelectorAll('[data-ss-goal]').forEach(e => { const x = sums[Number(e.dataset.ssGoal)]; e.style.width = `${Math.max(0, Math.min(100, (x / to) * 100))}%`; e.classList.toggle('full', x >= to); });
    ov.querySelectorAll('[data-ss-zero]').forEach(b => { const v = (_ss.v[b.dataset.ssZero] || {})[_ss.names[Number(b.dataset.p)]]; b.classList.toggle('on', v === '0'); b.setAttribute('aria-pressed', String(v === '0')); });
  }
  const live = sums.filter((_, i) => !lost[i]);
  const best = (_ssLowWins() ? Math.min : Math.max)(...live), any = sums.some(x => x);
  ov.querySelectorAll('[data-ss-sum]').forEach(e => { const i = Number(e.dataset.ssSum); e.textContent = _ssFmt(sums[i]); e.classList.toggle('best', any && !lost[i] && sums[i] === best); });
}
function _ssShowTotals() {
  const names = _ss.names;
  const { tot, won, lost, filled } = _ssTotals(names);
  const best = (_ssLowWins() ? Math.min : Math.max)(...tot.filter((_, i) => !lost[i]));
  document.querySelectorAll('#ss-overlay [data-ss-tot]').forEach(td => {
    const i = Number(td.dataset.ssTot);
    td.querySelector('b').textContent = String(tot[i]);
    td.classList.toggle('best', won.some(Boolean) ? won[i] : (!lost[i] && tot[i] === best && tot.some(x => x)));
    td.classList.toggle('out', lost[i]);
    // their average and best here; a new best as it happens
    const pace = _ss.pace && _ss.pace[i];
    const beat = !!(pace && filled[i] && (pace.low ? tot[i] < pace.best : tot[i] > pace.best));
    td.classList.toggle('pb', beat);
    td.querySelector('small').innerHTML = !pace ? '' : beat ? 'new best!' : `avg ${pace.avg}<br>best ${pace.best}`;
  });
  _ssShowSteps(tot, lost);
}

function _ssInput(e) {
  const inp = e.target.closest('.ss-in');
  if (!inp) return;
  const i = Number(inp.dataset.p);
  const n = _ss.names[i];
  const cell = _ss.v[inp.dataset.ss] || (_ss.v[inp.dataset.ss] = {});
  const v = inp.value.trim().slice(0, 20);
  if (v) cell[n] = v; else delete cell[n];
  _ssBid(inp.dataset.ss, i);
  _ssShowTotals();
  _ssQueue(inp.dataset.ss, i);
  _ssDraftSave();
}
// The box after this one: down the player's column in the table (one player's
// points, row after row), down the page in the other views; in a round, the
// next one still empty (whoever's a Bust already is passed over).
function _ssNextBox(el) {
  const ov = document.getElementById('ss-overlay');
  const all = [...ov.querySelectorAll(el.closest('.ss-table') ? `.ss-in[data-p="${el.dataset.p}"]` : '.ss-in')];
  const rest = all.slice(all.indexOf(el) + 1);
  return (el.closest('.ss-list') ? rest.find(x => !x.value.trim()) : rest[0]) || null;
}
function _ssClick(e) {
  const ov = document.getElementById('ss-overlay');
  if (e.target === ov) { _ssClose(); return; }
  const b = e.target.closest('[data-ss], [data-ss-tick], [data-ss-more], [data-ss-less], [data-ss-me], [data-ss-go], [data-ss-view], [data-ss-zero], [data-ss-name]');
  if (!b) {   // anywhere on a player's row: their box
    const row = e.target.closest('.ss-row:not(.multi), .ss-line');
    const box = row && !e.target.closest('label') && row.querySelector('.ss-in');
    if (box) box.focus();
    return;
  }
  if (b.dataset.ssName) { _ssRenameOpen(Number(b.dataset.ssName)); return; }
  if (b.dataset.ssGo != null) { _ssGo(Number(b.dataset.ssGo)); return; }
  if (b.dataset.ssView) {
    try { localStorage.setItem(SS_VIEW_KEY, JSON.stringify({ ..._ssPref(), [_ssKind()]: b.dataset.ssView })); } catch (_) {}
    _ssRender();
    ov.querySelector('.ss-wrap').scrollTop = 0;
    if (_ssLive && _ssLive.host) _ssLiveQr();
    return;
  }
  if (b.dataset.ssZero) {   // a one-tap 0 (Flip 7's Bust); again takes it back
    const key = b.dataset.ssZero, i = Number(b.dataset.p), n = _ss.names[i];
    const cell = _ss.v[key] || (_ss.v[key] = {});
    if (cell[n] === '0') delete cell[n]; else cell[n] = '0';
    const box = b.closest('.ss-row').querySelector('.ss-in');
    if (box) box.value = cell[n] || '';
    _ssShowTotals();
    _ssQueue(key, i);
    _ssDraftSave();
    return;
  }
  const what = b.dataset.ss;
  if (what === 'close') { _ssClose(); return; }
  if (what === 'opt') { _ss.opt = !_ss.opt; _ssRender(); return; }
  if (what === 'done') { if (_ss.join) _ssClose(); else _ssDone(); return; }
  if (what === 'more') {   // the next round
    const steps = _ssSteps(), st = steps[_ssPage(steps)];
    _ss.reps[st.gi] = st.r + 1;
    _ssPushReps(st.gi);
    _ssGo(_ss.page + 1);
    return;
  }
  if (what === 'sort') {
    try { if (_ssBySeat()) localStorage.removeItem(SS_SORT_KEY); else localStorage.setItem(SS_SORT_KEY, 'seats'); } catch (_) {}
    _ssGo(_ss.page);
    return;
  }
  if (what === 'live') { _ssLiveStart(); return; }
  if (what === 'livestop') { _ssLiveStop(true); _ssRender(); return; }
  if (what === 'livelink') { _ssLiveShare(b); return; }
  if (b.dataset.ssMe != null) { _ss.me = Number(b.dataset.ssMe); if (_ssKind() === 'cats') _ss.page = _ss.me; _ssRender(); _ssShowMine(); return; }
  if (b.dataset.ssMore != null || b.dataset.ssLess != null) {
    const gi = Number(b.dataset.ssMore != null ? b.dataset.ssMore : b.dataset.ssLess);
    const g = _ss.sheet.g[gi];
    const reps = _ssReps(gi, g);
    const before = JSON.stringify(_ss.v);
    _ss.reps[gi] = b.dataset.ssMore != null ? reps + 1 : Math.max(g.min || 1, reps - 1);
    if (b.dataset.ssLess != null) for (const key of Object.keys(_ss.v)) if (key.startsWith(`${gi}.${reps}.`)) delete _ss.v[key];
    _ssPushDiff(before);
    _ssPushReps(gi);
    const keep = ov.querySelector('.ss-wrap').scrollTop;
    _ssRender();
    ov.querySelector('.ss-wrap').scrollTop = keep;
    return;
  }
  if (b.dataset.ssTick) {
    const key = b.dataset.ssTick;
    const [gi, , ri] = key.split('.').map(Number);
    const row = _ss.sheet.g[gi].rows[ri];
    const n = _ss.names[Number(b.dataset.p)];
    const before = JSON.stringify(_ss.v);
    const cell = _ss.v[key] || (_ss.v[key] = {});
    const on = !cell[n];
    // a one-player bonus goes to one player; an outright win, to one player on the whole sheet
    if (on && row.t === 'radio') for (const k in cell) delete cell[k];
    if (on && row.t === 'win') {
      _ss.sheet.g.forEach((g, gj) => g.rows.forEach((r, rj) => {
        if (r.t !== 'win') return;
        for (const c of Object.keys(_ss.v)) if (c.startsWith(gj + '.') && c.endsWith('.' + rj)) _ss.v[c] = {};
      }));
    }
    const fresh = _ss.v[key] || (_ss.v[key] = {});
    if (on) fresh[n] = true; else delete fresh[n];
    _ssPushDiff(before);
    _ssDraftSave();
    const keep = ov.querySelector('.ss-wrap').scrollTop;
    _ssRender();
    ov.querySelector('.ss-wrap').scrollTop = keep;
  }
}
// The totals go in as the scores; the best (or whoever won outright) gets the star.
function _ssDone() {
  _ssFlush();
  const names = _ss.names;
  const { tot, won, lost, any } = _ssTotals(names);
  if (any && _ss.sheet.shared) {
    _lp.sc.forEach(p => { p.s = String(tot[0]); });   // one score for the whole table; the result stays as it is
  } else if (any) {
    const best = (_ssLowWins() ? Math.min : Math.max)(...tot.filter((_, i) => !lost[i]));
    _lp.sc.forEach((p, i) => {
      p.s = String(tot[i]);
      p.w = won.some(Boolean) ? won[i] : (!lost[i] && tot[i] === best);
    });
    _lp.gameWon = false;
    _lp.winSet = true;   // the sheet settled it (an outright win beats the points)
  }
  if (_ssLive && _ssLive.host) _ssLiveStop(true);   // counted: the others' sheets close
  _ssClose();
  if (typeof _lpRenderPlayers === 'function') _lpRenderPlayers();
}

// ── Counting together ──
// sheets/{code} = { g: game, k: sheet, n: [names], v: { "0_1_2": { p0: value } },
// r: { g0: rounds }, m: { r1: a round renamed meanwhile }, o, x: [expansions],
// h: who logs it, at }. Firebase keys
// can't hold a dot, so a cell "0.1.2" goes up as "0_1_2", and a player as
// their seat (p0, p1…). Each change goes up on its own (one player's cell), so
// phones typing at once don't overwrite each other; the stream brings the
// rest. The phone logging the play deletes the sheet when it's done; a sheet
// left behind goes after half a day. Until the rules have sheets/, it lives
// in the spare store (FB_SPARE).
let _ssLive = null;   // { code, store, host, data (the sheet as Firebase has it), es }
const SS_LIVE_AGE = 12 * 3600000;
const _ssRemoteKey = (k) => k.replace(/\./g, '_');
const _ssLink = (code) => `${location.origin}${location.pathname}?sheet=${code}`;
const _ssLivePath = (rest) => `sheets/${_ssLive.code}${rest || ''}`;

// Counting together on a narrow phone: your own column brought into sight
// (with many players the table is wider than the screen).
function _ssShowMine() {
  const wrap = document.querySelector('#ss-overlay .ss-wrap');
  const th = wrap && wrap.querySelector('thead th.me');
  if (!th) return;
  const corner = wrap.querySelector('thead .ss-corner');
  const w = wrap.getBoundingClientRect(), r = th.getBoundingClientRect();
  const left = w.left + (corner ? corner.getBoundingClientRect().width : 0);
  if (r.right > w.right) wrap.scrollLeft += r.right - w.right + 8;
  else if (r.left < left) wrap.scrollLeft -= left - r.left + 8;
}
function _ssLiveHtml() {
  if (_ss.join) {
    const esc = _escapeHtml;
    const ended = _ssLive && _ssLive.ended;
    return `<div class="ss-live-note">${ended ? 'Counting is over: the totals are in on the phone that logs the play.'
      : `Fill in your points: they show up on ${esc(_ss.host || 'the')}${_ss.host ? '&rsquo;s' : ''} phone as you type.`}</div>
      ${!ended && _ss.me < 0 ? `<div class="ss-me"><span>Which one are you?</span>${_ss.names.map((n, i) => `<button type="button" class="lp-who-chip" data-ss-me="${i}"><span class="lp-avatar" aria-hidden="true">${avatarInner(n)}</span><span>${esc(n)}</span></button>`).join('')}</div>` : ''}`;
  }
  if (!_ssLive) return '';   // its button is among the tools (_ssToolsHtml)
  return `<details class="ss-live-on" open>
      <summary>Counting together <small>others: scan this or open the link</small></summary>
      <div class="ss-qr" data-ss-qr>Making the QR code…</div>
      <div class="ss-live-acts">
        <button type="button" class="lp-textbtn" data-ss="livelink">${navigator.share ? 'Share the link' : 'Copy the link'}</button>
        <button type="button" class="lp-textbtn" data-ss="livestop">Stop</button>
      </div>
    </details>`;
}
// The sheet as it goes up.
function _ssToRemote() {
  const v = {};
  for (const k in _ss.v) {
    const cell = {};
    _ss.names.forEach((n, i) => { const x = _ss.v[k][n]; if (x != null && x !== '' && x !== false) cell[`p${i}`] = x; });
    if (Object.keys(cell).length) v[_ssRemoteKey(k)] = cell;
  }
  const r = {};
  for (const gi in _ss.reps) r[`g${gi}`] = _ss.reps[gi];
  return { g: _ss.bggId, k: _ss.key, n: _ss.names, v, r, o: _ss.opt ? 1 : 0, x: _ss.x || [], h: (typeof _navPlayer === 'function' && _navPlayer()) || '', at: Date.now() };
}
async function _ssLiveStart() {
  if (_ssLive) return;
  const code = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  try {
    const { store } = await fbWrite(`sheets/${code}`, 'PUT', _ssToRemote());
    _ssLive = { code, store, host: true, data: null };
  } catch (e) {
    alert('Couldn\'t start counting together. Check the connection and try again.');
    return;
  }
  _ssLiveListen();
  _ssRender();
  _ssLiveQr();
  _ssLiveSweep();
}
// A sheet left behind (its phone closed before Done) goes after half a day.
async function _ssLiveSweep() {
  try {
    const { main, spare } = await fbReadBoth('sheets');
    for (const [store, all] of [['main', main], ['spare', spare]]) {
      for (const code in all || {}) {
        if (!all[code] || !(Date.now() - (all[code].at || 0) > SS_LIVE_AGE)) continue;
        fbWrite(`sheets/${code}`, 'DELETE', null, store).catch(() => {});
      }
    }
  } catch (_) { /* next time */ }
}
// Stop: the stream closes; the phone logging the play deletes the sheet (remove).
function _ssLiveStop(remove) {
  if (!_ssLive) return;
  _ssFlush();
  if (_ssLive.es) _ssLive.es.close();
  if (remove && _ssLive.host) fbWrite(`sheets/${_ssLive.code}`, 'DELETE', null, _ssLive.store).catch(() => {});
  _ssLive = null;
}
// Log a play closed or saved: a sheet still being counted together is over.
function scoreSheetEnd() {
  if (_ssLive && _ssLive.host) _ssLiveStop(true);
}
function _ssLiveQr() {
  if (!_ssLive || typeof _bgsLoadQr !== 'function') return;
  const code = _ssLive.code;
  _bgsLoadQr().then(ok => {
    const box = document.querySelector('#ss-overlay [data-ss-qr]');
    if (!box || !_ssLive || _ssLive.code !== code) return;
    box.innerHTML = ok ? _bgsQrSvg(_ssLink(code)) : 'The QR code needs a connection the first time: share the link instead.';
  });
}
async function _ssLiveShare(btn) {
  const link = _ssLink(_ssLive.code);
  const game = findGameByBggId(_ss.bggId);
  if (navigator.share) {
    try { await navigator.share({ title: `${game ? game.name : 'Score sheet'}: count together`, url: link }); } catch (_) {}
    return;
  }
  try { await navigator.clipboard.writeText(link); btn.textContent = 'Link copied'; } catch (_) { btn.textContent = link; }
}
// Everything again (players added or gone while it was closed).
function _ssLivePushAll() {
  if (!_ssLive) return;
  const d = _ssToRemote();
  fbWrite(_ssLivePath('/n'), 'PUT', d.n, _ssLive.store).catch(() => {});
  fbWrite(_ssLivePath('/x'), 'PUT', d.x, _ssLive.store).catch(() => {});
}
// One player's cell goes up a moment after the typing stops (or when the field is left).
const _ssPending = new Map();   // "cell|seat" → timer
function _ssQueue(key, i) {
  if (!_ssLive) return;
  const id = `${key}|${i}`;
  clearTimeout(_ssPending.get(id));
  _ssPending.set(id, setTimeout(() => { _ssPending.delete(id); _ssPushCell(key, i); }, 350));
}
function _ssFlush() {
  for (const [id, t] of _ssPending) { clearTimeout(t); const [key, i] = id.split('|'); _ssPushCell(key, Number(i)); }
  _ssPending.clear();
}
function _ssPushCell(key, i) {
  if (!_ssLive || !_ss) return;
  const x = (_ss.v[key] || {})[_ss.names[i]];
  const path = _ssLivePath(`/v/${_ssRemoteKey(key)}/p${i}`);
  const off = x == null || x === '' || x === false;
  fbWrite(path, off ? 'DELETE' : 'PUT', off ? null : x, _ssLive.store).catch(() => {});
}
// After a tap that can change several cells (a one-player bonus, an outright win, a round gone).
function _ssPushDiff(before) {
  if (!_ssLive) return;
  const was = JSON.parse(before);
  const keys = new Set([...Object.keys(was), ...Object.keys(_ss.v)]);
  for (const k of keys) {
    _ss.names.forEach((n, i) => { if (((was[k] || {})[n]) !== ((_ss.v[k] || {})[n])) _ssPushCell(k, i); });
  }
}
function _ssPushReps(gi) {
  if (_ssLive) fbWrite(_ssLivePath(`/r/g${gi}`), 'PUT', _ss.reps[gi], _ssLive.store).catch(() => {});
}

// The stream: Firebase sends the sheet, then each change (put or patch at a path).
function _ssLiveListen() {
  const base = _ssLive.store === 'spare' ? _fbSpare(`sheets/${_ssLive.code}`) : `sheets/${_ssLive.code}`;
  const es = new EventSource(`${FIREBASE_DB}/${base}.json`);
  const live = _ssLive;
  const on = (kind) => (ev) => {
    let msg = null;
    try { msg = JSON.parse(ev.data); } catch (_) {}
    if (!msg || typeof msg.path !== 'string' || _ssLive !== live) return;
    if (kind === 'put') _ssSet(live, msg.path, msg.data);
    else for (const k in msg.data || {}) _ssSet(live, `${msg.path.replace(/\/$/, '')}/${k}`, msg.data[k]);
    _ssApplyRemote();
  };
  es.addEventListener('put', on('put'));
  es.addEventListener('patch', on('patch'));
  es.addEventListener('cancel', () => es.close());
  live.es = es;
}
function _ssSet(live, path, value) {
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) { live.data = value; return; }
  if (!live.data || typeof live.data !== 'object') live.data = {};
  let o = live.data;
  for (const p of parts.slice(0, -1)) { if (!o[p] || typeof o[p] !== 'object') o[p] = {}; o = o[p]; }
  if (value === null) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = value;
}
// The sheet as Firebase has it, into this phone's; the field being typed in keeps what's typed.
function _ssApplyRemote() {
  const live = _ssLive, d = live && live.data;
  if (!live || !_ss) return;
  if (!d) {
    if (_ss.join) { live.ended = true; _ssDraw(true); }   // the phone logging the play is done
    return;
  }
  if (_ss.join) {
    _ss.names = (Array.isArray(d.n) ? d.n : Object.values(d.n || {})).map(String);
    _ss.x = (Array.isArray(d.x) ? d.x : Object.values(d.x || {})).map(Number);
    _ss.opt = !!d.o;
  }
  if (d.m) {   // rounds renamed on another phone
    const id = _ssNamesId(_ss.key, _ss.bggId);
    _ssNamed[id] = Object.assign({}, _ssNamed[id], d.m);
  }
  // on the last round, and another begins on another phone: on to it
  const at = _ss.page != null && _ssKind() === 'rounds' ? _ssSteps().length : 0;
  const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('#ss-overlay .ss-in') ? document.activeElement : null;
  const keep = typing ? { key: typing.dataset.ss, n: _ss.names[Number(typing.dataset.p)], v: (_ss.v[typing.dataset.ss] || {})[_ss.names[Number(typing.dataset.p)]] } : null;
  const v = {};
  for (const rk in d.v || {}) {
    const k = rk.replace(/_/g, '.');
    for (const pk in d.v[rk] || {}) {
      const n = _ss.names[Number(pk.slice(1))];
      if (n != null) (v[k] = v[k] || {})[n] = d.v[rk][pk];
    }
  }
  for (const id of _ssPending.keys()) {   // still to go up from here: this phone's is newer
    const [k, i] = id.split('|');
    const n = _ss.names[Number(i)];
    const mine = (_ss.v[k] || {})[n];
    if (mine == null) { if (v[k]) delete v[k][n]; } else (v[k] = v[k] || {})[n] = mine;
  }
  if (keep) { if (keep.v == null) { if (v[keep.key]) delete v[keep.key][keep.n]; } else (v[keep.key] = v[keep.key] || {})[keep.n] = keep.v; }
  _ss.v = v;
  const reps = {};
  for (const rk in d.r || {}) reps[Number(rk.slice(1))] = Number(d.r[rk]);
  _ss.reps = reps;
  if (!_ss.join && typeof _lp !== 'undefined' && _lp && _lp.ss === _ss) _lp.ss.v = v;
  if (at && !typing && _ss.page === at - 1 && _ssSteps().length > at) _ss.page = _ssSteps().length - 1;
  _ssDraw(false);
  _ssDraftSave();
}
// Redraw only what changed: values in place (never the field being typed in), the whole sheet when its shape did.
function _ssDraw(full) {
  const ov = document.getElementById('ss-overlay');
  if (!ov || !ov.classList.contains('open') || !_ss) return;
  if (full || _ss.drawn !== _ssShape()) {
    const wrap = ov.querySelector('.ss-wrap');
    const keep = wrap ? wrap.scrollTop : 0;
    const box = document.activeElement && ov.contains(document.activeElement) && document.activeElement.matches('.ss-in') ? { ...document.activeElement.dataset } : null;
    _ssRender();
    const w = ov.querySelector('.ss-wrap');
    if (w) w.scrollTop = keep;
    const again = box && ov.querySelector(`.ss-in[data-ss="${box.ss}"][data-p="${box.p}"]`);
    if (again) {   // still typing: the same box, at its end
      again.focus({ preventScroll: true });
      try { again.setSelectionRange(again.value.length, again.value.length); } catch (_) {}
    }
    if (_ssLive && _ssLive.host) _ssLiveQr();
    return;
  }
  ov.querySelectorAll('.ss-in').forEach(inp => {
    if (inp === document.activeElement) return;
    const x = (_ss.v[inp.dataset.ss] || {})[_ss.names[Number(inp.dataset.p)]];
    const want = x == null ? '' : String(x);
    if (inp.value !== want) inp.value = want;
  });
  ov.querySelectorAll('[data-ss-tick]').forEach(b => {
    const on = !!(_ss.v[b.dataset.ssTick] || {})[_ss.names[Number(b.dataset.p)]];
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.innerHTML = on ? '&#10003;' : '';
  });
  _ssShowTotals();
}

// Opened from the link on another phone: that sheet, this phone's column first.
async function scoreSheetJoin(code) {
  if (!/^[a-z0-9]{4,20}$/.test(code || '')) return;
  let main = null, spare = null;
  try { ({ main, spare } = await fbReadBoth(`sheets/${code}`)); } catch (_) {}
  const d = main || spare;
  if (!d || !d.g) {
    if (typeof _acctToast === 'function') _acctToast('That score sheet is closed: its play has been logged.');
    return;
  }
  if (_ssLive) _ssLiveStop(false);
  const names = (Array.isArray(d.n) ? d.n : Object.values(d.n || {})).map(String);
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  const meCanon = me && typeof _origCanon === 'function' ? _origCanon(me) : me;
  _ss = {
    key: d.k, sheet: d.k === 'rounds' ? SS_ROUNDS : _ssSheet(d.k), opt: !!d.o, reps: {}, v: {}, names,
    bggId: Number(d.g), x: [], join: true, host: d.h || '',
    me: names.findIndex(n => n === me || (typeof _origCanon === 'function' && _origCanon(n) === meCanon)),
  };
  _ss.pace = _ssPaceOf(_ss.bggId, names, _ss.key);
  _ssLive = { code, store: main ? 'main' : 'spare', host: false, data: d };
  _ssApplyRemote();
  _ssShow();
  _ssLiveListen();
  // straight to this phone's column
  setTimeout(() => {
    const th = document.querySelector('#ss-overlay .ss-p.me');
    if (th) th.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, 50);
}

// ── Saving and loading it with the play ──
// Packed by seat: { k: game id or 'rounds', o: 1 (expansion rows), r: {gi: rounds},
// v: {cell: [seat 0's value, …]} }. Nothing when the sheet is empty or too long.
function scoreSheetPack(draft) {
  const s = _lp.ss;
  if (!s) return '';
  const names = _ssNamesFor(s.sheet, _lp.sc.map(p => p.n));
  const v = {};
  for (const key in s.v) {
    const row = names.map(n => s.v[key][n] == null ? null : s.v[key][n]);
    if (row.some(x => x != null)) v[key] = row;
  }
  if (!Object.keys(v).length) return '';
  // the rounds played: up to the last one with anything in it
  const r = {};
  s.sheet.g.forEach((g, gi) => { const n = g.rep == null ? 0 : _ssLastFilled(gi, v); if (n) r[gi] = n; });
  const out = JSON.stringify({ k: s.key, o: s.opt ? 1 : 0, r: draft ? s.reps : r, v });
  return draft || out.length <= SS_MAX ? out : '';
}
function scoreSheetUnpack(str, sc) {
  try {
    const o = JSON.parse(str);
    const sheet = o.k === 'rounds' ? SS_ROUNDS : _ssSheet(o.k);
    const names = _ssNamesFor(sheet, (sc || []).map(p => p && p.n));
    const v = {};
    for (const key in o.v || {}) {
      v[key] = {};
      o.v[key].forEach((x, i) => { if (x != null && names[i]) v[key][names[i]] = x; });
    }
    return { key: o.k, sheet, opt: !!o.o, reps: o.r || {}, v };
  } catch (_) {
    return null;
  }
}
// A saved sheet as points by category: { row: { player: points } }, rounds of
// the same row added up; outright wins, stats-only rows and numbered rounds
// (the rounds sheet) left out. Rounds named after what they score count under
// that name, and then the numbered ones beside them as "Other rounds", so the
// shares are still of the whole score. For the game pages (js/play-extras.js).
function scoreSheetBreakdown(str, sc, bggId) {
  const s = scoreSheetUnpack(str, sc);
  if (!s) return null;
  const out = {}, named = _ssNamedOf(s.key, bggId);
  let anyNamed = false;
  for (const key in s.v) {
    const [gi, r, ri] = key.split('.').map(Number);
    const row = ((s.sheet.g[gi] || {}).rows || [])[ri];
    if (!row || row.t === 'win' || row.t === 'stat') continue;
    const g = s.sheet.g[gi], numbered = /\{round/.test(row.l);
    const own = g.rows.length === 1 && (numbered || _ssRoundNo(g)) ? named[`r${_ssNoOf(g, r)}`] || '' : '';
    if (own) anyNamed = true;
    const label = own || (numbered ? 'Other rounds' : row.l);
    for (const n in s.v[key]) {
      const val = s.v[key][n];
      let x;
      if (row.t === 'check' || row.t === 'radio') {
        if (!val || typeof row.v !== 'number') continue;
        x = Math.abs(row.v);
      } else x = _ssNum(val);
      if (row.neg) x = -Math.abs(x);
      const c = out[label] || (out[label] = {});
      c[n] = Math.round(((c[n] || 0) + x) * 100) / 100;
    }
  }
  if (!anyNamed) delete out['Other rounds'];
  return Object.keys(out).length ? out : null;
}

// ── A sheet left unfinished ──
// A round at a time, the sheet's open for as long as the game: should the
// phone drop the app meanwhile, the play with its points is still there. Kept
// on this phone as it's typed, offered at the top of the next Log a play
// (js/log-play.js) for half a day, and gone once a play is saved from it.
const SS_DRAFT_KEY = 'bgl-ss-draft';
let _ssDraftT = null;
function _ssDraftSave() {
  if (!_ss || _ss.join || typeof _lp === 'undefined' || !_lp || _lp.id || _lp.ss !== _ss) return;
  clearTimeout(_ssDraftT);
  const lp = _lp;
  _ssDraftT = setTimeout(() => {
    if (_lp !== lp) return;
    const ss = scoreSheetPack(true), at = (id, k) => { const e = document.getElementById(id); return e ? e.value : lp[k]; };
    try {
      if (!ss) { localStorage.removeItem(SS_DRAFT_KEY); return; }
      localStorage.setItem(SS_DRAFT_KEY, JSON.stringify({ at: Date.now(), ss, page: _ss ? _ss.page : null, lp: {
        bggId: lp.bggId, date: at('lp-date', 'date'), time: lp.time, d: lp.d, lenSet: lp.lenSet, l: at('lp-l', 'l'), b: at('lp-b', 'b'), c: at('lp-c', 'c'),
        sc: lp.sc, roles: lp.roles, teams: lp.teams, x: lp.x, pick: lp.pick, tab: lp.tab } }));
    } catch (_) { /* no room: the sheet on screen is still fine */ }
  }, 300);
}
function scoreSheetDraftClear() {
  clearTimeout(_ssDraftT);
  try { localStorage.removeItem(SS_DRAFT_KEY); } catch (_) {}
}
// What's waiting: { game, names, what: 'round 5' | '', draft }, or null.
function scoreSheetDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(SS_DRAFT_KEY) || 'null');
    if (!d || !d.lp || !Array.isArray(d.lp.sc) || !(Date.now() - d.at < SS_LIVE_AGE)) return null;
    const game = findGameByBggId(d.lp.bggId), s = scoreSheetUnpack(d.ss, d.lp.sc);
    if (!game || !s) return null;
    const rounds = Math.max(0, ...s.sheet.g.map((g, gi) => (g.rep != null || _ssRoundNo(g) ? (g.rep != null ? _ssLastFilled(gi, s.v) : Object.keys(s.v).some(k => k.startsWith(`${gi}.`)) ? _ssRoundNo(g) : 0) : 0)));
    return { game, names: d.lp.sc.map(p => p.n), what: rounds ? `round ${rounds}` : '', draft: d };
  } catch (_) { return null; }
}
// Back to it: Log a play as it was, the sheet open where it stopped.
function scoreSheetResume() {
  const w = scoreSheetDraft();
  if (!w || (typeof acctMe === 'function' && !acctMe())) return;
  const d = w.draft;
  _lp = { id: null, gameWon: false, ...d.lp, ss: scoreSheetUnpack(d.ss, d.lp.sc) };
  _lp.ss.page = d.page;
  _lpShow();
  scoreSheetOpen();
}
// Whether a sheet has anything in it (for the button's wording).
function scoreSheetFilled() {
  return !!(_lp.ss && Object.values(_lp.ss.v).some(c => Object.keys(c).length));
}

// ── Typing a score on a phone: a bar over the keyboard ──
// (the user, 7 Dec 2026) The phone's number pad has no minus sign, and Cat
// in the Box (and more) goes below 0: the bar's −/+ key turns the number
// round. A row that only takes points away (row.neg) or counts something
// (stat) has no use for it. And the keyboard pushed the players' names off
// the top, so you couldn't see whose box it was: the bar names them (and the
// row), and the score sheet shrinks to the part of the screen above it, so
// its names row (sticky) stays in sight.
(function ssKeyboardBar() {
  const SEL = '.ss-in, .lp-score';
  let bar = null, who = null, key = null, on = null, target = null;
  const touch = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function label(t) {
    if (t.matches('.ss-in')) {
      const name = (typeof _ss !== 'undefined' && _ss && _ss.names) ? _ss.names[Number(t.dataset.p)] : '';
      const th = t.closest('tr') && t.closest('tr').querySelector('.ss-lab');
      let row = t.dataset.lab || '';
      if (th) { const c = th.cloneNode(true); c.querySelectorAll('.ss-hint, small').forEach(x => x.remove()); row = c.textContent.replace(/\s+/g, ' ').trim(); }
      return [name, row].filter(Boolean);
    }
    const r = t.closest('.lp-prow');
    const n = r && r.querySelector('.lp-pn');
    return [n ? n.textContent.trim() : '', 'score'].filter(Boolean);
  }
  // the sheet: fitted above the bar, where the keyboard leaves room
  function fit() {
    const ov = document.getElementById('ss-overlay');
    if (!ov) return;
    if (!target || !target.matches('.ss-in') || !bar || bar.hidden) {
      ov.style.top = ov.style.height = ov.style.bottom = '';
      ov.classList.remove('ss-typing');
      return;
    }
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0, h = (vv ? vv.height : window.innerHeight) - bar.offsetHeight;
    ov.style.top = `${Math.round(top)}px`;
    ov.style.bottom = 'auto';
    ov.style.height = `${Math.max(160, Math.round(h))}px`;
    ov.classList.add('ss-typing');
    // the phone may scroll the frame itself to show the box: only the table scrolls
    ov.scrollTop = 0;
    const sheet = ov.querySelector('.lp-sheet');
    if (sheet) sheet.scrollTop = 0;
  }
  // the box in sight inside the table, clear of its sticky names row and totals
  function reveal(t) {
    const wrap = t.closest('.ss-wrap');
    if (!wrap) return;
    const w = wrap.getBoundingClientRect(), r = t.getBoundingClientRect();
    const head = wrap.querySelector('thead, .ss-stick'), foot = wrap.querySelector('tfoot');
    const top = w.top + (head ? head.getBoundingClientRect().height : 0) + 6;
    const bottom = w.bottom - (foot ? foot.getBoundingClientRect().height : 0) - 6;
    if (r.top < top) wrap.scrollTop -= top - r.top;
    else if (r.bottom > bottom) wrap.scrollTop += r.bottom - bottom;
  }
  function place() {
    if (!bar || bar.hidden || !target) return;
    const vv = window.visualViewport;
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    bar.style.left = `${Math.round(vv ? vv.offsetLeft : 0)}px`;
    bar.style.width = `${Math.round(vv ? vv.width : window.innerWidth)}px`;
    bar.style.top = `${Math.round(bottom - bar.offsetHeight)}px`;
    fit();
  }
  // Log a play's own score box: clear of the bar (its scrolling panel moves up)
  function above(t) {
    const limit = bar.getBoundingClientRect().top - 8, r = t.getBoundingClientRect();
    if (r.bottom <= limit) return;
    for (let el = t.parentElement; el && el !== document.body; el = el.parentElement) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) { el.scrollTop += r.bottom - limit; return; }
    }
  }
  // the box after this one: phones' number pads don't all have a Next key
  function after(t) {
    if (t.matches('.ss-in')) return _ssNextBox(t);
    const all = [...document.querySelectorAll('.lp-score')];
    return all[all.indexOf(t) + 1] || null;
  }
  function hide() { target = null; if (bar) bar.hidden = true; fit(); }
  function show(t) {
    target = t;
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ss-kbar';
      bar.innerHTML = '<span class="ss-kbar-who"></span><button type="button" class="ss-minus" aria-label="Minus: turn the number round">− / +</button><button type="button" class="ss-next"></button>';
      who = bar.querySelector('.ss-kbar-who');
      key = bar.querySelector('.ss-minus');
      on = bar.querySelector('.ss-next');
      on.addEventListener('click', () => { const n = target && after(target); if (n) n.focus(); else if (target) target.blur(); });
      // keep the field (and the keyboard): a tap on the bar mustn't take the focus
      bar.addEventListener('pointerdown', (e) => e.preventDefault());
      bar.addEventListener('mousedown', (e) => e.preventDefault());
      key.addEventListener('click', () => {
        const f = target;
        if (!f) return;
        const v = f.value.trim();
        f.value = !v ? '-' : /^[-−]/.test(v) ? v.replace(/^[-−]\s*/, '') : `-${v}`;
        f.dispatchEvent(new Event('input', { bubbles: true }));
        try { f.setSelectionRange(f.value.length, f.value.length); } catch (_) {}
        f.focus();
      });
      document.body.appendChild(bar);
    }
    const [name, row] = label(t);
    who.innerHTML = `<b>${_escapeHtml(name || '')}</b>${row ? ` <span>${_escapeHtml(row)}</span>` : ''}`;
    key.hidden = t.hasAttribute('data-no-minus');
    on.textContent = after(t) ? 'Next' : 'Done';
    bar.hidden = false;
    place();
    // the box itself in sight, now the sheet is shorter
    setTimeout(() => {
      if (target !== t) return;
      if (t.matches('.ss-in')) { fit(); reveal(t); } else above(t);
    }, 60);
  }
  document.addEventListener('focusin', (e) => {
    const t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (t && touch()) show(t); else if (target) hide();
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => { const a = document.activeElement; if (!a || !a.matches || !a.matches(SEL)) hide(); }, 0);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', place);
    window.visualViewport.addEventListener('scroll', place);
  }
})();
