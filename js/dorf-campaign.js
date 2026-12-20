// ── Dorfromantik: The Board Game: the campaigns ──
// The user, 14 Dec 2026: "do more. You know the unlocked content so use them.
// Also it is a campaign. Make it so. I have two different ones at the same
// time. Also make it visually appealing... why do I record the Xs if they
// don't show somewhere."
//
// What the box's Campaign sheet holds, from Pegasus's rulebook (v1.0):
//   - the High Score List: a game's score, rounded down to its row, gives a
//     title and the white circles to cross on the Advancement track (so the
//     circles follow from the score: nobody needs to write them down);
//   - the Advancement track: from the hiker, 2 circles to Box 1, 5 more to
//     Box 2, then it forks; every other green hex is an Achievement card from
//     Box 3, and three circles give a Red Heart. Crossed circles always join
//     up. 123 circles in all, counted off the rulebook's picture of the sheet;
//   - "Your Achievements": the Box 3 cards (the top list) and what Boxes 1, 2,
//     4 and 5 unlock (the bottom list: what the Achievement cards' backs give).
// Only names and how they score (from the Scoresheet) are here: what the
// cards and boxes do stays in the box. Two links the user told (14 Dec 2026):
// Box 1 gives the first heart, a Red Heart (the box's 5 wooden hearts: that
// one, the track's three, and the Golden Heart, which comes later and is
// ticked); and Heart's Desire opens Box 4. From the user's photos of the
// cards (21 Dec 2026): On the Road to Success (Box 2's card) opens Box 5, and
// what each Box 4 and Box 5 card asks to be unlocked (DF_GOAL).
//
// A campaign is a party (js/party-campaigns.js, kind 'dorf'): its players, a
// name and the day it starts. A game counts for the campaign with exactly its
// players; one played with someone missing, for the only campaign that has
// all of them. Kept in dorfCampaigns/{id} (the spare store till its rule is
// in): the party, plus
//   track: ['edge.i', ...]   the circles crossed, in order (the ones with no
//                            choice, up to Box 2, are crossed by themselves)
//   got: { item: true }      the bottom list ticked (Red Hearts: by the track)

const DF_BGGID = 370591;
const DF_TITLES = [   // [lowest score, title, circles]
  [400, 'Empress', 15], [375, 'Crown Prince', 15], [350, 'Baroness', 15], [340, 'Magnate', 14], [330, 'Councilor', 14],
  [320, 'Mayor', 13], [310, 'Manufacturer', 13], [300, 'Balloonist', 12], [290, 'Diplomat', 12], [280, 'Doctor', 11],
  [270, 'Astronomer', 11], [260, 'Inventor', 10], [250, 'Architect', 10], [240, 'Merchant', 9], [230, 'Photographer', 9],
  [220, 'Station Master', 8], [210, 'Harbormaster', 8], [200, 'Captain', 7], [190, 'Ringmaster', 7], [180, 'Engineer', 6],
  [170, 'Farmer’s Wife', 6], [160, 'Forest Ranger', 5], [150, 'Landlady', 5], [140, 'Actress', 4], [130, 'Night Watchman', 4],
  [120, 'Coachman', 3], [110, 'Fisherwoman', 3], [100, 'Newsboy', 2], [0, 'Vagabond', 1],
];
function dfTitleOf(score) {
  const v = Number(score);
  if (!isFinite(v)) return null;
  const r = DF_TITLES.find(t => v >= t[0]) || DF_TITLES[DF_TITLES.length - 1];
  return { floor: r[0], title: r[1], circles: r[2] };
}
// The next rows up from a score: what more points would have given.
function dfNextTitles(score, k) {
  const at = DF_TITLES.findIndex(t => Number(score) >= t[0]);
  return DF_TITLES.slice(Math.max(0, at - (k || 2)), Math.max(0, at)).reverse();
}

// ── The Advancement track ──
// Nodes in a 400 × 712 picture; a hex's kind: the start, a box, a Box 3 card.
const DF_NODES = {
  S: { x: 272, y: 690, kind: 'start' },
  B1: { x: 200, y: 632, kind: 'box', name: 'Box 1' },
  B2: { x: 200, y: 515, kind: 'box', name: 'Box 2' },
  WH: { x: 88, y: 500, kind: 'ach', name: 'Warehouse' },
  CI: { x: 312, y: 500, kind: 'ach', name: 'Circus' },
  GT: { x: 88, y: 388, kind: 'ach', name: 'Grain Tunnel' },
  SG: { x: 200, y: 388, kind: 'ach', name: 'Signalman' },
  DE: { x: 312, y: 388, kind: 'ach', name: 'Deer' },
  VT: { x: 88, y: 270, kind: 'ach', name: 'Village Tunnel' },
  SH: { x: 200, y: 270, kind: 'ach', name: 'Shepherdess' },
  CA: { x: 312, y: 270, kind: 'ach', name: 'Castle' },
  FT: { x: 88, y: 152, kind: 'ach', name: 'Forest Tunnel' },
  HI: { x: 200, y: 152, kind: 'ach', name: 'Hill' },
  FA: { x: 312, y: 152, kind: 'ach', name: 'Farm' },
  CL: { x: 200, y: 38, kind: 'ach', name: 'Clouds' },
};
// [id, from, to, circles, the Red Heart circle (index from `from`) or -1, control points]
const DF_EDGES = [
  ['s1', 'S', 'B1', 2, -1, [258, 684, 230, 662]],
  ['12', 'B1', 'B2', 5, -1, [270, 618, 252, 556]],
  ['2w', 'B2', 'WH', 4, -1, [150, 524, 104, 566]],
  ['2c', 'B2', 'CI', 4, -1, [250, 524, 296, 566]],
  ['wg', 'WH', 'GT', 6, -1, [10, 488, 10, 400]],
  ['ws', 'WH', 'SG', 6, -1, [140, 470, 150, 425]],
  ['cs', 'CI', 'SG', 6, -1, [260, 470, 250, 425]],
  ['cd', 'CI', 'DE', 6, -1, [390, 488, 390, 400]],
  ['gv', 'GT', 'VT', 8, 3, [4, 376, 4, 282]],
  ['sh', 'SG', 'SH', 8, 3, [274, 410, 274, 250]],
  ['dc', 'DE', 'CA', 8, 3, [396, 376, 396, 282]],
  ['vf', 'VT', 'FT', 10, -1, [-6, 258, -6, 164]],
  ['hh', 'SH', 'HI', 10, -1, [124, 300, 124, 122]],
  ['cf', 'CA', 'FA', 10, -1, [406, 258, 406, 164]],
  ['fc', 'FT', 'CL', 10, -1, [70, 56, 120, 12]],
  ['hc', 'HI', 'CL', 10, -1, [292, 150, 286, 22]],
  ['ac', 'FA', 'CL', 10, -1, [330, 56, 280, 12]],
];
const DF_EDGE = Object.fromEntries(DF_EDGES.map(e => [e[0], { id: e[0], a: e[1], b: e[2], n: e[3], heart: e[4], c: e[5] }]));
const DF_TOTAL = DF_EDGES.reduce((s, e) => s + e[3], 0);   // 123

// Where each circle sits: evenly along its curve, clear of the hexes.
const DF_HEX = 31;
const _dfPts = {};
(function dfLayout() {
  for (const e of Object.values(DF_EDGE)) {
    const A = DF_NODES[e.a], B = DF_NODES[e.b];
    const P = [[A.x, A.y], [e.c[0], e.c[1]], [e.c[2], e.c[3]], [B.x, B.y]];
    const at = (t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]); };
    const S = [], L = [0];
    for (let i = 0; i <= 200; i++) { S.push(at(i / 200)); if (i) L.push(L[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])); }
    const len = L[200];
    const from = A.kind === 'start' ? 8 : DF_HEX + 13, to = len - DF_HEX - 13;
    e.pts = [];
    for (let i = 0; i < e.n; i++) {
      const want = from + (to - from) * (e.n === 1 ? 0.5 : i / (e.n - 1));
      let k = L.findIndex(l => l >= want);
      if (k < 0) k = 200;
      e.pts.push(S[k]);
    }
    e.path = `M${P[0][0]} ${P[0][1]} C${P[1][0]} ${P[1][1]} ${P[2][0]} ${P[2][1]} ${P[3][0]} ${P[3][1]}`;
    _dfPts[e.id] = e.pts;
  }
})();

