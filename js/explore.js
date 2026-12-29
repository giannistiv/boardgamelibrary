const PIE_COLORS = ['#e2b04a','#4fc3f7','#22c55e','#f87171','#a78bfa','#f59e0b','#ec4899','#14b8a6','#8b5cf6','#6366f1'];

// BG Stats hints are for whoever uses it with the app: Στιβ and Δημητρης, whose
// plays came from it, not everyone who logs here (the user, 24 Dec 2026: easier for others).
function _exUsesBgs() { const me = typeof _navPlayer === 'function' ? _navPlayer() : ''; return ['Στιβ', 'Δημητρης'].includes(typeof _origCanon === 'function' ? _origCanon(me) : me); }
function buildPieHtml(data, _passedTotal, title, maxVisible) {
  if (!data || Object.keys(data).length === 0) return '';
  const sorted = Object.entries(data).sort((a, b) => b[1] - a[1]);
  // Use the SUM of the slice values, not the caller-supplied total. Locations
  // are optional on plays, so a "player total" coming in here would leave the
  // pie short of 360° and the percentages summing to <100%. Each chart should
  // describe what's *in* it, full circle.
  const total = sorted.reduce((sum, [, count]) => sum + count, 0);
  if (total <= 0) return '';
  let gradParts = [];
  let angle = 0;
  const items = [];
  sorted.forEach(([label, count], i) => {
    const pct = (count / total * 100);
    const color = PIE_COLORS[i % PIE_COLORS.length];
    gradParts.push(`${color} ${angle.toFixed(1)}deg ${(angle + pct * 3.6).toFixed(1)}deg`);
    angle += pct * 3.6;
    items.push({ label, count, pct: Math.round(pct), color });
  });
  const grad = `conic-gradient(${gradParts.join(',')})`;
  const limit = maxVisible && items.length > maxVisible ? maxVisible : items.length;
  const visibleHtml = items.slice(0, limit).map(it =>
    `<div class="pie-legend-item"><span class="pie-legend-dot" style="background:${it.color}"></span>${it.label}<span class="pie-legend-pct">${it.pct}%</span></div>`
  ).join('');
  const hiddenHtml = items.length > limit ? items.slice(limit).map(it =>
    `<div class="pie-legend-item"><span class="pie-legend-dot" style="background:${it.color}"></span>${it.label}<span class="pie-legend-pct">${it.pct}%</span></div>`
  ).join('') : '';
  const showMoreBtn = hiddenHtml ? `<div class="pie-legend-hidden" style="display:none">${hiddenHtml}</div><button class="pie-legend-more" onclick="var h=this.previousElementSibling;h.style.display=h.style.display==='none'?'block':'none';this.textContent=h.style.display==='none'?'Show more':'Show less'">Show more</button>` : '';
  return `<div class="chart-block">
    <div class="chart-block-title">${title}</div>
    <div class="pie-wrap">
      <div class="pie" style="background:${grad}"><div class="pie-center">${total}</div></div>
      <div class="pie-legend">${visibleHtml}${showMoreBtn}</div>
    </div>
  </div>`;
}

function buildChartsHtml(days, locations, total) {
  const dayPie = buildPieHtml(days, total, 'Play Days');
  const locPie = buildPieHtml(locations, total, 'Locations', 5);
  if (!dayPie && !locPie) return '';
  return `<div class="stats-section"><div class="chart-row">${dayPie}${locPie}</div></div>`;
}

// ── The shared view (#games-view) ──
// Once "Explore", now the screens of several destinations (js/nav.js):
//   Library → Find a game ('games')        Play → Latest plays, Tonight, Campaigns
//   Crowdfunding → its lists ('trending')   Group → Players, Stats
let _exploreTab = 'games'; // the screen on show; survives re-renders and modal round-trips
let _explorePlaysShown = 40;   // Latest plays: how many are on show
let _exSel = null;             // Latest plays: the plays picked for BG Stats (a Set), or null when not picking
let _exPressAt = 0;            // when a long press started picking (the tap that ends it isn't a pick)
const EX_PRESS_MS = 480;
let _explorePlaysWho = (() => { try { return localStorage.getItem('bgl-plays-who') === 'mine' ? 'mine' : 'all'; } catch (_) { return 'all'; } })();   // Latest plays: everyone's or yours

