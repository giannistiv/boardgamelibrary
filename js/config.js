const CUBBY_CONFIG = {
  "1-5": {tall:true},
  "3-1": {tall:true},
  "4-3": {tall:true},
  "2-5": {skip:true},
  "4-1": {skip:true},
  "5-3": {skip:true},
};

const CATEGORIES = [
  "Strategy","Euro","Thematic","Family",
  "Deck Building","Worker Placement","Engine Building",
  "Card Game","Deduction","Area Control","Dice",
  "Solo","Puzzle","Party","Abstract","Adventure","Racing"
];
const EXPANSION_IDS = new Set(["mu_asgard", "mu_panther", "mu_spider", "mu_deadpool", "mu_xmen_gold", "mu_gotg", "mu_xmen_blue", "rove_xulc", "crimson_scales", "caverna_forgotten", "spirit_island_je", "spirit_ff", "spirit_bc", "feast_for_odin_exp", "heat_heavy_rain", "dune_immortality", "witcher_skellige", "witcher_wild_hunt", "kelp_expansion", "planet_unknown_super", "mdt_deadpool", "witcher_monster_trail_os", "witcher_mages_os", "witcher_legend_hunt_os", "etherfields_harpy_os", "earthborne_legacy_os", "gh_forgotten_circles_os", "on_mars_alien_os", "alchemists_golem_os", "hegemony_crisis_os", "crimson_scales_os", "dune_rise_ix_os", "kingdom_legacy_os", "auztralia_taz_os", "thunder_road_cc_os", "gh_buttons_bugs_os", "smartphone_update_os", "paleo_new_beg_os", "final_girl_ht_os", "azul_crystal_os", "magic_maze_ms_os", "paint_roses_esc_os", "abyss_leviathan_os", "underwater_data_os", "detective_bullets_os", "detective_saints_os", "sherlock_thames_os", "cthulhu_dmd_s2", "targi_exp_os"]);


// ── Shared render helpers ──
// The one HTML-escape used everywhere: null/undefined → '', escapes & < > " '.
function _escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// A player's chip in a play's score line (winner star, name, score, role).
// Shared by the game modal's play history and Explore's recent plays.
// lost: nobody won the play, so everyone in it (but a Storyteller) is in red.
function _playScoreChipHtml(s, lost) {
  const red = lost && !s.w && !isNoResultSeat(s);
  const cls = s.w ? ' winner' : red ? ' lost' : '';
  const trophy = s.w ? '<span class="trophy">&#9733;</span>' : red ? '<span class="trophy">&#9760;&#65038;</span>' : '';
  const score = s.s ? ` (${s.s})` : '';
  const roleHtml = s.r ? `<span class="play-role">${s.r}</span>` : '';
  return `<span class="play-score${cls}"><span class="play-player"><span class="play-player-name">${trophy}${s.n}${score}</span>${roleHtml}</span></span>`;
}

// A play's players: in their teams when it was played in teams (sc[].tm).
function _playScoresHtml(sc, lost) {
  const chip = (s) => _playScoreChipHtml(s, lost);
  if (!(sc || []).some(s => s && s.tm)) return (sc || []).map(chip).join('');
  const teams = new Map();
  for (const s of sc) { const t = String(s.tm || ''); if (!teams.has(t)) teams.set(t, []); teams.get(t).push(s); }
  // numbered teams in order; named ones (Blood on the Clocktower's Good and Evil) the winners first
  const named = (t) => !!t && !/^\d+$/.test(t);
  const won = (list) => list.some(s => s && s.w) ? 0 : 1;
  return [...teams.entries()].sort((a, b) => (named(a[0]) && named(b[0]) ? won(a[1]) - won(b[1]) : 0) || (a[0] || '9').localeCompare(b[0] || '9'))
    .map(([t, list]) => `<span class="play-team${named(t) ? ' play-team-' + _escapeHtml(t.toLowerCase()) : ''}">${t ? `<span class="play-team-n">${named(t) ? '' : 'Team '}${_escapeHtml(t)}</span>` : ''}${list.map(chip).join('')}</span>`).join('');
}
// A play the whole table lost: no winner, in a game (and a play) that has one.
function _playLost(play, bggId) {
  const sc = (play && play.sc) || [];
  return sc.length > 0 && !sc.some(s => s && s.w) && !isNoResultPlay(play, bggId);
}

