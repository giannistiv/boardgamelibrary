// ── Progress boards on a game's page (Plays tab), read from the logged plays ──
// Two kinds, each for any game whose plays carry the information, so a new
// game gets one as soon as it's logged that way:
//  - a mission map, for games played mission by mission ("Mission 4",
//    "Chapter 11.5", Take Time's "2-3"): every mission beaten, failed or still
//    ahead, the tries each took, the hardest, what's next and the streak;
//  - a hero × boss board, for games logged with a character per player and a
//    boss or scenario on the board ("Picket" against "Drellen"): which
//    pairings were played, won or never tried, the toughest boss.
// Games with a board of their own (Sky Team, Slay the Spire, Marvel
// Champions, Marvel United, Spirit Island, Aeon's End, Rove, Eternal Decks)
// and Leviathan Wilds are left out.

// Whose progress a game's page shows: always the viewer's own, the plays they
// were in ({plays, mine: true}). Someone who hasn't played it yet gets their
// own empty board ({plays: [], mine: false}), never someone else's progress
// (the user, 18 Nov 2026: visitors saw Στιβ's Sky Team, "not theirs"); with
// nobody signed in there's nobody's to show, so it starts empty too (anon).
// `all` is everyone's plays, only for what a board needs to know about the
// game itself (that it's played mission by mission, its heroes and bosses).
function progressPlaysOf(plays) {
  const all = plays || [];
  const me = typeof _ptViewer === 'function' ? _ptViewer() : null;
  if (!me) return { plays: [], all, mine: false, anon: true };
  const meCanon = typeof _origCanon === 'function' ? _origCanon(me) : me;
  const mine = all.filter(p => (p.sc || []).some(s => s && (s.n === me || (typeof _origCanon === 'function' && _origCanon(s.n) === meCanon))));
  return { plays: mine, all, mine: mine.length > 0 };
}
// A line above the boards: yours, or yours still empty.
function progressWhoHtml(p) {
  return p.mine
    ? `<div class="pb-who">Your progress, from the ${p.plays.length} play${p.plays.length !== 1 ? 's' : ''} you were in</div>`
    : p.anon ? '<div class="pb-who">Your progress shows here once you&rsquo;ve signed in</div>'
    : '<div class="pb-who">Your progress: you haven&rsquo;t played it yet</div>';
}
// The plays a board counts across boxes: Marvel United's line, every Aeon's End.
function _progressFamilyPlays(bggId) {
  const line = typeof _muLineFor === 'function' && _muLineFor(bggId);
  if (line) return PLAY_HISTORY[line.playBggId] || [];
  const out = [];
  if (typeof _isAeonsEnd === 'function' && _isAeonsEnd(bggId)) for (const id in PLAY_HISTORY) if (_isAeonsEnd(id)) out.push(...PLAY_HISTORY[id]);
  return out;
}

const PB_SKIP = new Set([373106, 338960, 285774, 162886, 424981, 365670, 439995, 358737, 241451, 390092,
  268504, 359609, 307305, 343844]);   // Domianne's Tower, Arkham Horror and Bullet have their own boards (js/game-boards.js)
// How many missions a game has, where it's known (more in CAMPAIGN_PROGRESS).
// chapters × per: Take Time's 10 folders of 4 clocks.
const PB_TOTALS = {
  209778: 17,        // Magic Maze
  339789: 8,         // Welcome to the Moon
  291457: 25,        // Gloomhaven: Jaws of the Lion
  209010: 10,        // Mechs vs. Minions
  393672: 20,        // Gloomhaven: Buttons & Bugs
};
// Words on the board that are a difficulty or a variant, not the boss or the mission.
const PB_DIFFICULTY = /^(easy|normal|medium|moderate|hard|very hard|expert|heroic|heroic adventurer|adventurer|legendary|impossible|nightmare|standard|beginner|increased difficulty|roguelike difficulty|true solo|solo|ascension\s*\d+|stage\s*[a-z]|level\s*\d+)$/i;
// Games with names for their missions, in order.
const PB_NAMES = {
  339789: ['The Launch', 'The Journey', 'The Colony', 'The Mine', 'The Dome', 'The Virus', 'The Escape', 'The Battle'],   // Welcome to the Moon
  209778: ['Discovery', 'Several exits', 'Pass your Action tile', 'Dwarf & Elf special abilities', 'Mage special ability',   // Magic Maze
    'Barbarian special ability', 'Maximum Surveillance', 'Divination', 'Follow the leader!', 'Trick the Guards', 'Rearrangement mode',
    'Gestures only', 'Multidimensional mall', 'No communication', 'You have beautiful eyes', 'Vortex out of service', 'Groups forbidden'],
  // The Fellowship of the Ring trick-taking game: the titles on its chapter cards
  // (the user, 21 Dec 2026: the places drawn before were wrong). 1 and 2 from the
  // rulebook, the rest from BGG's card index (title cards 2.17, 2.20, 2.23, 2.39,
  // 3.01, 3.12, 3.19, 3.23…).
  429293: ['A Long-expected Party', 'A Little Delay in the Shire', 'The Ring Sets Out', 'Conspiracy in Crickhollow',
    'The Old Forest', 'Fog on the Barrow-downs', 'At the Sign of the Prancing Pony', 'A Knife in the Dark', 'Flight to the Ford',
    'Recovery in Rivendell', 'The Council of Elrond', 'Delayed in Isengard', 'The Ring Goes South', 'The Mines of Moria',
    'The Leaves of Lothlórien', 'The Mirror of Galadriel', 'The Great River', 'The Breaking of the Fellowship'],
};
const PB_MOON = 339789;   // drawn as the trip from the Earth to the Moon
const PB_LOTR = 429293;   // The Fellowship of the Ring: the road from the Shire
const PB_CREW = 284083;   // The Crew: the voyage out to Planet Nine
const PB_BOMB = 413246;   // Bomb Busters: a bomb, a wire per mission

// What's new since this device last showed a game's progress (to animate
// once): the keys it hasn't seen before. The first visit shows nothing new,
// so old progress never replays; then it remembers what it showed.
function pbFresh(scope, keys) {
  const me = (typeof _ptViewer === 'function' && _ptViewer()) || '';
  const k = `bgl-seen:${scope}:${me}`;
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) {}
  try { localStorage.setItem(k, JSON.stringify([...keys])); } catch (_) {}
  if (!Array.isArray(seen)) return new Set();
  const old = new Set(seen);
  return new Set([...keys].filter(x => !old.has(x)));
}
const PB_SPLIT = /\s*[／｜|]\s*|\s*\/\s*(?!\/)/;
const PB_MISSION = /^(?:mission|scenario|campaign|chapter|adventure|case|map|year|episode|level|quest|game)\s*0*(\d{1,3})(?:\.(\d+))?(?:\s*[-–:]\s*(.+))?$/i;
const PB_CLOCK = /^(\d{1,2})\s*-\s*(\d{1,2})$/;