// ── What can be unlocked ──
// The Box 3 Achievement cards (the Campaign sheet's top list) and the bottom
// list; each with how it scores, when the Scoresheet says (section E).
const DF_SCORE = {
  'Red Hearts': '1 per matching edge', 'Circus': 'completely surrounded: 10', 'Signalman': '2 per grade crossing',
  'Shepherdess': '1 per sheep', 'Hill': 'at distance 2: 2 per Task tile', 'Construction Site': 'per territory of 7+: 7',
  'Balloon Launch Site': '2 per distance', 'Golden Heart': '2 per matching edge', 'Forest Cabin': 'its Forest Tasks',
  'Harvest Festival': 'its Grain Tasks', 'Watchtower': 'its Village Tasks', 'Locomotive': 'its Track Tasks',
  'Ship': 'its Stream Tasks', 'Train Station': 'closed off: 1 per tile', 'Harbor': 'closed off: 1 per tile',
};
const DF_ACH = ['Castle', 'Circus', 'Clouds', 'Deer', 'Farm', 'Forest Tunnel', 'Grain Tunnel', 'Hill', 'Shepherdess', 'Signalman', 'Village Tunnel', 'Warehouse'];
const DF_ITEMS = ['Balloon Launch Site', 'Construction Site', 'Flag Festival', 'Forest Cabin', 'Golden Heart', 'Harbor', 'Harvest Festival',
  'Heart’s Desire', 'Locomotive', 'On the Road to Success', 'Red Hearts', 'Ship', 'Train Station', 'Watchtower'];
// What's in each box (Dized's "Box N Components (spoilers)" pages, read 14
// Dec 2026, for the user: "can you not find all the components of the
// boxes? Search deep"): its components, and its Achievement cards; each card
// a line of the Campaign sheet's bottom list once it's unlocked. Box 4 opens
// with Heart's Desire (the user), Box 5 with On the Road to Success (its
// card's back, in the user's photo of 21 Dec 2026).
const DF_BOXES = [
  { box: 'Box 1', node: 'B1', has: '5 Task tiles and 5 value-4 Task markers', cards: ['Red Hearts', 'Heart’s Desire'] },
  { box: 'Box 2', node: 'B2', has: '5 Landscape tiles', cards: ['On the Road to Success'] },
  { box: 'Box 4', by: 'Heart’s Desire', has: '', cards: ['Forest Cabin', 'Harvest Festival', 'Locomotive', 'Ship', 'Watchtower'] },
  { box: 'Box 5', by: 'On the Road to Success', has: '', cards: ['Golden Heart', 'Balloon Launch Site', 'Construction Site', 'Flag Festival', 'Harbor', 'Train Station'] },
];
// what an unlocked card brings to the table (Box 3's and the boxes')
const DF_BRINGS = {
  'Castle': 'a value-7 Task tile', 'Deer': 'a value-7 Task tile', 'Farm': 'a value-7 Task tile',
  'Circus': 'a Special tile', 'Clouds': 'a Special tile', 'Forest Tunnel': 'a Special tile', 'Grain Tunnel': 'a Special tile',
  'Village Tunnel': 'a Special tile', 'Hill': 'a Special tile', 'Shepherdess': 'a Special tile', 'Signalman': 'a Special tile',
  'Red Hearts': 'a wooden Red Heart', 'Golden Heart': 'the wooden Golden Heart', 'Balloon Launch Site': 'a Special tile and the balloon on its stand',
  'Forest Cabin': 'a Special tile', 'Harvest Festival': 'a Special tile', 'Locomotive': 'a Special tile', 'Ship': 'a Special tile', 'Watchtower': 'a Special tile',
  'Construction Site': 'a Special tile', 'Flag Festival': 'a Special tile', 'Harbor': 'a Special tile', 'Train Station': 'a Special tile',
};
// What each Box 4 and Box 5 card asks before it's unlocked: the words on its
// face (the user's photos, 21 Dec 2026), and test(g) for a logged game with a
// score sheet: what it scored toward it when it's met, else ''. No test where
// the sheet can't tell (a territory's flags). The longest Track and Stream
// rows score a point a tile, so they're the tiles.
const _dfRow = (g, l) => (g.rows || {})[l] || 0;
const _dfTasks = (l, what) => ({ text: `Score 30 points or more from ${what}`,
  test: (g) => (_dfRow(g, l) >= 30 ? `${_dfRow(g, l)} from ${what}` : '') });
const DF_GOAL = {
  'Forest Cabin': _dfTasks('Forest tasks', 'Forest Tasks'),
  'Harvest Festival': _dfTasks('Grain tasks', 'Grain Task markers'),
  'Watchtower': _dfTasks('Village tasks', 'Village Tasks'),
  'Locomotive': _dfTasks('Track tasks', 'Track Tasks'),
  'Ship': _dfTasks('Stream tasks', 'Stream Tasks'),
  'Golden Heart': { text: 'Score 18 points or more using the Red Hearts',
    test: (g) => (_dfRow(g, 'Red Hearts') >= 18 ? `${_dfRow(g, 'Red Hearts')} from the Red Hearts` : '') },
  'Harbor': { text: 'Score 180 points or more and have a Stream with at least 12 tiles',
    test: (g) => (g.total >= 180 && _dfRow(g, 'Longest Stream') >= 12 ? `${g.total} points, a Stream of ${_dfRow(g, 'Longest Stream')}` : '') },
  'Train Station': { text: 'Score 180 points or more and have a Track with at least 12 tiles',
    test: (g) => (g.total >= 180 && _dfRow(g, 'Longest Track') >= 12 ? `${g.total} points, a Track of ${_dfRow(g, 'Longest Track')}` : '') },
  'Flag Festival': { text: 'Score 40 points or more from a territory with 3 Flags' },
  'Construction Site': { text: 'Score 157 points or more from Tasks (without counting points from Special tiles)',
    test: (g) => (g.tasks >= 157 ? `${g.tasks} from Tasks` : '') },
  'Balloon Launch Site': { text: 'Score 300 points or more', test: (g) => (g.total >= 300 ? `${g.total} points` : '') },
};
// The last game since its box opened (after Game `from`) that met a card's
// goal: { g, what } or null.
function dfGoalMet(name, games, from) {
  const G = DF_GOAL[name];
  if (!G || !G.test) return null;
  for (let k = games.length - 1; k >= 0; k--) {
    const g = games[k];
    if (g.num <= (from || 0)) break;
    if (g.total == null || (!g.sheet && name !== 'Balloon Launch Site')) continue;
    const what = G.test(g);
    if (what) return { g, what };
  }
  return null;
}
// the box a card opens
const DF_OPENS = Object.fromEntries(DF_BOXES.filter(B => B.by).map(B => [B.by, B.box]));
const DF_BOX_OF = Object.fromEntries(DF_BOXES.flatMap(B => B.cards.map(cd => [cd, B.box])));
const DF_ICON = {
  'Box 1': '&#128230;', 'Box 2': '&#128230;', 'Box 4': '&#128230;', 'Box 5': '&#128230;', 'Castle': '&#127984;', 'Circus': '&#127914;', 'Clouds': '&#9729;&#65039;', 'Deer': '&#129420;',
  'Farm': '&#129716;', 'Forest Tunnel': '&#127794;', 'Grain Tunnel': '&#127806;', 'Hill': '&#9968;&#65039;', 'Shepherdess': '&#128017;',
  'Signalman': '&#128678;', 'Village Tunnel': '&#127968;', 'Warehouse': '&#127981;', 'Balloon Launch Site': '&#127880;',
  'Construction Site': '&#127959;&#65039;', 'Flag Festival': '&#127988;', 'Forest Cabin': '&#128726;', 'Golden Heart': '&#128155;',
  'Harbor': '&#9875;', 'Harvest Festival': '&#127805;', 'Heart’s Desire': '&#128157;', 'Locomotive': '&#128642;',
  'On the Road to Success': '&#128739;&#65039;', 'Red Hearts': '&#10084;&#65039;', 'Ship': '&#9973;', 'Train Station': '&#128649;', 'Watchtower': '&#128508;',
};