// ── Filter helpers ──
function parseMaxTime(playTime) {
  // "60-120 min" → 120, "40 min" → 40
  const nums = playTime.replace(/[^0-9-]/g,'').split('-').map(Number);
  return Math.max(...nums);
}
function parseMinTime(playTime) {
  const nums = playTime.replace(/[^0-9-]/g,'').split('-').map(Number);
  return Math.min(...nums);
}
function parsePlayers(pStr) {
  // "2-4" → [2,3,4], "1" → [1], "2-6" → [2,3,4,5,6]
  const parts = pStr.split('-').map(Number);
  if (parts.length === 1) return [parts[0]];
  const arr = [];
  for (let i = parts[0]; i <= parts[1]; i++) arr.push(i);
  return arr;
}
function difficultyBucket(complexity) {
  if (complexity <= 2.1) return 'easy';
  if (complexity <= 3.1) return 'medium';
  if (complexity <= 4.1) return 'hard';
  return 'expert';
}
// Games that have no winners or losers at all (purely cooperative/zen builders
// with no win condition). Imported games carry no categories, so coop can't be
// auto-detected — list these explicitly so plays aren't scored as losses.
//   456440 = Cozy Stickerville · 415776 = Kingdom Legacy: Feudal Kingdom
//   370591 = Dorfromantik: The Board Game (a score to beat, no winner)
const NO_RESULT_GAMES = new Set([456440, 415776, 370591]);
// Single plays with no result: a game that has winners, logged without one.
// Built-in plays carry `nr: true`; imported plays are listed by their uuid.
const NO_RESULT_PLAYS = new Set([
  '308ea126-4d97-4b75-8c25-68b4ba69fd0c',  // AuZtralia, 14 Apr 2026
  'aab1f335-b911-4213-b38d-a616d76fd6c1',  // Eternal Decks, 16 May 2026
  'b42139e4-ec22-45ab-b23b-563f68224415',  // Gloomhaven: Buttons & Bugs, 10 Sep 2024
  'c8b2ac38-a04b-4314-8505-74224b4d0ac6',  // Gloomhaven: Buttons & Bugs, 11 Sep 2024
]);
// One game, several BGG entries: a new edition or a big box of the same game
// counts as that game for BGG's Top 100 (the challenge and the achievements).
// Editions that changed the game, like Great Western Trail's second, stay apart.
const SAME_GAME_EDITIONS = [
  [84876, 271320],    // The Castles of Burgundy · its 2019 edition
  [205637, 359609],   // Arkham Horror: The Card Game · Revised Edition
  [120677, 181289],   // Terra Mystica · Big Box
  [31260, 200680],    // Agricola · Revised Edition
];
let _sameGame = null;
// Every BGG entry of the same game as bggId, itself included.
function sameGameIds(bggId) {
  if (!_sameGame) {
    _sameGame = new Map();
    for (const group of SAME_GAME_EDITIONS) for (const id of group) _sameGame.set(id, group);
  }
  const id = Number(bggId);
  return _sameGame.get(id) || [id];
}

