// Migrate old Latin player name in localStorage
const _sp = localStorage.getItem('bgl-player');
if (_sp && NAME_MAP[_sp]) localStorage.setItem('bgl-player', NAME_MAP[_sp]);

// Hard guard: if anything bypasses the CSS lock (legacy browser, rogue
// element extending past viewport, browser quirk, etc.), snap the page
// back to scrollX = 0 immediately. The library shelf doesn't use
// document-level horizontal scroll at all — it pans the visual viewport
// on touch and scrolls inside .shelf-wrapper on desktop — so this is
// safe to apply unconditionally.
(function _lockHorizontalScroll() {
  const snap = () => {
    if (window.scrollX !== 0) window.scrollTo(0, window.scrollY);
  };
  window.addEventListener('scroll', snap, { passive: true });
  // Also snap on resize, since resizing can momentarily shift scroll position.
  window.addEventListener('resize', snap, { passive: true });
})();

// Load ratings and favorites from Firebase, then show the right view
// ── User profiles (Firebase-backed display-name overrides) ──
// A logged-in player can rename how they appear everywhere. Stored at
// profiles/{originalCanonicalName} = { name, updatedAt } — a `photo` field is
// reserved here for a future per-profile picture. The rename is applied at
// startup the same way NAME_MAP is: it folds into NAME_MAP, rewrites play
// names and remaps the Firebase caches, so the new name shows up on every
// device. Inert (no behaviour change) until at least one profile is renamed.
let PROFILE_OVERRIDES = {};   // originalCanonicalName → chosen display name
let PROFILE_DATA = {};        // originalCanonicalName → { name, photo, … }
let DISPLAY_TO_CANON = {};    // display name → originalCanonicalName (for re-renames)
// Profiles live at /profiles (its rule checks each has a name).
const PROFILE_STORE_PRIMARY = 'profiles';