// ── A campaign's games ──
const _dfCanon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
const _dfParty = (c) => new Set((typeof pcPlayers === 'function' ? pcPlayers(c) : []).map(_dfCanon));
function _dfWho(p) { return new Set((p.sc || []).filter(s => s && s.n).map(s => _dfCanon(s.n))); }
// The campaign a play is for: the one with exactly its players; else the only
// one that has them all (someone missed a game).
function dfCampaignOf(p, camps) {
  const who = _dfWho(p);
  const fits = Object.entries(camps || {}).filter(([, c]) => !c.deleted && (!c.start || p.date >= c.start)
    && [...who].every(n => _dfParty(c).has(n)));
  const exact = fits.filter(([, c]) => _dfParty(c).size === who.size);
  if (exact.length) return exact[0][0];
  return fits.length === 1 ? fits[0][0] : null;
}
// A play's points, part by part, from its score sheet (data/scoresheets.js).
function dfGame(p) {
  const total = Math.max(...(p.sc || []).map(s => (typeof _recScore === 'function' ? _recScore(s && s.s) : Number(s && s.s))).filter(v => v != null && isFinite(v)), -Infinity);
  const g = { p, total: isFinite(total) ? total : null, n: Number((String(p.b || '').match(/\bgame\s*0*(\d+)/i) || [])[1]) || 0,
    tasks: 0, flags: 0, long: 0, open: 0, rows: {}, sheet: false };
  g.title = g.total != null ? dfTitleOf(g.total) : null;
  const s = p.ss && typeof scoreSheetUnpack === 'function' ? scoreSheetUnpack(p.ss, p.sc) : null;
  if (!s || !s.sheet || !s.sheet.g) return g;
  g.sheet = true;
  s.sheet.g.forEach((grp, gi) => grp.rows.forEach((row, ri) => {
    const cell = s.v[`${gi}.1.${ri}`] || {};
    const raw = Object.values(cell)[0];
    if (raw == null || raw === '' || row.t === 'stat') return;
    const v = typeof _recScore === 'function' ? _recScore(raw) : Number(raw);
    if (v == null || !isFinite(v)) return;
    g.rows[row.l] = (g.rows[row.l] || 0) + v;
    if (gi === 0) g.tasks += v;
    else if (gi === 1) { if (/flag/i.test(row.l)) g.flags += v; else g.long += v; }
    else if (gi === 2) g.open += v;
  }));
  return g;
}
const _dfWhen = (g) => (g.p.t || g.p.date) + (g.p.e || '');
// A campaign's games in order, numbered as logged ("Game 3"), else as played.
function dfGamesOf(id, c, camps) {
  const plays = (PLAY_HISTORY[DF_BGGID] || []).filter(p => p && Array.isArray(p.sc) && dfCampaignOf(p, camps) === id);
  return plays.map(dfGame).sort((a, b) => _dfWhen(a).localeCompare(_dfWhen(b)) || a.n - b.n)
    .map((g, k) => { g.num = g.n || k + 1; return g; });
}
// Without campaigns kept yet (or before they load): one per table, as played.
function dfGuessCampaigns(plays) {
  const by = new Map();
  for (const p of plays || []) {
    const key = [..._dfWho(p)].sort().join('\n');
    if (!by.has(key)) by.set(key, { key, players: [...new Map(p.sc.map(s => [_dfCanon(s.n), s.n])).values()], plays: [] });
    by.get(key).plays.push(p);
  }
  return [...by.values()].map(x => {
    const games = x.plays.map(dfGame).sort((a, b) => _dfWhen(a).localeCompare(_dfWhen(b)) || a.n - b.n).map((g, k) => { g.num = g.n || k + 1; return g; });
    return { id: null, key: x.key, c: { players: x.players, start: games[0] && games[0].p.date }, games };
  }).sort((a, b) => _dfWhen(b.games[b.games.length - 1]).localeCompare(_dfWhen(a.games[a.games.length - 1])));
}

// ── The track, played out: what's crossed, reached, and where you can go ──
function dfTrack(c, games) {
  const earned = games.reduce((s, g) => s + (g.title ? g.title.circles : 0), 0);
  const stored = (Array.isArray(c && c.track) ? c.track : Object.values((c && c.track) || {})).filter(x => typeof x === 'string');
  const crossed = new Set(), order = [];
  const has = (e, i) => crossed.has(`${e}.${i}`);
  const full = (e) => { const E = DF_EDGE[e]; for (let i = 0; i < E.n; i++) if (!has(e, i)) return false; return true; };
  const reached = (node) => node === 'S' || Object.values(DF_EDGE).some(E => (E.a === node || E.b === node) && full(E.id));
  const can = (e, i) => {
    const E = DF_EDGE[e];
    if (!E || i < 0 || i >= E.n || has(e, i)) return false;
    return (i > 0 && has(e, i - 1)) || (i < E.n - 1 && has(e, i + 1)) || (i === 0 && reached(E.a)) || (i === E.n - 1 && reached(E.b));
  };
  const cross = (id) => { crossed.add(id); order.push(id); };
  // what you've crossed (no more than the games gave, and joined up)
  for (const id of stored) {
    if (order.length >= earned) break;
    const [e, i] = id.split('.');
    if (can(e, Number(i))) cross(id);
  }
  // the options: each circle you could cross, toward the hex it leads to
  const options = () => {
    const out = new Map();
    for (const E of Object.values(DF_EDGE)) for (let i = 0; i < E.n; i++) {
      if (!can(E.id, i)) continue;
      const up = (i > 0 && has(E.id, i - 1)) || (i === 0 && reached(E.a));   // walking a → b
      const to = up ? E.b : E.a;
      let go = 0;
      for (let k = i; up ? k < E.n : k >= 0; k += up ? 1 : -1) { if (has(E.id, k)) break; go++; }
      const key = `${E.id}>${to}`;
      if (!out.has(key)) out.set(key, { id: `${E.id}.${i}`, edge: E.id, to, togo: go, heart: E.heart >= 0 && !has(E.id, E.heart) && (up ? E.heart >= i : E.heart <= i) });
    }
    return [...out.values()].filter(o => !reached(o.to) || o.togo).sort((a, b) => a.togo - b.togo);
  };
  // the circles with no choice in them (the hiker's way up to Box 2) cross themselves
  let forced = 0;
  for (;;) {
    if (order.length >= earned) break;
    const o = options();
    if (o.length !== 1) break;
    cross(o[0].id); forced++;
  }
  // when each hex was reached, and each heart: the game whose circles did it
  const gameOf = (k) => { let sum = 0; for (const g of games) { sum += g.title ? g.title.circles : 0; if (sum >= k) return g; } return null; };
  const reachedAt = { S: null }, hearts = [];
  const seen = new Set();
  order.forEach((id, k) => {
    seen.add(id);
    const [e, i] = id.split('.');
    const E = DF_EDGE[e];
    if (E.heart === Number(i)) hearts.push(gameOf(k + 1));
    for (const node of [E.a, E.b]) {
      if (node in reachedAt) continue;
      const done = Object.values(DF_EDGE).some(X => (X.a === node || X.b === node) && Array.from({ length: X.n }, (_, j) => `${X.id}.${j}`).every(x => seen.has(x)));
      if (done) reachedAt[node] = gameOf(k + 1);
    }
  });
  // how far each hex is: the fewest circles still to cross to get there
  const dist = {};
  const todo = Object.keys(DF_NODES).map(k => [k, reached(k) ? 0 : Infinity]);
  for (const [k, d] of todo) dist[k] = d;
  for (let pass = 0; pass < 20; pass++) {
    let changed = false;
    for (const E of Object.values(DF_EDGE)) {
      const cost = Array.from({ length: E.n }, (_, i) => has(E.id, i) ? 0 : 1).reduce((a, b) => a + b, 0);
      for (const [x, y] of [[E.a, E.b], [E.b, E.a]]) if (dist[x] + cost < dist[y]) { dist[y] = dist[x] + cost; changed = true; }
    }
    if (!changed) break;
  }
  return { earned, crossed, order, forced, reached: new Set(Object.keys(reachedAt)), reachedAt, hearts, dist, left: Math.max(0, earned - order.length), options: options() };
}
// Everything a campaign has unlocked: { names: Set, boxes, cards, hearts, items }
// An item that comes by itself: { why } (Red Hearts from the track, the Golden
// Heart with Box 1), or null when it's ticked by hand.
function dfAuto(item, T) {
  if (item === 'Red Hearts') return { on: dfRedHearts(T) > 0, why: 'the first with Box 1, three more on the track' };
  return null;
}
// Red Hearts: Box 1's, and one for each heart circle crossed (4 in all)
function dfRedHearts(T) { return (T.reached.has('B1') ? 1 : 0) + T.hearts.length; }
// The game after which a box's cards lie face up: the one whose circles
// reached it, or the last game when its card was ticked (a tick keeps that
// number since 21 Dec 2026; an older tick, true, says nothing: 0).
function dfBoxFrom(B, c, T) {
  if (B.node) { const g = T.reachedAt[B.node]; return g ? g.num : 0; }
  const v = ((c && c.got) || {})[B.by || B.box];
  return typeof v === 'number' ? v : 0;
}
function dfBoxOpen(B, c, T) {
  const got = (c && c.got) || {};
  return B.node ? T.reached.has(B.node) : B.by ? !!got[B.by] : !!got[B.box];
}
function dfUnlocked(c, T) {
  const cards = DF_ACH.filter(a => Object.values(DF_NODES).some((N, k) => N.name === a && T.reached.has(Object.keys(DF_NODES)[k])));
  const got = (c && c.got) || {};
  const boxes = DF_BOXES.filter(B => dfBoxOpen(B, c, T)).map(B => B.box);
  const items = DF_ITEMS.filter(i => { const a = dfAuto(i, T); return a ? a.on : !!got[i]; });
  // face up beside the play area: the cards of the open boxes not unlocked yet
  const tryNow = DF_BOXES.filter(B => boxes.includes(B.box)).flatMap(B => B.cards).filter(cd => !items.includes(cd));
  return { names: new Set([...cards, ...items, ...boxes]), boxes, cards, hearts: dfRedHearts(T), items, tryNow };
}
// For the score sheet (js/score-sheet.js): what the campaign at this table has
// unlocked, so its section E shows only those rows.
let _dfLoading = null;
function dorfUnlockedFor(bggId, names) {
  if (Number(bggId) !== DF_BGGID || typeof _pc === 'undefined') return null;
  if (!_pc.dorf) {
    // not loaded yet: the sheet draws again once it is
    if (!_dfLoading && typeof pcLoad === 'function') _dfLoading = pcLoad('dorf').then(() => {
      const ov = document.getElementById('ss-overlay');
      if (ov && ov.classList.contains('open') && typeof _ssRender === 'function') _ssRender();
    }).catch(() => {}).finally(() => { _dfLoading = null; });
    return null;
  }
  const fake = { date: '9999-12-31', sc: (names || []).filter(n => n && n !== 'Together').map(n => ({ n })) };
  if (!fake.sc.length) return null;
  const id = dfCampaignOf(fake, _pc.dorf);
  if (!id) return null;
  const c = _pc.dorf[id];
  return dfUnlocked(c, dfTrack(c, dfGamesOf(id, c, _pc.dorf))).names;
}