function isNoResultGame(bggId) {
  return NO_RESULT_GAMES.has(Number(bggId));
}
// A seat that plays but neither wins nor loses: Blood on the Clocktower's
// Storyteller, a moderator or narrator running the game for the others. BG
// Stats has no mark for it, so the role says it (written there, or picked in
// Log a play). It counts as a play for them, never as a result, and is left
// out when the others' results are read (co-op or not, ratings, rivals).
const NO_RESULT_ROLE = /^(storyteller|moderator|narrator)$/i;
function isNoResultSeat(s) {
  return !!(s && s.r && NO_RESULT_ROLE.test(String(s.r).trim()));
}
// Games with such a seat: Log a play offers it on each player.
const STORYTELLER_GAMES = new Map([[240980, 'Storyteller']]);   // Blood on the Clocktower
// The seats that are in a play's result: everyone but those.
function resultSeats(sc) {
  return (sc || []).filter(s => s && !isNoResultSeat(s));
}
// Neither a win nor a loss: a no-result game, or a play marked no result
// (only while nobody has a win in it); for one seat, also a storyteller's.
function isNoResultPlay(play, bggId, seat) {
  if (isNoResultGame(bggId)) return true;
  if (seat && isNoResultSeat(seat)) return true;
  return !!(play && play.nr && !(play.sc || []).some(s => s && s.w));
}
// Campaign / legacy games played across a fixed number of stages. The current
// stage is parsed from each play's board/scenario tag (the `b` field).
// Two tag formats are supported:
//   'number'       → single number, e.g. "Year 1" / "Mission 6" / "Chapter 12"
//   'folder-clock' → "folder-clock", e.g. "2-1"  (index = (folder-1)*perFolder + clock)
// `wonOnly` counts only plays that were won (win-gated campaigns).
// `reached` controls the line under the bar: 'stage' = computed stage,
//   'tag' = the raw furthest tag (e.g. the full chapter name). `reachedPrefix`
//   is the lead-in word for that line.
// `complete` short-circuits to a finished 100% state (green bar) — for
//   campaigns the user has fully cleared, or ones whose plays carry no stage
//   tags to compute progress from. `completeText` is the line under the bar.
//   `finished` is the day of the finale (its last play then), so a replay
//   later can't move it; Wrapped's Campaign Finished slide reads it.
//   456440 = Cozy Stickerville (10 in-game years)
//   440540 = Take Time (10 folders × 4 clocks = 40 missions, win-gated)
//   413246 = Bomb Busters (66 missions, win-gated)
//   251661 = Oathsworn (21 chapters)
//   284083 = The Crew: Quest for Planet Nine (50 missions, win-gated)
//   429293 = Fellowship of the Ring trick-taking (18 chapters; tags mix
//            "Campaign N"/"Chapter N" — only the number matters)
//   291457 = Gloomhaven: Jaws of the Lion (campaign finished)
//   295770 = Frosthaven (campaign finished; plays carry no scenario tags)
//   241451 = Aeon's End: Legacy (legacy campaign finished)
const CAMPAIGN_PROGRESS = {
  456440: { total: 10, label: 'Year', format: 'number' },
  440540: { total: 40, perFolder: 4, format: 'folder-clock', wonOnly: true, reachedPrefix: 'Furthest won' },
  413246: { total: 66, label: 'Mission', format: 'number', wonOnly: true },
  251661: { total: 21, label: 'Chapter', format: 'number', reached: 'tag', reachedPrefix: 'Latest' },
  284083: { total: 50, label: 'Mission', format: 'number', wonOnly: true },
  429293: { total: 18, label: 'Chapter', format: 'number', wonOnly: true },
  291457: { complete: true, completeText: '✓ Campaign finished', finished: '2026-05-21' },
  295770: { complete: true, completeText: '✓ Campaign finished', finished: '2023-12-31' },
  241451: { complete: true, completeText: '✓ Legacy finished', finished: '2023-02-21' },
};
function campaignProgress(bggId, plays) {
  const cfg = CAMPAIGN_PROGRESS[Number(bggId)];
  if (!cfg || !plays || !plays.length) return null;
  if (cfg.complete) {
    return {
      current: cfg.total || 0, total: cfg.total || 0, pct: 100, complete: true,
      stageText: cfg.completeStage || 'Complete',
      reachedText: cfg.completeText || '✓ Campaign complete',
    };
  }
  const fmt = cfg.format || 'number';
  const perFolder = cfg.perFolder || 1;
  let current = 0, bestTag = '', first = 0;   // first: the earliest stage in these plays (a campaign joined mid-way starts later than 1)
  for (const p of plays) {
    if (cfg.wonOnly && !(p.sc || []).some(s => s.w)) continue;
    let idx = 0;
    if (fmt === 'folder-clock') {
      const m = String(p.b || '').match(/(\d+)\s*-\s*(\d+)/);
      if (m) idx = (parseInt(m[1], 10) - 1) * perFolder + parseInt(m[2], 10);
    } else {
      const m = String(p.b || '').match(/\d+(?:\.\d+)?/);
      if (m) idx = parseFloat(m[0]);
    }
    if (idx > current) { current = idx; bestTag = String(p.b || ''); }
    if (idx >= 1 && (!first || idx < first)) first = idx;
  }
  if (current < 1) return null;
  const capped = Math.min(current, cfg.total);
  const pct = Math.round((capped / cfg.total) * 100);
  let stageText, reachedText = null;
  if (fmt === 'folder-clock') {
    const folder = Math.ceil(capped / perFolder);
    const clock = capped - (folder - 1) * perFolder;
    stageText = `${capped} of ${cfg.total}`;
    reachedText = `${cfg.reachedPrefix || 'Furthest'}: Folder ${folder}, clock ${clock}`;
  } else {
    stageText = `${cfg.label || 'Stage'} ${capped} of ${cfg.total}`;
    if (cfg.reached === 'tag' && bestTag) reachedText = `${cfg.reachedPrefix || 'Latest'}: ${bestTag}`;
    else if (cfg.reached === 'stage') reachedText = `${cfg.reachedPrefix || 'Furthest'}: ${cfg.label || ''} ${capped}`.trim();
  }
  // done: the final stage reached (won, where only wins count)
  return { current: capped, total: cfg.total, pct, stageText, reachedText, first: Math.min(first, capped), complete: capped >= cfg.total };
}