const EX_GROUP_LINES = 5;   // Latest plays: a card's lines before "3 more"
function showGamesView() {
  const container = document.getElementById('games-view');

  // ── Shared computations across all three sub-tabs ──
  const gamePlayCounts = {};
  const allDays = {};
  const allLocs = {};
  let totalPlays = 0;
  const playerStats = {};
  const allPlays = [];

  for (const bggId in PLAY_HISTORY) {
    const game = findGameByBggId(bggId)
      || { id: 'bgg_' + bggId, name: 'Game #' + bggId, bggId: Number(bggId), spineColor: '#555', categories: [] };
    for (const play of PLAY_HISTORY[bggId]) {
      totalPlays++;
      allPlays.push({ game, date: play.date, t: play.t, e: play.e, sc: play.sc, b: play.b || '', play });
      if (!gamePlayCounts[bggId]) gamePlayCounts[bggId] = { game, count: 0 };
      gamePlayCounts[bggId].count++;

      const [y, m, d] = play.date.split('-').map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      const dayName = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][dow];
      allDays[dayName] = (allDays[dayName] || 0) + 1;

      const loc = play.l || '';
      if (loc) allLocs[loc] = (allLocs[loc] || 0) + 1;

      const decided = !isNoResultPlay(play, bggId);  // no result: neither won nor lost
      for (const s of play.sc) {
        if (HIDDEN_PLAYERS.has(s.n)) continue;
        if (!playerStats[s.n]) playerStats[s.n] = { plays: 0, wins: 0, decided: 0, games: new Set() };
        playerStats[s.n].plays++;
        if (decided && !isNoResultSeat(s)) playerStats[s.n].decided++;
        if (s.w) playerStats[s.n].wins++;
        playerStats[s.n].games.add(Number(bggId));
      }
    }
  }
  allPlays.sort((a, b) => byPlayOrder(b, a));

  const gameRowHtml = (game, detail) => {
    const imgSrc = game.bggId >= 0 ? `images/${game.bggId}.jpg` : '';
    return `<div class="stats-game-row" data-bgg-id="${game.bggId}">
      ${imgSrc ? `<img class="stats-game-img" src="${imgSrc}" alt="" onerror="__imgFallback(this, ${game.bggId})">` : ''}
      <div class="stats-game-info">
        <div class="stats-game-name">${game.name}</div>
        <div class="stats-game-detail">${detail}</div>
      </div>
    </div>`;
  };

  // ── Library → Find a game: search and filters across every catalogue ──
  // Before a search there's something to pick from (the user, 28 Dec 2026: the
  // page opened empty): your own games you haven't played, or not for long, and
  // what the group has been playing without you.
  const buildFindIdeas = () => {
    const viewer = typeof _navPlayer === 'function' ? _navPlayer() : null;
    if (!viewer) return '';
    const last = {}, lately = {};
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return _exDay(d.getTime()); };
    const recent = day(90), long = day(270);
    for (const p of allPlays) {
      const id = p.game.bggId;
      if ((p.sc || []).some(s => s && s.n === viewer)) { if (!last[id] || p.date > last[id]) last[id] = p.date; }
      else if (p.date >= recent) lately[id] = (lately[id] || 0) + 1;
    }
    const own = (typeof _gnOwned === 'function' ? [..._gnOwned()] : []).filter(id => id > 0).map(id => findGameByBggId(id)).filter(g => g && !isExpansion(g) && !(typeof isBggExpansion === 'function' && isBggExpansion(g.bggId)));
    const rate = (g) => Number(g.rating || g.bggRating) || 0;
    const never = own.filter(g => !last[g.bggId]).sort((a, b) => rate(b) - rate(a) || String(a.name).localeCompare(b.name));
    const old = own.filter(g => last[g.bggId] && last[g.bggId] < long).sort((a, b) => last[a.bggId].localeCompare(last[b.bggId]));
    const group = Object.keys(lately).filter(id => !last[id]).sort((a, b) => lately[b] - lately[a]).map(id => findGameByBggId(id)).filter(Boolean);
    const part = (title, list, sub) => (list.length ? `<div class="stats-section fi-part"><div class="stats-section-title">${title}</div>
        <div class="fi-grid">${list.slice(0, 6).map(g => `<button type="button" class="fi-tile" data-bgg-id="${g.bggId}"><img src="images/${g.bggId}.jpg" alt="" loading="lazy" onerror="__imgFallback(this, ${g.bggId})"><b>${_escapeHtml(g.name)}</b><span>${sub(g)}</span></button>`).join('')}</div></div>` : '');
    return part('Yours, not played yet', never, g => (g.players ? _gbPlayersText(g.players) : ''))
      + part('Not played for a long time', old, g => _fmtDateShort(last[g.bggId]))
      + part('Your group plays, you haven&rsquo;t', group, g => `${lately[g.bggId]} play${lately[g.bggId] !== 1 ? 's' : ''} lately`);
  };
  const buildGamesTab = () => {
    const ideas = buildFindIdeas();
    return `${buildGameBrowserHtml()}
      <div id="games-curated">${ideas || '<div class="stats-player-sub gb-idle">Type a name to find a game: the ones on your shelves and in your plays first, then all of BoardGameGeek. Or open Filters to browse by players, time, weight and more.</div>'}</div>`;
  };

  // ── Group → Stats: the most played, the newest ratings, when and where ──
  const buildCuratedHtml = () => {
    const cutoff = (() => {
      const d = new Date();
      d.setDate(d.getDate() - 90);
      return d.toISOString().slice(0, 10);
    })();
    const recentCounts = {};
    for (const p of allPlays) {
      if (p.date < cutoff) continue;
      const id = p.game.bggId;
      if (!recentCounts[id]) recentCounts[id] = { game: p.game, count: 0, lastPlayed: '' };
      recentCounts[id].count++;
      if (p.date > recentCounts[id].lastPlayed) recentCounts[id].lastPlayed = p.date;
    }
    const mostPlayedRecent = Object.values(recentCounts)
      .sort((a, b) => b.count - a.count || b.lastPlayed.localeCompare(a.lastPlayed)).slice(0, 10);
    const topGames = Object.values(gamePlayCounts).sort((a, b) => b.count - a.count).slice(0, 15);

    const newestRatings = [];
    for (const bggId in ratingsCache) {
      for (const player in ratingsCache[bggId]) {
        const r = ratingsCache[bggId][player];
        const value = typeof r === 'number' ? r : (r && r.value) || 0;
        const updatedAt = (r && typeof r === 'object' && r.updatedAt) || 0;
        if (!value) continue;
        newestRatings.push({ bggId: Number(bggId), player, value, updatedAt });
      }
    }
    newestRatings.sort((a, b) => b.updatedAt - a.updatedAt);
    const newestTop = newestRatings.filter(r => r.updatedAt > 0).slice(0, 10);
    const ratingRowHtml = (r) => {
      const game = findGameByBggId(r.bggId) || { name: 'Game #' + r.bggId, bggId: r.bggId };
      const imgSrc = r.bggId >= 0 ? `images/${r.bggId}.jpg` : '';
      return `<div class="stats-game-row" data-bgg-id="${r.bggId}">
        ${imgSrc ? `<img class="stats-game-img" src="${imgSrc}" alt="" onerror="__imgFallback(this, ${r.bggId})">` : ''}
        <div class="stats-game-info">
          <div class="stats-game-name">${game.name}</div>
          <div class="stats-game-detail">${r.player} &middot; ${_timeAgo(r.updatedAt)}</div>
        </div>
        <div class="stats-game-wr" style="color:#e2b04a">&#9733; ${r.value}</div>
      </div>`;
    };

    return `
      ${mostPlayedRecent.length > 0 ? `<div class="stats-section">
        <div class="stats-section-title">Most Played Recently</div>
        <div class="stats-player-sub" style="margin:-0.3rem 0 0.6rem">Last 90 days</div>
        ${mostPlayedRecent.map(gs => gameRowHtml(gs.game, `${gs.count} play${gs.count !== 1 ? 's' : ''} &middot; Last: ${_fmtDateShort(gs.lastPlayed)}`)).join('')}
      </div>` : ''}

      <div class="stats-section">
        <div class="stats-section-title">Most Played All-Time</div>
        ${topGames.map(gs => gameRowHtml(gs.game, `${gs.count} play${gs.count !== 1 ? 's' : ''}`)).join('')}
      </div>

      ${newestTop.length > 0 ? `<div class="stats-section">
        <div class="stats-section-title">Newest Ratings</div>
        ${newestTop.map(ratingRowHtml).join('')}
      </div>` : ''}`;
  };

  // ── Players sub-tab ──
  const wrColor = (wr) => {
    if (wr >= 70) return '#22c55e';
    if (wr >= 50) return '#a3e635';
    if (wr >= 35) return '#e2b04a';
    return '#f87171';
  };
  const topPlayers = Object.entries(playerStats)
    .filter(([, d]) => d.plays >= 1)
    .map(([name, d]) => ({ name, plays: d.plays, wins: d.wins, games: d.games.size, wr: d.decided ? Math.round(d.wins / d.decided * 100) : 0 }))
    .sort((a, b) => b.plays - a.plays);

  const buildPlayersTab = () => `
    <div class="stats-section stats-players-section">
      <div class="stats-section-title">Players (${topPlayers.length})</div>
      <input type="text" class="insights-search" id="insights-player-search" placeholder="Search players..." autocomplete="off">
      <div id="insights-player-list" class="insights-player-scroll">
        ${_renderInsightsPlayers(topPlayers, wrColor)}
      </div>
    </div>`;

  // ── Stats sub-tab ──
  const buildStatsTab = () => {
    return `
      <div class="stats-section"><div class="chart-row">${buildPieHtml(allDays, totalPlays, 'Play Days')}${buildPieHtml(allLocs, totalPlays, 'Locations', 5)}</div></div>
      ${buildCuratedHtml()}`;
  };
  // ── Play → Latest plays: everyone's or just yours, newest first ──
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  const meCanon = me && typeof _origCanon === 'function' ? _origCanon(me) : me;
  const isMine = (p) => (p.sc || []).some(s => s && (s.n === me || (typeof _origCanon === 'function' && _origCanon(s.n) === meCanon)));
  const playsWho = me && _explorePlaysWho === 'mine' ? 'mine' : 'all';
  const shownPlays = playsWho === 'mine' ? allPlays.filter(isMine) : allPlays;
  const buildPlaysTab = () => {
    const imgOf = (p) => (p.game.bggId >= 0 ? `<img class="ex-play-img" src="images/${p.game.bggId}.jpg" alt="" loading="lazy" onerror="__imgFallback(this, ${p.game.bggId})">` : '<span class="ex-play-img"></span>');
    const topOf = (p) => `<div class="stats-recent-top">
            <span class="stats-recent-game">${_escapeHtml(p.game.name)}</span>
            <span class="stats-recent-date">${_fmtDateShort(p.date)}</span>
          </div>`;
    const playRowHtml = (p, i) => {
      const scoresHtml = _playScoresHtml(p.sc, _playLost(p.play, p.game.bggId));
      const boardHtml = p.b ? `<div class="stats-recent-result">&#9876; ${_escapeHtml(p.b)}</div>` : '';
      const on = _exSel && _exSel.has(p.play);
      return `<div class="stats-recent-play ex-play${_exSel ? ' ex-picking' : ''}${on ? ' ex-picked' : ''}" data-bgg-id="${p.game.bggId}" data-ex-i="${i}"${_exSel ? ` role="checkbox" aria-checked="${!!on}"` : ''}>
        ${_exSel ? '<span class="ex-check" aria-hidden="true"></span>' : ''}${imgOf(p)}
        <div class="ex-play-main">
          ${topOf(p)}
          <div class="play-scores" style="margin-top:0.3rem">${scoresHtml}</div>
          ${boardHtml}
        </div>
      </div>`;
    };
    // The same game more than once in a day at the same table: one card, a line
    // a play (the user, 28 Dec 2026: Kitchen Rush four times filled the screen).
    // While picking plays for BG Stats each one is a row of its own.
    const namesOf = (p) => (p.sc || []).map(s => s && s.n).filter(Boolean);
    const groupPlays = (list) => {
      const out = [];
      list.forEach((p, i) => {
        const names = namesOf(p);
        const g = _exSel ? null : out.find(x => x.p.date === p.date && x.p.game.bggId === p.game.bggId && names.some(n => x.names.has(n)));
        if (g) { g.plays.push([p, i]); names.forEach(n => g.names.add(n)); } else out.push({ p, names: new Set(names), plays: [[p, i]] });
      });
      return out;
    };
    const groupHtml = (g) => {
      if (g.plays.length === 1) return playRowHtml(...g.plays[0]);
      const table = (p) => namesOf(p).slice().sort().join('|');
      const same = g.plays.every(([p]) => table(p) === table(g.p));
      const line = ([p, i], k) => {
        const lost = _playLost(p.play, p.game.bggId), sc = p.sc || [];
        const all = sc.length > 0 && sc.every(s => s.w || isNoResultSeat(s)) && sc.some(s => s.w);
        // the whole table won or lost together: said once; otherwise who won, and the scores
        const plain = same && !sc.some(s => s.s || s.r || s.tm) && (all || lost);
        return `<div class="ex-line"${k >= EX_GROUP_LINES ? ' hidden' : ''} data-ex-i="${i}">${p.b ? `<span class="ex-line-b">${_escapeHtml(p.b)}</span>` : ''}${plain
          ? `<span class="play-score ${all ? 'winner' : 'lost'}"><span class="trophy">${all ? '&#9733;' : '&#9760;&#65038;'}</span>${all ? 'Won' : 'Lost'}</span>`
          : `<span class="play-scores">${_playScoresHtml(sc, lost)}</span>`}</div>`;
      };
      const more = g.plays.length - EX_GROUP_LINES;
      return `<div class="stats-recent-play ex-play" data-bgg-id="${g.p.game.bggId}">
        ${imgOf(g.p)}
        <div class="ex-play-main">
          ${topOf(g.p)}
          <div class="ex-group-who">${g.plays.length} plays${same ? ` &middot; ${namesOf(g.p).map(_escapeHtml).join(', ')}` : ''}</div>
          ${g.plays.map(line).join('')}
          ${more > 0 ? `<button type="button" class="lp-textbtn" data-ex-lines>${more} more</button>` : ''}
        </div>
      </div>`;
    };
    const logBtn = typeof logPlayBtnHtml === 'function' ? logPlayBtnHtml(null, 'plays') : '';
    // everyone's or yours: the same list, the same rows
    const seg = me ? `<div class="ex-plays-who"><div class="seg" role="tablist" aria-label="Whose plays">
        <button type="button" class="seg-btn${playsWho === 'all' ? ' active' : ''}" data-plays-who="all" role="tab" aria-selected="${playsWho === 'all'}">Everyone</button>
        <button type="button" class="seg-btn${playsWho === 'mine' ? ' active' : ''}" data-plays-who="mine" role="tab" aria-selected="${playsWho === 'mine'}">Yours</button>
      </div></div>` : '';
    // several plays at once into BG Stats, as one file (js/bgstats-share.js)
    const lastDay = shownPlays.length ? shownPlays[0].date : '';
    const lastDayN = shownPlays.filter(p => p.date === lastDay).length;
    // a long press on a play starts picking (the user, 28 Nov 2026: instead of a button)
    const pickBtn = '';
    const bar = _exSel ? `<div class="ex-pickbar" role="region" aria-label="Plays picked for BG Stats">
        <div class="ex-pickbar-top"><b data-ex-count>${_exSel.size} picked</b>
          ${lastDay ? `<button type="button" class="ex-pick-day" data-ex-pick="day">${_fmtDateShort(lastDay)}&rsquo;s ${lastDayN}</button>` : ''}
          <button type="button" class="ex-pick-x" data-ex-pick="cancel">Cancel</button></div>
        <div class="ex-pick-acts">
          <button type="button" class="bgs-btn bgs-main" data-ex-pick="send"${_exSel.size ? '' : ' disabled'}>Send as one file</button>
          <button type="button" class="bgs-btn" data-ex-pick="each"${_exSel.size ? '' : ' disabled'}>One by one</button>
        </div>
      </div>` : '';
    return `${seg}${!_exSel && typeof bggPlaysBarHtml === 'function' ? bggPlaysBarHtml() : ''}${logBtn || pickBtn ? `<div class="ex-log">${logBtn}${pickBtn}</div>` : ''}
      ${_exSel ? '<div class="ex-pick-hint">Tap the plays to pick them. They go to BG Stats together, in one file.</div>'
        : shownPlays.length && typeof bgsSendPlays === 'function' && _exUsesBgs() ? '<div class="ex-pick-hint">Press and hold a play to pick several for BG Stats.</div>' : ''}
      <div class="stats-section">
        ${groupPlays(shownPlays.slice(0, _explorePlaysShown)).map(groupHtml).join('') || '<div class="stats-player-sub gb-empty">No plays of yours yet. Log one and it shows here.</div>'}
        ${shownPlays.length > _explorePlaysShown ? `<button type="button" class="gb-more" id="ex-plays-more">Show more</button>` : ''}
      </div>${bar}`;
  };

  if (_exploreTab === 'trending' && !(typeof trendingAllowed === 'function' && trendingAllowed())) _exploreTab = 'games';
  const tabContent = _exploreTab === 'players' ? buildPlayersTab()
    : _exploreTab === 'trending' ? buildTrendingTabHtml()
    : _exploreTab === 'stats' ? buildStatsTab()
    : _exploreTab === 'tonight' ? buildTonightTabHtml()
    : _exploreTab === 'plays' ? buildPlaysTab()
    : _exploreTab === 'campaigns' ? buildCampaignsTabHtml()
    : buildGamesTab();
  const counts = `${totalPlays.toLocaleString('en')} plays &middot; ${Object.keys(gamePlayCounts).length} games &middot; ${topPlayers.length} players`;
  const [title, sub] = {
    games: ['Find a game', 'Every game on your shelves and in your plays, and all of BoardGameGeek.'],
    tonight: ['Tonight', 'What should we play tonight? Pick how many of you are playing, whose place it is and how long you have.'],
    campaigns: ['Campaigns', 'Your campaigns and where each one stands, and the ones you can start for your group.'],
    plays: ['Latest plays', `${playsWho === 'mine' ? 'Your' : 'Everyone&rsquo;s'} plays, newest first &middot; ${shownPlays.length.toLocaleString('en')} in all`],
    trending: ['Crowdfunding', 'The crowdfunding campaigns running now, the new games everyone&rsquo;s talking about and what&rsquo;s new for the games you own.'],
    players: ['Players', counts],
    stats: ['Group stats', counts],
  }[_exploreTab] || ['Find a game', ''];

  container.innerHTML = `
    <div class="stats-header">
      <div class="stats-player-name">${title}</div>
      <div class="stats-player-sub">${sub}</div>
    </div>
    ${tabContent}
  `;
  const morePlays = container.querySelector('#ex-plays-more');
  if (morePlays) morePlays.addEventListener('click', () => { _explorePlaysShown += 40; showGamesView(); });
  container.querySelectorAll('[data-plays-who]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.playsWho === _explorePlaysWho) return;
    _explorePlaysWho = b.dataset.playsWho;
    _explorePlaysShown = 40;
    try { localStorage.setItem('bgl-plays-who', _explorePlaysWho); } catch (_) {}
    showGamesView();
  }));
  container.querySelectorAll('[data-ex-lines]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();   // not a tap on the card
    b.parentElement.querySelectorAll('.ex-line[hidden]').forEach(x => { x.hidden = false; });
    b.remove();
  }));
  if (_exploreTab === 'campaigns') wireCampaignsTab(container);

  // Latest plays: picking plays for BG Stats
  container.querySelectorAll('[data-ex-pick]').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.exPick;
    if (k === 'start') { _exSel = new Set(); showGamesView(); return; }
    if (k === 'cancel') { _exSel = null; showGamesView(); return; }
    if (k === 'day') {
      const day = shownPlays.length ? shownPlays[0].date : '';
      const those = shownPlays.filter(p => p.date === day);
      const all = those.every(p => _exSel.has(p.play));
      those.forEach(p => { if (all) _exSel.delete(p.play); else _exSel.add(p.play); });
      showGamesView();
      return;
    }
    const picked = () => shownPlays.filter(p => _exSel.has(p.play)).reverse().map(p => [p.game.bggId, p.play]);   // oldest first
    if (k === 'each' && _exSel && _exSel.size) { openBgsOneByOne(picked()); return; }
    if (k === 'send' && _exSel && _exSel.size) {
      const list = picked();
      const r = await bgsSendPlays(list);
      if (r === 'shared' || r === 'saved') {
        if (typeof _acctToast === 'function') _acctToast(r === 'saved'
          ? `Saved ${list.length} plays as one file in your downloads: open it with BG Stats. Or send them one by one.`
          : `Sent ${list.length} plays to BG Stats.`, 7000);
        if (r === 'shared') { _exSel = null; showGamesView(); }
      }
    }
  }));

  // Latest plays: press and hold a play to start picking, with it picked
  if (_exploreTab === 'plays' && typeof bgsSendPlays === 'function') {
    container.querySelectorAll('[data-ex-i]').forEach(el => {
      let timer = null, at = null;
      const stop = () => { clearTimeout(timer); timer = null; };
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || _exSel) return;
        at = [e.clientX, e.clientY];
        stop();
        timer = setTimeout(() => {
          timer = null;
          const p = shownPlays[Number(el.dataset.exI)];
          if (!p) return;
          _exSel = new Set([p.play]);
          _exPressAt = Date.now();
          if (navigator.vibrate) navigator.vibrate(25);
          showGamesView();
        }, EX_PRESS_MS);
      });
      el.addEventListener('pointermove', (e) => { if (timer && at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) stop(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, stop));
      el.addEventListener('contextmenu', (e) => e.preventDefault());   // a phone's own long-press menu
    });
  }

  // Wire game/play rows (covers every sub-tab's [data-bgg-id] rows)
  container.querySelectorAll('.stats-section [data-bgg-id]').forEach(el => {
    el.addEventListener('click', () => {
      if (_exSel && Date.now() - _exPressAt < 700) return;   // the release of the long press that started picking
      if (_exSel && el.dataset.exI != null) {   // picking: a tap picks the play, or puts it back
        const p = shownPlays[Number(el.dataset.exI)];
        if (!p) return;
        if (_exSel.has(p.play)) _exSel.delete(p.play); else _exSel.add(p.play);
        el.classList.toggle('ex-picked', _exSel.has(p.play));
        el.setAttribute('aria-checked', String(_exSel.has(p.play)));
        const c = container.querySelector('[data-ex-count]');
        if (c) c.textContent = `${_exSel.size} picked`;
        const send = container.querySelector('[data-ex-pick="send"]');
        if (send) send.disabled = !_exSel.size;
        return;
      }
      const game = findGameByBggId(el.dataset.bggId);
      if (game) openModal(game);
    });
  });

  // Games sub-tab: search + filters across every catalogue
  if (_exploreTab === 'games') wireGameBrowser(container);
  if (_exploreTab === 'tonight') wireTonightTab(container);
  if (_exploreTab === 'trending') wireTrendingTab(container);

  // Players sub-tab: player search
  const playerSearchEl = document.getElementById('insights-player-search');
  if (playerSearchEl) {
    playerSearchEl.addEventListener('input', () => {
      const q = playerSearchEl.value.toLowerCase();
      const filtered = q ? topPlayers.filter(p => p.name.toLowerCase().includes(q)) : topPlayers;
      const listEl = document.getElementById('insights-player-list');
      listEl.innerHTML = _renderInsightsPlayers(filtered, wrColor);
      _wireInsightsPlayerClicks(listEl);
    });
    _wireInsightsPlayerClicks(container);
  }
}


