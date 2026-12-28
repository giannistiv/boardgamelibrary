// ── Scenarios to pick, for games with a fixed set of them (Log a play) ──
// Sky Team's airports and difficulties, The Crew's and Bomb Busters'
// missions, Slay the Spire's bosses and ascensions, Marvel Champions'
// scenarios, Spirit Island's adversaries… are picked from lists instead of
// typed. They're written the way the BG Stats imports write them (the parts
// joined by "／"), which is what each game's board reads: Sky Team's flight
// map, the mission maps (js/progress-boards.js), the ascension ladder, the
// Marvel Champions board and Gauntlet, Spirit Island's ladders, Aeon's End,
// Eternal Decks, Oathsworn's bosses (js/ilioupoli.js).
//
// A game's picker: { fields: [{ key, label, options(vals) → [[value, text, group]],
// optional, show(vals), match(token, value) }], order: keys as written,
// sep: between the parts }. A field with `num` is a word and a number to
// fill in ("Scenario __"), for games whose scenarios are numbered but where
// how many isn't known: those listed, or any whose plays are logged that
// way. Anything the lists don't cover (a variant, the modular sets) is typed
// in the form's "Anything else" box and kept after them.

const SCEN_SEP = '／';
const _scNorm = (s) => String(s || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9+]/g, '');
const _scNums = (word, n, names) => Array.from({ length: n }, (_, i) =>
  [`${word} ${i + 1}`, names && names[i] ? `${i + 1} · ${names[i]}` : String(i + 1)]);

// Played mission by mission: [what the plays call them, how many, the label]
const SCEN_NUMBERED = {
  284083: ['Mission', 50],               // The Crew: The Quest for Planet Nine
  413246: ['Mission', 66],               // Bomb Busters
  429293: ['Chapter', 18],               // The Fellowship of the Ring: Trick-Taking Game (older plays say "Campaign 5")
  291457: ['Scenario', 25],              // Gloomhaven: Jaws of the Lion
  393672: ['Scenario', 20],              // Gloomhaven: Buttons & Bugs
  209778: ['Scenario', 17],              // Magic Maze
  209010: ['Mission', 10],               // Mechs vs. Minions (and its Tutorial)
  339789: ['Adventure', 8],              // Welcome to the Moon
  456440: ['Year', 10],                  // Cozy Stickerville
  266507: ['Game', 12],                  // Clank! Legacy: Acquisitions Incorporated (a campaign of 10 or more)
};
// Numbered, but how many isn't known here: the word, and a number to fill in.
const SCEN_NUMBERED_OPEN = {
  377470: 'Scenario',   // Sail
  253344: 'Episode',    // Cthulhu: Death May Die
  370591: 'Game',       // Dorfromantik: the campaign's game number (the crown on the score sheet)
};
const SCEN_TAKE_TIME = 440540;   // Take Time: "2-3", the folder and the clock
const SCEN_STS_BOSSES = [
  ['Act I', ['Slime Boss', 'The Guardian', 'Hexaghost']],
  ['Act II', ['The Collector', 'Bronze Automaton', 'The Champ']],
  ['Act III', ['Awakened One', 'The Time Eater', 'Donu and Deca']],
  ['Act IV', ['The Heart']],
];
const SCEN_DIFF_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', extreme: 'Extreme' };
// "Mission 5", "Scenario 5", "Chapter 5": BG Stats files don't agree on the word, the number is what counts
const SCEN_NUM = /^(?:mission|scenario|campaign|chapter|adventure|case|episode|quest|year|game)\s*0*(\d{1,3}(?:\.\d+)?)$/i;
// The word a game's plays number their scenarios with, if they do ("Chapter" in "Chapter 4").
function _scWordOf(bggId) {
  const count = {};
  for (const p of ((typeof PLAY_HISTORY !== 'undefined' && PLAY_HISTORY[bggId]) || [])) {
    for (const t of String((p && p.b) || '').split(/\s*[／｜|]\s*/)) {
      const m = t.trim().match(SCEN_NUM);
      if (m) { const w = t.trim().split(/\s+/)[0]; const W = w[0].toUpperCase() + w.slice(1).toLowerCase(); count[W] = (count[W] || 0) + 1; }
    }
  }
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || null;
}
// (its own word only: "Chapter 1" in a game of scenarios is something else, and stays as typed)
const _scNumField = (word) => ({ key: 'm', label: word, num: word });
const _scIsWord = (t, word) => SCEN_NUM.test(t) && t.trim().split(/\s+/)[0].toLowerCase() === word.toLowerCase();