// ── Drawing the track ──
// ── The landscape behind (the user, 14 Dec 2026: "you can improve on the
// graphics of the background much more") ──
// A Dorfromantik view: a sky with the sun and soft clouds, hills fading into
// the distance, and a ground of raised hexagonal tiles (forests, golden
// fields, red-roofed villages, meadows, a river), the way the game's own map
// looks. The same every time (a seeded random), drawn as SVG.
function _dfRand(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const _f = (n) => (Math.round(n * 10) / 10).toString();
const _dfHexPts = (x, y, r) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k; return `${_f(x + r * Math.cos(a))},${_f(y + r * Math.sin(a))}`; }).join(' ');
const DF_TILES = {
  meadow: { top: '#97c96c', side: '#5f8f43', edge: '#4d7a37' },
  forest: { top: '#5c9a48', side: '#3c6b31', edge: '#2f5626' },
  field: { top: '#e6c25a', side: '#b48a2c', edge: '#9c7724' },
  village: { top: '#b8d48f', side: '#7a9a5a', edge: '#64824a' },
  water: { top: '#57a7dc', side: '#2f6f9e', edge: '#2a5f87' },
};
function _dfCloud(x, y, s, o) {
  const c = (cx, cy, r) => `<circle cx="${_f(x + cx * s)}" cy="${_f(y + cy * s)}" r="${_f(r * s)}"/>`;
  return `<g class="dfs-cloud" opacity="${o || 0.95}">
      <ellipse cx="${_f(x + 2 * s)}" cy="${_f(y + 7 * s)}" rx="${_f(27 * s)}" ry="${_f(7 * s)}" fill="#cfe2f2"/>
      <g fill="#ffffff">${c(-15, 1, 9)}${c(-5, -6, 12.5)}${c(9, -3, 10.5)}${c(19, 2, 7.5)}<ellipse cx="${_f(x + 2 * s)}" cy="${_f(y + 4 * s)}" rx="${_f(25 * s)}" ry="${_f(6.5 * s)}"/></g>
      <g fill="#ffffff" opacity="0.7">${c(-7, -9, 5)}${c(6, -7, 4)}</g></g>`;
}
function _dfHills(rnd, w, y, amp, n, fill, h) {
  const pts = Array.from({ length: n + 1 }, (_, i) => [i * w / n, y - rnd() * amp]);
  let d = `M0 ${_f(h)} L0 ${_f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    d += ` Q${_f((x0 + x1) / 2)} ${_f(Math.min(y0, y1) - amp * 0.55)} ${_f(x1)} ${_f(y1)}`;
  }
  return `<path d="${d} L${_f(w)} ${_f(h)} Z" fill="${fill}"/>`;
}
// one tile, raised: its side, its top, and what's on it
function _dfTile(rnd, x, y, R, type) {
  const T = DF_TILES[type];
  let deco = '';
  const jx = () => (rnd() - 0.5) * R * 0.9, jy = () => (rnd() - 0.5) * R * 0.7;
  if (type === 'forest') {
    for (let k = 0; k < 4; k++) {
      const tx = x + jx(), ty = y + jy();
      deco += rnd() < 0.55
        ? `<path d="M${_f(tx)} ${_f(ty - R * 0.42)}L${_f(tx - R * 0.24)} ${_f(ty + R * 0.12)}L${_f(tx + R * 0.24)} ${_f(ty + R * 0.12)}Z" fill="#2c6331"/><path d="M${_f(tx)} ${_f(ty - R * 0.42)}L${_f(tx + R * 0.24)} ${_f(ty + R * 0.12)}L${_f(tx + R * 0.05)} ${_f(ty + R * 0.12)}Z" fill="#1f4c25"/>`
        : `<circle cx="${_f(tx)}" cy="${_f(ty - R * 0.08)}" r="${_f(R * 0.24)}" fill="#3e8a3f"/><circle cx="${_f(tx - R * 0.07)}" cy="${_f(ty - R * 0.15)}" r="${_f(R * 0.1)}" fill="#76b85c"/>`;
    }
  } else if (type === 'field') {
    for (let k = -2; k <= 2; k++) deco += `<path d="M${_f(x - R * 0.62)} ${_f(y + k * R * 0.26 - R * 0.12)}L${_f(x + R * 0.62)} ${_f(y + k * R * 0.26 + R * 0.12)}" stroke="#c79a35" stroke-width="${_f(R * 0.07)}" stroke-linecap="round" opacity="0.85"/>`;
    if (rnd() < 0.35) deco += `<circle cx="${_f(x + jx() * 0.6)}" cy="${_f(y + jy() * 0.6)}" r="${_f(R * 0.13)}" fill="#f3d77c" stroke="#b78b2d" stroke-width="0.6"/>`;
  } else if (type === 'village') {
    const n = 2 + (rnd() < 0.4 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const hx = x + (k - (n - 1) / 2) * R * 0.48 + (rnd() - 0.5) * R * 0.15, hy = y + (k % 2 ? R * 0.18 : -R * 0.12);
      const s = R * 0.19;
      deco += `<rect x="${_f(hx - s)}" y="${_f(hy - s * 0.4)}" width="${_f(s * 2)}" height="${_f(s * 1.5)}" fill="#f6eedd" stroke="#b6a789" stroke-width="0.5"/>
        <path d="M${_f(hx - s * 1.25)} ${_f(hy - s * 0.35)}L${_f(hx)} ${_f(hy - s * 1.55)}L${_f(hx + s * 1.25)} ${_f(hy - s * 0.35)}Z" fill="${rnd() < 0.5 ? '#c9503f' : '#d4683d'}"/>
        <rect x="${_f(hx - s * 0.25)}" y="${_f(hy + s * 0.4)}" width="${_f(s * 0.5)}" height="${_f(s * 0.7)}" fill="#7a5a3c"/>`;
    }
  } else if (type === 'water') {
    for (let k = 0; k < 2; k++) {
      const wx = x + (k ? R * 0.15 : -R * 0.3), wy = y + (k ? R * 0.22 : -R * 0.15);
      deco += `<path d="M${_f(wx - R * 0.3)} ${_f(wy)}q${_f(R * 0.15)} ${_f(-R * 0.12)} ${_f(R * 0.3)} 0q${_f(R * 0.15)} ${_f(-R * 0.12)} ${_f(R * 0.3)} 0" fill="none" stroke="#d3eefc" stroke-width="${_f(R * 0.07)}" stroke-linecap="round"/>`;
    }
  } else {
    for (let k = 0; k < 4; k++) deco += `<circle cx="${_f(x + jx())}" cy="${_f(y + jy())}" r="${_f(R * 0.05)}" fill="${rnd() < 0.5 ? '#fff6d5' : '#f7d15a'}"/>`;
  }
  return `<polygon points="${_dfHexPts(x, y + R * 0.22, R)}" fill="${T.side}"/><polygon points="${_dfHexPts(x, y, R)}" fill="${T.top}" stroke="${T.edge}" stroke-width="0.7"/>${deco}`;
}
// The whole view: o = { id, w, h, ground (the first row of tiles), R, seed,
// sun: [x, y, r], clouds: [[x, y, size, opacity]], river: x where it runs }
function dfScene(o) {
  const { id, w, h } = o;
  const rnd = _dfRand(o.seed || 7);
  const R = o.R || 16;
  const g = o.ground;
  const [sx, sy, sr] = o.sun || [w * 0.85, h * 0.12, 16];
  const defs = `<linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d7fc6"/><stop offset="0.5" stop-color="#7fbbe8"/><stop offset="0.82" stop-color="#c7e3f1"/><stop offset="1" stop-color="#f5ead0"/></linearGradient>
    <radialGradient id="${id}-sun"><stop offset="0" stop-color="#fffbe3"/><stop offset="0.22" stop-color="#fff1b0"/><stop offset="0.5" stop-color="#ffe38a" stop-opacity="0.45"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6efd8" stop-opacity="0"/><stop offset="1" stop-color="#f6efd8" stop-opacity="0.55"/></linearGradient>`;
  const clouds = (o.clouds || []).map(([x, y, s, op]) => _dfCloud(x, y, s, op)).join('');
  const birds = (o.birds || []).map(([x, y]) => `<path d="M${_f(x)} ${_f(y)}q3 -3 6 0q3 -3 6 0" fill="none" stroke="#2d4a63" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>`).join('');
  const hills = _dfHills(rnd, w, g - R * 2.6, R * 1.4, 5, '#a9cfb0', h)
    + `<rect x="0" y="${_f(g - R * 4)}" width="${w}" height="${_f(R * 3)}" fill="url(#${id}-haze)"/>`
    + _dfHills(rnd, w, g - R * 1.4, R * 1.1, 6, '#86b971', h)
    + _dfHills(rnd, w, g - R * 0.3, R * 0.7, 7, '#6fa75a', h);
  // the tiles, back to front
  const dx = R * 1.5, dy = Math.sqrt(3) * R;
  const cols = Math.ceil(w / dx) + 2;
  const riverX = (y) => (o.river == null ? -999 : o.river + Math.sin(y / (R * 2.2)) * R * 1.6);
  const tiles = [];
  for (let row = 0; ; row++) {
    const yBase = g + row * dy;
    if (yBase - dy / 2 > h + R) break;
    for (let c = -1; c < cols; c++) {
      const x = c * dx, y = yBase + (c % 2 ? dy / 2 : 0);
      if (y - R > h + R * 0.5) continue;
      const n = Math.sin(x * 0.045 + (o.seed || 7)) * Math.cos(y * 0.06 + (o.seed || 7) * 1.7) + (rnd() - 0.5) * 0.5;
      const type = Math.abs(x - riverX(y)) < R * 0.95 ? 'water'
        : n > 0.32 ? 'forest' : n < -0.36 ? 'field' : rnd() < 0.16 ? 'village' : 'meadow';
      tiles.push({ x, y, type });
    }
  }
  tiles.sort((a, b) => a.y - b.y);
  return { defs, art: `<rect width="${w}" height="${h}" fill="url(#${id}-sky)"/>
      <circle cx="${_f(sx)}" cy="${_f(sy)}" r="${_f(sr * 4.2)}" fill="url(#${id}-sun)"/><circle cx="${_f(sx)}" cy="${_f(sy)}" r="${_f(sr)}" fill="#fff6c8"/>
      ${clouds}${birds}${hills}
      <g class="dfs-tiles">${tiles.map(t => _dfTile(rnd, t.x, t.y, R, t.type)).join('')}</g>` };
}