// ── Play → Campaigns: every campaign in one list ──
// The games with a campaign sheet (Codenames: Critical Role Adventures, Rove,
// Mini Rogue, Mini Rogue: The Council, Gloomhaven: Buttons & Bugs and Dungeon Crawler Carl: Unstoppable on their game page's Campaign tab,
// Oathsworn and the Marvel Champions Gauntlet on the campaign page), open to everyone: your own
// campaign's progress, or a start. Then the campaigns followed from the plays
// (CAMPAIGN_PROGRESS) you were in: only yours, nobody else's (the user, 2 Nov
// 2026). A bar goes green when you've done the final scenario, and is faded
// where your plays start mid-campaign (the earlier ones aren't logged).
const EX_SHEETS = [
  { kind: 'cr', id: () => (typeof CNCR_BGGID !== 'undefined' ? CNCR_BGGID : 0), what: 'The map, the heroes and each mission&rsquo;s rules' },
  { kind: 'rove', id: () => (typeof ROVE_BGGID !== 'undefined' ? ROVE_BGGID : 0), what: 'The Rovers, the lyst and the ether' },
  { kind: 'mr', id: () => (typeof MR_BGGID !== 'undefined' ? MR_BGGID : 0), what: 'Your road through the chapters, Perk Points, Skills and Relics' },
  { kind: 'mrc', id: () => (typeof MRC_BGGID !== 'undefined' ? MRC_BGGID : 0), what: 'The chapters, Perk Points, Skills and Relics' },
  { kind: 'oath', id: () => (typeof OATHSWORN_BGGID !== 'undefined' ? OATHSWORN_BGGID : 0), what: 'The trail through the Deepwood and the boss rankings' },
  { kind: 'gauntlet', id: () => (typeof MC_BGGID !== 'undefined' ? MC_BGGID : 0), what: 'The Gauntlet: every villain in release order, on Expert' },
  { kind: 'clank', id: () => (typeof CL_BGGID !== 'undefined' ? CL_BGGID : 0), what: 'Mission Reports, Associate Status and the Dran Enterprises Track' },
  { kind: 'bb', id: () => (typeof BB_BGGID !== 'undefined' ? BB_BGGID : 0), what: 'The deck of scenarios, the items you&rsquo;ve unlocked and every attempt' },
  { kind: 'dcc', id: () => (typeof DCC_BGGID !== 'undefined' ? DCC_BGGID : 0), what: 'The campaign sheet floor by floor, XP and benefits, and the Arcade high scores' },
  { kind: 'dtm', id: () => (typeof DTM_BGGID !== 'undefined' ? DTM_BGGID : 0), what: 'The 20 Missions, their villains, and everyone&rsquo;s Perk Sheet' },
  { kind: 'dorf', id: () => (typeof DF_BGGID !== 'undefined' ? DF_BGGID : 0), what: 'The High Score List, the Advancement track and everything you unlock' },
];
let _exSheets = null;      // kind → the viewer's campaigns [{cid, name, pct, text, done, at}], once loaded
let _exSheetsFor = null;   // whose they are
const _exDay = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// The viewer's campaigns of each sheet game, newest first.
async function _exLoadSheets() {
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  const out = {};
  const canon = (n) => (typeof _origCanon === 'function' ? _origCanon(n) : n);
  const isMe = (n) => !!me && !!n && canon(n) === canon(me);
  const add = (kind, cid, c, sum, name) => {
    if (!sum) return;
    (out[kind] = out[kind] || []).push({ cid, name, ...sum, stopped: c.status === 'stopped', at: _exDay(c.updated || c.created) });
  };
  await Promise.all([
    typeof _crLoad === 'function' && _crLoad(true).then(() => {
      for (const cid in _crCamps) {
        const c = _crCamps[cid];
        if (!_crList(c.players).concat(c.gm || []).some(isMe)) continue;
        add('cr', cid, c, crSummary(c), c.name || CR_SLOTS.map(s => (c.heroes || {})[s]).filter(h => h && h.id).map(_crHeroName).join(', '));
      }
    }).catch(e => console.warn('Campaigns: Codenames', e)),
    typeof _rvLoad === 'function' && _rvLoad(true).then(() => {
      for (const cid in _rvCamps) if (_rvMine(_rvCamps[cid])) add('rove', cid, _rvCamps[cid], rvSummary(_rvCamps[cid]), _rvCamps[cid].name || _rvParty(_rvCamps[cid]).players.join(', '));
    }).catch(e => console.warn('Campaigns: Rove', e)),
    typeof _mrLoad === 'function' && _mrLoad(true).then(() => {
      for (const cid in _mrCamps) {
        const c = _mrCamps[cid];
        if (!isMe(c.player)) continue;
        add(Number(c.game) === MRC_BGGID ? 'mrc' : 'mr', cid, c, mrSummary(c), c.name || _mrCharName(c));
      }
    }).catch(e => console.warn('Campaigns: Mini Rogue', e)),
    typeof _clLoad === 'function' && _clLoad(true).then(() => {
      for (const cid in _clCamps) if (_clMine(_clCamps[cid])) add('clank', cid, _clCamps[cid], clSummary(_clCamps[cid]), _clCamps[cid].name || _clList(_clCamps[cid].players).join(', '));
    }).catch(e => console.warn('Campaigns: Clank! Legacy', e)),
    typeof _bbLoad === 'function' && _bbLoad(true).then(() => {
      for (const cid in _bbCamps) if (isMe(_bbCamps[cid].player)) add('bb', cid, _bbCamps[cid], bbSummary(_bbCamps[cid]), _bbCamps[cid].name || _bbCharName(_bbLast(_bbCamps[cid])));
    }).catch(e => console.warn('Campaigns: Buttons & Bugs', e)),
    typeof _dcLoad === 'function' && _dcLoad(true).then(() => {
      for (const cid in _dcCamps) if (_dcSeats(_dcCamps[cid]).some(p => isMe(p.n))) add('dcc', cid, _dcCamps[cid], dcSummary(_dcCamps[cid]), _dcCamps[cid].name || _dcPartyText(_dcCamps[cid]));
    }).catch(e => console.warn('Campaigns: Dungeon Crawler Carl', e)),
    typeof _dtmLoad === 'function' && _dtmLoad(true).then(() => {
      const sum = dtmSummary(me);
      if (sum) add('dtm', 'sheet', { updated: Date.now() }, sum, 'Your Perk Sheet');
    }).catch(e => console.warn('Campaigns: Dice Throne Missions', e)),
    ...['oath', 'gauntlet', 'dorf'].map(kind => typeof pcLoad === 'function' && pcLoad(kind).then(camps => {
      for (const cid in camps) if (pcIsMine(camps[cid])) add(kind, cid, camps[cid], pcSummary(kind, cid, camps[cid]), camps[cid].name || pcPlayers(camps[cid]).join(', '));
    }).catch(e => console.warn('Campaigns:', kind, e))),
  ]);
  for (const k in out) out[k].sort((a, b) => (a.stopped - b.stopped) || b.at.localeCompare(a.at));
  _exSheets = out;
  _exSheetsFor = me;
}