// ── Sky Team airport checklist ──
// Sky Team isn't a linear campaign — instead every play is a landing at a
// specific airport at a specific difficulty. We show all airports from the
// official flight log, tinted by difficulty, with a tick on the ones landed
// (a play that was *won*). Difficulty colours: Easy/green, Medium/yellow,
// Hard/red, Extreme/(black→violet so it stays visible on the dark UI).

// ── Play order ──
// When a play happened, as a sortable string: the date, then BGStats' play
// time, then the moment it was entered in BGStats. The play time is often one
// default shared by a whole evening, so the entry time is what puts the
// games of one night in the order they were played.
function playOrderKey(p) {
  return `${p.date || ''}|${p.t || ''}|${p.e || ''}`;
}
// oldest first (swap the arguments for newest first)
// Dates the European way, day/month/year (the user, 8 Dec 2026: "8/12/2026").
// Takes "2026-12-08", "2026-12-08 21:30:00", a Date or a timestamp.
function _dateParts(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) { const [y, m, d] = v.slice(0, 10).split('-').map(Number); return { y, m, d }; }
  const dt = v instanceof Date ? v : new Date(typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v);
  return isNaN(dt) ? null : { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
}
function fmtDMY(v) { const p = _dateParts(v); return p ? `${p.d}/${p.m}/${p.y}` : ''; }
function fmtDM(v) { const p = _dateParts(v); return p ? `${p.d}/${p.m}` : ''; }

