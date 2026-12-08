// ── Dungeon Crawler Carl: Unstoppable (the Campaign tab on its game page) ──
// The campaign sheet, kept in Firebase (dcc/camps/{id}): a party of one or two
// crawlers going down the World Dungeon a floor at a time. Each game is one
// floor. Its achievements (the floor mat's list, each once in the campaign)
// count even in a defeat; going down the stairs adds the XP for the bosses
// defeated and quests completed. Both go into that floor's score and the
// spendable XP, which buys the permanent benefits on the back of the sheet. A
// defeat is a mark in the floor's defeats box (−3 at the end) and the same
// floor again. The campaign score: the floor scores, less 3 a defeat, plus the
// difficulty's XP. Race and class are filled in once the 2nd Floor is done.
// Each game is logged as a play ("Floor 2／Normal") and offered to BG Stats.
//
// Arcade runs (dcc/arcade/{id}) are one-off games of any floor: a won run
// scores its XP × 100, and the best are listed.
//
// From Renegade's rulebook (Unstoppable_DCC_Rulebook_WEB.pdf) and the Crawler
// Chaos rules sheet. The floor mats' achievements, the benefits on side B of
// the campaign sheet and the race, class and character card names weren't in
// either: they're typed as they're met and offered again from then on (in
// any campaign or run), until they're added here (DCC_ACHIEVEMENTS, DCC_BENEFITS).

const DCC_BGGID = 459928;
const DCC_CC_BGGID = 469120;   // Crawler Chaos: Katia, Imani, Prepotente, Archie, build your own, 8 races and 8 classes
const DCC_FLOORS = 3;          // the core box's floors (The Iron Tangle adds the 4th)
const DCC_MAX_FLOORS = 9;      // the campaign sheet's floor boxes
const DCC_ARCADE = '__arcade'; // _dcId when the Arcade runs are open

const DCC_CRAWLERS = [
  { id: 'carl', name: 'Carl', color: '#c98a3a', blurb: 'The core box. A good first pick.' },
  { id: 'donut', name: 'Princess Donut', color: '#b065c9', blurb: 'The core box. Carl’s cat, and the second crawler for two players.' },
  { id: 'katia', name: 'Katia', color: '#4f8fb0', x: DCC_CC_BGGID, blurb: 'Crawler Chaos: the durable one.' },
  { id: 'imani', name: 'Imani', color: '#2fa58a', x: DCC_CC_BGGID, blurb: 'Crawler Chaos: the supportive one.' },
  { id: 'prepotente', name: 'Prepotente', color: '#8f8f3c', x: DCC_CC_BGGID, blurb: 'Crawler Chaos: spell-slinging.' },
  { id: 'archie', name: 'Archie', color: '#c8463a', x: DCC_CC_BGGID, blurb: 'Crawler Chaos: a nimble brawler.' },
  { id: 'own', name: 'Your own crawler', color: '#7f8c99', x: DCC_CC_BGGID, own: true,
    blurb: 'Crawler Chaos: build your own from any three level 0 character cards, as its rules sheet says.' },
];
const DCC_DIFFS = [
  { id: 'normal', name: 'Normal', xp: 1, skip: 'green' },
  { id: 'hard', name: 'Hard', xp: 5, skip: 'yellow' },
  { id: 'expert', name: 'Expert', xp: 10, skip: 'red' },
  { id: 'unbeatable', name: 'Unbeatable', xp: 20, skip: 'red', more: ', and each level up to levels 3–6 advances the danger marker 1' },
];
// Arcade's own achievements, once each, on top of the floor's.
const DCC_BONUS = [
  { id: 'stranger', name: 'Stranger Danger', xp: 1, text: 'End with 6+ different stat symbols in your deck.' },
  { id: 'dungeonpreneur', name: 'Dungeonpreneur', xp: 1, text: 'End with upgrades worth 50+ total gold in your deck.' },
  { id: 'rodeo', name: 'Not My First Rodeo', xp: 2, text: 'End with no level-1 or level-2 cards in your deck.' },
  { id: 'lazarus', name: 'Lazarus', xp: 2, text: 'Survive an instance of 6+ damage from a threat.' },
  { id: 'unstoppable', name: 'Unstoppable', xp: 3, text: 'After you go down the stairs, level up twice more before the turn is over (past level 6 too).' },
];
// The floor mats' achievements, floor → [{ name, xp }], and the benefits on
// side B of the campaign sheet, [{ name, cost, max1, max2 }] (max: the
// circles, for 1 and 2 players): none in yet, typed in the app meanwhile.
const DCC_ACHIEVEMENTS = {};
const DCC_BENEFITS = [];
// Races and classes seen in the rulebook's pictures; the rest are typed.
const DCC_RACES_SEEN = ['Cat', 'Dromedarian', 'Igneous'];
const DCC_CLASSES_SEEN = ['Compensated Anarchist', 'Former Child Actor', 'Prizefighter'];
// The deck list as the campaign sheet prints it: the 8 common cards, the 3
// starting character cards, 3 blanks for cards added, the signature cards.
const DCC_DECK = [
  ...Array.from({ length: 6 }, () => ({ name: 'Strike' })), { name: 'New Achievement!' }, { name: 'Rest' },
  { ph: 'Character Card A', k: 'char' }, { ph: 'Character Card B', k: 'char' }, { ph: 'Character Card C', k: 'char' },
  { ph: 'A card added', k: 'add' }, { ph: 'A card added', k: 'add' }, { ph: 'A card added', k: 'add' },
  { ph: 'Signature Card (level 1)', k: 'sig' }, { ph: 'Signature Card (level 2)', k: 'sig' },
];
const DCC_RESET = ['Retrieve every card eliminated from play.', 'Take the upgrades out of the sleeves, back into the upgrade deck.',
  'Reset your starting deck to the deck list on the Crawlers tab (a benefit may have just changed it).',
  'Take the other cores out of their sleeves, back into the core decks, and the sleeved threats back into the floor decks.',
  'Gold and damage tokens back to the supply.'];

let _dcCamps = null;          // dcc/camps: {id: campaign}
let _dcRuns = null;           // dcc/arcade: {id: run}
let _dcSrc = {};              // id → the store it lives in ('main' | 'spare', see fbWrite)
let _dcId = null;             // the campaign open, DCC_ARCADE, or null
let _dcTab = 'camp';          // 'camp' | 'crawlers' | 'xp' | 'notes'
let _dcDraft = null;          // the start form, while it's open
let _dcRes = null;            // the floor's result being filled in on this phone
let _dcArc = null;            // the Arcade run being filled in on this phone
let _dcBuy = null;            // the benefit being typed in, on the XP tab
let _dcPanel = null;
let _dcSaveTimers = {};
let _dcPlaysStale = false;    // a play was logged: the Plays tab is drawn again when opened
const _dcLogging = new Set(); // what's being logged on this phone