// A progress bar: green when done; faded up to where your plays start.
function _exBarHtml(pct, done, firstPct) {
  const w = Math.max(3, Math.min(100, pct));
  const known = firstPct > 0 && w > 0 ? Math.min(100, Math.round(firstPct / w * 100)) : 0;
  return `<span class="ex-camp-bar${done ? ' done' : ''}"><i style="width:${w}%${known ? `;--known:${known}%` : ''}"${known ? ' class="part"' : ''}></i></span>`;
}

function _exCampaignCards() {
  const me = typeof _navPlayer === 'function' ? _navPlayer() : null;
  const esc = _escapeHtml;
  const cards = [];
  // the sheet games: yours, or a start
  for (const S of EX_SHEETS) {
    const id = S.id();
    const game = id && findGameByBggId(id);
    if (!game) continue;
    const loaded = _exSheets && _exSheetsFor === me;
    const mine = (loaded && _exSheets[S.kind]) || [];
    const top = mine[0];
    let body;
    if (top) {
      body = `<span class="ex-camp-party">${esc(top.name || 'Your party')}${top.stopped ? ' &middot; stopped' : ''}</span>
        ${_exBarHtml(top.pct, top.done, 0)}
        <span class="ex-camp-sub">${esc(top.text)}</span>
        ${mine.length > 1 ? `<span class="ex-camp-sub">and ${mine.length - 1} more of yours</span>` : ''}`;
    } else {
      body = `<span class="ex-camp-what">${S.what}</span>
        <span class="ex-camp-sub ex-camp-start">${!me ? 'Pick who you are to start one' : loaded ? 'Start a campaign for your group &rsaquo;' : 'Looking for yours&hellip;'}</span>`;
    }
    cards.push({
      order: top ? (top.done ? 2 : top.stopped ? 1.5 : 0) : 1, at: top ? top.at : '',
      html: `<button type="button" class="ex-camp${top && top.done ? ' done' : ''}" data-ex-camp="${S.kind}|${id}|${top ? esc(top.cid) : ''}">
        <img class="ex-camp-cover" src="images/${id}.jpg" alt="" loading="lazy" onerror="__imgFallback(this, ${id})">
        <span class="ex-camp-main"><b>${esc(game.name)}</b><span class="ex-camp-tag">Campaign sheet</span>${body}</span>
      </button>`,
    });
  }
  // followed from the plays you were in
  const sheetIds = new Set(EX_SHEETS.map(S => S.id()));
  if (me && typeof progressPlaysOf === 'function') {
    for (const id of Object.keys(typeof CAMPAIGN_PROGRESS !== 'undefined' ? CAMPAIGN_PROGRESS : {}).map(Number)) {
      if (sheetIds.has(id)) continue;
      const game = findGameByBggId(id);
      const p = progressPlaysOf(PLAY_HISTORY[id] || []);
      if (!game || !p.mine) continue;   // only the ones you play
      const cp = campaignProgress(id, p.plays);
      if (!cp) continue;
      const last = p.plays.reduce((d, x) => (x.date > d ? x.date : d), '');
      const done = !!cp.complete;
      const firstPct = !done && cp.first > 1 ? Math.round((cp.first - 1) / cp.total * 100) : 0;
      cards.push({
        order: done ? 2 : 0, at: last,
        html: `<button type="button" class="ex-camp${done ? ' done' : ''}" data-ex-camp="plays|${id}|">
          <img class="ex-camp-cover" src="images/${id}.jpg" alt="" loading="lazy" onerror="__imgFallback(this, ${id})">
          <span class="ex-camp-main"><b>${esc(game.name)}</b>
            ${_exBarHtml(cp.pct, done, firstPct)}
            <span class="ex-camp-sub">${done ? esc(cp.reachedText || cp.stageText) : `${esc(cp.stageText)}${cp.reachedText ? ` &middot; ${esc(cp.reachedText)}` : ''}`}</span>
            ${firstPct ? `<span class="ex-camp-sub ex-camp-gap">Your plays start at ${esc(_exStage(id, cp.first))}: the ones before aren&rsquo;t logged</span>` : ''}
            <span class="ex-camp-sub">You last played it ${_fmtDateShort(last)}</span>
          </span>
        </button>`,
      });
    }
  }
  // what you're playing, newest first; then campaigns to start; then the finished ones
  return cards.sort((a, b) => (a.order - b.order) || b.at.localeCompare(a.at)).map(c => c.html);
}
// A stage as the game counts it: "mission 6", Take Time's "folder 5, clock 1".
function _exStage(id, n) {
  const cfg = CAMPAIGN_PROGRESS[id] || {};
  if (cfg.format === 'folder-clock') {
    const per = cfg.perFolder || 1, folder = Math.ceil(n / per);
    return `folder ${folder}, clock ${n - (folder - 1) * per}`;
  }
  return `${(cfg.label || 'stage').toLowerCase()} ${n}`;
}
function buildCampaignsTabHtml() {
  return `<div class="stats-section"><div class="ex-camps" id="ex-camps">${_exCampaignCards().join('')}</div></div>`;
}
function wireCampaignsTab(container) {
  const box = container.querySelector('#ex-camps');
  if (!box) return;
  box.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-ex-camp]');
    if (!el) return;
    const [kind, id, cid] = el.dataset.exCamp.split('|');
    if (kind === 'oath' || kind === 'gauntlet') {
      _ilioSubTab = kind === 'oath' ? 'oathsworn' : 'gauntlet';
      if (cid) { _pcOpen[kind] = cid; _pcDraft = null; }
      switchToIlioupoli();
      return;
    }
    const game = findGameByBggId(Number(id));
    if (!game) return;
    if (kind === 'cr' && cid) { _crId = cid; _crDraft = null; }
    if (kind === 'rove' && cid) { _rvId = cid; _rvDraft = null; }
    if ((kind === 'mr' || kind === 'mrc') && cid) { _mrGame = game.bggId; _mrId = cid; _mrDraft = null; _mrTab = 'camp'; }
    if (kind === 'clank' && cid) { _clId = cid; _clDraft = null; _clTab = 'camp'; }
    if (kind === 'bb' && cid) { _bbId = cid; _bbDraft = null; _bbTab = 'camp'; _bbRes = null; }
    if (kind === 'dcc' && cid) { _dcId = cid; _dcDraft = null; _dcTab = 'camp'; _dcRes = null; }
    if (kind === 'dtm') { _dtmTab = 'missions'; _dtmWho = typeof _navPlayer === 'function' ? _navPlayer() : null; }
    if (kind === 'dorf' && cid) { _pcOpen.dorf = cid; _pcDraft = null; }
    _modalTab = kind === 'plays' ? 'plays' : 'campaign';
    _modalTabFor = game.bggId;
    openModal(game);
  });
  // the campaigns kept on the sheets: yours, once they're in
  _exLoadSheets().then(() => {
    if (box.isConnected && _exploreTab === 'campaigns') box.innerHTML = _exCampaignCards().join('');
  }).catch(() => {});
}