function scenarioPicker(bggId) {
  const id = Number(bggId);
  if (!id) return null;
  // a game with its own board keeps its own lists there (js/game-boards.js)
  const own = typeof gbScenarioPicker === 'function' ? gbScenarioPicker(id) : null;
  if (own) return own;
  const num = SCEN_NUMBERED[id];
  if (num) {
    const [word, n, label] = num;
    const names = typeof PB_NAMES !== 'undefined' ? PB_NAMES[id] : null;
    const extra = id === 209010 ? [['Tutorial', 'Tutorial']] : [];
    return { numbered: word, fields: [{ key: 'm', label: label || word, options: () => [...extra, ..._scNums(word, n, names)],
      match: (t, v) => { const a = t.match(SCEN_NUM), b = v.match(SCEN_NUM); return a && b ? a[1] === b[1] : _scNorm(t) === _scNorm(v); } }] };
  }
  if (typeof SKY_TEAM_BGGID !== 'undefined' && id === SKY_TEAM_BGGID) {
    const cards = typeof SKY_TEAM_AIRPORTS !== 'undefined' ? SKY_TEAM_AIRPORTS : [];
    const code = (s) => String(s).split(/[-–—]/)[0].trim().toUpperCase();
    const rebal = (s) => /rebalanced/i.test(s);
    return { fields: [
      { key: 'airport', label: 'Airport', options: () => {
          const seen = new Set(), out = [];
          for (const a of cards) {
            const v = `${a.code} - ${a.name}`;
            if (seen.has(v)) continue;
            seen.add(v);
            out.push([v, `${a.code} · ${a.name}`, a.exp ? 'Turbulence expansion' : 'Base game']);
          }
          return out;
        },
        match: (t, v) => (code(t) === code(v) || _scNorm(t) === _scNorm(v.split(' - ')[1])) && rebal(t) === rebal(v) },
      { key: 'diff', label: 'Difficulty', options: (vals) => {
          const at = cards.filter(a => vals.airport && `${a.code} - ${a.name}` === vals.airport).map(a => a.diff);
          return (at.length ? at : Object.keys(SCEN_DIFF_NAME)).map(d => [SCEN_DIFF_NAME[d], SCEN_DIFF_NAME[d]]);
        } },
    ] };
  }
  if (typeof SLAY_SPIRE_BGGID !== 'undefined' && id === SLAY_SPIRE_BGGID) {
    return { order: ['asc', 'boss'], fields: [
      { key: 'boss', label: 'Boss', options: () => SCEN_STS_BOSSES.flatMap(([act, bosses]) => bosses.map(b => [`${act} - ${b}`, b, act])) },
      { key: 'asc', label: 'Ascension', optional: true, options: () => _scNums('Ascension', typeof SLAY_SPIRE_ASCENSIONS !== 'undefined' ? SLAY_SPIRE_ASCENSIONS : 10) },
    ] };
  }
  if (typeof MC_BGGID !== 'undefined' && id === MC_BGGID && typeof MC_PRODUCTS !== 'undefined') {
    return { order: ['diff', 'scen'], fields: [
      { key: 'scen', label: 'Scenario', options: () => MC_PRODUCTS.flatMap(p => p.scenarios.map(s => [s.name, s.name, p.name])) },
      { key: 'diff', label: 'Difficulty', optional: true, none: 'Standard', options: () => [['Expert', 'Expert']] },
    ] };
  }
  if (typeof SI_BGGID !== 'undefined' && id === SI_BGGID) {
    return { fields: [
      { key: 'adv', label: 'Adversary', optional: true, options: () => SI_ADVERSARIES.map(a => [a.name, a.name]),
        match: (t, v) => { const a = SI_ADVERSARIES.find(x => x.name === v); return [v, ...((a && a.m) || [])].some(k => _scNorm(k) === _scNorm(t)); } },
      { key: 'lvl', label: 'Level', show: (vals) => !!vals.adv, options: () => Array.from({ length: 7 }, (_, i) => [`Level ${i}`, String(i)]) },
      { key: 'scen', label: 'Scenario', optional: true, options: () => SI_SCENARIOS.map(s => [s.name, s.name]) },
    ] };
  }
  const mu = typeof _muLineFor === 'function' ? _muLineFor(id) : null;
  if (mu) {
    return { fields: [
      { key: 'vil', label: 'Villain', options: () => mu.villains.map(v => [v.name, v.name, v.box]),
        match: (t, v) => typeof _muCanon === 'function' ? _muCanon(t) === _muCanon(v) : _scNorm(t) === _scNorm(v) },
      { key: 'diff', label: 'Challenge', optional: true, none: 'Normal', options: () => [['Moderate', 'Moderate'], ['Heroic', 'Heroic']] },
    ] };
  }
  if (typeof _isAeonsEnd === 'function' && id !== AE_LEGACY_BGGID && _isAeonsEnd(id) && typeof AE_NEMESES !== 'undefined') {
    return { fields: [{ key: 'nem', label: 'Nemesis', options: () => AE_NEMESES.map(n => [n.n, n.n, n.x]) }] };
  }
  if (typeof ED_BGGID !== 'undefined' && id === ED_BGGID) {
    return { fields: [
      { key: 'diff', label: 'Difficulty', options: () => ED_DIFFS.map(d => [d, d]) },
      { key: 'stage', label: 'Stage', options: () => ED_STAGES.flatMap(s => [[`Stage ${s.id}`, `${s.id} · ${s.name}`], [`Stage ${s.id}+`, `${s.id}+ · ${s.name}`]]) },
    ] };
  }
  if (typeof CNCR_BGGID !== 'undefined' && id === CNCR_BGGID) {
    // "Tal'Dorei／Mission 2A": the campaign's map and where on it (js/cncr-campaign.js)
    return { fields: [
      { key: 'camp', label: 'Campaign', options: () => CR_MAPS.map(m => [m.name, `${m.num} · ${m.name}`]) },
      { key: 'm', label: 'Mission', options: (vals) => (CR_MAPS.find(m => m.name === vals.camp) || { missions: [] }).missions.map(x => [`Mission ${x.n}`, `${x.n} · ${x.place}: ${x.title}`]) },
    ] };
  }
  if (typeof mrChapterOptions === 'function' && (id === MR_BGGID || id === MRC_BGGID)) {
    // a campaign chapter, for the plays that are one (js/mini-rogue-campaign.js): "Chapter 8"
    return { fields: [{ key: 'm', label: 'Campaign chapter', optional: true, none: 'Not a campaign game', options: () => mrChapterOptions(id),
      match: (t, v) => { const a = t.match(SCEN_NUM), b = v.match(SCEN_NUM); return !!(a && b && a[1] === b[1] && /^chapter/i.test(t)); } }] };
  }
  if (typeof DCC_BGGID !== 'undefined' && id === DCC_BGGID) {
    // "Floor 2／Normal" in a campaign, "Floor 2／Arcade／Normal" for a one-off (js/dcc-campaign.js)
    return { fields: [
      { key: 'f', label: 'Floor', options: () => Array.from({ length: DCC_MAX_FLOORS }, (_, i) => [`Floor ${i + 1}`, _dcFloorName(i + 1)]) },
      { key: 'mode', label: 'Mode', optional: true, none: 'Campaign', options: () => [['Arcade', 'Arcade']] },
      { key: 'diff', label: 'Difficulty', optional: true, options: () => DCC_DIFFS.map(d => [d.name, d.name]) },
    ] };
  }
  if (typeof BOTC_BGGID !== 'undefined' && id === BOTC_BGGID) {
    // the script: "Trouble Brewing" (the Town Square tab reads it, js/botc.js); another one goes in "Anything else"
    return { fields: [{ key: 'script', label: 'Script', optional: true, none: 'Another script', options: () => BOTC_SCRIPTS.filter(s => s[0] !== 'all').map(s => [s[1], s[1]]) }] };
  }
  if (typeof TOY_BGGID !== 'undefined' && id === TOY_BGGID) {
    // "Castle Field", or "Castle Field／No special bases" (js/toy-battle.js); the dice pick one
    return { fields: [
      { key: 'map', label: 'Terrain', random: () => toyRandomTerrain().name, options: () => TOY_TERRAINS.map(t => [t.name, t.name]),
        preview: (v) => { const t = TOY_TERRAINS.find(x => x.name === v); return t ? `images/toybattle/${t.k}.jpg` : ''; } },
      { key: 'sb', label: 'Special bases', optional: true, none: 'With their effects', options: () => [[TOY_NO_BASES, 'Without (first games)']] },
    ] };
  }
  if (typeof DTM_BGGID !== 'undefined' && id === DTM_BGGID) {
    // "Ock Knocks Knox／Doctor Octopus": the Missions tab reads both (js/dtm-missions.js)
    return { fields: [
      { key: 'm', label: 'Mission', options: () => DTM_MISSIONS.map(m => [m.name, m.name, `Level ${m.lvl}: ${DTM_LEVELS[m.lvl][0]}`]) },
      { key: 'boss', label: 'Villain', optional: true, options: (vals) => { const m = DTM_MISSIONS.find(x => x.name === vals.m); const b = m && _dtmBoss(m); return b ? [[b, b]] : []; } },
    ] };
  }
  if (id === SCEN_TAKE_TIME) {
    const n = (k) => Array.from({ length: k }, (_, i) => [String(i + 1), String(i + 1)]);
    return { sep: '-', fields: [{ key: 'f', label: 'Folder', options: () => n(10) }, { key: 'c', label: 'Clock', options: () => n(4) }] };
  }
  if (SCEN_NUMBERED_OPEN[id]) return { numbered: SCEN_NUMBERED_OPEN[id], fields: [_scNumField(SCEN_NUMBERED_OPEN[id])] };
  if (typeof OATHSWORN_BGGID !== 'undefined' && id === OATHSWORN_BGGID) {
    // "Chapter 7 - Boss": the Ilioupoli tab gathers the bosses from these
    return { sep: ' - ', fields: [
      { key: 'ch', label: 'Chapter', options: () => _scNums('Chapter', 21) },
      { key: 'boss', label: 'Boss', optional: true, options: () => (typeof _oathswornBosses === 'function' ? _oathswornBosses() : []).map(b => [b, b]) },
    ] };
  }
  // any other game whose plays number their scenarios (not Rove: its campaign has its own "1.2a")
  const word = typeof ROVE_IDS !== 'undefined' && ROVE_IDS.has(id) ? null : _scWordOf(id);
  return word ? { numbered: word, fields: [_scNumField(word)] } : null;
}