function _pbTokens(s) {
  return String(s || '').replace(/sp\s*\/\/\s*dr/ig, 'SPdr').split(PB_SPLIT).map(t => t.trim()).filter(Boolean);
}
const _pbWon = (p) => (p.sc || []).some(s => s && s.w);
// co-operative when everyone at the table shares the result in (almost) every play
function _pbCoop(plays) {
  const multi = plays.filter(p => (p.sc || []).length > 1);
  if (!multi.length) return true;
  return multi.filter(p => { const rs = resultSeats(p.sc); return rs.every(s => !!s.w === !!rs[0].w); }).length >= multi.length * 0.8;
}
function _pbOrder(plays) {
  if (typeof byPlayOrder === "function") return plays.slice().sort(byPlayOrder);
  return plays.slice().sort((a, b) => ((a.t || a.date) + (a.e || '')).localeCompare((b.t || b.date) + (b.e || '')));
}

// ── Mission maps ──
// A play's mission: {key, n, sub, title}, from the first board token that's numbered.
function _pbMission(p) {
  for (const t of _pbTokens(p.b)) {
    if (PB_DIFFICULTY.test(t)) continue;
    let m = t.match(PB_CLOCK);
    if (m) return { key: `${+m[1]}-${+m[2]}`, n: +m[1], sub: +m[2], clock: true };
    m = t.match(PB_MISSION);
    if (m && +m[1] < 200) return { key: m[2] ? `${+m[1]}.${+m[2]}` : String(+m[1]), n: +m[1], sub: m[2] ? +m[2] : 0, title: (m[3] || '').trim() };
  }
  return null;
}

// The scenario field for the next one, written as your last game of it was
// ("Mission 25" → "Mission 26", "5-4" → "5-5", "Ascension 5／Chapter 3" →
// "Ascension 5／Chapter 4"; a mission's own title left off).
function _pbNextB(plays, cell, unit) {
  const last = (plays || []).filter(p => _pbMission(p)).sort(byPlayOrder).pop();
  if (last) {
    const toks = String(last.b).split('／').map(t => t.trim());
    const i = toks.findIndex(t => PB_CLOCK.test(t) || (PB_MISSION.test(t) && !PB_DIFFICULTY.test(t)));
    if (i >= 0) {
      toks[i] = PB_CLOCK.test(toks[i]) ? cell.label : `${(toks[i].match(/^[A-Za-z]+/) || [unit])[0]} ${cell.label}`;
      return toks.join('／');
    }
  }
  return cell.sub && /-/.test(cell.label) ? cell.label : `${unit} ${cell.label}`;
}