// ── Games Tab ──
function _fmtDateShort(d) {
  const [y, m, day] = d.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[parseInt(m)-1]} ${parseInt(day)}, ${y}`;
}

function _timeAgo(ts) {
  if (!ts) return '';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s/60) + 'm ago';
  if (s < 86400) return Math.floor(s/3600) + 'h ago';
  const d = Math.floor(s/86400);
  if (d < 30) return d + 'd ago';
  if (d < 365) return Math.floor(d/30) + 'mo ago';
  return Math.floor(d/365) + 'y ago';
}

function _allGames() {
  const seen = new Set();
  const all = [];
  // Merge every catalogue so the Games tab covers everyone's collection.
  // First-seen wins, and the source order is richest-metadata-first
  // (curated shelf → BGStats imports → the three per-person CSV libraries).
  const sources = [
    GAMES,
    Object.values(EXTRA_GAMES || {}),
    typeof GIANNIS_GAMES !== 'undefined' ? Object.values(GIANNIS_GAMES) : [],
    typeof LGEORGE_GAMES !== 'undefined' ? Object.values(LGEORGE_GAMES) : [],
    typeof DIMITRIS_GAMES !== 'undefined' ? Object.values(DIMITRIS_GAMES) : [],
  ];
  for (const src of sources) {
    (src || []).forEach(g => {
      if (g && g.bggId != null && !seen.has(g.bggId)) { seen.add(g.bggId); all.push(g); }
    });
  }
  return all;
}



// ── Leaderboard (Elo) ──