async function _fetchProfileStore(path) {
  try {
    const res = await fetch(`${FIREBASE_DB}/${path}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data && typeof data === 'object') ? data : null;
  } catch (e) { return null; }
}

async function loadProfiles() {
  if (!FIREBASE_DB) return;
  const data = (await _fetchProfileStore(PROFILE_STORE_PRIMARY)) || {};
  for (const enc in data) {
    const entry = data[enc];
    if (!entry || typeof entry !== 'object') continue;
    const canon = decodeURIComponent(enc);
    PROFILE_DATA[canon] = entry;
    if (entry.name && typeof entry.name === 'string' && entry.name !== canon) {
      PROFILE_OVERRIDES[canon] = entry.name;
    }
  }
}

// Remap an object's player-name keys through NAME_MAP, merging collisions.
function _rekeyByNameMap(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const k in obj) {
    const nk = NAME_MAP[k] || k;
    const val = obj[k];
    if (!(nk in out)) { out[nk] = val; continue; }
    // Collision (e.g. an old name and a stale renamed key both mapping here).
    const cur = out[nk];
    if (Array.isArray(cur) || Array.isArray(val)) {
      // Lists (favorites, votes): keep the richer one so a stale empty key
      // can never clobber real data — order-independent.
      const a = Array.isArray(cur) ? cur : [];
      const b = Array.isArray(val) ? val : [];
      out[nk] = b.length > a.length ? b : a;
    } else if (cur && val && typeof cur === 'object' && typeof val === 'object') {
      Object.assign(cur, val);
    } else {
      out[nk] = val || cur;
    }
  }
  return out;
}

// Original canonical name behind a (possibly renamed) display name.
function _origCanon(name) { return DISPLAY_TO_CANON[name] || name; }

function _applyProfileOverrides() {
  if (!PROFILE_OVERRIDES || !Object.keys(PROFILE_OVERRIDES).length) return;
  // 1. Fold renames into NAME_MAP so every NAME_MAP[x]||x read resolves to the
  //    new name; record the reverse map and update identity-sensitive lists.
  for (const orig in PROFILE_OVERRIDES) {
    const disp = PROFILE_OVERRIDES[orig];
    for (const k in NAME_MAP) if (NAME_MAP[k] === orig) NAME_MAP[k] = disp;
    NAME_MAP[orig] = disp;
    DISPLAY_TO_CANON[disp] = orig;
    if (typeof ILIOUPOLI_MEMBERS !== 'undefined' && ILIOUPOLI_MEMBERS.has(orig)) {
      ILIOUPOLI_MEMBERS.delete(orig); ILIOUPOLI_MEMBERS.add(disp);
    }
    if (typeof OATHSWORN_VOTERS !== 'undefined') {
      const oi = OATHSWORN_VOTERS.indexOf(orig); if (oi >= 0) OATHSWORN_VOTERS[oi] = disp;
    }
    if (typeof BOARD_SOUTH_REGULARS !== 'undefined' && BOARD_SOUTH_REGULARS.has(orig)) {
      BOARD_SOUTH_REGULARS.delete(orig); BOARD_SOUTH_REGULARS.add(disp);
    }
  }
  // A new display name could itself be a NAME_MAP key — keep the map chain-free.
  _resolveNameMapChains();
  // 2. Re-run the play-name rewrite for the freshly-added mappings.
  for (const bggId in PLAY_HISTORY)
    for (const play of PLAY_HISTORY[bggId])
      for (const s of play.sc) if (NAME_MAP[s.n]) s.n = NAME_MAP[s.n];
  // 3. Remap the Firebase caches keyed by player name.
  if (typeof favoritesCache === 'object') favoritesCache = _rekeyByNameMap(favoritesCache);
  if (typeof oathswornRanks === 'object') oathswornRanks = _rekeyByNameMap(oathswornRanks);
  if (typeof ratingsCache === 'object') for (const b in ratingsCache) ratingsCache[b] = _rekeyByNameMap(ratingsCache[b]);
  if (typeof boardSouthVotes === 'object') for (const lib in boardSouthVotes) boardSouthVotes[lib] = _rekeyByNameMap(boardSouthVotes[lib]);
  if (typeof gameNotesCache === 'object') for (const b in gameNotesCache) for (const id in gameNotesCache[b]) {
    const n = gameNotesCache[b][id];
    if (n && n.author && NAME_MAP[n.author]) n.author = NAME_MAP[n.author];
  }
  // 4. Migrate this device's login so the logged-in identity follows the rename.
  const raw = localStorage.getItem('bgl-player');
  if (raw) { const m = NAME_MAP[raw] || raw; if (m !== raw) localStorage.setItem('bgl-player', m); }
}

// Distinct player names currently in play history (post-remap).
function _knownPlayerNames() {
  const s = new Set();
  for (const bggId in PLAY_HISTORY)
    for (const play of PLAY_HISTORY[bggId])
      for (const sc of play.sc) if (sc && sc.n) s.add(sc.n);
  return s;
}

// Save the logged-in player's chosen display name, keyed by their ORIGINAL
// canonical name so repeated renames always rewrite the same identity.
async function _saveProfileName(newName) {
  newName = (newName || '').trim().replace(/\s+/g, ' ');
  const cur = localStorage.getItem('bgl-player');
  if (!cur) return { ok: false, err: 'Not logged in.' };
  if (!newName) return { ok: false, err: 'Name cannot be empty.' };
  if (newName.length > 40) return { ok: false, err: 'Name is too long (40 max).' };
  if (newName === cur) return { ok: false, err: 'That is already your name.' };
  const others = _knownPlayerNames(); others.delete(cur);
  if (others.has(newName)) return { ok: false, err: 'Another player already uses that name.' };
  if (!FIREBASE_DB) return { ok: false, err: 'No connection.' };
  const orig = _origCanon(cur) || (NAME_MAP[cur] || cur);
  const existing = PROFILE_DATA[orig] || {};
  if (!(await _putProfile(orig, { ...existing, name: newName, updatedAt: Date.now() }))) return { ok: false, err: 'Save failed — try again.' };
  PROFILE_DATA[orig] = { ...existing, name: newName };
  localStorage.setItem('bgl-player', newName);
  return { ok: true };
}

// Write a whole profile entry. fetch resolves even on HTTP errors, so we check ok.
async function _putProfile(orig, entry) {
  const body = JSON.stringify(entry);
  const put = async (path) => {
    try {
      const res = await fetch(`${FIREBASE_DB}/${path}/${encodeURIComponent(orig)}.json`, { method: 'PUT', body });
      return !!(res && res.ok);
    } catch (e) { return false; }
  };
  return put(PROFILE_STORE_PRIMARY);
}

// Set (a data URL) or remove (null) the logged-in player's photo.
async function _saveProfilePhoto(dataUrl) {
  const cur = localStorage.getItem('bgl-player');
  if (!cur) return { ok: false, err: 'Not logged in.' };
  if (!FIREBASE_DB) return { ok: false, err: 'No connection.' };
  const orig = _origCanon(cur) || (NAME_MAP[cur] || cur);
  // the rules want every profile to have a name: someone who never renamed keeps their own
  const next = { name: orig, ...(PROFILE_DATA[orig] || {}), updatedAt: Date.now() };
  if (dataUrl) next.photo = dataUrl; else delete next.photo;
  if (!(await _putProfile(orig, next))) return { ok: false, err: 'Save failed — try again.' };
  PROFILE_DATA[orig] = next;
  return { ok: true };
}

Promise.all([loadAllRatings(), loadRateSkips(), loadAllFavorites(), loadImportedGames(), loadImportedPlays(), loadGameImages(), loadBoardSouthVotes(), loadOathswornRanks(), loadAllNotes(), loadProfiles(),
  typeof loadManualPlays === 'function' ? loadManualPlays() : null]).then(() => {
  _applyProfileOverrides();
  _applyAllPlayOverrides();
  if (typeof mergeManualPlays === 'function') mergeManualPlays();   // plays logged in the app (js/log-play.js)
  if (typeof lpFlushQueue === 'function') setTimeout(lpFlushQueue, 3000);   // any logged without signal, once signed in
  if (typeof liveStart === 'function') setTimeout(liveStart, 2000);   // new plays as they come in (js/live.js)
  _sortPlayHistory();
  if (typeof _updateBoardSouthBtnVisibility === 'function') _updateBoardSouthBtnVisibility();
  // A signed-in account (js/account.js) sets this device's player; a join link
  // waits for the sign-in.
  if (typeof acctBoot === 'function') acctBoot();
  if (typeof myLibLoad === 'function') myLibLoad();
  if (typeof _libRefresh === 'function') _libRefresh();
  const acct = typeof acctMe === 'function' ? acctMe() : null;
  const savedPlayer = localStorage.getItem('bgl-player');
  // Self-heal: a login can only ever be a player who exists in the play
  // history (or a signed-in account's player, who may not have played yet).
  // If localStorage points at a name with no plays (e.g. a rename that
  // failed to persist), recover by sending them back to the picker instead
  // of rendering an empty zero-games profile.
  const isOrphanLogin = savedPlayer && !_knownPlayerNames().has(savedPlayer)
    && !(acct && _acctDisplay(acct.player) === savedPlayer);
  if (savedPlayer && !isOrphanLogin) {
    // The boot-to-profile CSS hook already hid the library shell on first
    // paint; drop the class now so subsequent navigation works normally.
    document.documentElement.classList.remove('boot-to-profile');
    showStatsView(savedPlayer);
  } else {
    if (isOrphanLogin) localStorage.removeItem('bgl-player');
    document.documentElement.classList.remove('boot-to-profile');
    if (typeof acctJoinPending === 'function' && acctJoinPending()) acctOpenSheet();
    else openPicker();
  }
  navBooted();   // from here on, each new screen is a step back can return to
  _takeGoLink();
  if (typeof loadBacking === 'function') loadBacking().then(() => _navSync()).catch(() => {});   // Crowdfunding → Backed, for backers
  _takeSharedFile();
});

// ── A link into the app, from a notification (sw.js): ?go=game:ID | backed | hot:ID ──
function _takeGoLink() {
  // a score sheet someone at the table is counting together (js/score-sheet.js)
  const sheet = new URLSearchParams(location.search).get('sheet');
  if (sheet) {
    history.replaceState(history.state, '', location.pathname);
    if (typeof scoreSheetJoin === 'function') scoreSheetJoin(sheet);
    return;
  }
  // back from BoardGameGeek, with the plays that are there now (js/bgg-plays.js)
  const onBgg = new URLSearchParams(location.search).get('bgg');
  if (onBgg) {
    history.replaceState(history.state, '', location.pathname);
    if (typeof bggPlaysBack === 'function') bggPlaysBack(onBgg);
    _navGo('play', 'plays');
    return;
  }
  const go = new URLSearchParams(location.search).get('go');
  if (!go) return;
  history.replaceState(history.state, '', location.pathname);
  const [kind, arg] = go.split(':');
  const id = Number(arg);
  if (kind === 'game') {
    const g = findGameByBggId(id);
    if (g) { _modalTab = 'plays'; _modalTabFor = g.bggId; openModal(g); }
  } else if (kind === 'backed') {   // Crowdfunding → Backed
    _navGo('crowd', 'backed');
  } else if (kind === 'hot') {
    if (typeof _hotFilter !== 'undefined') _hotFilter = 'live';
    _navGo('crowd', 'campaigns');
    if (typeof _loadHot === 'function') {
      _loadHot().then(h => { const g = (h.games || []).find(x => x.id === id); if (g) _openHotGame(g); }).catch(() => {});
    }
  }
}

// ── A BGStats export shared to the app (Android share sheet → "Board Games") ──
// sw.js keeps the file; here it goes to the logged-in player's importer
// (initImporter picks it up), on their profile, with the same checks as a
// file picked by hand. Nobody logged in: it waits for them to choose. How it
// went shows in a notice at the top (the importer sits low on the profile,
// often folded away on a phone), and so does a share that brought no file.
async function _takeSharedFile() {
  if (!new URLSearchParams(location.search).has('shared')) return;
  history.replaceState(history.state, '', location.pathname);   // a reload mustn't import it again
  let file = null, note = '';
  try {
    const cache = await caches.open('bgl-shared');
    const res = await cache.match('./shared-file');
    const empty = await cache.match('./shared-note');
    if (res) {
      const name = decodeURIComponent(res.headers.get('X-File-Name') || 'shared.json');
      note = decodeURIComponent(res.headers.get('X-Share-Note') || '');
      file = new File([await res.blob()], /\.(json|bgsplay)$/i.test(name) ? name : name + '.json', { type: 'application/json' });
    } else if (empty) {
      note = decodeURIComponent(empty.headers.get('X-Share-Note') || '');
    }
    await cache.delete('./shared-file');
    await cache.delete('./shared-note');
  } catch (e) { note = 'the app could not read what was shared'; }
  if (!file) {
    // Chrome 153 to 155 on Android drop shared files before they reach an
    // installed web app (titles and text still arrive); fixed in Chrome 156
    // (chromium 0fbfe9f, "Fix Web Share Target dropping shared files in WebAPKs").
    const chrome = Number((/Chrome\/(\d+)/.exec(navigator.userAgent) || [])[1]) || 0;
    const hadFile = /, \d+ bytes/.test(note.replace(/body \d+ bytes/, ''));
    const stripped = !hadFile && chrome >= 153 && chrome < 156;
    _shareNotice('error', 'Nothing arrived from BGStats', [
      stripped
        ? `Chrome ${chrome} dropped the file before it reached the app: a known Chrome bug in versions 153 to 155, fixed in Chrome 156. Update Chrome when 156 reaches your phone (or use Chrome Beta); until then, upload the file in You → Settings.`
        : 'The app opened, but the share didn\'t bring a file with it. Try sharing it again. If it keeps happening, this is what arrived:',
      `<small>${_escapeHtml(note || 'no share was kept')} · Chrome ${chrome || '?'}</small>`,
    ]);
    return;
  }
  window._bglSharedFile = file;
  window._bglShareNote = note;
  _shareNotice('info', 'Importing the shared file…', [_escapeHtml(file.name)]);
  if (localStorage.getItem('bgl-player')) _navGo('you', 'settings');   // the importer is there; else the picker is open
  else _shareNotice('info', 'Who are you?', ['Pick your profile and the shared file is imported there.']);
}

// The notice at the top for a shared file: its import's progress and result.
function _shareNotice(type, title, lines) {
  let el = document.getElementById('share-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'share-notice';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-share-ok]')) { el.remove(); window._bglShareImport = false; }
    });
  }
  el.className = 'share-notice ' + type;
  el.innerHTML = `<div class="share-notice-title">${_escapeHtml(title)}</div>
    <div class="share-notice-lines">${lines.filter(Boolean).join('<br>')}</div>
    <button type="button" class="btn-ghost" data-share-ok>OK</button>`;
}

// ── JSON Import ──
// ── BGStats Play File Importer ──
// Στιβ's exports go through NAME_MAP and LOCATION_MAP. A friend listed in
// IMPORT_SOURCES (data/import-sources.js) imports their own export from their
// own profile (`source` is their name): see _importFromSource below.
window.initImporter = function(source){
  const src = source && typeof IMPORT_SOURCES !== 'undefined' ? IMPORT_SOURCES[source] : null;
  const dropZone  = document.getElementById('importDropZone');
  const fileInput = document.getElementById('importFileInput');
  const result    = document.getElementById('importResult');
  const resTitle  = document.getElementById('importResultTitle');
  const resLines  = document.getElementById('importResultLines');
  const imgDls    = document.getElementById('importImgDownloads');
  if(!dropZone || !fileInput) return;

  function showResult(type, title, lines){
    // Re-query by id so this still works after a view re-render rebuilds the
    // import panel (the closure-captured elements would otherwise be stale).
    const r = document.getElementById('importResult');
    const rt = document.getElementById('importResultTitle');
    const rl = document.getElementById('importResultLines');
    const ri = document.getElementById('importImgDownloads');
    if(!r || !rt || !rl) return;
    r.className = 'import-result ' + type;
    r.style.display = 'block';
    rt.textContent = title;
    rl.innerHTML = lines.filter(Boolean).join('<br>');
    if(ri) ri.innerHTML = '';
    if (window._bglShareImport) _shareNotice(type, title, type === 'error' && window._bglShareNote ? lines.concat(`<small>Shared: ${_escapeHtml(window._bglShareNote)}</small>`) : lines);
  }

  async function processImport(file){
    if(!file || !(/\.(json|bgsplay)$/i).test(file.name)){
      showResult('error','Invalid file',['Please select a .json or .bgsplay file exported from BGStats.']);
      return;
    }

    showResult('info','Reading file…',['Please wait…']);

    let data;
    try{
      const text = await file.text();
      data = JSON.parse(text);
    } catch(_){
      showResult('error','Parse error',['The file is not valid JSON.']);
      return;
    }

    // Validate it's a BGStats play file
    if(!data.plays || !data.games || !data.players){
      showResult('error','Wrong format',['This doesn\'t look like a BGStats Play export. Make sure you export using Share → Play File from BGStats.']);
      return;
    }

    // Each profile takes only its own export. A full export says whose BGG
    // account made it; a play file (.bgsplay) only says which player is "me",
    // and a friend's own player is in their list (data/import-sources.js).
    const owner = String((data.userInfo && data.userInfo.bggUsername) || '').toLowerCase();
    const meRef = data.userInfo && data.userInfo.meRefId;
    const me = data.players.find(p => p.id === meRef);
    const sources = typeof IMPORT_SOURCES !== 'undefined' ? IMPORT_SOURCES : {};
    const isFrom = (name) => owner ? owner === sources[name].bgg : !!(me && sources[name].players[me.uuid] === name);
    const ownerOf = Object.keys(sources).find(isFrom) || null;
    if (src && !isFrom(source)) {
      showResult('error', 'Not your export', [`This file comes from ${owner ? `the BGG account <b>${_escapeHtml(owner)}</b>` : 'someone else\'s BGStats'}. Only ${_escapeHtml(source)}'s own BGStats files can be imported here.`]);
      return;
    }
    if (!src && ownerOf) {
      showResult('error', 'Not your export', [`This is ${_escapeHtml(ownerOf)}'s export: it's imported from ${_escapeHtml(ownerOf)}'s own profile, where his people and places are matched to ours.`]);
      return;
    }
    if (src) return _importFromSource(source, src, data, showResult, finish);

    // Build lookup maps from the imported file
    const importedGamesById  = {};  // id → game object
    const importedPlayersById = {}; // id → player object
    const importedLocationsById = {}; // id → location object
    data.games.forEach(g   => importedGamesById[g.id]   = g);
    data.players.forEach(p => importedPlayersById[p.id] = p);
    if (Array.isArray(data.locations)) {
      data.locations.forEach(l => importedLocationsById[l.id] = l);
    }

    // ── 1. Merge players ──
    // A player is "new" only if their mapped name doesn't already appear in PLAY_HISTORY
    const existingPlayerNames = new Set();
    for (const id in PLAY_HISTORY) {
      for (const play of PLAY_HISTORY[id]) {
        for (const s of play.sc) existingPlayerNames.add(s.n);
      }
    }
    let newPlayers = 0;
    data.players.forEach(p => {
      const nm = String(p.name || '').trim().replace(/\s+/g, ' ');   // BGStats keeps stray spaces
      const mapped = NAME_MAP[nm] || nm;
      if(existingPlayerNames.has(mapped)) return;
      existingPlayerNames.add(mapped);
      newPlayers++;
    });

    // ── 2. Merge games → EXTRA_GAMES + PLAY_HISTORY images ──
    // Known = in any catalogue (the shelf, imported games, the friends'
    // libraries); only games none of them has become new imported games.
    // A full BGStats backup lists every game in its library, played or not;
    // only games this file has plays of are worth adding.
    const existingBggIds = new Set();
    data.games.forEach(g => { if (findGameByBggId(g.bggId)) existingBggIds.add(g.bggId); });
    const playedGameIds = new Set(data.plays.map(p => p.gameRefId));

    let newGames = 0;
    const gamePersists = [];

    data.games.forEach(g => {
      // Capture urlImage for ALL games (even already-known ones) so hardcoded
      // games can pick up covers from BGStats imports.
      const incomingUrl = g.urlImage || g.urlThumb || null;
      if (incomingUrl) {
        const existingGame = findGameByBggId(g.bggId);
        if (existingGame && !existingGame.urlImage) {
          existingGame.urlImage = incomingUrl;
          gamePersists.push(persistGameImage(g.bggId, incomingUrl));
        }
      }
      if(existingBggIds.has(g.bggId) || !playedGameIds.has(g.id)) return;
      existingBggIds.add(g.bggId);
      newGames++;

      const entry = {
        id: 'imported_' + g.bggId,
        name: g.bggName || g.name,
        bggId: g.bggId,
        year: g.bggYear || null,
        designer: g.designers || '',
        players: (g.minPlayerCount && g.maxPlayerCount)
          ? (g.minPlayerCount === g.maxPlayerCount ? String(g.minPlayerCount) : `${g.minPlayerCount}-${g.maxPlayerCount}`)
          : '',
        playTime: (g.minPlayTime && g.maxPlayTime)
          ? (g.minPlayTime === g.maxPlayTime ? `${g.minPlayTime} min` : `${g.minPlayTime}-${g.maxPlayTime} min`)
          : '',
        categories: [],
        mechanics: [],
        description: '',
        bggRating: g.rating ? (g.rating / 10).toFixed(1) : null,
        urlImage: g.urlImage || g.urlThumb || null,
        imported: true,
      };

      EXTRA_GAMES[entry.bggId] = entry;
      gamePersists.push(persistImportedGame(entry));
      if (entry.urlImage) gamePersists.push(persistGameImage(entry.bggId, entry.urlImage));
    });

    // ── 3. Merge plays → PLAY_HISTORY ──
    // Only new or changed plays are saved. A play whose saved copy was edited
    // in BGStats more recently than the one in this file is left alone, so
    // importing an old export can't undo newer edits.
    let newPlays = 0, updatedPlays = 0, unchanged = 0, olderSkipped = 0;
    const playPersists = [];

    data.plays.forEach(play => {
      const game = importedGamesById[play.gameRefId];
      if(!game || !game.bggId) return;
      const bggId = game.bggId;

      const fullStamp = play.playDate || play.entryDate || '';
      const dateStr = fullStamp.slice(0,10);
      // Preserve the full timestamp so plays on the same calendar day keep
      // their actual order through the leaderboard / per-play Elo replay.
      const tStamp = (fullStamp.length > 10 && fullStamp !== dateStr) ? fullStamp : null;

      const sc = (play.playerScores || []).map(ps => {
        const player = importedPlayersById[ps.playerRefId];
        let rawName = player ? String(player.name || '').trim().replace(/\s+/g, ' ') : ('Player ' + ps.playerRefId);
        const mappedName = NAME_MAP[rawName] || rawName;
        return {
          n: mappedName,
          s: ps.score !== null && ps.score !== undefined ? String(ps.score) : '',
          w: !!ps.winner,
          ...(ps.role ? {r: ps.role} : {}),
          ...(play.usesTeams && ps.team != null && ps.team !== '' ? { tm: String(Number(ps.team) + 1 || ps.team) } : {}),   // BG Stats counts teams from 0
        };
      });

      const persistedEntry = { bggId, date: dateStr, sc };
      if(tStamp) persistedEntry.t = tStamp;
      if(play.durationMin) persistedEntry.d = play.durationMin;
      if(play.board) persistedEntry.b = play.board;
      const locObj = play.locationRefId ? importedLocationsById[play.locationRefId] : null;
      const locName = locObj && locObj.name ? locObj.name : '';
      if (locName) persistedEntry.l = LOCATION_MAP[locName] || locName;
      if (play.modificationDate) persistedEntry.m = play.modificationDate;
      if (play.entryDate) persistedEntry.e = play.entryDate;
      // its expansions and points by category (js/play-extras.js)
      if (typeof bgsPlayExtras === 'function') Object.assign(persistedEntry, bgsPlayExtras(play, importedGamesById, (ps, i) => sc[i] && sc[i].n));

      const saved = importedPlaysCache[play.uuid];
      if (saved && saved.m && persistedEntry.m && saved.m > persistedEntry.m) { olderSkipped++; return; }
      const status = _mergePlayIntoHistory(play.uuid, persistedEntry);
      // Unchanged plays aren't saved again — unless the saved copy predates
      // entry times (needed to keep one night's plays in order).
      const needsOrder = saved && persistedEntry.e && saved.e !== persistedEntry.e;
      if (status === 'same' && !needsOrder) { unchanged++; return; }
      if (status === 'same') { unchanged++; playPersists.push(persistImportedPlay(play.uuid, persistedEntry)); return; }
      playPersists.push(persistImportedPlay(play.uuid, persistedEntry));
      if (status === 'new') newPlays++; else updatedPlays++;
    });

    await Promise.all(gamePersists);
    await Promise.all(playPersists);

    // Build the result message.
    const nothingNew = (newPlays === 0 && updatedPlays === 0 && newGames === 0 && newPlayers === 0);
    const plural = (n, w) => `${n} ${w}${n !== 1 ? 's' : ''}`;
    const resType  = nothingNew ? 'info' : 'success';
    const resTitle = nothingNew ? 'Nothing new' : 'Import successful ✓';
    const resLines = [
      newPlays     ? `+${plural(newPlays, 'new play')}` : '',
      updatedPlays ? `✏️ ${plural(updatedPlays, 'play')} updated` : '',
      newGames     ? `+${plural(newGames, 'new game')}` : '',
      newPlayers   ? `+${plural(newPlayers, 'new player')}` : '',
      unchanged    ? `${plural(unchanged, 'play')} already up to date` : '',
      olderSkipped ? `${plural(olderSkipped, 'play')} skipped: the app has a newer version` : '',
      nothingNew && !unchanged && !olderSkipped ? 'This file has no plays.' : '',
    ];

    // plays logged in the app pair with the BGStats copies afresh (js/log-play.js)
    if (typeof mergeManualPlays === 'function') { mergeManualPlays(); _sortPlayHistory(); }
    finish(resType, resTitle, resLines);
  }

  // Refresh every open view so updated plays — including changed locations —
  // appear immediately, instead of only after a reload/navigation. The
  // profile (where the importer lives) is re-rendered too; the result panel
  // is re-shown afterwards (showResult re-queries by id) and scrolled to.
  function finish(resType, resTitle, resLines){
    const isOpen = (id) => { const el = document.getElementById(id); return el && el.classList.contains('open'); };
    const player = (typeof localStorage !== 'undefined') ? localStorage.getItem('bgl-player') : null;
    try {
      if (isOpen('stats-view') && player && typeof showStatsView === 'function') {
        showStatsView((typeof _viewingProfile !== 'undefined' && _viewingProfile) || player,
                      (typeof _viewingProfile !== 'undefined' && _viewingProfile) ? 'visiting' : undefined);
      }
      if (isOpen('games-view') && typeof showGamesView === 'function') showGamesView();
      if (isOpen('challenges-view') && player && typeof showChallengesView === 'function') showChallengesView(player);
      if (isOpen('leaderboard-view') && typeof showLeaderboardView === 'function') showLeaderboardView();
      if (isOpen('boardsouth-view') && typeof showBoardSouthView === 'function') showBoardSouthView();
    } catch (_) {}
    if (typeof _updateBoardSouthBtnVisibility === 'function') { try { _updateBoardSouthBtnVisibility(); } catch (_) {} }

    showResult(resType, resTitle, resLines);
    const rEl = document.getElementById('importResult');
    if (rEl) rEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const fi = document.getElementById('importFileInput');
    if (fi) fi.value = '';
  }

  fileInput.addEventListener('change', e => processImport(e.target.files[0]));
  // a file shared to the app (_takeSharedFile): show the importer and import it
  if (window._bglSharedFile) {
    const shared = window._bglSharedFile;
    window._bglSharedFile = null;
    window._bglShareImport = true;
    for (let el = dropZone; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
    setTimeout(() => processImport(shared), 0);
  }
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    processImport(e.dataTransfer.files[0]);
  });
};