// Date fields day/month/year (the user, 8 Dec 2026: "I only care in cases
// where there is just numbers"). The browser draws <input type="date"> in its
// own language's order, 12/08/2026 in US English. Where it would put the month
// first, the field's own text is hidden under a d/m/yyyy label; tapping it
// still opens the calendar. iPhones write the month as a word: left alone.
function dmyDateField(inp) {
  if (!inp || inp.dataset.dmy) return;
  inp.dataset.dmy = '1';
  const parent = inp.parentElement;
  if (!parent) return;
  if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
  const txt = document.createElement('span');
  txt.className = 'dmy-txt';
  txt.setAttribute('aria-hidden', 'true');
  inp.insertAdjacentElement('afterend', txt);
  inp.classList.add('dmy-on');
  const place = () => {
    const cs = getComputedStyle(inp);
    txt.style.left = `${inp.offsetLeft + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.borderLeftWidth) || 0)}px`;
    txt.style.top = `${inp.offsetTop}px`;
    txt.style.height = `${inp.offsetHeight}px`;
    txt.style.fontSize = cs.fontSize;
  };
  const show = () => { txt.textContent = inp.value ? fmtDMY(inp.value) : 'dd/mm/yyyy'; txt.classList.toggle('empty', !inp.value); place(); };
  inp.addEventListener('input', show);
  inp.addEventListener('change', show);
  inp.addEventListener('blur', show);
  // a field in a part that opens later (Log a play's day) has no place until then
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (inp.offsetHeight) show(); }).observe(inp);
  inp.addEventListener('click', () => { try { if (inp.showPicker) inp.showPicker(); } catch (_) {} });
  requestAnimationFrame(show);
}
(function dmyDateFields() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || typeof Intl === 'undefined') return;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let monthFirst = false;
  try {
    const parts = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(new Date(2026, 11, 8));
    monthFirst = parts.findIndex(x => x.type === 'month') < parts.findIndex(x => x.type === 'day');
  } catch (_) { monthFirst = false; }
  if (ios || !monthFirst) return;
  const scan = (n) => {
    if (n.nodeType !== 1) return;
    if (n.matches('input[type="date"]')) dmyDateField(n);
    n.querySelectorAll('input[type="date"]').forEach(dmyDateField);
  };
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', () => document.querySelectorAll('input.dmy-on').forEach(i => i.dispatchEvent(new Event('blur'))));
})();

function byPlayOrder(a, b) {
  const x = playOrderKey(a), y = playOrderKey(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

// Two logs of the same play? Same day, the same people (one may be missing
// from either copy), and nothing that tells them apart: a score or a result
// that differs, or scenarios that have no word in common. Co-op games without
// scores played twice in an evening look alike, so callers pair each copy
// with one play at most: a second game still counts.
// Words that say how a scenario was played, not which one ("Crossbones,
// Expert" and "Absorbing Man, Expert" are two games).
const SAME_PLAY_SKIP = new Set(['expert', 'standard', 'heroic', 'normal', 'easy', 'medium', 'hard', 'harder', 'beginner',
  'advanced', 'legendary', 'nightmare', 'level', 'mode', 'variant', 'solo', 'campaign', 'scenario', 'mission', 'chapter',
  'map', 'side', 'the', 'and', 'with', 'game']);
function samePlay(a, b) {
  if (!a || !b || a.date !== b.date || !Array.isArray(a.sc) || !Array.isArray(b.sc)) return false;
  if (Math.abs(a.sc.length - b.sc.length) > 1) return false;
  const fold = (x) => String(x == null ? '' : x).trim().toLowerCase();
  if (a.b && b.b) {
    const words = (x) => new Set(fold(x).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !SAME_PLAY_SKIP.has(w)));
    const wa = words(a.b), wb = words(b.b);
    if (wa.size && wb.size && ![...wa].some(w => wb.has(w))) return false;
  }
  const other = new Map(b.sc.map(s => [s.n, s]));
  let both = 0;
  for (const s of a.sc) {
    const t = other.get(s.n);
    if (!t) continue;
    const x = fold(s.s), y = fold(t.s);
    if (x && y && x !== y) return false;
    if (!!s.w !== !!t.w) return false;
    both++;
  }
  return both >= Math.max(1, Math.max(a.sc.length, b.sc.length) - 1);
}

// Keep every game's plays newest first, in true play order within a day.
function _sortPlayHistory() {
  for (const id in PLAY_HISTORY) PLAY_HISTORY[id].sort((a, b) => byPlayOrder(b, a));
}
_sortPlayHistory();