// A play's scenario text → what each list has picked, and what's left over.
function scenarioParse(cfg, text) {
  const vals = {};
  let toks = String(text || '').split(/\s*[／｜|]\s*/).map(t => t.trim()).filter(Boolean);
  if (cfg.sep === ' - ') toks = toks.flatMap(t => t.split(/\s+-\s+/));
  if (cfg.sep === '-') toks = toks.flatMap(t => (/^\d+\s*-\s*\d+$/.test(t) ? t.split(/\s*-\s*/) : [t]));
  for (const f of cfg.fields) {
    if (f.num) {
      const i = toks.findIndex(t => _scIsWord(t, f.num));
      if (i >= 0) { vals[f.key] = `${f.num} ${toks[i].match(SCEN_NUM)[1]}`; toks.splice(i, 1); }
      continue;
    }
    const opts = f.options(vals);
    const i = toks.findIndex(t => opts.some(([v]) => (f.match ? f.match(t, v) : _scNorm(t) === _scNorm(v))));
    if (i < 0) continue;
    const opt = opts.find(([v]) => (f.match ? f.match(toks[i], v) : _scNorm(toks[i]) === _scNorm(v)));
    vals[f.key] = opt[0];
    toks.splice(i, 1);
  }
  return { vals, rest: toks.join(SCEN_SEP) };
}
// …and back: the picks in the game's order, then anything typed.
function scenarioCompose(cfg, vals, rest) {
  const keys = cfg.order || cfg.fields.map(f => f.key);
  const shown = new Set(cfg.fields.filter(f => !f.show || f.show(vals)).map(f => f.key));
  const parts = keys.filter(k => shown.has(k) && vals[k]).map(k => vals[k]);
  const main = parts.join(cfg.sep || SCEN_SEP);
  return [main, String(rest || '').trim()].filter(Boolean).join(SCEN_SEP);
}
// What's missing before the play can be saved (a list that isn't optional).
function scenarioMissing(cfg, vals) {
  const f = cfg.fields.find(x => !x.optional && (!x.show || x.show(vals)) && !vals[x.key]);
  return f ? f.label : '';
}