// ── Drawing the track ──
function dfTrackSvg(T, opts) {
  const esc = _escapeHtml;
  const hl = new Set(((opts && opts.hl) || []).map(o => o.id));
  const hex = _dfHexPts;
  const paths = Object.values(DF_EDGE).map(E => `<path d="${E.path}" class="dft-path"/>`).join('');
  const dots = Object.values(DF_EDGE).map(E => E.pts.map(([x, y], i) => {
    const id = `${E.id}.${i}`, on = T.crossed.has(id), heart = E.heart === i;
    return `<g class="dft-dot${on ? ' on' : ''}${hl.has(id) ? ' hl' : ''}${heart ? ' heart' : ''}"><circle class="sh" cx="${_f(x + 0.8)}" cy="${_f(y + 1.4)}" r="5.8"/><circle cx="${_f(x)}" cy="${_f(y)}" r="5.6"/>${on
      ? `<path d="M${_f(x - 3)} ${_f(y - 3)}l6 6M${_f(x + 3)} ${_f(y - 3)}l-6 6"/>` : ''}${heart
      ? `<path class="dft-heart" d="M${_f(x + 9)} ${_f(y - 1.5)}c0 -2.6 3.6 -2.6 3.6 0c0 -2.6 3.6 -2.6 3.6 0c0 2.4 -3.6 4.6 -3.6 4.6s-3.6 -2.2 -3.6 -4.6z"/>` : ''}</g>`;
  }).join('')).join('');
  const hexes = Object.entries(DF_NODES).filter(([, N]) => N.kind !== 'start').map(([k, N]) => {
    const on = T.reached.has(k), g = T.reachedAt[k];
    const words = N.name.split(' ');
    const lines = words.length > 1 && N.name.length > 8 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [N.name];
    const fill = N.kind === 'box' ? (on ? 'url(#dft-box)' : 'url(#dft-boxoff)') : (on ? 'url(#dft-on)' : 'url(#dft-off)');
    const side = N.kind === 'box' ? (on ? '#8a5a22' : '#43362a') : (on ? '#3d7a2c' : '#2c3a24');
    return `<g class="dft-hex ${N.kind}${on ? ' on' : ''}" data-df-node="${k}">
      <polygon points="${hex(N.x + 1.5, N.y + 6, DF_HEX)}" fill="rgba(10,30,20,0.28)"/>
      <polygon points="${hex(N.x, N.y + 4.5, DF_HEX)}" fill="${side}"/>
      <polygon class="top" points="${hex(N.x, N.y, DF_HEX)}" fill="${fill}"/>
      <polygon points="${hex(N.x, N.y - 1, DF_HEX - 4)}" fill="none" stroke="rgba(255,255,255,${on ? 0.28 : 0.1})" stroke-width="1"/>
      <text x="${N.x}" y="${N.y - (lines.length > 1 ? 14 : 10)}" class="dft-ic">${on ? (DF_ICON[N.name] || '&#10003;') : '&#128274;'}</text>
      ${lines.map((l, j) => `<text x="${N.x}" y="${N.y + (lines.length > 1 ? 1 : 3) + j * 9}" class="dft-name">${esc(l)}</text>`).join('')}
      ${on && g ? `<text x="${N.x}" y="${N.y + 20}" class="dft-when">Game ${g.num}</text>` : ''}</g>`;
  }).join('');
  const S = DF_NODES.S;
  const scene = dfScene({ id: 'dft', w: 400, h: 712, ground: 604, R: 17, seed: 11, river: 92, sun: [384, 20, 13],
    clouds: [[70, 96, 1.05, 0.95], [318, 186, 0.85, 0.92], [44, 318, 0.7, 0.85], [362, 430, 0.75, 0.88], [150, 456, 0.55, 0.8], [250, 22, 0.6, 0.9], [355, 300, 0.5, 0.8]],
    birds: [[160, 92], [176, 84], [262, 118]] });
  return `<svg class="dft" viewBox="0 0 400 712" role="img" aria-label="The Advancement track: ${T.order.length} of ${DF_TOTAL} circles crossed">
      <defs>${scene.defs}
        <linearGradient id="dft-on" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd06a"/><stop offset="1" stop-color="#549a3d"/></linearGradient>
        <linearGradient id="dft-off" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f7552"/><stop offset="1" stop-color="#435638"/></linearGradient>
        <linearGradient id="dft-box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3a95a"/><stop offset="1" stop-color="#b47630"/></linearGradient>
        <linearGradient id="dft-boxoff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a6552"/><stop offset="1" stop-color="#5a4a3b"/></linearGradient>
        <clipPath id="dft-round"><rect width="400" height="712" rx="16"/></clipPath></defs>
      <g clip-path="url(#dft-round)">${scene.art}</g>
      ${paths}${dots}${hexes}
      <g class="dft-hiker" transform="translate(${S.x + 14} ${S.y - 24})">
        <ellipse cx="0" cy="24" rx="7" ry="2" fill="rgba(0,0,0,0.25)"/>
        <path d="M-3 22l2-8 2 8" stroke="#3b3027" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <rect x="-4" y="6" width="8" height="9" rx="2.5" fill="#4f6d8f"/><rect x="-6.5" y="7" width="3.5" height="7" rx="1.5" fill="#9b6a3a"/>
        <circle cx="0" cy="3" r="3.2" fill="#f1c9a0"/><path d="M-5 1.5h10l-2-3.5h-6z" fill="#2f3a2a"/>
        <path d="M6 4v19" stroke="#6b4a2e" stroke-width="1.4" stroke-linecap="round"/></g>
    </svg>`;
}