// ── A friend's own export (IMPORT_SOURCES, data/import-sources.js) ──
// Their people and places are matched by their app's ids: the agreed lists
// first, then anyone they've been asked about since (saved in Firebase), and
// anyone still unknown is asked about before anything is saved. Plays someone
// in `skipWith` is in are skipped (Στιβ's own copy is kept), unless listed in
// `importAnyway`, and so are plays already logged here by someone else. Saved
// plays remember whose upload they came from (`src`), so a later upload
// updates them instead of adding copies.
const IMPORT_MAPS_PRIMARY = 'importMaps';

async function _loadSourceMaps(source) {
  const out = { players: {}, places: {} };
  const data = await _fetchProfileStore(`${IMPORT_MAPS_PRIMARY}/${encodeURIComponent(source)}`);
  if (data) { Object.assign(out.players, data.players || {}); Object.assign(out.places, data.places || {}); }
  return out;
}

async function _saveSourceMap(source, kind, uuid, name) {
  const path = `${encodeURIComponent(source)}/${kind}/${encodeURIComponent(uuid)}.json`;
  try {
    const res = await fetch(`${FIREBASE_DB}/${IMPORT_MAPS_PRIMARY}/${path}`, { method: 'PUT', body: JSON.stringify(name) });
    return res.ok;
  } catch (e) { return false; }
}