// A new log of a game played mission by mission: the next one. The mission
// after the furthest you've won, or the one you last lost, if that's later.
function scenarioGuess(bggId, me) {
  const cfg = scenarioPicker(bggId);
  if (!cfg || !cfg.numbered || !me) return null;
  // Welcome to the Moon: every Adventure has a winner, so the next is the one after your last
  if (typeof moonNextAdventure === 'function' && Number(bggId) === MOON_BGGID) return { m: `Adventure ${moonNextAdventure(me)}` };
  // a game nobody wins (Dorfromantik's campaign): the one after your last
  if (typeof isNoResultGame === 'function' && isNoResultGame(bggId)) {
    const re = new RegExp(`(?:^|／)\\s*${cfg.numbered}\\s*0*(\\d+)`, 'i');
    const last = ((typeof PLAY_HISTORY !== 'undefined' && PLAY_HISTORY[bggId]) || [])
      .filter(p => p && Array.isArray(p.sc) && p.sc.some(s => s.n === me) && re.test(p.b || ''))
      .sort((a, b) => ((b.t || b.date) + (b.e || '')).localeCompare((a.t || a.date) + (a.e || '')))[0];
    return { m: `${cfg.numbered} ${last ? Number((last.b.match(re) || [])[1]) + 1 : 1}` };
  }
  const plays = ((typeof PLAY_HISTORY !== 'undefined' && PLAY_HISTORY[bggId]) || [])
    .filter(p => p && Array.isArray(p.sc) && p.sc.some(s => s.n === me));
  const re = cfg.fields[0].num ? new RegExp(`(?:^|／)\\s*${cfg.numbered}\\s*0*(\\d+)`, 'i') : /(?:mission|scenario|campaign|chapter|adventure|case|episode|quest|year)\s*(\d+)/i;
  let won = 0, last = null;
  for (const p of plays) {
    const m = String(p.b || '').match(re);
    if (!m) continue;
    const n = Number(m[1]);
    if (p.sc.some(s => s.w)) won = Math.max(won, n);
    const when = (p.t || p.date) + (p.e || '');
    if (!last || when > last.when) last = { n, won: p.sc.some(s => s.w), when };
  }
  const next = last && !last.won && last.n > won ? last.n : won + 1;
  if (cfg.fields[0].num) return { m: `${cfg.numbered} ${next}` };
  const opt = cfg.fields[0].options({}).find(([v]) => v === `${cfg.numbered} ${next}`);
  return opt ? { m: opt[0] } : null;
}