// ── The Campaign tab ──
let _dfPanel = null, _dfToast = '';
function buildDorfCampaignHtml(game) {
  if (!game || Number(game.bggId) !== DF_BGGID) return '';
  return `<div class="rv df" data-df><div class="rv-loading">Opening the campaigns&hellip;</div></div>`;
}
function wireDorfCampaign(content) {
  const panel = content.querySelector('[data-df]');
  if (!panel) return;
  _dfPanel = panel;
  pcLoad('dorf', true).then(() => _dfRender()).catch(e => {
    console.warn('Dorfromantik campaigns:', e);
    panel.innerHTML = '<div class="rv-loading">The campaigns couldn&rsquo;t be loaded. Try again in a moment.</div>';
  });
}
// The parties in your plays that have no campaign kept yet.
function _dfUntracked() {
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  if (!me) return [];
  const mine = (PLAY_HISTORY[DF_BGGID] || []).filter(p => p && Array.isArray(p.sc) && p.sc.some(s => s && _dfCanon(s.n) === _dfCanon(me)));
  return dfGuessCampaigns(mine.filter(p => !dfCampaignOf(p, _pc.dorf || {})));
}
function _dfRender() {
  const panel = _dfPanel;
  if (!panel || !panel.isConnected) return;
  const esc = _escapeHtml;
  const camps = _pc.dorf || {};
  const K = PC_KINDS.dorf;
  // open the one you were in last, the first time
  if (_pcOpen.dorf === undefined || (_pcOpen.dorf && !camps[_pcOpen.dorf])) {
    const mine = Object.entries(camps).filter(([, c]) => pcIsMine(c) && !c.status).sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0));
    _pcOpen.dorf = mine.length ? mine[0][0] : null;
  }
  const untracked = _dfUntracked();
  const id = _pcOpen.dorf, c = id && camps[id];
  const y = window.scrollY;
  panel.innerHTML = `<div class="pc-root">
      ${untracked.length ? `<div class="df-found"><b>&#127806; ${untracked.length === 1 ? 'A campaign' : `${untracked.length} campaigns`} in your plays</b>
        ${untracked.map((u, k) => `<button type="button" class="df-found-one" data-df-adopt="${k}"><span>${esc(u.c.players.join(', '))}</span><small>${u.games.length} game${u.games.length === 1 ? '' : 's'} since ${esc(_gbDate(u.c.start))} &middot; keep it as a campaign &rsaquo;</small></button>`).join('')}</div>` : ''}
      ${pcTabsHtml('dorf')}
      ${!c && _pcDraft && _pcDraft.kind === 'dorf' ? pcStartHtml('dorf') : ''}
      ${c ? `<div class="pc-open" style="--cr-m:${K.color}">${pcHeadHtml('dorf', id, c)}<div class="pc-body">${_dfCampaignHtml(id, c)}</div>${pcFootHtml('dorf', id, c)}</div>` : ''}
      ${_dfToast ? `<div class="df-toast">${_dfToast}</div>` : ''}
    </div>`;
  _dfToast = '';
  const root = panel.querySelector('.pc-root');
  pcWire(root, 'dorf', _dfRender);
  root.addEventListener('click', _dfClick);
  window.scrollTo(0, y);
}