const _dcMe = () => (typeof _navPlayer === 'function' ? _navPlayer() : null);
const _dcCanon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
const _dcSame = (a, b) => !!a && !!b && _dcCanon(a) === _dcCanon(b);
const _dcList = (v) => (Array.isArray(v) ? v : Object.values(v || {})).filter(x => x !== null && x !== undefined && x !== '');
const _dcSlug = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
const _dcInt = (v, max = 999) => Math.max(0, Math.min(max, parseInt(v, 10) || 0));
const _dcOrd = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const _dcFloorName = (n) => `${_dcOrd(Number(n) || 1)} Floor`;
const _dcDiff = (id) => DCC_DIFFS.find(d => d.id === id) || DCC_DIFFS[0];
const _dcCrawler = (id) => DCC_CRAWLERS.find(x => x.id === id) || DCC_CRAWLERS[0];
const _dcWho = (p) => (p && p.crawler === 'own' ? (p.own || 'Own crawler') : _dcCrawler(p && p.crawler).name);
const _dcSeats = (c) => ['p1', 'p2'].filter(k => c && c.party && c.party[k]).map(k => ({ k, ...c.party[k] }));
const _dcPartyText = (c) => _dcSeats(c).map(_dcWho).join(' & ') || 'No crawler yet';
const _dcFloors = (c) => Math.max(1, Math.min(DCC_MAX_FLOORS, Number(c && c.floors) || DCC_FLOORS));
const _dcAt = (c) => Math.max(1, Number(c && c.at) || 1);
const _dcFmt = (n) => Number(n || 0).toLocaleString('en-US');
const _dcSigned = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');
function _dcDate(v) {
  if (!v) return '';
  return new Date(Number(v)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
// The party's players, and whoever started it: the ones who fill it in.
function _dcCanEdit(c) {
  const me = _dcMe();
  if (!me || !c) return false;
  const names = _dcSeats(c).map(p => p.n).filter(Boolean);
  return !names.length || names.some(n => _dcSame(n, me)) || _dcSame(c.by, me);
}
const _dcMine = (c) => _dcSeats(c).some(p => _dcSame(p.n, _dcMe()));

// ── What the sheet adds up to ──
// floors: n → { score, defeats, won }; done: the achievements completed
// (slug → { name, xp, floor, at }); xp: what's left to spend; score: the
// campaign score as it stands.
function _dcTally(c) {
  const floors = {}, done = new Map();
  let earned = 0, defeats = 0;
  for (const l of Object.values((c && c.log) || {}).filter(Boolean).sort((a, b) => a.at - b.at)) {
    const f = floors[l.floor] = floors[l.floor] || { score: 0, defeats: 0, won: 0 };
    let xp = 0;
    for (const a of _dcList(l.ach)) { xp += Number(a.xp) || 0; done.set(_dcSlug(a.name), { name: a.name, xp: Number(a.xp) || 0, floor: l.floor, at: l.at }); }
    if (l.won) { xp += Number(l.boss) || 0; f.won = l.at; } else { f.defeats++; defeats++; }
    f.score += xp;
    earned += xp;
  }
  const spent = Object.values((c && c.buy) || {}).reduce((s, b) => s + (Number(b && b.cost) || 0) * (Number(b && b.n) || 0), 0);
  const floorSum = Object.values(floors).reduce((s, f) => s + f.score, 0);
  const diffXp = _dcDiff(c && c.diff).xp;
  return { floors, done, earned, spent, xp: earned - spent, defeats, floorSum, diffXp, score: floorSum - 3 * defeats + diffXp };
}
// The XP one game brought: its achievements, and the bosses and quests if it was won.
const _dcGameXp = (l) => _dcList(l && l.ach).reduce((s, a) => s + (Number(a.xp) || 0), 0) + (l && l.won ? Number(l.boss) || 0 : 0);

// What the campaigns and runs have met so far, offered again: a floor's
// achievements, the benefits, races, classes and card names.
function _dcAllSeats() {
  return [...Object.values(_dcCamps || {}).flatMap(c => Object.values((c && c.party) || {})),
    ...Object.values(_dcRuns || {}).flatMap(r => _dcList(r && r.players))].filter(p => p && typeof p === 'object');
}
function _dcKnownAch(floor) {
  const out = new Map();
  const add = (a) => { if (a && a.name && !out.has(_dcSlug(a.name))) out.set(_dcSlug(a.name), { name: String(a.name), xp: Number(a.xp) || 0 }); };
  (DCC_ACHIEVEMENTS[floor] || []).forEach(add);
  for (const c of Object.values(_dcCamps || {})) for (const l of Object.values((c && c.log) || {})) if (l && Number(l.floor) === Number(floor)) _dcList(l.ach).forEach(add);
  for (const r of Object.values(_dcRuns || {})) if (r && Number(r.floor) === Number(floor)) _dcList(r.ach).forEach(add);
  return [...out.values()];
}
function _dcKnownBenefits(c) {
  const out = new Map(), two = _dcSeats(c).length > 1;
  for (const b of DCC_BENEFITS) out.set(_dcSlug(b.name), { name: b.name, cost: b.cost, max: (two ? b.max2 : b.max1) || 0 });
  for (const x of Object.values(_dcCamps || {})) for (const b of Object.values((x && x.buy) || {})) {
    if (b && b.name && !out.has(_dcSlug(b.name))) out.set(_dcSlug(b.name), { name: b.name, cost: Number(b.cost) || 0, max: Number(b.max) || 0 });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function _dcSeen(kind) {
  if (kind === 'race' || kind === 'cls') {
    const out = new Set(kind === 'race' ? DCC_RACES_SEEN : DCC_CLASSES_SEEN);
    for (const p of _dcAllSeats()) if (p[kind]) out.add(String(p[kind]));
    return [...out].sort((a, b) => a.localeCompare(b));
  }
  if (kind === 'ben') return _dcKnownBenefits(_dcCamps && _dcCamps[_dcId]).map(b => b.name);
  // card names: a crawler's character cards ("card:carl"), or any card typed in the deck lists
  const char = kind.startsWith('card:') ? kind.slice(5) : null;
  const out = new Set();
  for (const p of _dcAllSeats()) {
    if (char && p.crawler !== char) continue;
    DCC_DECK.forEach((row, i) => { const v = (((p.deck || {})[`r${i}`]) || {}).name; if (v && (char ? row.k === 'char' : row.k !== 'char')) out.add(String(v)); });
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

async function _dcLoad(force) {
  if (force || !_dcCamps) {
    const { main, spare } = await fbReadBoth('dcc');
    _dcCamps = {};
    _dcRuns = {};
    _dcSrc = {};
    for (const [store, data] of [['spare', spare], ['main', main]]) {
      for (const [kind, into] of [['camps', _dcCamps], ['arcade', _dcRuns]]) {
        const d = (data && data[kind]) || {};
        for (const id in d) if (d[id] && typeof d[id] === 'object') { into[id] = d[id]; _dcSrc[id] = store; }
      }
    }
  }
  if (_dcId && _dcId !== DCC_ARCADE && !_dcCamps[_dcId]) _dcId = null;
}
// Some fields of the campaign: {path: value}, path relative to it; null removes.
async function _dcPatch(updates, id = _dcId) {
  const c = _dcCamps[id];
  if (!c) return;
  for (const [path, v] of Object.entries(updates)) _dcSetAt(c, path.split('/'), v);
  c.updated = Date.now();
  try {
    await fbWrite(`dcc/camps/${id}`, 'PATCH', { ...updates, updated: c.updated }, _dcSrc[id]);
  } catch (e) {
    console.warn('Dungeon Crawler Carl campaign: not saved', e);
    _dcToast('Not saved. Check the connection and try again.');
  }
}
function _dcSetAt(o, parts, v) {
  for (const k of parts.slice(0, -1)) o = (o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {});
  const last = parts[parts.length - 1];
  if (v === null || v === undefined) delete o[last]; else o[last] = v;
}
// A message under the campaign; it stays its time even if the tab is drawn again meanwhile.
let _dcSaid = null;   // { msg, ok, until }
function _dcToast(msg, ok) {
  _dcSaid = { msg, ok: !!ok, until: Date.now() + 7000 };
  _dcShowSaid();
}
function _dcShowSaid() {
  const el = _dcPanel && _dcPanel.querySelector('.rv-toast');
  if (!el || !_dcSaid || Date.now() >= _dcSaid.until) return;
  el.textContent = _dcSaid.msg;
  el.classList.toggle('ok', _dcSaid.ok);
  el.hidden = false;
  clearTimeout(_dcShowSaid.t);
  _dcShowSaid.t = setTimeout(() => { const e = _dcPanel && _dcPanel.querySelector('.rv-toast'); if (e) e.hidden = true; }, _dcSaid.until - Date.now());
}

// ── Where a campaign stands ──
function _dcState(c) {
  if (c.status === 'won') return `complete: ${_dcTally(c).score} points`;
  if (c.status === 'stopped') return `stopped ${_dcDate(c.stopped)}`;
  return `${c.playing ? 'on' : 'up next:'} the ${_dcFloorName(_dcAt(c))}`;
}
// For Play → Campaigns: { pct, text, done }.
function dcSummary(c) {
  const done = c.status === 'won';
  const pct = done ? 100 : Math.min(95, Math.round((_dcAt(c) - 1) / _dcFloors(c) * 100));
  return { pct, text: `${_dcPartyText(c)} · ${_dcState(c)}`, done };
}
// The campaigns, for the tab: the viewer's first, then the latest.
function _dcIds() {
  return Object.keys(_dcCamps || {})
    .sort((a, b) => { const A = _dcCamps[a], B = _dcCamps[b]; return (_dcMine(B) - _dcMine(A)) || ((B.updated || 0) - (A.updated || 0)); });
}
// Arcade runs: the best won ones, and the latest of all.
const _dcRunList = () => Object.entries(_dcRuns || {}).map(([id, r]) => ({ id, ...r }));
const _dcBest = () => _dcRunList().filter(r => r.won && r.score > 0).sort((a, b) => (b.score - a.score) || (a.at - b.at));

// ── rendering ──
function buildDcCampaignHtml(game) {
  if (!game || Number(game.bggId) !== DCC_BGGID) return '';
  return `<div class="rv cr dc" data-dc><div class="rv-loading">Opening the campaigns…</div></div>`;
}

function wireDcCampaign(content) {
  const panel = content.querySelector('[data-dc]');
  if (!panel) return;
  _dcPanel = panel;
  _dcLoad(true).then(() => _dcRender(panel)).catch(e => {
    panel.innerHTML = `<div class="rv-loading">The campaigns couldn't be loaded. Try again in a moment.</div>`;
    console.warn('Dungeon Crawler Carl campaign:', e);
  });
  panel.addEventListener('click', (ev) => _dcClick(panel, ev));
  panel.addEventListener('input', (ev) => _dcInput(panel, ev));
  // a play logged since the page opened: its Plays tab drawn again
  const tabs = content.querySelector('.gm-tabs');
  if (tabs) tabs.addEventListener('click', (ev) => {
    const t = ev.target.closest('.gm-tab');
    if (!t || t.dataset.tab !== 'plays' || !_dcPlaysStale) return;
    _dcPlaysStale = false;
    _modalTab = 'plays';
    _modalTabFor = DCC_BGGID;
    openModal(findGameByBggId(DCC_BGGID));
  });
}

function _dcTabsHtml() {
  const esc = _escapeHtml;
  const ids = _dcIds();
  const tab = (id) => {
    const c = _dcCamps[id], first = _dcSeats(c)[0];
    return `<button type="button" class="cr-camp${id === _dcId ? ' on' : ''}${c.status ? ` ended ${c.status}` : ''}" data-dc-camp="${esc(id)}" style="--cr-c:${esc(_dcCrawler(first && first.crawler).color)}" aria-expanded="${id === _dcId}">
      <b>${esc(c.name || `${_dcPartyText(c)}'s campaign`)}</b>
      <span>${esc(_dcPartyText(c))} · ${esc(_dcState(c))}</span>
      <span class="cr-camp-who">${esc(_dcSeats(c).map(p => p.n).filter(Boolean).join(', ') || '?')}</span></button>`;
  };
  const active = ids.filter(id => !_dcCamps[id].status), ended = ids.filter(id => _dcCamps[id].status);
  const isNew = !_dcId && !!_dcDraft, best = _dcBest()[0];
  return `<div class="cr-camps">${active.map(tab).join('')}
      <button type="button" class="cr-camp cr-camp-new${isNew ? ' on' : ''}" data-dc-camp="__new" aria-expanded="${isNew}"><b>+ A new campaign</b><span>One or two crawlers, floor by floor</span></button>
      <button type="button" class="cr-camp dc-camp-arc${_dcId === DCC_ARCADE ? ' on' : ''}" data-dc-camp="${DCC_ARCADE}" aria-expanded="${_dcId === DCC_ARCADE}"><b>Arcade runs</b><span>${best ? `Best: ${_dcFmt(best.score)} on the ${esc(_dcFloorName(best.floor))}` : 'Any floor, one game: the high scores'}</span></button></div>
    ${ended.length ? `<div class="rv-sub">Stopped and finished</div><div class="cr-camps">${ended.map(tab).join('')}</div>` : ''}
    ${!_dcId && !_dcDraft && ids.length ? '<div class="rv-hint cr-camps-hint">Tap a campaign to open it.</div>' : ''}`;
}

function _dcRender(panel) {
  const esc = _escapeHtml;
  _dcPanel = panel;
  if (_dcId === DCC_ARCADE) {
    panel.innerHTML = `${_dcTabsHtml()}${_dcArcadeHtml()}<div class="rv-toast" hidden></div>${_dcCreditHtml()}`;
    _dcWire(panel);
    _dcShowSaid();
    return;
  }
  const c = _dcId && _dcCamps[_dcId];
  if (!c) {
    panel.innerHTML = `${_dcTabsHtml()}${_dcDraft ? _dcStartHtml() : ''}<div class="rv-toast" hidden></div>${_dcCreditHtml()}`;
    _dcWire(panel);
    _dcShowSaid();
    return;
  }
  const edit = _dcCanEdit(c);
  const first = _dcSeats(c)[0];
  const T = _dcTally(c);
  const tabs = [['camp', 'Campaign'], ['crawlers', 'Crawlers'], ['xp', `XP${T.xp ? ` <span class="gm-tab-n">${T.xp}</span>` : ''}`], ['notes', 'Notes']];
  const body = { camp: _dcCampHtml, crawlers: _dcCrawlersHtml, xp: _dcXpHtml, notes: _dcNotesHtml }[_dcTab](c, edit);
  panel.innerHTML = `
    ${_dcTabsHtml()}
    <div class="cr-open" style="--cr-m:${esc(_dcCrawler(first && first.crawler).color)}">
    <div class="rv-head">
      <input class="rv-party" data-dc-text="name" value="${esc(c.name || '')}" placeholder="Party name" ${edit ? '' : 'readonly'} aria-label="Party name">
    </div>
    <div class="cr-sub">${esc(_dcPartyText(c))} · ${esc(_dcSeats(c).map(p => p.n).filter(Boolean).join(' & ') || '?')} · <b>${esc(_dcDiff(c.diff).name)}</b></div>
    ${edit ? '' : `<div class="rv-ro">${_dcMe() ? 'Only its players can fill in this campaign.' : 'Log in to fill in the campaign.'}</div>`}
    <div class="rv-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" class="rv-tab${_dcTab === k ? ' on' : ''}" data-dc-tab="${k}">${l}</button>`).join('')}</div>
    <div class="rv-body${edit ? '' : ' rv-readonly'}">${body}</div>
    </div>
    <div class="rv-toast" hidden></div>
    ${_dcCreditHtml()}`;
  _dcWire(panel);
  _dcShowSaid();
}
function _dcCreditHtml() {
  return `<div class="rv-credit">From Renegade's rulebook and the Crawler Chaos rules sheet. The floor mats' achievements, the benefits on the back of the campaign sheet, and the race, class and card names are typed as you meet them, then offered again.</div>`;
}

// The player names: typed, with the names the app knows offered; the races,
// classes, cards and benefits met so far, offered the same way.
function _dcWire(panel) {
  if (typeof comboAttach !== 'function') return;
  const names = () => {
    const top = [...new Set([...(_dcMe() ? [_dcMe()] : []), ...(typeof ILIOUPOLI_MEMBERS !== 'undefined' ? ILIOUPOLI_MEMBERS : [])])];
    return [...top, ...[...(typeof _knownPlayerNames === 'function' ? _knownPlayerNames() : [])].filter(n => !top.includes(n)).sort()];
  };
  panel.querySelectorAll('input[data-dc-who]').forEach(inp => {
    comboAttach(inp, { options: names, onPick: (v) => { inp.value = v; _dcTyped(panel, inp); }, max: 80 });
  });
  panel.querySelectorAll('input[data-dc-combo]').forEach(inp => {
    comboAttach(inp, { options: () => _dcSeen(inp.dataset.dcCombo), onPick: (v) => { inp.value = v; _dcTyped(panel, inp, true); }, max: 80 });
  });
}
function _dcClean(v, max = 40) { return String(v || '').trim().replace(/\s+/g, ' ').slice(0, max); }

// The crawlers as buttons, in their colours; taken: the other player's.
function _dcCrawlerPicks(attr, on, taken) {
  const esc = _escapeHtml;
  return `<div class="cr-seg cr-seg-sm dc-crawlers">${DCC_CRAWLERS.map(x => {
    const no = taken && taken === x.id && !x.own;
    return `<button type="button" class="cr-seg-b${on === x.id ? ' on' : ''}" ${attr}="${x.id}" style="--cr-c:${esc(x.color)}"${no ? ' disabled' : ''}>${esc(x.id === 'own' ? 'Your own' : x.name)}</button>`;
  }).join('')}</div>`;
}
function _dcDiffPicks(attr, on) {
  return `<div class="cr-seg cr-seg-sm">${DCC_DIFFS.map(d => `<button type="button" class="cr-seg-b${on === d.id ? ' on' : ''}" ${attr}="${d.id}">${d.name} <i class="dc-xp">${d.xp} XP</i></button>`).join('')}</div>`;
}

// ── Starting a campaign: the party name, the difficulty, one or two crawlers ──
function _dcStartHtml() {
  const esc = _escapeHtml;
  const d = _dcDraft;
  const seat = (p, i) => `<div class="dc-seat" style="--cr-c:${esc(_dcCrawler(p.crawler).color)}">
      <div class="dc-seat-h"><b>Player ${i + 1}</b>${i ? '<button type="button" class="cr-person-x" data-dc-draft-drop aria-label="Just one player">&times;</button>' : ''}</div>
      <input class="rv-in cr-who cr-who-wide" data-dc-who="draft|${i}" value="${esc(p.n)}" placeholder="Who's playing" maxlength="40" enterkeyhint="done">
      ${_dcCrawlerPicks(`data-dc-draft-crawler="${i}" data-dc-c`, p.crawler, (d.players[1 - i] || {}).crawler)}
      <div class="rv-hint">${esc(_dcCrawler(p.crawler).blurb)}</div>
      ${p.crawler === 'own' ? `<input class="rv-in" data-dc-draft-own="${i}" value="${esc(p.own || '')}" placeholder="Your crawler's name" maxlength="40">` : ''}
    </div>`;
  return `<div class="rv-start cr-start">
    <div class="rv-start-title">Start a campaign</div>
    <div class="rv-start-sub">One floor of the World Dungeon a game, solo or two together. Achievements, bosses and quests give XP for benefits that last the whole campaign; a defeat means the floor again, and 3 points off the end score.</div>
    <label class="rv-field cr-draft-name"><span>Party name</span><input class="rv-in" data-dc-draft-name value="${esc(d.name)}" placeholder="Optional" maxlength="40"></label>
    <div class="rv-sub">Difficulty <span class="cr-note">its XP is added to the end score</span></div>
    ${_dcDiffPicks('data-dc-draft-diff', d.diff)}
    <div class="rv-sub">The crawlers</div>
    <div class="dc-seats">${d.players.map(seat).join('')}</div>
    ${d.players.length < 2 ? '<button type="button" class="rv-link dc-add2" data-dc-draft-two>+ A second player</button>' : ''}
    ${_dcMe() ? `<button type="button" class="rv-btn" data-dc-start>Start the campaign</button>` : '<div class="rv-start-sub">Log in to start one.</div>'}
  </div>`;
}

// ── The Campaign tab: the floor, the sheet, the games ──
function _dcCampHtml(c, edit) {
  const esc = _escapeHtml;
  const T = _dcTally(c);
  const more = `${edit ? `<button type="button" class="rv-btn rv-btn-sm" data-dc-more>A new floor out? Go on to the ${esc(_dcFloorName(_dcFloors(c) + 1))}</button>` : ''}`;
  const top = c.status === 'stopped'
    ? `<div class="cr-end stopped">Stopped on ${esc(_dcDate(c.stopped))}: it's all kept as it was.${edit ? '<button type="button" class="rv-btn rv-btn-sm" data-dc-resume>Pick it up again</button>' : ''}</div>`
    : c.status === 'won'
      ? `<div class="cr-end won">The campaign is complete: ${T.score} points over ${_dcFloors(c)} floors. &#127881;</div>
        ${_dcFloors(c) < DCC_MAX_FLOORS && edit ? `<div class="dc-more">${more}</div>` : ''}${edit ? '<button type="button" class="rv-link" data-dc-unfinish>Not over after all</button>' : ''}`
      : _dcFloorHtml(c, T, edit);
  const log = Object.entries(c.log || {}).filter(([, l]) => l).sort((a, b) => b[1].at - a[1].at);
  return `${top}
    <div class="rv-sec">The campaign sheet</div>
    ${_dcSheetHtml(c, T)}
    ${log.length ? `<div class="rv-sec">Games <span class="cr-count">${log.length}${T.defeats ? ` · ${T.defeats} defeat${T.defeats === 1 ? '' : 's'}` : ''}</span></div>
      <div class="cr-log dc-log">${log.map(([ts, l]) => `<div class="cr-log-row"><span>${esc(_dcDate(l.at))}</span><span>${esc(_dcFloorName(l.floor))}<i> · ${esc(_dcGameText(l))}</i></span><b class="${l.won ? 'won' : 'lost'}">${l.won ? 'Down' : 'Defeated'}</b><span class="cr-log-acts">${_dcLogActs('camp', ts, l, edit)}</span></div>`).join('')}</div>` : ''}
    ${edit ? `<div class="pc-foot">${c.status ? '' : '<button type="button" class="rv-link" data-dc-stop>Stop this campaign</button>'}<button type="button" class="rv-link pc-del" data-dc-delete>Delete this campaign</button></div>` : ''}`;
}
// "+5 XP · Shoplifter, Vandal"
function _dcGameText(l) {
  const xp = _dcGameXp(l), achs = _dcList(l.ach).map(a => a.name);
  return [xp ? `+${xp} XP` : 'no XP', achs.join(', ')].filter(Boolean).join(' · ');
}

// The sheet's boxes: each floor's score and defeats, then what it adds up to.
function _dcSheetHtml(c, T) {
  const esc = _escapeHtml;
  const n = Math.min(DCC_MAX_FLOORS, Math.max(_dcFloors(c), _dcAt(c)));
  const cols = Array.from({ length: n }, (_, i) => i + 1);
  const st = (f) => (T.floors[f] && T.floors[f].won ? 'won' : f === _dcAt(c) && c.status !== 'won' ? 'at' : '');
  const marks = (k) => (k ? `<span class="dc-marks" title="${k} defeat${k === 1 ? '' : 's'}">${'I'.repeat(Math.min(k, 8))}</span>` : '');
  return `<div class="dc-sheet" style="--n:${n}">
      <span></span>${cols.map(f => `<span class="dc-sh-h ${st(f)}">${_dcOrd(f)}</span>`).join('')}
      <span class="dc-sh-l">Floor score</span>${cols.map(f => `<b class="dc-sh-v ${st(f)}">${T.floors[f] ? T.floors[f].score : ''}</b>`).join('')}
      <span class="dc-sh-l">Defeats <i>−3 each</i></span>${cols.map(f => `<span class="dc-sh-v ${st(f)}">${marks(T.floors[f] ? T.floors[f].defeats : 0)}</span>`).join('')}
    </div>
    <div class="dc-tiles">
      <div class="dc-tile"><b>${T.score}</b><span>Campaign score${c.status === 'won' ? '' : ' so far'}</span></div>
      <div class="dc-tile"><b>${T.xp}</b><span>Spendable XP</span></div>
      <div class="dc-tile"><b>${T.defeats}</b><span>Defeat${T.defeats === 1 ? '' : 's'}</span></div>
    </div>
    <div class="dc-sum">Floor scores ${T.floorSum} · defeats ${_dcSigned(-3 * T.defeats)} · ${esc(_dcDiff(c.diff).name)} ${_dcSigned(T.diffXp)} = <b>${T.score}</b></div>`;
}

// The floor the campaign is at: what to set up, or the game being played.
function _dcFloorHtml(c, T, edit) {
  const esc = _escapeHtml;
  const n = _dcAt(c), D = _dcDiff(c.diff), seats = _dcSeats(c);
  const lost = (T.floors[n] || {}).defeats || 0;
  const st = c.playing ? 'Playing now' : lost ? `Again · defeated ${lost === 1 ? 'once' : `${lost} times`}` : 'Up next';
  const head = `<div class="cr-card-top"><span class="cr-mc-n">${n}</span>
      <div class="cr-mc-id"><span class="cr-mc-st">${st}</span><b>The ${esc(_dcFloorName(n))}</b>
      <span>${esc(D.name)} · ${esc(seats.map(_dcWho).join(' & '))}</span></div></div>`;
  const doneHere = [...T.done.values()].filter(a => Number(a.floor) === n);
  const doneHtml = doneHere.length ? `<div class="rv-hint">Done on this floor already (once each): ${esc(doneHere.map(a => a.name).join(', '))}.</div>` : '';
  if (c.playing) return `<div class="rv-card cr-card cr-mcard playing">${head}${doneHtml}${_dcResultHtml(c, T, edit)}</div>`;
  const noRace = n > 2 && seats.some(p => !p.race || !p.cls);
  const goto = edit ? '<button type="button" class="rv-link" data-dc-goto>Go to another floor</button>' : '';
  return `<div class="rv-card cr-card cr-mcard">${head}
    ${noRace ? `<div class="dc-warn">Past the 2nd Floor your race and class are in play: fill them in on the Crawlers tab, with the starting health, mana and gold your race gives.</div>` : ''}
    <div class="cr-facts dc-facts">
      <div class="cr-fact rule"><span>Floor mat</span><p>The ${esc(_dcFloorName(n))}’s Arcade/Campaign mat: follow its Setup, then flip it to Campaign Mode, the danger marker on the top space.</p></div>
      <div class="cr-fact rule"><span>Dungeon</span><p>${n <= 2 ? `The ${esc(_dcFloorName(n))}’s boss cards.` : n === 3 ? 'The 3rd Floor’s quest cards.' : 'The floor’s boss or quest cards.'} The threat deck: its threats shuffled, the additional threats shuffled under them.</p></div>
      <div class="cr-fact rule"><span>Danger</span><p>${esc(D.name)}: skip the spaces with a ${D.skip} border${esc(D.more || '')}.</p></div>
      <div class="cr-fact rule"><span>Stairs</span><p>${seats.length} stairs card${seats.length === 1 ? '' : 's'} by the floor mat; the achievements on the floor’s other mat, Campaign Mode side up.</p></div>
      <div class="cr-fact rule"><span>Crawlers</span><p>${seats.map(p => `${esc(_dcWho(p))}: health ${esc(p.hp || 10)}, mana ${esc(p.mana || 2)}, ${esc(p.gold || 3)} gold, ${_dcDeckCount(p)} cards`).join('; ')}.</p></div>
      <div class="cr-fact win"><span>Win</span><p>Everyone goes down the stairs: the floor mat says what it takes.</p></div>
      <div class="cr-fact boss"><span>Lose</span><p>A crawler’s health reaches 0, or the danger marker the skull: a defeat, and the floor again.</p></div>
    </div>
    ${doneHtml}
    ${Object.keys(c.log || {}).length ? `<details class="dc-reset"><summary>Reset from the last game</summary><ol>${DCC_RESET.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>` : ''}
    ${edit ? `<button type="button" class="rv-btn cr-begin" data-dc-begin>Start the ${esc(_dcFloorName(n))}</button>` : ''}
    ${goto}
  </div>`;
}

// The achievements as chips: the floor's known ones (not done yet), picked or not, and one to type.
function _dcAchPickHtml(floor, picked, taken, edit) {
  const esc = _escapeHtml;
  const known = _dcKnownAch(floor).filter(a => !taken.has(_dcSlug(a.name)));
  for (const [k, a] of Object.entries(picked)) if (!known.some(x => _dcSlug(x.name) === k)) known.push(a);
  return `<div class="bb-chips">${known.map(a => {
    const k = _dcSlug(a.name), on = !!picked[k];
    return `<button type="button" class="bb-chip${on ? ' on' : ''}" data-dc-ach="${esc(k)}" aria-pressed="${on}">${esc(a.name)}<i>${a.xp} XP</i></button>`;
  }).join('')}${edit ? '<button type="button" class="bb-chip bb-chip-add" data-dc-ach-add>+ An achievement</button>' : ''}</div>
    ${known.length ? '' : `<div class="rv-hint">Type each one’s name and XP as the floor mat has it: from then on they’re offered for the ${esc(_dcFloorName(floor))}.</div>`}`;
}

// The result being filled in: down the stairs or defeated, the achievements, the bosses and quests.
function _dcResultHtml(c, T, edit) {
  const esc = _escapeHtml;
  if (!edit) return '<div class="rv-hint">The floor is being played.</div>';
  const n = _dcAt(c);
  if (!_dcRes || _dcRes.id !== _dcId || _dcRes.n !== n) _dcRes = { id: _dcId, n, out: null, ach: {}, boss: '', reward: '' };
  const r = _dcRes;
  return `<div class="mr-result">
    <div class="cr-ask-q">How did it go?</div>
    <div class="cr-seg"><button type="button" class="cr-seg-b${r.out === 'won' ? ' on' : ''}" data-dc-res-out="won">Down the stairs</button><button type="button" class="cr-seg-b${r.out === 'lost' ? ' on' : ''}" data-dc-res-out="lost">Defeated</button></div>
    ${r.out ? `
    <div class="rv-sub">Achievements completed <span class="cr-note">once each in the campaign; they count in a defeat too</span></div>
    ${_dcAchPickHtml(n, r.ach, new Set(T.done.keys()), true)}
    ${r.out === 'won' ? `
    <label class="cr-row"><span class="cr-lbl cr-lbl-wide">XP for the bosses defeated and quests completed</span>
      <input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="99" data-dc-res-boss value="${esc(r.boss)}" placeholder="0"></label>
    <label class="cr-row"><span class="cr-lbl cr-lbl-wide">The floor’s completion reward <span class="cr-note">optional</span></span>
      <input class="rv-in dc-reward" data-dc-res-reward value="${esc(r.reward)}" placeholder="What it gave" maxlength="80"></label>` : ''}
    <div class="mr-lead" data-dc-res-sum>${_dcResSum(c, r)}</div>
    <button type="button" class="rv-btn cr-begin" data-dc-save>Save the result</button>` : ''}
    <button type="button" class="rv-link" data-dc-cancel>Not playing it after all</button>
  </div>`;
}
function _dcResSum(c, r) {
  const ach = Object.values(r.ach).reduce((s, a) => s + (Number(a.xp) || 0), 0);
  if (r.out === 'lost') return `A mark in the ${_dcFloorName(r.n)}’s defeats box (−3 at the end)${ach ? `; the achievements still give +${ach} XP` : ''}. Then the floor again.`;
  const xp = ach + _dcInt(r.boss, 99);
  const last = r.n >= _dcFloors(c);
  return `Floor score and XP +${xp}. ${last ? 'The last floor: going down the stairs completes the campaign.' : `Then the ${_dcFloorName(r.n + 1)}${r.n === 2 ? ', with your race and class' : ''}.`}`;
}

// A game's line: its play (BG Stats' QR code and the pencil), or a button to log it.
function _dcLogActs(kind, key, l, edit) {
  if (l.play) {
    const i = (PLAY_HISTORY[DCC_BGGID] || []).findIndex(e => e.mp === l.play);
    if (i < 0) return '';
    return (typeof bgsSendBtnHtml === 'function' ? bgsSendBtnHtml(DCC_BGGID, i) : '')
      + (typeof logPlayEditBtnHtml === 'function' ? logPlayEditBtnHtml(PLAY_HISTORY[DCC_BGGID][i]) : '');
  }
  const signed = typeof acctMe === 'function' && acctMe();
  return edit && signed ? `<button type="button" class="cr-mini" data-dc-logplay="${kind}|${_escapeHtml(key)}">Log the play</button>` : '';
}

// ── The Crawlers tab: race, class, starting resources and the deck list ──
function _dcDeckCount(p) {
  const deck = (p && p.deck) || {};
  return DCC_DECK.reduce((n, row, i) => {
    const d = deck[`r${i}`] || {};
    const there = !row.k || row.k === 'char' || !!d.name;
    return n + (there && !d.out ? 1 : 0);
  }, 0);
}
function _dcCrawlersHtml(c, edit) {
  const esc = _escapeHtml;
  const ro = edit ? '' : ' readonly';
  const past2 = _dcAt(c) > 2 || c.status === 'won';
  return `${_dcSeats(c).map(p => {
    const k = p.k, deck = p.deck || {}, x = _dcCrawler(p.crawler);
    const rows = DCC_DECK.map((row, i) => {
      const d = deck[`r${i}`] || {}, path = `party/${k}/deck/r${i}`;
      if (!edit && (row.k === 'add' || row.k === 'sig') && !d.name) return '';   // a blank, to someone just looking
      const name = row.name ? `<span class="dc-card-n">${esc(row.name)}</span>`
        : edit ? `<input class="rv-in dc-card-n" data-dc-text="${path}/name" ${row.k === 'char' ? `data-dc-combo="card:${esc(p.crawler)}"` : 'data-dc-combo="cards"'} value="${esc(d.name || '')}" placeholder="${esc(row.ph)}" maxlength="40">`
          : `<span class="dc-card-n${d.name ? '' : ' empty'}">${esc(d.name || row.ph)}</span>`;
      const up = edit ? `<input class="rv-in dc-card-up" data-dc-text="${path}/up" value="${esc(d.up || '')}" placeholder="upgrade" maxlength="40">`
        : `<span class="dc-card-up">${esc(d.up || '')}</span>`;
      return `<div class="dc-card${d.out ? ' out' : ''}${row.k ? ` k-${row.k}` : ''}">${name}${up}${edit ? `<button type="button" class="dc-card-x" data-dc-out="${k}|${i}" aria-pressed="${!!d.out}" aria-label="${d.out ? 'Back in the deck' : 'Cross it out'}" title="${d.out ? 'Back in the deck' : 'Cross it out: eliminated for good'}">${d.out ? '&#8634;' : '&times;'}</button>` : ''}</div>`;
    }).join('');
    return `<div class="dc-crawler" style="--cr-c:${esc(x.color)}">
      <div class="dc-crawler-h"><b>${esc(_dcWho(p))}</b><span class="cr-note">${esc(p.n || '?')}${p.crawler === 'own' ? ' · their own crawler' : ''}</span></div>
      ${p.crawler === 'own' ? `<label class="rv-field"><span>Crawler</span><input class="rv-in" data-dc-text="party/${k}/own" value="${esc(p.own || '')}" placeholder="Its name" maxlength="40"${ro}></label>` : ''}
      <div class="rv-fields dc-rc">
        <label class="rv-field"><span>Race</span><input class="rv-in" data-dc-text="party/${k}/race" ${edit ? 'data-dc-combo="race"' : ''} value="${esc(p.race || '')}" placeholder="${past2 ? 'Your race' : 'After the 2nd Floor'}" maxlength="40"${ro}></label>
        <label class="rv-field"><span>Class</span><input class="rv-in" data-dc-text="party/${k}/cls" ${edit ? 'data-dc-combo="cls"' : ''} value="${esc(p.cls || '')}" placeholder="${past2 ? 'Your class' : 'After the 2nd Floor'}" maxlength="40"${ro}></label>
      </div>
      <div class="dc-start3">${[['hp', 'Starting health', 10], ['mana', 'Starting mana', 2], ['gold', 'Starting gold', 3]].map(([f, l, def]) =>
        `<label><span>${l}</span><input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="99" data-dc-num="party/${k}/${f}" value="${esc(p[f] || '')}" placeholder="${def}"${ro}></label>`).join('')}</div>
      <div class="rv-sub">Deck list <span class="cr-count">${_dcDeckCount(p)} cards</span></div>
      <div class="dc-deck">${rows}</div>
    </div>`;
  }).join('')}
  <div class="rv-hint">The deck you start each floor with. When a benefit changes it: cross out a card eliminated for good, write an upgrade next to its card, and a card added in a blank. The signature cards stay blank until the game gives them.</div>`;
}

// ── The XP tab: what's left to spend, the benefits bought, the achievements ──
function _dcXpHtml(c, edit) {
  const esc = _escapeHtml;
  const T = _dcTally(c);
  const bought = Object.entries(c.buy || {}).filter(([, b]) => b && b.n > 0).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
  const two = _dcSeats(c).length > 1;
  if (!_dcBuy || _dcBuy.id !== _dcId) _dcBuy = { id: _dcId, name: '', cost: '', max: '' };
  const B = _dcBuy, cost = _dcInt(B.cost, 999);
  const buyHtml = edit && c.status !== 'won' ? `<div class="dc-buy">
      <input class="rv-in dc-buy-name" data-dc-buy="name" data-dc-combo="ben" value="${esc(B.name)}" placeholder="A benefit, as on the sheet" maxlength="60">
      <label><span>XP</span><input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="999" data-dc-buy="cost" value="${esc(B.cost)}" placeholder="0"></label>
      <label><span>Circles</span><input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="9" data-dc-buy="max" value="${esc(B.max)}" placeholder="–"></label>
      <button type="button" class="rv-btn rv-btn-sm" data-dc-buy-go${B.name.trim() && cost <= T.xp ? '' : ' disabled'}>Buy</button>
    </div>
    <div class="rv-hint">Circles: how many there are for ${two ? '2 players' : '1 player'}, when it’s limited. A benefit that changes your starting deck: change the deck list on the Crawlers tab too.</div>` : '';
  const byFloor = {};
  for (const a of T.done.values()) (byFloor[a.floor] = byFloor[a.floor] || []).push(a);
  return `<div class="dc-tiles">
      <div class="dc-tile big"><b>${T.xp}</b><span>XP to spend</span></div>
      <div class="dc-tile"><b>${T.earned}</b><span>Earned</span></div>
      <div class="dc-tile"><b>${T.spent}</b><span>Spent</span></div>
    </div>
    <div class="rv-sec">Benefits <span class="cr-count">${bought.length ? `${bought.reduce((s, [, b]) => s + b.n, 0)} bought` : 'none yet'}</span></div>
    ${bought.length ? `<div class="dc-bens">${bought.map(([k, b]) => {
      const full = b.max && b.n >= b.max, can = edit && !full && (Number(b.cost) || 0) <= T.xp;
      return `<div class="dc-ben"><div><b>${esc(b.name)}</b><span>${b.cost} XP${b.max ? ` · ${'●'.repeat(Math.min(b.n, 9))}${'○'.repeat(Math.max(0, Math.min(9, b.max) - b.n))}` : b.n > 1 ? ` · ×${b.n}` : ''}</span></div>
        ${edit ? `<span class="dc-ben-acts"><button type="button" class="rv-dot" data-dc-ben-less="${esc(k)}" aria-label="Undo one">&minus;</button><button type="button" class="rv-dot" data-dc-ben-more="${esc(k)}" aria-label="Buy another"${can ? '' : ' disabled'}>+</button></span>` : ''}</div>`;
    }).join('')}</div>` : ''}
    ${buyHtml}
    <div class="rv-sec">Achievements <span class="cr-count">${T.done.size ? `${T.done.size} · ${[...T.done.values()].reduce((s, a) => s + a.xp, 0)} XP` : 'none yet'}</span></div>
    ${Object.keys(byFloor).sort((a, b) => a - b).map(f => `<div class="rv-sub">${esc(_dcFloorName(f))}</div>
      <div class="bb-chips">${byFloor[f].map(a => `<span class="bb-chip bb-chip-static">${esc(a.name)}<i>${a.xp} XP</i></span>`).join('')}</div>`).join('')
      || '<div class="rv-hint">Ticked off as each floor’s result is saved.</div>'}`;
}

function _dcNotesHtml(c, edit) {
  return `<textarea class="rv-in cr-notes" data-dc-text="notes" rows="10" placeholder="Completion rewards, what a benefit does, what worked…" ${edit ? '' : 'readonly'}>${_escapeHtml(c.notes || '')}</textarea>`;
}

// ── Arcade runs: one game of any floor, scored ──
function _dcArcNew() {
  const mine = _dcRunList().filter(r => _dcSame(r.by, _dcMe())).sort((a, b) => b.at - a.at)[0];
  const players = mine ? _dcList(mine.players).map(p => ({ n: p.n || '', crawler: p.crawler || 'carl', own: p.own || '', race: '', cls: '' }))
    : [{ n: _dcMe() || '', crawler: 'carl', own: '', race: '', cls: '' }];
  return { players, floor: mine ? mine.floor : 1, diff: mine ? mine.diff : 'normal', out: null, danger: '', boss: '', ach: {}, bonus: [] };
}
// { diff, danger, boss, ach, bonus, total, score } for a won run.
function _dcArcXp(a) {
  const p = { diff: _dcDiff(a.diff).xp, danger: _dcInt(a.danger, 30), boss: _dcInt(a.boss, 99),
    ach: Object.values(a.ach || {}).reduce((s, x) => s + (Number(x.xp) || 0), 0),
    bonus: DCC_BONUS.filter(b => (a.bonus || []).includes(b.id)).reduce((s, b) => s + b.xp, 0) };
  p.total = p.diff + p.danger + p.boss + p.ach + p.bonus;
  p.score = p.total * 100;
  return p;
}
function _dcArcSum(a) {
  if (a.out !== 'won') return 'A defeat scores nothing: it’s logged as a loss.';
  const p = _dcArcXp(a);
  return `${_dcDiff(a.diff).name} ${p.diff} + time left ${p.danger} + bosses &amp; quests ${p.boss} + achievements ${p.ach} + bonus ${p.bonus} = ${p.total} XP · <b>${_dcFmt(p.score)}</b>`;
}
function _dcArcadeHtml() {
  const esc = _escapeHtml;
  const signed = typeof acctMe === 'function' && acctMe();
  if (!_dcArc) _dcArc = _dcArcNew();
  const a = _dcArc, maxF = Math.max(DCC_FLOORS, ...Object.values(_dcCamps || {}).map(_dcFloors));
  const seat = (p, i) => `<div class="dc-seat" style="--cr-c:${esc(_dcCrawler(p.crawler).color)}">
      <div class="dc-seat-h"><b>Player ${i + 1}</b>${i ? '<button type="button" class="cr-person-x" data-dc-arc-drop aria-label="Just one player">&times;</button>' : ''}</div>
      <input class="rv-in cr-who cr-who-wide" data-dc-who="arc|${i}" value="${esc(p.n)}" placeholder="Who's playing" maxlength="40" enterkeyhint="done">
      ${_dcCrawlerPicks(`data-dc-arc-crawler="${i}" data-dc-c`, p.crawler, (a.players[1 - i] || {}).crawler)}
      ${p.crawler === 'own' ? `<input class="rv-in" data-dc-arc-f="${i}|own" value="${esc(p.own)}" placeholder="Your crawler's name" maxlength="40">` : ''}
      <div class="rv-fields dc-rc">
        <label class="rv-field"><span>Race</span><input class="rv-in" data-dc-arc-f="${i}|race" data-dc-combo="race" value="${esc(p.race)}" placeholder="Drawn or preset" maxlength="40"></label>
        <label class="rv-field"><span>Class</span><input class="rv-in" data-dc-arc-f="${i}|cls" data-dc-combo="cls" value="${esc(p.cls)}" placeholder="Drawn or preset" maxlength="40"></label>
      </div>
    </div>`;
  const form = signed ? `<div class="rv-card dc-arc-form">
      <div class="rv-sub">The crawlers</div>
      <div class="dc-seats">${a.players.map(seat).join('')}</div>
      ${a.players.length < 2 ? '<button type="button" class="rv-link dc-add2" data-dc-arc-two>+ A second player</button>' : ''}
      <div class="rv-hint">Race and class: draw 3 of each and keep 1, or the preset pair on the back of the portrait card.</div>
      <div class="rv-sub">Floor</div>
      <div class="cr-seg cr-seg-sm">${Array.from({ length: maxF }, (_, i) => i + 1).map(f => `<button type="button" class="cr-seg-b${a.floor === f ? ' on' : ''}" data-dc-arc-floor="${f}">${_dcFloorName(f)}</button>`).join('')}</div>
      <div class="rv-sub">Difficulty</div>
      ${_dcDiffPicks('data-dc-arc-diff', a.diff)}
      <div class="cr-ask-q">How did it go?</div>
      <div class="cr-seg"><button type="button" class="cr-seg-b${a.out === 'won' ? ' on' : ''}" data-dc-arc-out="won">Down the stairs</button><button type="button" class="cr-seg-b${a.out === 'lost' ? ' on' : ''}" data-dc-arc-out="lost">Defeated</button></div>
      ${a.out === 'won' ? `
      <label class="cr-row"><span class="cr-lbl cr-lbl-wide">Time left: spaces left on the danger track</span>
        <input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="30" data-dc-arc-num="danger" value="${esc(a.danger)}" placeholder="0"></label>
      <label class="cr-row"><span class="cr-lbl cr-lbl-wide">XP for the bosses defeated and quests completed</span>
        <input class="rv-in dc-num" type="number" inputmode="numeric" min="0" max="99" data-dc-arc-num="boss" value="${esc(a.boss)}" placeholder="0"></label>
      <div class="rv-sub">The floor’s achievements</div>
      ${_dcAchPickHtml(a.floor, a.ach, new Set(), true)}
      <div class="rv-sub">Arcade achievements</div>
      <div class="bb-chips">${DCC_BONUS.map(b => { const on = a.bonus.includes(b.id); return `<button type="button" class="bb-chip${on ? ' on' : ''}" data-dc-bonus="${b.id}" aria-pressed="${on}" title="${esc(b.text)}">${esc(b.name)}<i>${b.xp} XP</i></button>`; }).join('')}</div>
      <div class="rv-hint">${DCC_BONUS.map(b => `<b>${esc(b.name)}</b>: ${esc(b.text)}`).join(' ')}</div>` : ''}
      ${a.out ? `<div class="mr-lead dc-arc-sum" data-dc-arc-sum>${_dcArcSum(a)}</div>
      <button type="button" class="rv-btn cr-begin" data-dc-arc-save>Save the run</button>` : ''}
    </div>` : '<div class="rv-hint">Sign in to log a run.</div>';
  const row = (r, rank) => `<div class="dc-run${rank ? '' : ' norank'}${r.won ? '' : ' lost'}">
      ${rank ? `<span class="dc-run-rank">${rank}</span>` : ''}
      <b class="dc-run-s">${r.won ? _dcFmt(r.score) : 'Defeated'}</b>
      <span class="dc-run-w">${esc(_dcFloorName(r.floor))} · ${esc(_dcDiff(r.diff).name)}<i>${esc(_dcList(r.players).map(p => `${_dcWho(p)}${p.n ? ` (${p.n})` : ''}`).join(', '))} · ${esc(_dcDate(r.at))}</i></span>
      <span class="cr-log-acts">${_dcLogActs('arc', r.id, r, _dcSame(r.by, _dcMe()))}${_dcSame(r.by, _dcMe()) ? `<button type="button" class="cr-person-x" data-dc-run-del="${esc(r.id)}" aria-label="Delete this run">&times;</button>` : ''}</span>
    </div>`;
  const best = _dcBest().slice(0, 10), latest = _dcRunList().sort((x, y) => y.at - x.at).slice(0, 10);
  return `<div class="cr-open dc-arc">
    <div class="rv-start-title">Arcade runs</div>
    <div class="cr-sub">One floor, any floor, no campaign: race and class from the start. A won run scores its XP × 100.</div>
    ${form}
    <div class="rv-sec">Best runs</div>
    ${best.length ? `<div class="dc-runs">${best.map((r, i) => row(r, i + 1)).join('')}</div>` : '<div class="rv-hint">None yet: win one to set the first score.</div>'}
    ${latest.length ? `<div class="rv-sec">Latest</div><div class="dc-runs">${latest.map(r => row(r, 0)).join('')}</div>` : ''}
  </div>`;
}

// ── A game's play: logged in the app (js/log-play.js) and offered to BG Stats ──
// The players, with their crawlers as roles; "Floor 2／Normal" as the
// scenario, "Floor 2／Arcade／Normal" for a run; an Arcade win scores its points.
const _dcCC = (seats) => seats.some(p => _dcCrawler(p.crawler).x);
const _dcRaceText = (seats) => seats.filter(p => p.race || p.cls).map(p => `${_dcWho(p)}: ${[p.race, p.cls].filter(Boolean).join(' ')}`).join(', ');
function _dcWhen(from, at) {
  const start = from && from < at && at - from < 12 * 3600e3 ? from : at;
  const d = new Date(start), pad = (n) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { date, t: `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, mins: start === from ? Math.round((at - from) / 60000) : 0 };
}
async function _dcLogPlay(kind, id, key) {
  if (typeof logPlaySave !== 'function' || !(typeof acctMe === 'function' && acctMe())) return null;   // signed in, its line offers "Log the play"
  let rec, save;
  if (kind === 'camp') {
    const c = _dcCamps[id], l = c && (c.log || {})[key];
    if (!l || l.play) return null;
    const seats = _dcSeats(c), achs = _dcList(l.ach), xp = _dcGameXp(l), W = _dcWhen(l.from, l.at);
    rec = { bggId: DCC_BGGID, date: W.date, t: W.t,
      sc: seats.map(p => ({ n: p.n || _dcMe(), w: !!l.won, r: _dcWho(p) })),
      b: `Floor ${l.floor}／${_dcDiff(c.diff).name}`,
      c: [`${c.name ? `${c.name}: ` : ''}campaign`, l.won ? 'down the stairs' : 'defeated', xp ? `+${xp} XP` : '',
        achs.length ? `achievements: ${achs.map(a => a.name).join(', ')}` : '', l.won && l.boss ? `bosses & quests: ${l.boss} XP` : '',
        l.reward ? `reward: ${l.reward}` : '', _dcRaceText(seats)].filter(Boolean).join(' · ') };
    if (W.mins >= 1) rec.d = W.mins;
    if (_dcCC(seats)) rec.x = [DCC_CC_BGGID];
    save = (pid) => _dcPatch({ [`log/${key}/play`]: pid }, id);
  } else {
    const r = (_dcRuns || {})[key];
    if (!r || r.play) return null;
    const seats = _dcList(r.players), W = _dcWhen(0, r.at);
    rec = { bggId: DCC_BGGID, date: W.date, t: W.t,
      sc: seats.map(p => ({ n: p.n || _dcMe(), w: !!r.won, r: _dcWho(p), ...(r.won ? { s: String(r.score) } : {}) })),
      b: `Floor ${r.floor}／Arcade／${_dcDiff(r.diff).name}`,
      c: ['Arcade', r.won ? `${r.xp} XP` : 'defeated', _dcList(r.ach).length ? `achievements: ${_dcList(r.ach).map(a => a.name).join(', ')}` : '',
        _dcList(r.bonus).length ? `bonus: ${DCC_BONUS.filter(b => _dcList(r.bonus).includes(b.id)).map(b => b.name).join(', ')}` : '', _dcRaceText(seats)].filter(Boolean).join(' · ') };
    if (_dcCC(seats)) rec.x = [DCC_CC_BGGID];
    save = async (pid) => {
      r.play = pid;
      try { await fbWrite(`dcc/arcade/${key}`, 'PATCH', { play: pid }, _dcSrc[key]); } catch (e) { console.warn('Dungeon Crawler Carl run: play not noted', e); }
    };
  }
  try {
    const res = await logPlaySave(rec);
    await save(res.id);
    _dcPlaysStale = true;
    return res;
  } catch (e) {
    return { err: `The play wasn't logged: ${e.message || 'try again'}. The "Log the play" button on its line tries again.` };
  }
}
async function _dcAfter(kind, id, key) {
  const k = `${kind}|${id}|${key}`;
  if (_dcLogging.has(k)) return;
  _dcLogging.add(k);
  const r = await _dcLogPlay(kind, id, key).finally(() => _dcLogging.delete(k));
  if (!r) return;
  if (r.err) { _dcToast(r.err); _dcRedraw(); return; }
  _dcRedraw();
  const i = (PLAY_HISTORY[DCC_BGGID] || []).findIndex(e => e.mp === r.id);
  if (i >= 0 && typeof openBgsShare === 'function') openBgsShare(DCC_BGGID, i);
}
function _dcRedraw() {
  const p = _dcPanel;
  if (!p || !p.isConnected) return;
  const a = document.activeElement;
  if (a && p.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
  _dcRender(p);
}

// ── what a tap does ──
// An achievement typed in: its name, then its XP (a known one keeps its XP).
function _dcAskAch(floor) {
  const nm = _dcClean(prompt(`An achievement of the ${_dcFloorName(floor)}: its name, as on the floor mat`, ''), 60);
  if (!nm) return null;
  const known = _dcKnownAch(floor).find(a => _dcSlug(a.name) === _dcSlug(nm));
  if (known) return known;
  const xp = prompt(`${nm}: how much XP is it worth?`, '');
  if (xp === null) return null;
  return { name: nm, xp: _dcInt(xp, 99) };
}
function _dcToggleAch(picked, floor, k) {
  if (picked[k]) { delete picked[k]; return; }
  const a = _dcKnownAch(floor).find(x => _dcSlug(x.name) === k);
  if (a) picked[k] = { name: a.name, xp: a.xp };
}

async function _dcClick(panel, ev) {
  const t = ev.target.closest('button');
  if (!t || !panel.contains(t) || t.disabled) return;
  const ds = t.dataset;
  if (ds.dcTab) { _dcTab = ds.dcTab; _dcRender(panel); return; }
  if (ds.dcCamp) {
    const id = ds.dcCamp;
    _dcSaid = null;   // the last campaign's message stays with it
    if (id === '__new') {
      const open = !_dcId && _dcDraft;
      _dcId = null;
      _dcDraft = open ? null : { name: '', diff: 'normal', players: [{ n: _dcMe() || '', crawler: 'carl', own: '' }] };
    } else if (_dcId === id) _dcId = null;
    else { _dcId = id; _dcDraft = null; _dcTab = 'camp'; _dcRes = null; }
    _dcRender(panel);
    return;
  }
  if (_dcId === DCC_ARCADE) return _dcArcClick(panel, t, ds);
  if (!_dcId) return _dcDraftClick(panel, t, ds);
  const c = _dcCamps[_dcId];
  if (!c) return;
  const n = _dcAt(c);
  // the result as this phone fills it in, saved with "Save the result"
  if (ds.dcResOut) { if (_dcRes) { _dcRes.out = ds.dcResOut; _dcRender(panel); } return; }
  if (ds.dcAch && _dcRes) { _dcToggleAch(_dcRes.ach, n, ds.dcAch); _dcRender(panel); return; }
  if (ds.dcAchAdd !== undefined && _dcRes) {
    const a = _dcAskAch(n);
    if (!a) return;
    if (_dcTally(c).done.has(_dcSlug(a.name))) { _dcToast(`${a.name} is done already: each achievement counts once in the campaign.`); return; }
    _dcRes.ach[_dcSlug(a.name)] = { name: a.name, xp: a.xp };
    _dcRender(panel);
    return;
  }
  if (!_dcCanEdit(c)) return;
  if (ds.dcDelete !== undefined) {
    if (!confirm(`Delete “${c.name || 'this campaign'}”? Its plays stay in the play log; only the campaign goes.`)) return;
    const id = _dcId;
    try { await fbWrite(`dcc/camps/${id}`, 'DELETE', null, _dcSrc[id]); }
    catch (e) { console.warn('Dungeon Crawler Carl campaign: not deleted', e); _dcToast('Not deleted. Check the connection and try again.'); return; }
    delete _dcCamps[id];
    _dcId = null;
    _dcRender(panel);
    return;
  }
  if (ds.dcLogplay) {
    const [kind, key] = ds.dcLogplay.split('|');
    t.disabled = true;
    _dcAfter(kind, _dcId, key);
    return;
  }
  const T = _dcTally(c);
  const up = {};
  let note = '', ok = false, after = null;
  if (ds.dcStop !== undefined) {
    if (!confirm('Stop this campaign? Everything stays as it is, under "Stopped and finished", and it can be picked up again any time.')) return;
    Object.assign(up, { status: 'stopped', stopped: Date.now(), playing: null });
    note = 'Stopped. Pick it up again from its tab any time.';
  } else if (ds.dcResume !== undefined) { up.status = null; up.stopped = null; }
  else if (ds.dcUnfinish !== undefined) up.status = null;
  else if (ds.dcMore !== undefined) {
    const f = _dcFloors(c) + 1;
    if (!confirm(`Go on to the ${_dcFloorName(f)}? The campaign gets one floor longer.`)) return;
    Object.assign(up, { floors: f, at: f, status: null });
  } else if (ds.dcGoto !== undefined) {
    const k = _dcInt(prompt(`Which floor, 1 to ${_dcFloors(c)}? (to correct where the campaign is: nothing else changes)`, n), 99);
    if (!k) return;
    if (k > _dcFloors(c)) { _dcToast(`This campaign has floors 1 to ${_dcFloors(c)}.`); return; }
    Object.assign(up, { at: k, playing: null, status: null });
    _dcRes = null;
  } else if (ds.dcBegin !== undefined) {
    up.playing = Date.now();
    _dcRes = null;
    note = `The ${_dcFloorName(n)}, ${_dcDiff(c.diff).name}. Good luck!`;
    ok = true;
  } else if (ds.dcCancel !== undefined) { up.playing = null; _dcRes = null; }
  else if (ds.dcSave !== undefined) {
    const r = _dcRes;
    if (!r || !r.out) return;
    const won = r.out === 'won', boss = won ? _dcInt(r.boss, 99) : 0, reward = won ? _dcClean(r.reward, 80) : '';
    const ach = {};
    for (const [k, a] of Object.entries(r.ach)) if (!T.done.has(k)) ach[k] = { name: a.name, xp: Number(a.xp) || 0 };
    after = String(Date.now());
    const l = { floor: n, won, ...(Object.keys(ach).length ? { ach } : {}), ...(boss ? { boss } : {}), ...(reward ? { reward } : {}),
      at: Date.now(), from: c.playing || Date.now(), by: _dcMe() || '' };
    up[`log/${after}`] = l;
    up.playing = null;
    _dcRes = null;
    const xp = _dcGameXp(l);
    if (!won) note = `Defeated: a mark in the defeats box${xp ? `, and +${xp} XP from achievements` : ''}. The ${_dcFloorName(n)} again.`;
    else if (n >= _dcFloors(c)) {
      up.status = 'won';
      note = `Down the stairs, and the campaign is complete! ${T.score + xp} points.`;
    } else {
      up.at = n + 1;
      note = `Down the stairs! +${xp} XP. ${n === 2 ? `Before the ${_dcFloorName(n + 1)}, fill in your race and class on the Crawlers tab.` : `Next: the ${_dcFloorName(n + 1)}.`} Spend XP on benefits on the XP tab.`;
    }
    ok = won;
  } else if (ds.dcOut) {
    const [k, i] = ds.dcOut.split('|');
    const row = ((((c.party || {})[k] || {}).deck) || {})[`r${i}`] || {};
    up[`party/${k}/deck/r${i}/out`] = row.out ? null : true;
  } else if (ds.dcBuyGo !== undefined || ds.dcBenMore || ds.dcBenLess) {
    let k, b;
    if (ds.dcBuyGo !== undefined) {
      const B = _dcBuy;
      if (!B || !B.name.trim()) return;
      k = _dcSlug(B.name);
      const had = (c.buy || {})[k];
      b = had ? { ...had } : { name: _dcClean(B.name, 60), cost: _dcInt(B.cost, 999), n: 0, at: Date.now(), ...(_dcInt(B.max, 9) ? { max: _dcInt(B.max, 9) } : {}) };
    } else {
      k = ds.dcBenMore || ds.dcBenLess;
      b = { ...((c.buy || {})[k] || {}) };
      if (!b.name) return;
    }
    if (ds.dcBenLess) {
      if (!confirm(`Undo one ${b.name}? Its ${b.cost} XP comes back.`)) return;
      b.n = Math.max(0, (b.n || 0) - 1);
      up[`buy/${k}`] = b.n ? b : null;
    } else {
      if (b.max && b.n >= b.max) { _dcToast(`${b.name}: all its circles are filled.`); return; }
      if ((Number(b.cost) || 0) > T.xp) { _dcToast(`${b.name} costs ${b.cost} XP; there's ${T.xp} to spend.`); return; }
      b.n = (b.n || 0) + 1;
      up[`buy/${k}`] = b;
      note = `${b.name} bought: ${T.xp - b.cost} XP left.`;
      ok = true;
      _dcBuy = null;
    }
  }
  if (!Object.keys(up).length) return;
  const id = _dcId;
  const saved = _dcPatch(up);
  _dcRender(panel);
  if (note) _dcToast(note, ok);
  if (after) saved.then(() => _dcAfter('camp', id, after));
}

async function _dcDraftClick(panel, t, ds) {
  const d = _dcDraft;
  if (!d) return;
  if (ds.dcDraftCrawler !== undefined) d.players[Number(ds.dcDraftCrawler)].crawler = ds.dcC;
  else if (ds.dcDraftDiff) d.diff = ds.dcDraftDiff;
  else if (ds.dcDraftTwo !== undefined) {
    const taken = d.players[0].crawler;
    d.players.push({ n: '', crawler: taken === 'donut' ? 'carl' : 'donut', own: '' });
  } else if (ds.dcDraftDrop !== undefined) d.players = d.players.slice(0, 1);
  else if (ds.dcStart !== undefined) {
    const ps = d.players.map(p => ({ ...p, n: _dcClean(p.n) }));
    if (!ps[0].n) ps[0].n = _dcMe() || '';
    if (ps.some(p => !p.n)) { _dcToast('Who\'s playing?'); return; }
    if (ps.length > 1 && ps[0].crawler === ps[1].crawler && ps[0].crawler !== 'own') { _dcToast(`Only one ${_dcCrawler(ps[0].crawler).name}: pick another crawler.`); return; }
    t.disabled = true;
    const party = {};
    ps.forEach((p, i) => { party[`p${i + 1}`] = { n: p.n, crawler: p.crawler, ...(p.crawler === 'own' && _dcClean(p.own) ? { own: _dcClean(p.own) } : {}) }; });
    const c = { name: _dcClean(d.name), diff: d.diff, floors: DCC_FLOORS, at: 1, party, created: Date.now(), updated: Date.now(), by: _dcMe() };
    try {
      const { store, json } = await fbWrite('dcc/camps', 'POST', c);
      _dcCamps[json.name] = c;
      _dcSrc[json.name] = store;
      _dcId = json.name;
    } catch (e) {
      console.warn('Dungeon Crawler Carl campaign: not started', e);
      t.disabled = false;
      t.textContent = 'Couldn\'t start it. Try again';
      return;
    }
    _dcDraft = null;
    _dcTab = 'camp';
  } else return;
  _dcRender(panel);
}

async function _dcArcClick(panel, t, ds) {
  const a = _dcArc;
  if (!a) return;
  if (ds.dcLogplay) {
    const [kind, key] = ds.dcLogplay.split('|');
    t.disabled = true;
    _dcAfter(kind, null, key);
    return;
  }
  if (ds.dcRunDel) {
    const r = (_dcRuns || {})[ds.dcRunDel];
    if (!r || !_dcSame(r.by, _dcMe()) || !confirm('Delete this run? Its play stays in the play log.')) return;
    try { await fbWrite(`dcc/arcade/${ds.dcRunDel}`, 'DELETE', null, _dcSrc[ds.dcRunDel]); }
    catch (e) { _dcToast('Not deleted. Check the connection and try again.'); return; }
    delete _dcRuns[ds.dcRunDel];
    _dcRender(panel);
    return;
  }
  if (ds.dcArcCrawler !== undefined) a.players[Number(ds.dcArcCrawler)].crawler = ds.dcC;
  else if (ds.dcArcTwo !== undefined) {
    const taken = a.players[0].crawler;
    a.players.push({ n: '', crawler: taken === 'donut' ? 'carl' : 'donut', own: '', race: '', cls: '' });
  } else if (ds.dcArcDrop !== undefined) a.players = a.players.slice(0, 1);
  else if (ds.dcArcFloor) { a.floor = Number(ds.dcArcFloor); a.ach = {}; }
  else if (ds.dcArcDiff) a.diff = ds.dcArcDiff;
  else if (ds.dcArcOut) a.out = ds.dcArcOut;
  else if (ds.dcBonus) a.bonus = a.bonus.includes(ds.dcBonus) ? a.bonus.filter(x => x !== ds.dcBonus) : [...a.bonus, ds.dcBonus];
  else if (ds.dcAch) _dcToggleAch(a.ach, a.floor, ds.dcAch);
  else if (ds.dcAchAdd !== undefined) {
    const x = _dcAskAch(a.floor);
    if (!x) return;
    a.ach[_dcSlug(x.name)] = { name: x.name, xp: x.xp };
  } else if (ds.dcArcSave !== undefined) {
    const ps = a.players.map(p => ({ n: _dcClean(p.n), crawler: p.crawler, ...(p.crawler === 'own' && _dcClean(p.own) ? { own: _dcClean(p.own) } : {}),
      ...(_dcClean(p.race) ? { race: _dcClean(p.race) } : {}), ...(_dcClean(p.cls) ? { cls: _dcClean(p.cls) } : {}) }));
    if (ps.some(p => !p.n)) { _dcToast('Who\'s playing?'); return; }
    if (ps.length > 1 && ps[0].crawler === ps[1].crawler && ps[0].crawler !== 'own') { _dcToast(`Only one ${_dcCrawler(ps[0].crawler).name}: pick another crawler.`); return; }
    if (!a.out) return;
    const won = a.out === 'won', p = _dcArcXp(a);
    const run = { players: ps, floor: a.floor, diff: a.diff, won, at: Date.now(), by: _dcMe() || '',
      ...(won ? { xp: p.total, score: p.score, ...(p.danger ? { danger: p.danger } : {}), ...(p.boss ? { boss: p.boss } : {}),
        ...(Object.keys(a.ach).length ? { ach: a.ach } : {}), ...(a.bonus.length ? { bonus: a.bonus } : {}) } : {}) };
    t.disabled = true;
    let id;
    try {
      const { store, json } = await fbWrite('dcc/arcade', 'POST', run);
      id = json.name;
      _dcRuns[id] = run;
      _dcSrc[id] = store;
    } catch (e) {
      console.warn('Dungeon Crawler Carl run: not saved', e);
      t.disabled = false;
      _dcToast('Not saved. Check the connection and try again.');
      return;
    }
    const rank = won ? _dcBest().findIndex(r => r.id === id) + 1 : 0;
    _dcArc = { ..._dcArcNew(), floor: a.floor, diff: a.diff };
    _dcRender(panel);
    _dcToast(won ? `${_dcFmt(p.score)} points${rank === 1 ? ': the best run yet!' : rank && rank <= 10 ? `: number ${rank} of the best runs.` : '.'}` : 'Defeated: the run is logged as a loss.', won);
    _dcAfter('arc', null, id);
    return;
  } else return;
  _dcRender(panel);
}

// Typing: the start form, the run and the result are kept on this phone; the
// campaign's own fields are saved a moment after you stop (at once when picked).
function _dcInput(panel, ev) { _dcTyped(panel, ev.target); }
function _dcTyped(panel, t, now) {
  const ds = t.dataset || {};
  if (ds.dcWho) {
    const [where, i] = ds.dcWho.split('|');
    const list = where === 'draft' ? _dcDraft && _dcDraft.players : _dcArc && _dcArc.players;
    if (list && list[Number(i)]) list[Number(i)].n = t.value;
    return;
  }
  if (t.matches('[data-dc-draft-name]') && _dcDraft) { _dcDraft.name = t.value; return; }
  if (ds.dcDraftOwn !== undefined && _dcDraft) { _dcDraft.players[Number(ds.dcDraftOwn)].own = t.value; return; }
  if (ds.dcArcF && _dcArc) { const [i, f] = ds.dcArcF.split('|'); _dcArc.players[Number(i)][f] = t.value; return; }
  if (ds.dcArcNum && _dcArc) {
    _dcArc[ds.dcArcNum] = t.value;
    const sum = panel.querySelector('[data-dc-arc-sum]');
    if (sum) sum.innerHTML = _dcArcSum(_dcArc);
    return;
  }
  if (ds.dcBuy && _dcBuy) {
    _dcBuy[ds.dcBuy] = t.value;
    const known = ds.dcBuy === 'name' && _dcKnownBenefits(_dcCamps[_dcId]).find(b => _dcSlug(b.name) === _dcSlug(t.value));
    if (known && now) { _dcBuy = { ..._dcBuy, name: known.name, cost: String(known.cost), max: known.max ? String(known.max) : '' }; _dcRender(panel); return; }
    const go = panel.querySelector('[data-dc-buy-go]'), c = _dcCamps[_dcId];
    if (go && c) go.disabled = !(_dcBuy.name.trim() && _dcInt(_dcBuy.cost, 999) <= _dcTally(c).xp);
    return;
  }
  if (_dcRes && (t.matches('[data-dc-res-boss]') || t.matches('[data-dc-res-reward]'))) {
    if (t.matches('[data-dc-res-boss]')) _dcRes.boss = t.value; else _dcRes.reward = t.value;
    const sum = panel.querySelector('[data-dc-res-sum]'), c = _dcCamps[_dcId];
    if (sum && c) sum.textContent = _dcResSum(c, _dcRes);
    return;
  }
  const path = ds.dcText || ds.dcNum;
  if (!path) return;
  const c = _dcCamps[_dcId];
  if (!c || !_dcCanEdit(c)) return;
  clearTimeout(_dcSaveTimers[path]);
  const v = ds.dcNum ? (t.value === '' ? null : _dcInt(t.value, 99)) : path === 'notes' ? t.value : _dcClean(t.value, 60);
  const go = () => _dcPatch({ [path]: v === '' ? null : v });
  if (now) go(); else _dcSaveTimers[path] = setTimeout(go, 700);
}