// A play someone else already logged here (samePlay: same day and people,
// no score, result or scenario that differs), not already matched to another
// play of this upload: two co-op games of an evening, without scores, are two.
function _alreadyHere(bggId, p, source, taken) {
  const e = (PLAY_HISTORY[bggId] || []).find(x => x.src !== source && !(taken && taken.has(x)) && samePlay(x, p));
  if (e && taken) taken.add(e);
  return !!e;
}

// Asks who the people and places new in an upload are. Resolves to
// {players: {uuid: name}, places: {uuid: name}}, or null when cancelled.
// A name that's already taken here (ignoring accents and capitals) is never
// merged by accident: the row says who that player is and asks "same
// person?", and "someone else" means giving the new one a name of their own.
function _askNewPeople(source, newPlayers, newPlaces) {
  const esc = _escapeHtml;
  const r = document.getElementById('importResult');
  const rt = document.getElementById('importResultTitle');
  const rl = document.getElementById('importResultLines');
  if (!r || !rt || !rl) return Promise.resolve(null);
  const fold = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const placeCount = {};
  for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) if (p.l) placeCount[p.l] = (placeCount[p.l] || 0) + 1;
  const known = _knownPlayerNames();
  const playerByFold = new Map([...known].map(n => [fold(n), n]));
  const placeByFold = new Map(Object.keys(placeCount).map(n => [fold(n), n]));
  const suggestPlayer = (name) => known.has(NAME_MAP[name]) ? NAME_MAP[name] : name;
  const suggestPlace = (name) => LOCATION_MAP[name] || name.trim();

  // Who an existing player is, to tell whether it's the same person.
  const about = (name) => {
    let plays = 0, last = '', withSrc = 0;
    const co = {};
    for (const id in PLAY_HISTORY) for (const p of PLAY_HISTORY[id]) {
      if (!p.sc.some(x => x.n === name)) continue;
      plays++;
      if (p.date > last) last = p.date;
      if (p.sc.some(x => x.n === source)) withSrc++;
      for (const x of p.sc) if (x.n !== name && x.n !== source) co[x.n] = (co[x.n] || 0) + 1;
    }
    const top = Object.entries(co).sort((x, y) => y[1] - x[1]).slice(0, 2).map(e => esc(e[0]));
    return `${plays} play${plays !== 1 ? 's' : ''}${last ? `, last on ${_fmtDateShort(last)}` : ''}${top.length ? `, mostly with ${top.join(' and ')}` : ''}; ${withSrc ? `${withSrc} with ${esc(source)}` : `never with ${esc(source)}`}`;
  };

  const row = (kind, it, value) => `
    <div class="imp-new-row" data-kind="${kind}" data-uuid="${esc(it.uuid)}">
      <span class="imp-new-his">${esc(it.name)} <small>${it.plays} play${it.plays !== 1 ? 's' : ''}</small></span>
      <input type="text" value="${esc(value)}" autocomplete="off" aria-label="${esc(it.name)} here">
      <div class="imp-new-hint"></div>
    </div>`;

  // The line under each answer: links to someone here, a new one, or a name
  // that's taken and needs "same person?" answered.
  const update = (rowEl) => {
    const inp = rowEl.querySelector('input');
    const hint = rowEl.querySelector('.imp-new-hint');
    const v = inp.value.trim();
    rowEl.classList.remove('imp-need');
    if (!v) { hint.className = 'imp-new-hint'; hint.innerHTML = ''; return; }
    if (rowEl.dataset.kind === 'places') {
      const here = placeByFold.get(fold(v));
      hint.className = 'imp-new-hint ' + (here ? 'ok' : 'new');
      hint.innerHTML = here ? `The place here called <b>${esc(here)}</b> (${placeCount[here]} plays).` : 'A new place.';
      return;
    }
    const here = playerByFold.get(fold(v));
    if (!here) {
      const twin = [...rl.querySelectorAll('.imp-new-row[data-kind="players"] input')].some(o => o !== inp && fold(o.value) === fold(v));
      hint.className = 'imp-new-hint new';
      hint.innerHTML = twin ? 'A new player, and the same name as another row above: they’ll be one person.' : 'A new player.';
    } else if (rowEl.dataset.same === here) {
      hint.className = 'imp-new-hint ok';
      hint.innerHTML = `Same person as <b>${esc(here)}</b> here.`;
    } else {
      hint.className = 'imp-new-hint warn';
      hint.innerHTML = `There's already a <b>${esc(here)}</b> here: ${about(here)}. Same person?
        <span class="imp-new-ask"><button type="button" class="btn-ghost" data-imp="same">Yes, same person</button><button type="button" class="btn-ghost" data-imp="other">No, someone else</button></span>`;
    }
  };

  r.className = 'import-result info';
  r.style.display = 'block';
  rt.textContent = 'New in this upload';
  if (window._bglShareImport) {
    for (let el = r; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
    _shareNotice('info', 'New people in this file', ['Say who they are just below, then tap Import.']);
  }
  rl.innerHTML = `
    <div class="imp-new-help">Who are they here? Pick someone who is already in the app, or keep or type a new name. ${esc(source)}'s next uploads will remember the answer.</div>
    ${newPlayers.length ? `<div class="imp-new-sec">People</div>${newPlayers.map(it => row('players', it, suggestPlayer(it.name))).join('')}` : ''}
    ${newPlaces.length ? `<div class="imp-new-sec">Places</div>${newPlaces.map(it => row('places', it, suggestPlace(it.name))).join('')}` : ''}
    <div class="imp-new-actions">
      <button type="button" class="btn-primary" data-imp="go">Import</button>
      <button type="button" class="btn-ghost" data-imp="cancel">Cancel</button>
    </div>`;
  const rows = () => [...rl.querySelectorAll('.imp-new-row')];
  rows().forEach(update);
  // each answer's choices: everyone (or every place) here, the whole list on a tap (js/combo.js)
  if (typeof comboAttach === 'function') rows().forEach(rowEl => {
    const places = rowEl.dataset.kind === 'places';
    comboAttach(rowEl.querySelector('input'), { options: () => places ? Object.keys(placeCount).sort() : [...known].sort() });
  });
  r.scrollIntoView({ block: 'center', behavior: 'smooth' });

  return new Promise((resolve) => {
    rl.oninput = (e) => {
      const rowEl = e.target.closest('.imp-new-row');
      if (!rowEl) return;
      delete rowEl.dataset.same;
      rows().forEach(update);   // a name typed here can make another row a twin
    };
    rl.onclick = (e) => {
      const b = e.target.closest('[data-imp]');
      if (!b) return;
      const rowEl = b.closest('.imp-new-row');
      if (b.dataset.imp === 'same' && rowEl) {
        const inp = rowEl.querySelector('input');
        const here = playerByFold.get(fold(inp.value));
        inp.value = here;
        rowEl.dataset.same = here;
        update(rowEl);
        return;
      }
      if (b.dataset.imp === 'other' && rowEl) {
        const inp = rowEl.querySelector('input');
        const hint = rowEl.querySelector('.imp-new-hint');
        hint.className = 'imp-new-hint warn';
        hint.innerHTML = 'Then give them a name of their own, for example with a surname.';
        inp.focus();
        inp.select();
        return;
      }
      if (b.dataset.imp === 'cancel') { rl.onclick = rl.oninput = null; resolve(null); return; }
      // Import: every answer filled in, and every taken name confirmed as the same person.
      const out = { players: {}, places: {} };
      let stop = null;
      for (const rowEl of rows()) {
        const v = rowEl.querySelector('input').value.trim();
        const kind = rowEl.dataset.kind;
        const here = kind === 'players' ? playerByFold.get(fold(v)) : null;
        if (!v || (here && rowEl.dataset.same !== here)) {
          rowEl.classList.add('imp-need');
          stop = stop || rowEl;
          continue;
        }
        out[kind][rowEl.dataset.uuid] = here || (kind === 'places' && placeByFold.get(fold(v))) || v;
      }
      if (stop) { stop.scrollIntoView({ block: 'center', behavior: 'smooth' }); stop.querySelector('input').focus(); return; }
      rl.onclick = rl.oninput = null;
      resolve(out);
    };
  });
}