function _dfCampaignHtml(id, c) {
  const esc = _escapeHtml;
  const camps = _pc.dorf || {};
  const games = dfGamesOf(id, c, camps);
  const T = dfTrack(c, games);
  const U = dfUnlocked(c, T);
  const edit = pcCanEdit(c);
  const scored = games.filter(g => g.total != null);
  const best = scored.reduce((b, g) => (!b || g.total > b.total ? g : b), null);
  const avg = scored.length ? scored.reduce((s, g) => s + g.total, 0) / scored.length : null;
  const next = (games.length ? games[games.length - 1].num : 0) + 1;
  const last = games[games.length - 1];
  const nm = (k) => DF_NODES[k].name;
  // the hero: where the campaign stands
  const heroArt = dfScene({ id: `dfh${String(id).replace(/[^a-z0-9]/gi, '')}`, w: 400, h: 260, ground: 206, R: 14, seed: [...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 3) % 97 + 3, river: 300,
    sun: [352, 40, 13], clouds: [[262, 30, 0.6, 0.9], [388, 112, 0.5, 0.85], [214, 132, 0.42, 0.7]], birds: [[300, 78], [314, 71]] });
  const hero = `<div class="df-hero">
      <svg class="df-hero-bg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>${heroArt.defs}</defs>${heroArt.art}</svg>
      <div class="df-hero-top"><span class="df-crown">&#128081;</span><div><b>${best ? esc(best.title.title) : 'Game 1 next'}</b><small>${best ? `best title &middot; ${best.total} in Game ${best.num}` : 'the High Score List starts at Vagabond'}</small></div></div>
      <div class="df-tiles">
        <div><b>${games.length}</b><span>game${games.length === 1 ? '' : 's'}</span></div>
        <div><b>${best ? best.total : '&ndash;'}</b><span>high score</span></div>
        <div><b>${avg != null ? Math.round(avg) : '&ndash;'}</b><span>average</span></div>
        <div><b>${T.order.length}<small>/${DF_TOTAL}</small></b><span>circles</span></div>
        <div><b>${U.cards.length}<small>/12</small></b><span>achievements</span></div>
        <div><b>${U.hearts}<small>/4</small></b><span>red hearts</span></div>
      </div>
      <div class="df-prog"><i style="width:${Math.round(T.order.length / DF_TOTAL * 100)}%"></i></div>
    </div>`;
  // the track and what to do with the circles you have
  const opts = T.left ? T.options : [];
  const choose = T.left ? `<div class="df-choose">
      <div class="df-choose-head"><b>${T.left} circle${T.left === 1 ? '' : 's'} to cross</b><span>from Game ${last ? last.num : 1}${T.forced ? ` &middot; ${T.forced} on the way up crossed for you` : ''}</span></div>
      ${edit ? `<div class="df-opts">${opts.map(o => `<button type="button" class="df-opt" data-df-cross="${esc(o.id)}"><b>&rarr; ${DF_ICON[nm(o.to)] || ''} ${esc(nm(o.to))}</b><span>${o.togo} to go${o.heart ? ' &middot; &#10084;&#65039; on the way' : ''}</span></button>`).join('')}</div>
        <div class="rv-hint">One circle a tap, as you cross them on the sheet. They have to join up, like on paper.</div>` : '<div class="rv-hint">Its players choose where they go.</div>'}
    </div>` : games.length ? `<div class="df-choose done"><b>&#10003; Every circle crossed</b><span>${_dfAheadText(T)}</span></div>` : '';
  const undo = edit && T.order.length > T.forced ? '<button type="button" class="rv-link df-undo" data-df-undo>Undo the last circle</button>' : '';
  const track = `<div class="df-sec"><div class="df-sec-h">&#129406;&nbsp;Advancement track <span>${T.order.length} of ${DF_TOTAL} circles</span></div>
      ${choose}
      <div class="df-trackwrap">${dfTrackSvg(T, { hl: opts })}</div>${undo}</div>`;
  // what's unlocked: the top list (Box 3) and the bottom one (Boxes 1, 2, 4, 5)
  const card = (name, on, when, sub) => `<div class="df-card${on ? ' on' : ''}"><span class="df-card-ic">${on ? DF_ICON[name] || '&#10003;' : '&#128274;'}</span><b>${esc(name)}</b><small>${sub}</small></div>`;
  const nodeOf = (name) => Object.keys(DF_NODES).find(k => DF_NODES[k].name === name);
  const togo = (name) => {
    const d = T.dist[nodeOf(name)];
    return isFinite(d) ? `${d} circle${d === 1 ? '' : 's'} away` : 'further up the track';
  };
  const cards = DF_ACH.map(a => {
    const k = nodeOf(a), on = T.reached.has(k), g = T.reachedAt[k];
    return card(a, on, g, on ? `Game ${g ? g.num : '?'}${DF_BRINGS[a] ? ` &middot; + ${esc(DF_BRINGS[a])}` : ''}${DF_SCORE[a] ? ` &middot; ${esc(DF_SCORE[a])}` : ''}` : togo(a));
  }).join('');
  const got = c.got || {};
  // box by box: open or sealed, its components, and its cards (unlocked, or face up to try)
  const item = (i) => {
    const a = dfAuto(i, T);
    const on = a ? a.on : !!got[i];
    const bits = on ? [DF_SCORE[i] ? esc(DF_SCORE[i]) : '', DF_BRINGS[i] ? `+ ${esc(DF_BRINGS[i])}` : '', DF_OPENS[i] ? `opened ${DF_OPENS[i]}` : '', a ? a.why : ''].filter(Boolean)
      : [a ? a.why : DF_OPENS[i] ? `opens ${DF_OPENS[i]}` : DF_BRINGS[i] ? `brings ${esc(DF_BRINGS[i])}` : 'face up', a ? '' : 'tap once unlocked'].filter(Boolean);
    // still to unlock: what its card asks, and a game of this campaign that did it
    const goal = !on && DF_GOAL[i] ? DF_GOAL[i].text : '';
    const B = DF_BOXES.find(X => X.cards.includes(i));
    const met = goal && B ? dfGoalMet(i, games, dfBoxFrom(B, c, T)) : null;
    return `<button type="button" class="df-item${on ? ' on' : ' try'}${met ? ' met' : ''}" ${edit && !a ? `data-df-got="${esc(i)}"` : 'disabled'} aria-pressed="${on}">
        <span class="df-item-ic">${on ? DF_ICON[i] || '&#10003;' : '&#127183;'}</span><b>${esc(i)}${i === 'Red Hearts' && U.hearts ? ` &times;${U.hearts}` : ''}</b>
        ${goal ? `<span class="df-goal">${esc(goal)}.</span>` : ''}
        ${met ? `<span class="df-met">&#10003; Game ${met.g.num}: ${esc(met.what)}.${edit ? ' Tap to tick it.' : ''}</span>` : ''}
        <small>${bits.join(' &middot; ')}</small></button>`;
  };
  const boxHtml = DF_BOXES.map(B => {
    const open = dfBoxOpen(B, c, T);
    const how = B.node ? (open ? `opened in Game ${(T.reachedAt[B.node] || {}).num || '?'}` : `${togo(B.box)} on the track`)
      : B.by ? (open ? `opened by ${esc(B.by)}` : `${esc(B.by)} opens it`) : (open ? 'opened' : 'a card opens it');
    const done = B.cards.filter(cd => (dfAuto(cd, T) || { on: !!got[cd] }).on).length;
    return `<div class="df-box${open ? ' open' : ''}">
        <div class="df-box-h"><span class="df-box-ic">${open ? '&#128230;' : '&#128274;'}</span><b>${B.box}</b><small>${how}</small>
          ${!B.node && !B.by && edit ? `<button type="button" class="rv-link df-box-tick" data-df-got="${B.box}">${open ? 'Not open after all' : 'Mark it opened'}</button>` : ''}
          <span class="df-box-n">${open ? `${done}/${B.cards.length}` : `${B.cards.length} card${B.cards.length === 1 ? '' : 's'} inside`}</span></div>
        ${open ? `${B.has ? `<div class="df-box-has">Into the game: ${esc(B.has)}.</div>` : ''}<div class="df-items">${B.cards.map(item).join('')}</div>` : ''}
      </div>`;
  }).join('');
  const unlocked = `<div class="df-sec"><div class="df-sec-h">&#128275;&nbsp;Unlocked <span>${U.cards.length + U.boxes.length + U.items.length} so far</span></div>
      <div class="df-sub">Achievement cards <span>Box 3, one for each green hex on the track</span></div><div class="df-cards">${cards}</div>
      <div class="df-sub">The boxes <span>their cards lie face up till you unlock them</span></div><div class="df-boxes">${boxHtml}</div></div>`;
  // the next game: what goes in the box lid, and how to log it
  const scoring = [...U.names].filter(n => DF_SCORE[n]);
  const setup = `<div class="df-sec df-setup"><div class="df-sec-h">&#129523;&nbsp;Game ${next}: the setup <span>this campaign&rsquo;s components</span></div>
      <ul>
        ${U.boxes.length ? '' : '<li>No box open yet: the base game only.</li>'}
        ${DF_BOXES.filter(B => U.boxes.includes(B.box)).map(B => {
          const unl = B.cards.filter(cd => U.items.includes(cd) && DF_BRINGS[cd] && cd !== 'Red Hearts' && cd !== 'Golden Heart');
          const parts = [B.has, ...unl.map(cd => `${cd} (${DF_BRINGS[cd]})`)].filter(Boolean);
          return parts.length ? `<li>From <b>${B.box}</b>: ${parts.map(esc).join(', ')}.</li>` : '';
        }).join('')}
        ${U.cards.length ? `<li>From <b>Box 3</b>: ${U.cards.map(cd => esc(DF_BRINGS[cd] ? `${cd} (${DF_BRINGS[cd]})` : cd)).join(', ')}${U.cards.some(cd => DF_BRINGS[cd] === 'a value-7 Task tile') ? ', with the value-7 Task markers' : ''}.</li>` : ''}
        ${U.hearts ? `<li><b>${U.hearts} Red Heart${U.hearts > 1 ? 's' : ''}</b>${U.items.includes('Golden Heart') ? ' and the <b>Golden Heart</b>' : ''}.</li>` : ''}
        ${U.tryNow.length ? `<li>Face up beside the play area, to unlock:<ul class="df-tryl">${U.tryNow.map(cd => `<li><b>${esc(cd)}</b>${DF_GOAL[cd] ? `: ${esc(DF_GOAL[cd].text.replace(/^Score /, ''))}` : ''}</li>`).join('')}</ul></li>` : ''}
        ${U.names.size ? '<li>Return 3 Landscape tiles unseen first, then mix in the Special tiles (the ones with a sign post).</li>' : ''}
        ${scoring.length ? `<li>On the score sheet, section E: ${scoring.map(n => `<b>${esc(n)}</b> (${esc(DF_SCORE[n])})`).join(', ')}.</li>` : ''}
      </ul>
      ${edit && !c.status ? `<button type="button" class="rv-btn" data-df-log="${next}">Log Game ${next}</button>` : ''}
      ${Object.keys(camps).length > 1 ? '<div class="rv-hint">Playing more than one campaign: keep each one&rsquo;s components apart, as the rulebook says; this list is this campaign&rsquo;s.</div>' : ''}</div>`;
  // the High Score List, as on the sheet: your games in their rows
  const rows = DF_TITLES.slice().reverse().filter((t, i, all) => {
    const hit = scored.some(g => g.title.floor === t[0]);
    const lo = best ? Math.min(...scored.map(g => g.title.floor)) : 0;
    return hit || (best && t[0] >= lo && t[0] <= best.title.floor + 30) || (!best && t[0] <= 160);
  }).reverse();
  const ladder = `<div class="df-sec"><div class="df-sec-h">&#128220;&nbsp;High Score List <span>your titles, as on the Campaign sheet</span></div>
      <div class="df-ladder">${rows.map(([f, t, n]) => {
        const hits = scored.filter(g => g.title.floor === f);
        return `<div class="df-rung${hits.length ? ' hit' : ''}"><span class="df-rung-s">${f || '0-99'}</span><b>${esc(t)}</b><span class="df-rung-x">${n}&#10007;</span><span class="df-rung-g">${hits.map(g => `<em title="${g.total} points">${g.num}</em>`).join('')}</span></div>`;
      }).join('')}</div>
      ${last && last.total != null ? `<div class="rv-hint">${_dfNextText(last)}</div>` : ''}</div>`;
  // the games
  const list = games.length ? `<div class="df-sec"><div class="df-sec-h">&#127922;&nbsp;The games</div>${games.slice().reverse().map(g => `<div class="df-game">
      <span class="df-game-n">${g.num}</span>
      <span class="df-game-m"><b>${g.total != null ? g.total : '&ndash;'}${g.title ? ` &middot; ${esc(g.title.title)}` : ''}</b><small>${esc(_gbDate(g.p.date))}${g.title ? ` &middot; ${g.title.circles} circle${g.title.circles === 1 ? '' : 's'}` : ''}${g.sheet ? ` &middot; tasks ${g.tasks}, flags ${g.flags}, track &amp; stream ${g.long}${g.open ? `, unlocked ${g.open}` : ''}` : ''}</small></span></div>`).join('')}</div>` : '';
  return `${hero}${track}${setup}${unlocked}${ladder}${list}`;
}
// What more points would have done: the next rows up.
function _dfNextText(g) {
  const up = dfNextTitles(g.total, 2);
  if (!up.length) return `Game ${g.num}: ${g.total}, the top of the list.`;
  return `Game ${g.num} made ${g.title.title} (${g.title.circles} circle${g.title.circles === 1 ? '' : 's'}). ${up.map(([f, t, n]) => `${f}+ is ${t} (${n})`).join(', ')}.`;
}
function _dfAheadText(T) {
  const o = T.options[0];
  return o ? `Next up: ${DF_NODES[o.to].name}, ${o.togo} circle${o.togo === 1 ? '' : 's'} away.` : 'The whole track is crossed.';
}

async function _dfClick(ev) {
  const t = ev.target.closest('[data-df-cross],[data-df-undo],[data-df-got],[data-df-log],[data-df-adopt]');
  if (!t || t.disabled) return;
  const camps = _pc.dorf || {};
  if (t.dataset.dfAdopt != null) {
    const u = _dfUntracked()[Number(t.dataset.dfAdopt)];
    if (!u) return;
    t.disabled = true;
    try {
      const now = Date.now();
      const id = await pcCreate('dorf', { name: '', players: u.c.players, start: u.c.start, by: _navPlayer(), created: now, updated: now });
      _pcOpen.dorf = id;
      _pcDraft = null;
    } catch (e) { console.warn('Dorfromantik: not kept', e); t.disabled = false; return; }
    _dfRender();
    return;
  }
  const id = _pcOpen.dorf, c = id && camps[id];
  if (!c || !pcCanEdit(c)) return;
  if (t.dataset.dfLog) {
    const players = pcPlayers(c);
    if (typeof logPlayWith === 'function') logPlayWith({ bggId: DF_BGGID, names: players, b: `Game ${t.dataset.dfLog}`, tab: 'campaign' });
    return;
  }
  const games = dfGamesOf(id, c, camps);
  const T = dfTrack(c, games);
  if (t.dataset.dfCross) {
    const before = T.reached.size;
    const track = [...T.order, t.dataset.dfCross];
    await pcPatch('dorf', id, { track });
    const T2 = dfTrack(c, games);
    const fresh = [...T2.reached].filter(k => !T.reached.has(k)).map(k => DF_NODES[k].name);
    const heart = T2.hearts.length > T.hearts.length;
    if (fresh.length || heart) _dfToast = `&#127881; ${[...fresh.map(n => `${n} unlocked`), heart ? 'a Red Heart' : ''].filter(Boolean).join(' &middot; ')}!`;
    void before;
  } else if (t.dataset.dfUndo != null) {
    let track = T.order.slice();
    for (let k = 0; k < 12 && track.length; k++) {
      track = track.slice(0, -1);
      if (dfTrack({ ...c, track }, games).order.length < T.order.length) break;
    }
    await pcPatch('dorf', id, { track });
  } else if (t.dataset.dfGot) {
    const name = t.dataset.dfGot;
    const got = { ...(c.got || {}) };
    // ticked: kept as the last game's number (its box's cards are out from the next)
    if (got[name]) delete got[name]; else got[name] = games.length ? games[games.length - 1].num : true;
    await pcPatch('dorf', id, { got: Object.keys(got).length ? got : null });
  }
  _dfRender();
}

// Play → Campaigns: where a campaign stands. { pct, text, done }
function dorfSummary(id, c) {
  const games = dfGamesOf(id, c, (typeof _pc !== 'undefined' && _pc.dorf) || {});
  const T = dfTrack(c, games);
  const U = dfUnlocked(c, T);
  const best = games.reduce((b, g) => (g.total != null && (!b || g.total > b.total) ? g : b), null);
  return { pct: Math.round(T.order.length / DF_TOTAL * 100), done: T.order.length >= DF_TOTAL,
    text: games.length ? `${games.length} game${games.length === 1 ? '' : 's'} · best ${best ? best.total : '–'} · ${U.cards.length}/12 achievements` : 'Game 1 next' };
}