// `plays` are the ones counted (the viewer's, maybe none); opts.all, everyone's,
// tell what kind of game it is, so a board can start empty.
function buildMissionMapHtml(game, plays, opts) {
  const trail = !!(opts && opts.trail);
  const id = Number(game && game.bggId);
  const every = (opts && opts.all) || plays;
  plays = plays || [];
  if (!id || PB_SKIP.has(id) || !every || every.length < 3) return '';
  const everyTagged = every.filter(p => p.b);
  const everyNumbered = everyTagged.map(_pbMission).filter(Boolean);
  // a mission game: most of its tagged plays name a numbered mission
  if (everyNumbered.length < 3 || everyNumbered.length < everyTagged.length * 0.6) return '';
  const tagged = plays.filter(p => p.b);
  const parsed = tagged.map(p => ({ p, m: _pbMission(p) }));
  const numbered = parsed.filter(x => x.m);
  // a game with no winner (Cozy Stickerville) is played through, not beaten
  const coop = !(typeof isNoResultGame === 'function' && isNoResultGame(id)) && _pbCoop(every);
  const clocks = everyNumbered.some(m => m.clock);
  const cfg = (typeof CAMPAIGN_PROGRESS !== 'undefined' && CAMPAIGN_PROGRESS[id]) || {};
  const per = clocks ? (cfg.perFolder || Math.max(...everyNumbered.map(m => m.sub))) : 0;

  // every play of each mission, in order
  const byKey = new Map();
  for (const { p, m } of _pbOrder(numbered.map(x => x.p)).map(p => ({ p, m: _pbMission(p) }))) {
    const e = byKey.get(m.key) || { ...m, plays: [] };
    if (!e.title && m.title) e.title = m.title;
    e.plays.push(p);
    byKey.set(m.key, e);
  }
  for (const e of byKey.values()) {
    const tried = e.plays.filter(p => !isNoResultPlay(p, id));   // a play with no result is no try
    e.won = coop ? tried.some(_pbWon) : true;
    const first = coop ? tried.findIndex(_pbWon) : 0;
    e.tries = first >= 0 ? first + 1 : tried.length;
    e.losses = coop ? tried.filter(p => !_pbWon(p)).length : 0;
    e.when = (coop ? tried.find(_pbWon) : e.plays[0]) || null;
  }

  // the whole map: 1..total, or as far as you've got and a little beyond
  const known = clocks ? (cfg.total ? cfg.total / per : 0) : (cfg.total || PB_TOTALS[id] || 0);
  const maxN = Math.max(0, ...numbered.map(x => x.m.n));
  // a campaign marked finished is finished for the ones who played it
  const done = !!cfg.complete && numbered.length > 0;
  const last = Math.max(known, done || !coop ? maxN : maxN + 1, 1);
  const cells = [];
  if (clocks) {
    for (let c = 1; c <= last; c++) for (let s = 1; s <= per; s++) cells.push({ key: `${c}-${s}`, n: c, sub: s, label: `${c}-${s}` });
  } else {
    const subs = {};
    for (const e of byKey.values()) if (e.sub) (subs[e.n] = subs[e.n] || new Set()).add(e.sub);
    // (a Scenario 0, a prologue, goes first: Etherfields)
    for (let n = byKey.has('0') ? 0 : 1; n <= last; n++) {
      if (byKey.has(String(n)) || !subs[n]) cells.push({ key: String(n), n, sub: 0, label: String(n) });
      for (const s of [...(subs[n] || [])].sort((a, b) => a - b)) cells.push({ key: `${n}.${s}`, n, sub: s, label: `${n}.${s}` });
    }
  }
  const total = known ? (clocks ? known * per : known) : 0;
  // (a half chapter like Oathsworn's 11.5 doesn't count past the total)
  const won = Math.min(cells.filter(c => (byKey.get(c.key) || {}).won).length, total || Infinity);
  // what's next: the first one not yet beaten after the furthest one beaten
  // (a mission lost and left behind stays red, it isn't "next")
  let lastWon = -1;
  cells.forEach((c, i) => { if ((byKey.get(c.key) || {}).won) lastWon = i; });
  const nextCell = done ? null : cells.slice(lastWon + 1).find(c => !(byKey.get(c.key) || {}).won) || null;
  const tries = numbered.length;
  // the viewer's plays that don't name one (Magic Maze's early games): said, not silently missing
  const untold = id === PB_MOON ? 0 : plays.length - numbered.length;   // (the Moon's own board says it)

  // streaks, in play order (co-op: a win; competitive: every play counts)
  let streak = 0, best = 0, run = 0;
  for (const { p } of _pbOrder(numbered.map(x => x.p)).map(p => ({ p }))) {
    if (coop && isNoResultPlay(p, id)) continue;
    if (!coop || _pbWon(p)) { run++; best = Math.max(best, run); } else run = 0;
  }
  streak = run;
  const hardest = [...byKey.values()].filter(e => e.losses).sort((a, b) => b.losses - a.losses || b.n - a.n).slice(0, 3);
  const firstTry = [...byKey.values()].filter(e => e.won && e.tries === 1).length;
  const esc = _escapeHtml;
  const unit = (cfg.label || (everyTagged[0] && (String(everyTagged[0].b).match(/^[A-Za-z]+/) || [''])[0]) || 'Mission').replace(/^./, ch => ch.toUpperCase());

  // beaten (or, with no winner to beat, played) since this device last looked
  const fresh = pbFresh(trail ? `${id}:trail` : id, cells.filter(c => (byKey.get(c.key) || {}).won).map(c => c.key));
  const cellHtml = (c) => {
    const e = byKey.get(c.key);
    const cls = (!e ? 'todo' : e.won ? (coop && e.tries === 1 ? 'won1' : 'won') : e.losses ? 'lost' : 'todo') + (fresh.has(c.key) ? ' pb-new' : '');
    const tip = `${unit} ${c.label}${e && e.title ? ` · ${e.title}` : ''}${e ? (e.won ? (coop ? ` · won${e.tries > 1 ? ` on try ${e.tries}` : ' first try'}` : ` · played ${e.plays.length}×`) : e.losses ? ` · ${e.losses} loss${e.losses > 1 ? 'es' : ''}` : ' · no result yet') : ''}`;
    return `<span class="pb-cell pb-${cls}${c === nextCell ? ' pb-next' : ''}" title="${esc(tip)}">${esc(c.label)}${e && e.losses ? `<i>${e.losses}</i>` : ''}</span>`;
  };
  // what a mission says when tapped
  const capOf = (c) => {
    const e = byKey.get(c.key);
    const name = (PB_NAMES[id] || [])[c.n - 1] || (e && e.title) || '';
    let say = `<b>${esc(unit)} ${esc(c.label)}</b>${name ? ` ${esc(name)}` : ''}`;
    if (!e) say += c === nextCell ? ' · next' : done ? ' · not logged' : ' · ahead';
    else if (!coop) {
      const wins = {};
      for (const p of e.plays) for (const sc of p.sc || []) if (sc && sc.w) wins[sc.n] = (wins[sc.n] || 0) + 1;
      const w = Object.entries(wins).sort((a, b) => b[1] - a[1]).map(([n, k]) => `${esc(n)}${k > 1 ? ` (${k})` : ''}`);
      say += ` · played ${e.plays.length === 1 ? 'once' : `${e.plays.length}×`}${w.length ? ` · won by ${w.join(', ')}` : ''}`;
    } else if (e.won) say += ` · ${e.tries === 1 ? 'won first try' : `won on try ${e.tries}`} · ${fmtPlayDate(e.when.date)}`;
    else say += e.losses ? ` · ${e.losses} loss${e.losses > 1 ? 'es' : ''} so far` : ' · played, no result yet';
    return say;
  };
  const drawn = clocks || id === PB_MOON || id === PB_CREW || id === PB_BOMB || id === PB_LOTR;
  const rows = clocks ? _pbClocksHtml(cells, byKey, nextCell, last, per, coop, capOf, fresh)
    : id === PB_MOON ? _pbMoonHtml(cells, byKey, nextCell, capOf, fresh)
    : id === PB_LOTR ? _pbLotrHtml(cells, byKey, nextCell, capOf, fresh, coop)
    : id === PB_CREW ? _pbCrewHtml(cells, byKey, nextCell, capOf, fresh, coop)
    : id === PB_BOMB ? _pbBombHtml(cells, byKey, nextCell, capOf, fresh, won, total)
    : `<div class="pb-grid">${cells.map(cellHtml).join('')}</div>`;
  const firstCap = (() => {
    const lastPlayed = [...cells].reverse().find(c => byKey.has(c.key));
    return drawn ? capOf(nextCell || lastPlayed || cells[0]) : '';
  })();
  const pct = total ? Math.round(won / total * 100) : null;
  // the next one in one tap (js/log-play.js): co-op mission games, on the game page
  // (the next for the people of your last game: a second group can be further back)
  let quick = '';
  if (!trail && coop && !done && typeof lpQuickHtml === 'function') {
    const lastP = plays.slice().sort(byPlayOrder).pop();
    const who = (p) => (p.sc || []).map(sc => sc && sc.n).filter(Boolean).sort().join('\n');
    const theirs = lastP ? numbered.filter(x => who(x.p) === who(lastP)) : [];
    let qCell = nextCell;
    if (theirs.length) {
      const won = new Set(theirs.filter(x => !isNoResultPlay(x.p, id) && _pbWon(x.p)).map(x => x.m.key));
      let lw = -1;
      cells.forEach((c, i) => { if (won.has(c.key)) lw = i; });
      qCell = cells.slice(lw + 1).find(c => !won.has(c.key)) || null;
      // the one they last lost, if it's further on (Magic Maze: Scenario 3 lost twice, nothing won yet)
      const lastTry = theirs.slice().sort((a, b) => byPlayOrder(a.p, b.p)).pop();
      const li = lastTry ? cells.findIndex(c => c.key === lastTry.m.key) : -1;
      if (li > lw && !won.has(lastTry.m.key) && (!qCell || li > cells.indexOf(qCell))) qCell = cells[li];
    }
    if (qCell) quick = lpQuickHtml(id, _pbNextB(plays, qCell, unit), `${unit} ${qCell.label}`);
  }

  // the Oathsworn campaign page (ilioupoli.js): the trail through the Deepwood, on its own
  if (trail) {
    const cap = capOf(nextCell || [...cells].reverse().find(c => byKey.has(c.key)) || cells[0]);
    return `<div class="pb-board pb-trailbox">
      <div class="st-head"><span class="st-title">&#127794; Into the Deepwood</span><span class="pb-count">${won}${total ? ` / ${total}` : ''} chapters</span></div>
      ${_pbTrailHtml(cells, byKey, nextCell, capOf, fresh, coop)}
      <div class="pb-cap" aria-live="polite">${cap}</div>
      <div class="pb-legend"><span><i class="pbt-key fire"></i>Cleared</span><span><i class="pbt-key lost"></i>Lost there</span><span>&#9876;&#65039; Your party</span><span><i class="pbt-key todo"></i>Ahead</span></div>
    </div>`;
  }

  return `<div class="pb-board pb-missions">
    <div class="st-head"><span class="st-title">&#128506; ${esc(unit)}s</span><span class="pb-count">${won}${total ? ` / ${total}` : ''} ${coop ? 'beaten' : 'played'}</span></div>
    ${total && id !== PB_BOMB ? `<div class="pb-bar"><span style="width:${pct}%"></span></div>` : ''}
    ${id === PB_BOMB ? '' : `<div class="pb-stats">
      ${nextCell ? `<div class="pb-stat"><b>${esc(nextCell.label)}</b><span>Next ${esc(unit.toLowerCase())}</span></div>` : `<div class="pb-stat"><b>✓</b><span>${done ? 'Finished' : 'All done'}</span></div>`}
      <div class="pb-stat"><b>${tries}</b><span>Game${tries === 1 ? '' : 's'}</span></div>
      ${coop ? `<div class="pb-stat"><b>${firstTry}</b><span>First-try wins</span></div>
      <div class="pb-stat"><b>${streak}</b><span>Win streak${best > streak ? ` · best ${best}` : ''}</span></div>` : ''}
    </div>`}
    ${quick}
    ${rows}
    ${id === PB_BOMB ? `<div class="pbd-line"><span><b>${tries}</b> game${tries === 1 ? '' : 's'}</span><span><b>${firstTry}</b> first-try win${firstTry === 1 ? '' : 's'}</span><span><b>${streak}</b> in a row${best > streak ? ` (best ${best})` : ''}</span></div>` : ''}
    ${firstCap ? `<div class="pb-cap" aria-live="polite">${firstCap}</div>` : ''}
    ${id === PB_BOMB ? '<div class="pb-legend"><span><i class="pbd-key won1"></i>First try</span><span><i class="pbd-key won"></i>Beaten later</span><span><i class="pbd-dot"></i>A lost try</span><span><i class="pbd-key next"></i>Next</span><span><i class="pbd-key lost"></i>Not beaten yet</span></div>' : `<div class="pb-legend">${coop ? '<span><i class="pb-cell pb-won1"></i>First try</span><span><i class="pb-cell pb-won"></i>Won</span><span><i class="pb-cell pb-lost"></i>Not yet beaten</span>' : '<span><i class="pb-cell pb-won"></i>Played</span>'}<span><i class="pb-cell pb-todo"></i>${done ? 'Not logged' : 'Ahead'}</span></div>`}
    ${hardest.length ? `<div class="pb-note">Hardest: ${hardest.map(e => `<b>${esc(unit)} ${esc(e.key)}</b> (${e.losses} loss${e.losses > 1 ? 'es' : ''}${e.won ? `, beaten on try ${e.tries}` : ''})`).join(' · ')}</div>` : ''}
    ${untold ? `<div class="pb-note">${untold === plays.length ? (untold === 1 ? 'Your game doesn&rsquo;t' : `None of your ${untold} games`) : `${untold} of your ${plays.length} games ${untold === 1 ? 'doesn&rsquo;t' : 'don&rsquo;t'}`} say which ${esc(unit.toLowerCase())}, so ${untold === 1 ? 'it isn&rsquo;t' : 'they aren&rsquo;t'} on the map.</div>` : ''}
  </div>`;
}