async function _importFromSource(source, src, data, showResult, finish) {
  const games = {}, players = {}, places = {};
  data.games.forEach(g => games[g.id] = g);
  data.players.forEach(p => players[p.id] = p);
  (data.locations || []).forEach(l => places[l.id] = l);
  const learned = await _loadSourceMaps(source);
  const nameOf = (p) => p ? (src.players[p.uuid] || learned.players[p.uuid] || null) : null;
  const placeOf = (l) => l ? (src.places[l.uuid] || learned.places[l.uuid] || null) : null;
  const skipWith = new Set(src.skipWith || []);
  const importAnyway = new Set(src.importAnyway || []);   // plays with them that they never logged

  // The game behind a play: its BGG id, else a game here with the same name.
  const byName = {};
  for (const g of _allGames()) if (g && g.bggId > 0 && g.name) byName[String(g.name).trim().toLowerCase()] = g.bggId;
  const bggIdOf = (g) => g ? (g.bggId || byName[String(g.bggName || g.name || '').trim().toLowerCase()] || 0) : 0;

  // 1. The plays to bring in.
  let withSkipped = 0, noGame = 0;
  const todo = [];
  for (const play of data.plays) {
    const people = (play.playerScores || []).map(ps => players[ps.playerRefId]);
    if (people.some(p => skipWith.has(nameOf(p))) && !importAnyway.has(play.uuid)) { withSkipped++; continue; }
    const bggId = bggIdOf(games[play.gameRefId]);
    if (!bggId) { noGame++; continue; }
    todo.push({ play, people, bggId });
  }

  // 2. Anyone or anywhere not known yet: ask before saving anything.
  const newPeople = new Map(), newPlaces = new Map();
  const count = (map, x) => { const it = map.get(x.uuid) || { uuid: x.uuid, name: x.name || '?', plays: 0 }; it.plays++; map.set(x.uuid, it); };
  for (const { play, people } of todo) {
    for (const p of people) if (p && !nameOf(p)) count(newPeople, p);
    const l = places[play.locationRefId];
    if (l && !placeOf(l)) count(newPlaces, l);
  }
  if (newPeople.size || newPlaces.size) {
    const answers = await _askNewPeople(source, [...newPeople.values()], [...newPlaces.values()]);
    if (!answers) { showResult('info', 'Import cancelled', ['Nothing was saved.']); return; }
    showResult('info', 'Importing…', ['Please wait…']);
    const saves = [];
    for (const kind of ['players', 'places']) {
      for (const uuid in answers[kind]) {
        learned[kind][uuid] = answers[kind][uuid];
        saves.push(_saveSourceMap(source, kind, uuid, answers[kind][uuid]));
      }
    }
    await Promise.all(saves);
  }

  // 3. Merge the plays, and any game the site doesn't know yet.
  const known = _knownPlayerNames();
  const newNames = new Set();
  let newPlays = 0, updatedPlays = 0, unchanged = 0, olderSkipped = 0, alreadyHere = 0, newGames = 0;
  const matched = new Set();   // plays here already matched to one of this upload's (_alreadyHere)
  const persists = [];
  for (const { play, people, bggId } of todo) {
    const g = games[play.gameRefId];
    if (!findGameByBggId(bggId)) {
      const entry = {
        id: 'imported_' + bggId, name: g.bggName || g.name, bggId, year: g.bggYear || null,
        designer: g.designers || '',
        players: (g.minPlayerCount && g.maxPlayerCount)
          ? (g.minPlayerCount === g.maxPlayerCount ? String(g.minPlayerCount) : `${g.minPlayerCount}-${g.maxPlayerCount}`) : '',
        playTime: (g.minPlayTime && g.maxPlayTime)
          ? (g.minPlayTime === g.maxPlayTime ? `${g.minPlayTime} min` : `${g.minPlayTime}-${g.maxPlayTime} min`) : '',
        categories: [], mechanics: [], description: '',
        bggRating: g.rating ? (g.rating / 10).toFixed(1) : null,
        urlImage: g.urlImage || g.urlThumb || null,
        imported: true,
      };
      EXTRA_GAMES[bggId] = entry;
      newGames++;
      persists.push(persistImportedGame(entry));
      if (entry.urlImage) persists.push(persistGameImage(bggId, entry.urlImage));
    }
    const stamp = play.playDate || play.entryDate || '';
    const date = stamp.slice(0, 10);
    const sc = (play.playerScores || []).map((ps, i) => {
      const n = nameOf(people[i]) || 'Anonymous player';
      if (!known.has(n)) newNames.add(n);
      return { n, s: ps.score !== null && ps.score !== undefined ? String(ps.score) : '', w: !!ps.winner, ...(ps.role ? { r: ps.role } : {}),
        ...(play.usesTeams && ps.team != null && ps.team !== '' ? { tm: String(Number(ps.team) + 1 || ps.team) } : {}) };
    });
    const entry = { bggId, date, sc, src: source };
    if (stamp.length > 10 && stamp !== date) entry.t = stamp;
    if (play.durationMin) entry.d = play.durationMin;
    if (play.board) entry.b = play.board;
    const where = placeOf(places[play.locationRefId]);
    if (where) entry.l = where;
    if (play.modificationDate) entry.m = play.modificationDate;
    if (play.entryDate) entry.e = play.entryDate;
    if (typeof bgsPlayExtras === 'function') Object.assign(entry, bgsPlayExtras(play, games, (ps, i) => sc[i] && sc[i].n));

    const saved = importedPlaysCache[play.uuid];
    if (saved && saved.m && entry.m && saved.m > entry.m) { olderSkipped++; continue; }
    if (!saved && _alreadyHere(bggId, entry, source, matched)) { alreadyHere++; continue; }
    const status = _mergePlayIntoHistory(play.uuid, entry);
    if (status === 'same') { unchanged++; continue; }
    persists.push(persistImportedPlay(play.uuid, entry));
    if (status === 'new') newPlays++; else updatedPlays++;
  }
  await Promise.all(persists);

  if (typeof mergeManualPlays === 'function') { mergeManualPlays(); _sortPlayHistory(); }   // re-pair the app's own plays
  const plural = (n, w) => `${n} ${w}${n !== 1 ? 's' : ''}`;
  const nothingNew = !newPlays && !updatedPlays && !newGames;
  const skipNames = [...skipWith].join(', ');
  finish(nothingNew ? 'info' : 'success', nothingNew ? 'Nothing new' : 'Import successful ✓', [
    newPlays ? `+${plural(newPlays, 'new play')}` : '',
    updatedPlays ? `✏️ ${plural(updatedPlays, 'play')} updated` : '',
    newGames ? `+${plural(newGames, 'new game')}` : '',
    newNames.size ? `+${plural(newNames.size, 'new player')}` : '',
    unchanged ? `${plural(unchanged, 'play')} already up to date` : '',
    withSkipped ? `${plural(withSkipped, 'play')} with ${_escapeHtml(skipNames)} skipped: ${_escapeHtml(skipNames)}'s own copy is kept` : '',
    alreadyHere ? `${plural(alreadyHere, 'play')} skipped: already logged by someone else` : '',
    olderSkipped ? `${plural(olderSkipped, 'play')} skipped: the app has a newer version` : '',
    noGame ? `${plural(noGame, 'play')} skipped: the game isn't linked to BGG in BGStats` : '',
  ]);
}

// Installable app + offline support (sw.js).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => reg.update()).catch(() => {});   // pick up a new version now
  });
}