const fmtPlayDate = (d) => {
  const [y, m, day] = String(d || '').split('-').map(Number);
  return y ? `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${day}, ${y}` : '';
};
const _pbState = (e, coop, isNext) => (isNext ? 'next' : !e ? 'todo' : e.won ? (coop && e.tries === 1 ? 'won1' : 'won') : e.losses ? 'lost' : 'todo');

// Take Time: each chapter a clock whose four quarters fill as its missions are
// beaten; the hand points at the one that's next.
function _pbClocksHtml(cells, byKey, nextCell, last, per, coop, capOf, fresh) {
  const R = 41, rad = (deg) => deg * Math.PI / 180;
  const pt = (deg, r) => `${(r * Math.cos(rad(deg))).toFixed(1)} ${(r * Math.sin(rad(deg))).toFixed(1)}`;
  const span = 360 / per;
  const clocks = [];
  for (let n = 1; n <= last; n++) {
    const mine = cells.filter(c => c.n === n);
    const quarters = mine.map((c, k) => {
      const e = byKey.get(c.key);
      const a0 = -90 + span * k, a1 = a0 + span;
      return `<path class="pbq pbq-${_pbState(e, coop, c === nextCell)}${fresh.has(c.key) ? ' pb-new' : ''}" d="M0 0 L${pt(a0, R)} A${R} ${R} 0 0 1 ${pt(a1, R)}Z" data-pb-cap="${_escapeHtml(capOf(c))}"><title>${_escapeHtml(capOf(c).replace(/<[^>]+>/g, ''))}</title></path>`;
    }).join('');
    const k = mine.indexOf(nextCell);
    const hand = k >= 0 ? `<line class="pbq-hand" x1="0" y1="0" x2="${pt(-90 + span * (k + 0.5), 33).replace(' ', '" y2="')}"/>` : '';
    const full = mine.every(c => (byKey.get(c.key) || {}).won);
    clocks.push(`<div class="pb-clock${full ? ' full' : ''}${k >= 0 ? ' now' : ''}">
        <svg viewBox="-50 -50 100 100" role="img" aria-label="Chapter ${n}">
          <circle class="pbq-rim" r="46"/>${quarters}
          <g class="pbq-ticks"><line x1="0" y1="-46" x2="0" y2="-40"/><line x1="46" y1="0" x2="40" y2="0"/><line x1="0" y1="46" x2="0" y2="40"/><line x1="-46" y1="0" x2="-40" y2="0"/></g>
          ${hand}<circle class="pbq-hub" r="13"/><text class="pbq-num" y="5">${n}</text>
        </svg>
      </div>`);
  }
  return `<div class="pb-clocks">${clocks.join('')}</div>`;
}

// A voyage: the missions as stops along a route (pts, sampled points; stop i
// at pts[stopIdx[i]]), lit up to the furthest one reached, a rocket on its way
// to the next. What's new since the last visit is animated once: the route
// draws on, the rocket flies over, the new stops pop in.
function _pbVoyageHtml(o) {
  const { cells, byKey, nextCell, capOf, fresh, coop, pts, stopIdx, W, H, cls, deco, names, r } = o;
  const marker = o.marker || '&#128640;', turns = o.marker ? false : true;
  const reached = (c) => { const e = byKey.get(c.key); return !!e && (coop ? e.won : true); };
  const furthest = cells.reduce((f, c, i) => (reached(c) ? i : f), -1);
  const before = cells.reduce((f, c, i) => (reached(c) && !fresh.has(c.key) ? i : f), -1);
  const line = (a, b) => pts.slice(a, b + 1).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  // a point off the route, at a right angle to it (+ to the left of travel, - to the right)
  const off = (k, d) => {
    const a = pts[Math.max(0, k - 3)], b = pts[Math.min(pts.length - 1, k + 3)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [pts[k][0] + dy / l * d, pts[k][1] - dx / l * d];
  };
  const heading = (k) => {
    const a = pts[Math.max(0, k - 3)], b = pts[Math.min(pts.length - 1, k + 3)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  };
  const stops = cells.map((c, i) => {
    const [x, y] = pts[stopIdx[i]];
    const st = _pbState(byKey.get(c.key), coop, c === nextCell);
    const name = names ? (names[i] || '').replace(/^The /, '') : '';
    const lab = name ? off(stopIdx[i], i % 2 === 0 ? 30 : -30) : null;
    return `<g class="pbm-stop pbm-${st}${fresh.has(c.key) ? ' pb-new' : ''}" data-pb-cap="${_escapeHtml(capOf(c))}" tabindex="0">
        <title>${_escapeHtml(capOf(c).replace(/<[^>]+>/g, ''))}</title>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/>
        <text class="pbm-n${String(c.label || c.n).length > 2 ? ' pbm-n-sm' : ''}" x="${x.toFixed(1)}" y="${(y + r * 0.37).toFixed(1)}">${c.label || c.n}</text>
        ${lab ? `<text class="pbm-name" x="${lab[0].toFixed(1)}" y="${(lab[1] + 6).toFixed(1)}">${_escapeHtml(name)}</text>` : ''}
      </g>`;
  }).join('');
  // the rocket: on its way from the furthest one reached to the next (from the start before any)
  const gap = stopIdx.length > 1 ? stopIdx[1] - stopIdx[0] : 30;
  const rocketK = (i) => (i >= 0 ? Math.min(pts.length - 1, stopIdx[i] + Math.round(gap / 2)) : Math.max(0, stopIdx[0] - Math.round(gap / 2)));
  const at = off(rocketK(furthest), 4);
  const was = off(rocketK(before), 4);
  const flew = furthest > before;
  const done = furthest < 0 ? '' : flew
    ? `${before >= 0 ? `<polyline class="pbm-done" points="${line(0, stopIdx[before])}"/>` : ''}<polyline class="pbm-done pbm-grow" pathLength="1" points="${line(before >= 0 ? stopIdx[before] : 0, stopIdx[furthest])}"/>`
    : `<polyline class="pbm-done" points="${line(0, stopIdx[furthest])}"/>`;
  return `<div class="pb-moon ${cls}">
      <svg viewBox="0 0 ${W} ${H}" role="img">
        ${deco}
        <polyline class="pbm-path" points="${line(0, pts.length - 1)}"/>
        ${done}
        ${stops}
        <g class="${flew ? 'pbm-fly' : ''}" style="--dx:${(was[0] - at[0]).toFixed(1)}px;--dy:${(was[1] - at[1]).toFixed(1)}px">
          <g transform="translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})${turns ? ` rotate(${(heading(rocketK(furthest)) + 45).toFixed(0)})` : ''}"><text class="pbm-rocket" y="${turns ? 10 : -8}">${marker}</text></g>
        </g>
      </svg>
    </div>`;
}

// Bomb Busters: the bomb itself (the user, 6 Nov 2026: the wires were hard to
// see). Its rim holds the 66 missions clockwise from the top, a chunky
// segment each: bright green beaten first try, green beaten after losses (a
// red dot inside the rim per lost try), yellow the next one (the scissors),
// red tried and not yet beaten, grey ahead. The timer in the middle counts
// the missions defused; the next one's number shows under it. The fuse burns
// at the top. Tap any segment for its story.
function _pbBombHtml(cells, byKey, nextCell, capOf, fresh, won, total) {
  const N = cells.length, C = 180, R1 = 114, R2 = 152, GAP = 1.1;
  const f = (v) => v.toFixed(1);
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const seg = (i) => {
    const a0 = (i * 360) / N + GAP / 2, a1 = ((i + 1) * 360) / N - GAP / 2;
    const [x0, y0] = pt(a0, R2), [x1, y1] = pt(a1, R2), [x2, y2] = pt(a1, R1), [x3, y3] = pt(a0, R1);
    return `M${f(x0)} ${f(y0)}A${R2} ${R2} 0 0 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${R1} ${R1} 0 0 0 ${f(x3)} ${f(y3)}Z`;
  };
  const esc = _escapeHtml;
  const parts = cells.map((c, i) => {
    const e = byKey.get(c.key);
    const isNext = c === nextCell;
    const st = isNext ? 'next' : !e ? 'todo' : e.won ? (e.tries === 1 ? 'won1' : 'won') : e.losses ? 'lost' : 'todo';
    const mid = ((i + 0.5) * 360) / N;
    const losses = e ? e.losses : 0;
    const dots = Array.from({ length: Math.min(4, losses) }, (_, k) => { const [x, y] = pt(mid, R1 - 8 - k * 7.5); return `<circle class="pbd-loss" cx="${f(x)}" cy="${f(y)}" r="2.6"/>`; }).join('');
    const [lx, ly] = pt(mid, R2 + 13);
    const label = isNext ? `<text class="pbd-snip" x="${f(lx)}" y="${f(ly + 5)}">&#9986;&#65039;</text>`
      : (c.n === 1 || c.n % 5 === 0) ? `<text class="pbd-n${e && e.won ? ' on' : ''}" x="${f(lx)}" y="${f(ly + 3.5)}">${c.n}</text>` : '';
    return `<g class="pbd pbd-${st}${fresh.has(c.key) ? ' pb-new' : ''}" data-pb-cap="${esc(capOf(c))}" tabindex="0">
        <title>${esc(capOf(c).replace(/<[^>]+>/g, ''))}</title>
        <path class="pbd-seg" d="${seg(i)}"/>${dots}${label}
      </g>`;
  }).join('');
  const [fx, fy] = pt(42, R2 + 6);   // where the fuse leaves the bomb
  return `<div class="pb-bomb pb-dial">
      <svg viewBox="0 0 360 360" role="img" aria-label="${won} of ${total || N} missions defused${nextCell ? `, next: mission ${nextCell.label}` : ''}">
        <path class="pbd-cap" d="M${f(fx - 9)} ${f(fy + 4)}l6-14 14 6-6 14z"/>
        <path class="pbd-fuse" d="M${f(fx + 3)} ${f(fy - 6)} C${f(fx + 16)} ${f(fy - 26)} ${f(fx + 34)} ${f(fy - 12)} ${f(fx + 40)} ${f(fy - 34)}"/>
        <path class="pbd-fuse pbd-fuse-tw" d="M${f(fx + 3)} ${f(fy - 6)} C${f(fx + 16)} ${f(fy - 26)} ${f(fx + 34)} ${f(fy - 12)} ${f(fx + 40)} ${f(fy - 34)}"/>
        <g transform="translate(${f(fx + 40)} ${f(fy - 36)})"><g class="pbd-spark"><circle r="6"/><path d="M0-12V12M-12 0H12M-8-8L8 8M-8 8L8-8"/></g></g>
        <circle class="pbd-rim" cx="${C}" cy="${C}" r="${R2 + 4}"/>
        ${parts}
        <circle class="pbd-body" cx="${C}" cy="${C}" r="${R1 - 36}"/>
        <text class="pbd-lbl" x="${C}" y="${C - 36}">DEFUSED</text>
        <rect class="pbd-lcd" x="${C - 56}" y="${C - 30}" width="112" height="38" rx="6"/>
        <text class="pbd-digits" x="${C}" y="${C + 0.5}">${String(won).padStart(2, '0')}<tspan class="pbd-of">/${total || N}</tspan></text>
        ${nextCell ? `<text class="pbd-lbl" x="${C}" y="${C + 26}">NEXT MISSION</text>
        <text class="pbd-next" x="${C}" y="${C + 56}">${esc(nextCell.label)}</text>`
        : `<text class="pbd-next" x="${C}" y="${C + 50}">&#10003;</text>`}
      </svg>
    </div>`;
}

const _pbStars = (list) => list.map(([x, y], i) => `<circle class="pbm-star" cx="${x}" cy="${y}" r="${i % 3 ? 1.2 : 1.8}"/>`).join('');

// Welcome to the Moon: the adventures as stops on the way from the Earth to the Moon.
function _pbMoonHtml(cells, byKey, nextCell, capOf, fresh) {
  const P = [[94, 226], [250, 262], [300, 120], [424, 102]];   // the trajectory (a cubic curve)
  const at = (t) => [0, 1].map(i => (1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t ** 2 * P[2][i] + t ** 3 * P[3][i]);
  const pts = Array.from({ length: 241 }, (_, i) => at(i / 240));
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const idxAt = (want) => { let i = 0; while (i < len.length - 1 && len[i] < want) i++; return i; };
  const stopIdx = cells.map((_, i) => idxAt((i + 0.5) / cells.length * len[len.length - 1]));
  const deco = `${_pbStars([[40, 40], [150, 110], [240, 50], [300, 110], [370, 30], [505, 170], [440, 250], [290, 280], [500, 285], [90, 140], [200, 170], [360, 205], [130, 30]])}
        <g class="pbm-earth"><circle cx="40" cy="262" r="64"/><path d="M2 228 q18 -16 40 -6 q10 14 -6 26 q-22 6 -34 -20Z M56 286 q16 -18 34 -4 q-4 18 -24 22Z"/></g>
        <g class="pbm-moon"><circle cx="472" cy="58" r="42"/><circle class="pbm-crater" cx="456" cy="46" r="9"/><circle class="pbm-crater" cx="488" cy="74" r="6"/><circle class="pbm-crater" cx="480" cy="36" r="4"/><circle class="pbm-crater" cx="454" cy="78" r="5"/></g>`;
  return _pbVoyageHtml({ cells, byKey, nextCell, capOf, fresh, coop: false, pts, stopIdx, W: 520, H: 300, cls: 'pb-moonmap', deco, names: PB_NAMES[PB_MOON], r: 15 });
}

// The Fellowship of the Ring: the road east from the Shire, chapter by
// chapter, past Bree and Weathertop to Rivendell, under the Misty Mountains
// through Moria, into Lothlórien and down the Great River. The Ring marks how
// far the company has got. A drawing of our own (no map from the books).
function _pbLotrHtml(cells, byKey, nextCell, capOf, fresh, coop) {
  const S = [[34, 236], [64, 210], [96, 232], [126, 204], [150, 170], [180, 196], [208, 162], [236, 128], [262, 158], [292, 128],
    [318, 98], [344, 70], [372, 92], [392, 128], [414, 166], [436, 200], [462, 230], [494, 258]];
  const stops = cells.map((_, i) => S[Math.min(i, S.length - 1)]);
  const STEP = 14, pts = [], stopIdx = [];
  // a smooth road through the stops (Catmull-Rom)
  for (let i = 0; i < stops.length; i++) {
    stopIdx.push(pts.length);
    if (i === stops.length - 1) { pts.push(stops[i]); break; }
    const p0 = stops[Math.max(0, i - 1)], p1 = stops[i], p2 = stops[i + 1], p3 = stops[Math.min(stops.length - 1, i + 2)];
    for (let k = 0; k < STEP; k++) {
      const t = k / STEP, t2 = t * t, t3 = t2 * t;
      pts.push([0, 1].map(j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  const peaks = [[300, 70], [322, 52], [346, 40], [370, 50], [392, 66], [412, 84]].map(([x, y]) => `<path class="pbl-peak" d="M${x - 16} ${y + 34}L${x} ${y}L${x + 16} ${y + 34}Z"/>`).join('');
  const trees = (cx, cy) => [[-14, 4], [0, -4], [14, 4], [-6, 14], [8, 14]].map(([dx, dy]) => `<circle class="pbl-tree" cx="${cx + dx}" cy="${cy + dy}" r="7"/>`).join('');
  const deco = `<rect class="pbl-land" x="0" y="0" width="520" height="300" rx="14"/>
        <g class="pbl-shire"><circle cx="34" cy="262" r="20"/><circle cx="58" cy="270" r="14"/></g>
        ${trees(150, 196)}${trees(414, 194)}
        <g class="pbl-hills">${peaks}</g>
        <path class="pbl-river" d="M430 150 C 450 190, 440 220, 470 246 S 500 280, 520 290"/>
        <path class="pbl-river pbl-river-2" d="M262 190 C 280 200, 300 190, 318 210"/>
        ${[['The Shire', 62, 292], ['Old Forest', 150, 230], ['Bree', 208, 141], ['Weathertop', 236, 107], ['Rivendell', 304, 157],
          ['Moria', 356, 138], ['Lothlórien', 462, 166], ['Great River', 470, 290]].map(([t, x, y]) => `<text class="pbl-label" x="${x}" y="${y}">${t}</text>`).join('')}`;
  // (the places are drawn on the map, each by its chapter: Bree 7, Weathertop 8,
  // Rivendell 10, Moria 14, Lothlórien 15; PB_NAMES gives the chapters' titles
  // to the captions and Log a play)
  return _pbVoyageHtml({ cells, byKey, nextCell, capOf, fresh, coop, pts, stopIdx, W: 520, H: 300, cls: 'pb-lotrmap', deco, names: null, r: 12, marker: '&#128141;' });
}

// The Crew: 50 missions winding out through the solar system, ten to a row,
// swinging round Mars, Jupiter, Saturn and Neptune on the way to Planet Nine.
// A route that winds down the page, `per` stops to a row, turning round at the
// ends: its points, every stop's point and the rows.
function _pbWinding(n, per, L, R, Y0, ROW) {
  const TURN = ROW / 2;
  const rows = Math.max(1, Math.ceil(n / per));
  const pts = [], len = [];
  const push = (x, y) => {
    if (pts.length) len.push(len[len.length - 1] + Math.hypot(x - pts[pts.length - 1][0], y - pts[pts.length - 1][1]));
    else len.push(0);
    pts.push([x, y]);
  };
  const rowStart = [];
  for (let r = 0; r < rows; r++) {
    const y = Y0 + r * ROW, ltr = r % 2 === 0;
    rowStart.push(len.length ? len[len.length - 1] : 0);
    for (let x = 0; x <= R - L; x += 4) push(ltr ? L + x : R - x, y);
    if (r < rows - 1) {   // the turn down to the next row
      const cx = ltr ? R : L, cy = y + TURN;
      for (let a = 4; a < 180; a += 4) {
        const rad = (ltr ? -90 + a : -90 - a) * Math.PI / 180;
        push(cx + TURN * Math.cos(rad), cy + TURN * Math.sin(rad));
      }
    }
  }
  const step = (R - L) / Math.max(1, per - 1);
  const idxAt = (want) => { let i = 0; while (i < len.length - 1 && len[i] < want) i++; return i; };
  const stopIdx = Array.from({ length: n }, (_, i) => idxAt(rowStart[Math.floor(i / per)] + (i % per) * step));
  return { pts, stopIdx, rows, TURN };
}

function _pbCrewHtml(cells, byKey, nextCell, capOf, fresh, coop) {
  const L = 60, R = 380, Y0 = 70, ROW = 90, per = 10;
  const { pts, stopIdx, rows, TURN } = _pbWinding(cells.length, per, L, R, Y0, ROW);
  const H = Y0 + (rows - 1) * ROW + 36;
  const planet = (k, x, y) => ({
    earth: `<g class="pbc-earth"><title>Earth</title><circle cx="${x}" cy="${y}" r="17"/><path d="M${x - 9} ${y - 6} q6 -6 12 -1 q2 6 -4 9 q-7 1 -8 -8Z M${x + 3} ${y + 6} q5 -4 9 0 q-2 5 -7 5Z"/></g>`,
    mars: `<g class="pbc-mars"><title>Mars</title><circle cx="${x}" cy="${y}" r="15"/><circle class="pbc-spot" cx="${x - 4}" cy="${y - 3}" r="3"/><circle class="pbc-spot" cx="${x + 5}" cy="${y + 5}" r="2"/></g>`,
    jupiter: `<g class="pbc-jupiter"><title>Jupiter</title><circle cx="${x}" cy="${y}" r="22"/><path d="M${x - 21} ${y - 6} h42 M${x - 22} ${y + 2} h44 M${x - 19} ${y + 10} h38"/><ellipse class="pbc-spot" cx="${x + 7}" cy="${y + 6}" rx="5" ry="3"/></g>`,
    saturn: `<g class="pbc-saturn"><title>Saturn</title><circle cx="${x}" cy="${y}" r="14"/><ellipse class="pbc-ring" cx="${x}" cy="${y}" rx="26" ry="7" transform="rotate(-18 ${x} ${y})"/></g>`,
    neptune: `<g class="pbc-neptune"><title>Neptune</title><circle cx="${x}" cy="${y}" r="16"/><path d="M${x - 14} ${y - 4} q14 -5 28 0"/></g>`,
    nine: `<g class="pbc-nine"><title>Planet Nine</title><circle class="pbc-glow" cx="${x}" cy="${y}" r="22"/><circle cx="${x}" cy="${y}" r="15"/><text class="pbc-lab pbc-end" x="${x + 22}" y="${y - 27}">Planet Nine</text></g>`,
  })[k];
  const turns = ['mars', 'jupiter', 'saturn', 'neptune'];
  const lastY = Y0 + (rows - 1) * ROW;
  const deco = _pbStars([[30, 20], [120, 34], [220, 22], [330, 40], [410, 18], [140, 118], [260, 112], [180, 205], [300, 200], [120, 292], [250, 296], [190, 385], [320, 384], [100, 470], [300, 472]])
    + planet('earth', 24, Y0)
    + turns.slice(0, rows - 1).map((k, r) => planet(k, r % 2 === 0 ? R : L, Y0 + r * ROW + TURN)).join('')
    + planet('nine', (rows - 1) % 2 === 0 ? R + 44 : L - 44, lastY);
  return _pbVoyageHtml({ cells, byKey, nextCell, capOf, fresh, coop, pts, stopIdx, W: 452, H, cls: 'pb-crewmap', deco, names: null, r: 11.5 });
}

// Oathsworn: the chapters as a trail winding down through the Deepwood, six
// to a row, from the camp to the heart of the wood; a campfire burns at each
// chapter cleared and your party's swords stand at the next.
function _pbTrailHtml(cells, byKey, nextCell, capOf, fresh, coop) {
  const L = 74, R = 378, Y0 = 64, ROW = 88, per = 6, W = 452;
  const { pts, stopIdx, rows } = _pbWinding(cells.length, per, L, R, Y0, ROW);
  const H = Y0 + (rows - 1) * ROW + 44;
  // pines in the gaps between the rows and down the sides, scattered the same way every time
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const pine = (x, y, k) => `<g class="pbt-pine${k}"><path d="M${x} ${y - 16} l-8 11 h4 l-7 10 h22 l-7 -10 h4 Z"/><rect x="${x - 1.5}" y="${y + 5}" width="3" height="4"/></g>`;
  const trees = [];
  for (let r = 0; r < rows - 1; r++) {
    const y = Y0 + r * ROW + ROW / 2 + 6;
    for (let k = 0; k < 6; k++) trees.push(pine(Math.round(L + 34 + k * (R - L - 68) / 5 + (rnd() - 0.5) * 22), Math.round(y + (rnd() - 0.5) * 10), k % 3));
  }
  for (let k = 0; k < rows + 1; k++) {
    trees.push(pine(Math.round(14 + rnd() * 10), Math.round(Y0 + 30 + k * ROW * 0.92), 1));
    trees.push(pine(Math.round(W - 14 - rnd() * 10), Math.round(Y0 + 10 + k * ROW * 0.92), 2));
  }
  const endX = (rows - 1) % 2 === 0 ? R + 46 : L - 46, endY = Y0 + (rows - 1) * ROW;
  const deco = trees.join('')
    + `<text class="pbt-icon" x="${L - 44}" y="${Y0 + 9}">&#127957;&#65039;</text>`
    + `<g class="pbt-heart"><title>The heart of the Deepwood</title><circle cx="${endX}" cy="${endY}" r="20"/><text class="pbt-icon" x="${endX}" y="${endY + 9}">&#127795;</text></g>`;
  return _pbVoyageHtml({ cells, byKey, nextCell, capOf, fresh, coop, pts, stopIdx, W, H, cls: 'pb-trail', deco, names: null, r: 13, marker: '&#9876;&#65039;' });
}

// Tap a clock quarter or a stop on the way to the Moon to read about it.
function wireProgressBoards(root) {
  (root || document).querySelectorAll('.pb-board').forEach(board => {
    const cap = board.querySelector('.pb-cap');
    if (!cap || board.dataset.wired) return;
    board.dataset.wired = '1';
    board.addEventListener('click', (e) => {
      const el = e.target.closest('[data-pb-cap]');
      if (!el) return;
      board.querySelectorAll('.pb-sel').forEach(x => x.classList.remove('pb-sel'));
      el.classList.add('pb-sel');
      cap.innerHTML = el.dataset.pbCap;
    });
  });
}

// ── Hero × boss boards ──
// a player's colour isn't a character
const PB_COLOUR = /^(black|white|red|blue|green|yellow|purple|orange|pink|grey|gray|brown)$/i;
function _pbHeroes(s) { return _pbTokens(s && s.r).filter(t => !PB_DIFFICULTY.test(t) && !PB_COLOUR.test(t)); }
// The boss a play was against: its board, less difficulties, and less a
// scheme or a numbered episode when a named boss is there too ("Episode 4／Hastur").
function _pbBoss(p) {
  let toks = _pbTokens(p.b).filter(t => !PB_DIFFICULTY.test(t));
  const named = toks.filter(t => !/^scheme\b/i.test(t) && !PB_MISSION.test(t));
  if (named.length) toks = named;
  return toks.slice().sort((a, b) => a.localeCompare(b)).join(' · ');
}

// `plays` are the ones counted (the viewer's); `all`, everyone's, give the
// roster: every hero and boss the game's been played with, so a new player
// sees all of it still to try.
function buildHeroBossHtml(game, plays, all) {
  const id = Number(game && game.bggId);
  const every = all || plays;
  plays = plays || [];
  if (!id || PB_SKIP.has(id) || !every || every.length < 3) return '';
  if (typeof _muLineFor === 'function' && _muLineFor(id)) return '';
  if (typeof _isAeonsEnd === 'function' && _isAeonsEnd(id)) return '';
  const rowsOf = (ps) => ps.filter(p => p.b && (p.sc || []).some(s => s && s.r)).map(p => ({ p, boss: _pbBoss(p), won: _pbWon(p) })).filter(x => x.boss);
  const everyRows = rowsOf(every);
  if (everyRows.length < 3) return '';
  const rows = every === plays ? everyRows : rowsOf(plays);
  const coop = _pbCoop(every);
  const heroes = new Map(), bosses = new Map(), pairs = new Map();
  const canon = new Map();   // the same hero logged in different case is one hero
  const heroName = (t) => { const k = t.toLowerCase(); if (!canon.has(k)) canon.set(k, t); return canon.get(k); };
  for (const row of everyRows) {
    const boss = heroName(row.boss);
    if (!bosses.has(boss)) bosses.set(boss, { name: boss, n: 0, w: 0 });
    for (const s of row.p.sc) for (const t of _pbHeroes(s)) {
      const name = heroName(t);
      if (!heroes.has(name)) heroes.set(name, { name, n: 0, w: 0, who: new Map() });
    }
  }
  for (const row of rows) {
    const { p, won } = row;
    const boss = row.boss = heroName(row.boss);
    const b = bosses.get(boss) || { name: boss, n: 0, w: 0 };
    b.n++; if (won) b.w++;
    bosses.set(boss, b);
    for (const s of p.sc) {
      for (const t of _pbHeroes(s)) {
        const name = heroName(t);
        const h = heroes.get(name) || { name, n: 0, w: 0, who: new Map() };
        const win = coop ? won : !!s.w;
        h.n++; if (win) h.w++;
        h.who.set(s.n, (h.who.get(s.n) || 0) + 1);
        heroes.set(name, h);
        const key = name + '\u0000' + boss;
        const x = pairs.get(key) || { n: 0, w: 0 };
        x.n++; if (win) x.w++;
        pairs.set(key, x);
      }
    }
  }
  // a roster worth a board: a few characters (not just "Detective" and "Chisel") and a few bosses
  if (heroes.size < 3 || bosses.size < 2) return '';
  const H = [...heroes.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const B = [...bosses.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const esc = _escapeHtml;
  const untried = H.length * B.length - pairs.size;
  const toughest = B.filter(b => b.n >= 2 && b.w < b.n).sort((a, b) => a.w / a.n - b.w / b.n || b.n - a.n)[0];
  // bosses, or scenarios when that's what the board names
  const foe = (/arkham|mansions of madness|mage knight|heroes of might|massive darkness|zombicide|sword & sorcery/i.test(game.name || '')
    || B.some(b => /scenario|campaign|conquest|chapter|mission|episode|quest|\d/i.test(b.name))) ? 'scenario' : 'boss';
  const foes = foe === 'boss' ? 'bosses' : 'scenarios';
  const unbeaten = B.filter(b => b.n && !b.w);
  // beaten: won at least once (one never tried isn't beaten: 7 Dec 2026, "40/40 beaten" with no games)
  const beaten = B.filter(b => b.w).length;
  const pct = (w, n) => n ? Math.round(w / n * 100) + '%' : '–';
  const cell = (h, b) => {
    const x = pairs.get(h.name + '\u0000' + b.name);
    const cls = !x ? 'todo' : x.w ? 'won' : 'lost';
    return `<td class="pb-mx pb-${cls}" title="${esc(h.name)} vs ${esc(b.name)}${x ? ` · ${x.n} game${x.n > 1 ? 's' : ''}, ${x.w} won` : ' · never tried'}">${x ? (x.w ? (x.n > 1 ? x.n : '✓') : '✗') : ''}</td>`;
  };
  // a grid while it fits; a list for long rosters (Arkham Horror's dozens of scenarios)
  const grid = B.length <= 12 && H.length <= 16;
  const short = (s) => s.length > 18 ? s.slice(0, 17) + '…' : s;
  const body = grid ? `<div class="pb-mxwrap"><table class="pb-matrix">
      <thead><tr><th></th>${B.map(b => `<th title="${esc(b.name)}"><span>${esc(short(b.name))}</span></th>`).join('')}</tr></thead>
      <tbody>${H.map(h => `<tr><th title="${esc(h.name)} · ${h.n} game${h.n > 1 ? 's' : ''}, ${pct(h.w, h.n)} won">${esc(h.name)}</th>${B.map(b => cell(h, b)).join('')}</tr>`).join('')}</tbody>
    </table></div>`
    : `<div class="pb-bosslist">${B.map((b, i) => {
      const hs = H.filter(h => pairs.has(h.name + '\u0000' + b.name));
      return `<div class="pb-boss"><div class="pb-boss-top"><b>${esc(b.name)}</b><span class="pb-dim">${b.n ? `${b.n} game${b.n > 1 ? 's' : ''} · ${pct(b.w, b.n)} won` : 'not tried yet'}</span></div>
        <div class="pb-chips">${hs.map(h => { const x = pairs.get(h.name + '\u0000' + b.name); return `<span class="pb-chip pb-${x.w ? 'won' : 'lost'}">${esc(h.name)}</span>`; }).join('')}</div></div>${i === 5 && B.length > 6 ? `<details class="pb-more"><summary>All ${B.length} ${foes}</summary>` : ''}`;
    }).join('')}${B.length > 6 ? '</details>' : ''}</div>`;
  const heroList = H.map(h => {
    const who = [...h.who.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 3).join(', ');
    return `<div class="pb-hero"><span class="pb-hero-name">${esc(h.name)}</span><span class="pb-dim">${h.n ? `${h.n} game${h.n > 1 ? 's' : ''} · ${pct(h.w, h.n)} won${who ? ` · ${esc(who)}` : ''}` : 'not played yet'}</span></div>`;
  }).join('');

  return `<div class="pb-board">
    <div class="st-head"><span class="st-title">&#9876;&#65039; Heroes × ${foes}</span><span class="pb-count">${H.length} × ${B.length}</span></div>
    <div class="pb-stats">
      <div class="pb-stat"><b>${pairs.size}</b><span>Pairings played</span></div>
      ${grid ? `<div class="pb-stat"><b>${untried}</b><span>Never tried</span></div>` : `<div class="pb-stat"><b>${rows.length}</b><span>Games</span></div>`}
      <div class="pb-stat"><b>${beaten}<small>/${B.length}</small></b><span>${coop ? `${foes[0].toUpperCase() + foes.slice(1)} beaten` : 'Won at least once'}</span></div>
    </div>
    ${toughest || (coop && unbeaten.length) ? `<div class="pb-note">${toughest ? `Toughest: <b>${esc(toughest.name)}</b>, ${toughest.w} won of ${toughest.n}.` : ''}${coop && unbeaten.length ? ` Never beaten: ${unbeaten.slice(0, 4).map(b => `<b>${esc(b.name)}</b>`).join(', ')}${unbeaten.length > 4 ? ` and ${unbeaten.length - 4} more` : ''}.` : ''}</div>` : ''}
    ${body}
    ${grid ? '<div class="pb-legend"><span><i class="pb-cell pb-won"></i>Won (number: games)</span><span><i class="pb-cell pb-lost"></i>Lost</span><span><i class="pb-cell pb-todo"></i>Never tried</span></div>' : ''}
    <details class="pb-heroes"><summary>Heroes · ${H.length}</summary>${heroList}</details>
  </div>`;
}

// The board this game gets, if any.
function buildProgressBoardHtml(game, plays, all) {
  return buildMissionMapHtml(game, plays, { all }) || buildHeroBossHtml(game, plays, all);
}
