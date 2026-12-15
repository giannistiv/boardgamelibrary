const WRAPPED_OWNER = 'Στιβ'; // the library owner — excluded from others' "most played with"

function _wrappedYear() {
  const d = new Date();
  return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
}
function _wrappedAvailable() {
  try {
    if (localStorage.getItem('bgl-wrapped-preview') === '1') return true;
    if (location.search.indexOf('wrapped') !== -1) return true;
  } catch (_) {}
  const d = new Date(), m = d.getMonth(), day = d.getDate();
  return (m === 11 && day >= 15) || (m === 0 && day <= 18); // Dec 15 – mid-Jan
}
function _estPlayMinutes(game) {
  const t = game && game.playTime;
  if (!t) return 45;
  const nums = String(t).match(/\d+/g);
  if (!nums || !nums.length) return 45;
  const v = nums.map(Number);
  return v.length > 1 ? (v[0] + v[v.length - 1]) / 2 : v[0];
}

// An expansion's name: under the game it was played with, else under any
// game it's listed for (another edition), else its own entry.
function _wrExpansionName(exId, baseId) {
  const hit = (list) => ((list || []).find(e => String(e[0]) === String(exId)) || [])[1];
  if (typeof expansionsOf === 'function') {
    const n = hit(expansionsOf(baseId));
    if (n) return n;
  }
  if (typeof EXPANSIONS_OF !== 'undefined') for (const b in EXPANSIONS_OF) { const n = hit(EXPANSIONS_OF[b]); if (n) return n; }
  const g = typeof findGameByBggId === 'function' ? findGameByBggId(exId) : null;
  return (g && g.name) || null;
}

// Movie night: a real film for each most-played game ([title, year, why,
// 'series' for a show]). Games without one get a film by theme (WR_MOVIE_THEMES).
const WR_MOVIES = {
  413246: ['Speed', 1994, 'A bomb, a timer, and nobody allowed to panic.'],                        // Bomb Busters
  440540: ['Arrival', 2016, 'Talking without words, and time that doesn’t run in a straight line.'], // Take Time
  240980: ['The Thing', 1982, 'Anyone at the table could be the monster. Trust no one.'],          // Blood on the Clocktower
  346703: ['Asterix & Obelix: Mission Cleopatra', 2002, 'A wonder to build, a deadline, and a rival architect.'],
  429293: ['The Lord of the Rings: The Fellowship of the Ring', 2001, 'Well, obviously. The extended edition, of course.'],
  421006: ['The Lord of the Rings: The Return of the King', 2003, 'One ring, two sides, and Middle-earth in the balance.'],
  284083: ['Apollo 13', 1995, 'A crew, a mission, and almost no talking allowed.'],                   // The Crew
  446497: ['Uncut Gems', 2019, 'One more bet. There’s always one more bet.'],                    // Hot Streak
  268504: ['Jumanji: Welcome to the Jungle', 2017, 'Heroes with stats, skills and a few lives each, climbing level by level.'],
  463441: ['Die Hard with a Vengeance', 1995, 'With a vengeance? There’s only one movie for that.'],
  420087: ['Casino Royale', 2006, 'Knowing when to stop is the whole game.'],                         // Flip 7
  128882: ['Monty Python and the Holy Grail', 1975, 'Arthur’s knights, a quest, and a lot of arguing about who to trust.'],
  454103: ['The Super Mario Bros. Movie', 2023, 'A race where everyone cheats with magic.'],          // Magical Athlete
  98778:  ['Memento', 2000, 'You can’t see your own cards, so you live by the notes others leave you.'], // Hanabi
  361545: ['Star Wars', 1977, 'A galaxy to rule, one pencil mark at a time.'],                       // Twilight Inscription
  15512:  ['Raiders of the Lost Ark', 1981, 'Grab the treasure and run before the temple caves in.'], // Incan Gold
  373106: ['Sully', 2016, 'Two pilots, one runway, and no time to argue.'],                           // Sky Team
  225694: ['Tinker Tailor Soldier Spy', 2011, 'Codes, cover stories, and the other team listening in.'], // Decrypto
  356123: ['The Imitation Game', 2014, 'A machine, a code, and the logic to crack it.'],              // Turing Machine
  411567: ['Ocean’s Eleven', 2001, 'A crew, a poker face, and a plan that only works together.'], // The Gang
  253344: ['Hellboy', 2004, 'Punching elder gods. Sanity optional.'],                                 // Cthulhu: Death May Die
  303553: ['Coco', 2017, 'A family of skulls, arranged just so.'],                                  // Skulls of Sedlec
  0:      ['The Secret Life of Walter Mitty', 2013, 'Greenland, Iceland, the Himalayas: geography really is cool.'],
  929:    ['Trading Places', 1983, 'Royalty today, peasant tomorrow.'],                             // The Great Dalmuti
  30334:  ['Indiana Jones and the Last Crusade', 1989, 'Trials, traps and keys, against the clock.'], // Fort Boyard
  42:     ['Troy', 2004, 'Ancient kingdoms, built up just to clash.'],                               // Tigris & Euphrates
  70:     ['Inception', 2010, 'A whole city, built from nothing, block by block.'],                  // Big City
  209778: ['A Quiet Place', 2018, 'No talking. Every sound is a mistake.'],                          // Magic Maze
  348220: ['Armageddon', 1998, 'Drillers sent into space to dig. Rock and stone!'],                  // Deep Rock Galactic
  424981: ['Eternals', 2021, 'Heroes who have lived forever, and still can’t talk to each other.'], // Eternal Decks
  366013: ['Ford v Ferrari', 2019, '1960s racing, with the engine running hot.'],                    // Heat
  254683: ['Ice Age: Dawn of the Dinosaurs', 2009, 'Small birds, big dinosaurs, total chaos.'],     // Dodos Riding Dinos
  1219:   ['Labyrinth', 1986, 'Shift the maze, find the treasure. Bowie optional.'],
  97842:  ['Brewster’s Millions', 1985, 'Spend it all to win it all.'],                          // Last Will
  196202: ['Pirates of the Caribbean: The Curse of the Black Pearl', 2003, 'Rum, bones, and a cursed crew.'],
  276182: ['Pirates of the Caribbean: Dead Man’s Chest', 2006, 'A pirate crew, a ship to upgrade, and treasure to fight over.'], // Dead Reckoning
  358504: ['House on Haunted Hill', 1959, 'A haunted house, a group of guests, and one of them has other plans.'], // Betrayal
  251661: ['Princess Mononoke', 1997, 'A deep forest, and beasts as big as legends.'],              // Oathsworn
  21954:  ['300', 2006, 'Athens, Sparta, and a lot of shouting about it.'],                         // Perikles
  55600:  ['Master and Commander: The Far Side of the World', 2003, 'Ships to build, crew and send out to sea.'], // Shipyard
  184267: ['The Martian', 2015, 'Building a life on Mars, one resource at a time.'],                // On Mars
  393672: ['Honey, I Shrunk the Kids', 1989, 'All of Gloomhaven, shrunk to pocket size.'],         // Buttons & Bugs
  266507: ['Ghostbusters', 1984, 'Adventuring as a business. Who you gonna call?'],                // Clank! Legacy
  160069: ['Murder on the Orient Express', 2017, 'Train routes, and someone always blocks yours.'], // Ticket to Ride
  300322: ['Babe', 1995, 'Farm life, sheep included.'],                                             // Hallertau
  338960: ['Edge of Tomorrow', 2014, 'Die, learn, try again. The spire is always waiting.'],       // Slay the Spire
  210232: ['Army of Darkness', 1992, 'Grimy, gross and hilarious.'],                                // Dungeon Degenerates
  224517: ['Peaky Blinders', 2013, 'Birmingham, canals, coal and beer. By order of the board.', 'series'], // Brass: Birmingham
  266830: ['The Big Short', 2015, 'Bailing out companies with money that doesn’t exist.'],     // QE
  291457: ['Seven Samurai', 1954, 'Hired blades, a city in trouble, and the job comes first.'],     // Jaws of the Lion
  174430: ['Conan the Barbarian', 1982, 'Mercenaries, monsters, and gold at the end of it.'],      // Gloomhaven
  295770: ['The Revenant', 2015, 'Frozen, hungry, and somehow still going.'],                       // Frosthaven
  230802: ['The Grand Budapest Hotel', 2014, 'Pretty patterns, everything perfectly in place.'],    // Azul
  339789: ['Interstellar', 2014, 'Earth is done for. Time to build a new home.'],                   // Welcome to the Moon
  252526: ['Titanic', 1997, 'Everyone drawing at once. Nobody poses like Rose.'],                   // Pictomania
  241491: ['Clue', 1985, 'Someone made a mess, and nobody is owning up.'],                          // Who Did It?
  256916: ['Gladiator', 2000, 'All roads lead to Rome, and to your warehouses.'],                   // Concordia Venus
  271320: ['A Knight’s Tale', 2001, 'Medieval France, and the dice decide everything.'],          // Castles of Burgundy
  391795: ['The Goonies', 1985, 'A grotto, a treasure, and traps all the way down.'],              // Kinfire Delve: Vainglory's Grotto
  406174: ['Frankenstein', 1931, 'A mad villain’s lab, and you walking right into it.'],         // Kinfire Delve: Callous' Lab
  411894: ['12 Angry Men', 1957, 'A council, a crisis, and everyone with an agenda.'],              // Kinfire Council
  358737: ['How to Train Your Dragon', 2010, 'Giant beasts you heal instead of slay.'],             // Leviathan Wilds
  307305: ['Scott Pilgrim vs. the World', 2010, 'Dodging bullet patterns, with style.'],            // Bullet
  285774: ['Avengers: Endgame', 2019, 'Heroes teaming up against impossible villains.'],           // Marvel Champions
  162886: ['Avatar', 2009, 'The island and its spirits against the invaders.'],                     // Spirit Island
  178900: ['Mission: Impossible', 1996, 'Secret agents, one-word clues, and one wrong guess.'],    // Codenames
  465849: ['Dungeons & Dragons: Honor Among Thieves', 2023, 'A party of misfits and a story that keeps going.'], // Codenames: CR
  365717: ['The Hobbit: The Desolation of Smaug', 2013, 'Sneak in, grab the loot, don’t wake the dragon.'], // Clank!: Catacombs
  342942: ['We Bought a Zoo', 2011, 'Animals, enclosures, and a zoo to keep afloat.'],             // Ark Nova
  161936: ['Contagion', 2011, 'A world in trouble, and a team racing the clock.'],                 // Pandemic Legacy
  266964: ['Mortal Kombat', 1995, 'Heroes, big moves, and dice deciding the fight.'],               // Dice Throne
  403495: ['Mortal Kombat', 1995, 'Heroes, big moves, and dice deciding the fight.'],               // Dice Throne Missions
  284653: ['The Bourne Identity', 2002, 'Agents with powers, and one of them hiding in the city.'], // Mind MGMT
  300531: ['The Croods', 2013, 'Stone-age survival, with the whole tribe.'],                        // Paleo
  191189: ['Pacific Rim', 2013, 'The last city, holding off monsters from the breach.'],           // Aeon's End
  241451: ['Pacific Rim', 2013, 'The last city, holding off monsters from the breach.'],           // Aeon's End: Legacy
  312484: ['The Mummy', 1999, 'Ancient ruins, lost treasure, and a curse or two.'],                 // Lost Ruins of Arnak
  316554: ['Dune: Part Two', 2024, 'Spice, spies and the fight for Arrakis.'],                     // Dune: Imperium
  341169: ['City Slickers', 1991, 'A cattle drive across the West.'],                               // Great Western Trail
  456440: ['Paddington 2', 2017, 'Cozy, kind, and impossible not to smile at.'],                   // Cozy Stickerville
  365670: ['WALL·E', 2008, 'A little robot, solving things on its own.'],                       // Rove
  43570:  ['Cast Away', 2000, 'Stranded on an island, getting stronger every turn.'],              // Friday
  370591: ['My Neighbor Totoro', 1988, 'A gentle landscape, one tile at a time.'],                  // Dorfromantik
  434654: ['Toy Story', 1995, 'Toys at war on the table.']                                          // Toy Battle
};
const WR_MOVIE_THEMES = [
  [/Deduction|Bluffing|Hidden Roles|Traitor/, ['Knives Out', 2019, 'Everyone has a story, and somebody is lying.']],
  [/Horror|Cthulhu/, ['Army of Darkness', 1992, 'Monsters, mayhem, and one-liners.']],
  [/Space|Science Fiction/, ['Interstellar', 2014, 'Far from home, with the clock ticking.']],
  [/Pirate|Nautical/, ['Pirates of the Caribbean: The Curse of the Black Pearl', 2003, 'Ships, treasure and questionable loyalty.']],
  [/Racing/, ['Ford v Ferrari', 2019, 'Flat out, all the way to the line.']],
  [/Trains/, ['Murder on the Orient Express', 2017, 'Train routes, and someone always blocks yours.']],
  [/Party/, ['Game Night', 2018, 'A game night that goes completely off the rails.']],
  [/Co-op|Cooperative/, ['Apollo 13', 1995, 'Failing together is not an option.']],
  [/Fantasy|Adventure/, ['The Princess Bride', 1987, 'Swords, giants and true love. Inconceivable.']],
  [/Euro|Economic|Engine Building|Worker Placement/, ['Moneyball', 2011, 'Numbers, efficiency, and squeezing out every last point.']],
  [/Abstract|Puzzle/, ['The Grand Budapest Hotel', 2014, 'Pretty patterns, everything perfectly in place.']]
];
const WR_MOVIE_DEFAULT = ['Jumanji', 1995, 'A board game that takes over your whole life. Sounds familiar.'];
function _wrMovieOf(t, themed) {
  const pack = (m) => ({ title: m[0], year: m[1], hook: m[2], series: m[3] === 'series', bggId: t.bggId, game: t.game, count: t.count });
  if (WR_MOVIES[t.bggId]) return pack(WR_MOVIES[t.bggId]);
  if (!themed) return null;
  const g = t.game || {};
  const tags = [].concat(g.categories || [], g.mechanics || []).join('|');
  for (const [re, m] of WR_MOVIE_THEMES) if (re.test(tags)) return pack(m);
  return pack(WR_MOVIE_DEFAULT);
}
// How many people played a game in a year (cached): the double feature leans
// to games that are more theirs than everyone's.
const _wrTableCount = {};
function _wrPeopleWho(bggId, year) {
  const k = year + ':' + bggId;
  if (_wrTableCount[k] === undefined) {
    const who = new Set();
    for (const p of PLAY_HISTORY[bggId] || []) if (p && p.date && p.date.slice(0, 4) === year && Array.isArray(p.sc)) p.sc.forEach(x => x && x.n && who.add(x.n));
    _wrTableCount[k] = who.size;
  }
  return _wrTableCount[k];
}
// Films for reasons other than a game: a number from the year that is a film
// title, the day of the week they play, the person always across the table...
const WR_FILM_NUMBERS = [
  [7, 'The Magnificent Seven', 1960], [9, 'District 9', 2009], [10, '10 Things I Hate About You', 1999],
  [11, 'Ocean’s Eleven', 2001], [12, '12 Angry Men', 1957], [13, 'Apollo 13', 1995], [21, '21', 2008],
  [23, 'The Number 23', 2007], [28, '28 Days Later', 2002], [39, 'The 39 Steps', 1935], [42, '42', 2013],
  [47, '47 Ronin', 2013], [50, '50 First Dates', 2004], [80, 'Around the World in 80 Days', 1956],
  [101, '101 Dalmatians', 1961], [127, '127 Hours', 2010], [300, '300', 2006], [500, '(500) Days of Summer', 2009],
  [1408, '1408', 2007], [1917, '1917', 2019], [2001, '2001: A Space Odyssey', 1968]
];
const WR_FILM_DAYS = [   // by getDay(): Sunday first
  ['Any Given Sunday', 1999, 'Sundays were for battle.'],
  ['Office Space', 1999, 'The cure for a case of the Mondays.'],
  ['Paterson', 2016, 'A quiet film about the small rituals of a week. Tuesday’s was this one.'],
  ['Big Wednesday', 1978, 'Your crew, and the week’s big wave right in the middle of it.'],
  ['The Thursday Murder Club', 2025, 'A club that meets every Thursday to crack impossible things.'],
  ['Friday Night Lights', 2004, 'Friday night, under the lights, everyone at the table.'],
  ['Saturday Night Fever', 1977, 'Saturday nights belonged to the table.']
];
const WR_FILMS = {
  groundhog:   ['Groundhog Day', 1993, 'The same game, again and again, until you get it just right.'],
  solo:        ['Moon', 2009, 'Much of your year was you, alone, keeping the base running.'],
  // a pair gets one of these by their two names, so both get the same film
  duoCoop: [
    ['Planes, Trains and Automobiles', 1987, 'Two travel companions who keep ending up at the same table, and getting through it together.'],
    ['The Blues Brothers', 1980, 'Two partners on a mission, and nothing was going to stop you.'],
    ['Midnight Run', 1988, 'An odd couple on the road, getting each other through it against the odds.'],
    ['Withnail and I', 1987, 'Two friends, a long strange year, and stories you’ll be telling for ever.'],
    ['Bill & Ted’s Excellent Adventure', 1989, 'Two friends, one excellent adventure after another.']],
  duoLong: [
    ['The Intouchables', 2011, 'An unlikely, inseparable pair, all year long.'],
    ['Stand by Me', 1986, 'The kind of friendship you only get a few of.']],
  duoPvp: [
    ['Sleuth', 1972, 'Two players, one table, and a year-long battle of wits.'],
    ['The Odd Couple', 1968, 'Two very different players who somehow can’t stop sitting down together.'],
    ['Rush', 2013, 'Two rivals pushing each other harder, game after game.']],
  rivalEven:   ['The Duellists', 1977, 'A feud that never ends, and neither of you backing down.'],
  rivalBehind: ['Amadeus', 1984, 'Losing to the same rival, again and again. Salieri knows the feeling.'],
  rivalAhead:  ['The Prestige', 2006, 'Always one trick ahead of your rival.'],
  trioCoop:    ['Three Amigos', 1986, 'Three friends, one table, and a lot of shared glory.'],
  trioPvp:     ['The Good, the Bad and the Ugly', 1966, 'Three players, one table, and a standoff every single time.'],
  late:        ['After Hours', 1985, 'Your games kept starting after 10 pm, and the nights got stranger.'],
  streak:      ['The Hustler', 1961, 'A run of wins nobody could stop.'],
  underdog:    ['Rocky', 1976, 'It was never about winning. You went the distance.'],
  explorer:    ['The Secret Life of Walter Mitty', 2013, 'Always off to the next new box.'],
  campaign:    ['Boyhood', 2014, 'Filmed a little at a time, over twelve years. Your campaign knows the feeling.'],
  coopLost:    ['Alien', 1979, 'The games hunted your team down more often than not.'],
  coopWon:     ['The Great Escape', 1963, 'A team plan that worked, again and again.'],
  heavy:       ['Primer', 2004, 'The heaviest boxes on the shelf. You’d follow a film you need a diagram for.'],
  light:       ['Ferris Bueller’s Day Off', 1986, 'Light, quick and fun. No homework required.']
};
const WR_DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function _wrHash(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

// Movie night: every reason the year gives (a game they lived in, the person
// always across the table, their weekday, late nights, a number that happens
// to be a film title, their record...), weighted by how telling it is, with a
// little per-person jitter so a group doesn't all get the same film. The
// strongest is the feature; the best of another kind is the double feature.
function _wrFilms(d, x) {
  if (!d.topGames.length) return null;
  const esc = _escapeHtml, N = d.totalPlays, C = [];
  const gname = (t) => (t && t.game && t.game.name) || 'your favourite';
  const add = (kind, w, m, frame, why, hook) => C.push({
    kind, group: kind.replace(/\d+$/, ''), w: w + (_wrHash(d.playerName + kind) % 100) / 1000,
    title: m[0], year: m[1], hook: hook || m[2], series: m[3] === 'series', frame, why
  });
  const pct = (a, b) => Math.round(a / b * 100);
  const top = d.topGames[0], share = top.count / N;

  // a game they lived in
  if (share >= 0.45 && top.count >= 20) add('groundhog', 0.86, WR_FILMS.groundhog,
    { img: top.bggId, cap: `<b>${pct(top.count, N)}%</b> of everything you played was ${esc(gname(top))}` }, `for all that ${esc(gname(top))}`);
  d.topGames.slice(0, 3).forEach((t, i) => {
    const m = WR_MOVIES[t.bggId];
    if (!m || t.count < 2) return;
    const own = t.count / Math.sqrt(Math.max(1, _wrPeopleWho(t.bggId, d.year)));
    add('game' + i, (i === 0 ? 0.5 + 0.4 * share : 0.4) + Math.min(0.12, own / 80), m,
      { img: t.bggId, cap: `<b>${t.count}</b> play${t.count === 1 ? '' : 's'} of ${esc(gname(t))}` }, `for all that ${esc(gname(t))}`);
  });
  // the person always across the table
  const duo = d.companions.find(c => d.isOwner || c.name !== WRAPPED_OWNER);   // everyone plays with the owner: the duo story is the next one
  if (duo && duo.count >= 15 && duo.count / N >= 0.35) {
    const list = duo.count >= 60 ? WR_FILMS.duoLong : (x.compCoop[duo.name] || 0) >= (x.compPvp[duo.name] || 0) ? WR_FILMS.duoCoop : WR_FILMS.duoPvp;
    const m = list[_wrHash([d.playerName, duo.name].sort().join('+')) % list.length];
    add('duo', 0.5 + 0.3 * Math.min(1, duo.count / N), m,
      { pair: [d.playerName, duo.name], cap: `You &amp; ${esc(duo.name)}: <b>${duo.count}</b> games together` }, `for you and ${esc(duo.name)}`);
  }
  // the trio
  if (d.trio && d.trio.count >= 12) {
    const t = d.trio, m = t.coop >= t.pvp ? WR_FILMS.trioCoop : WR_FILMS.trioPvp;
    add('trio', 0.45 + 0.35 * t.share, m, { pair: [d.playerName].concat(t.names), cap: `You, ${esc(t.names[0])} &amp; ${esc(t.names[1])}: <b>${t.count}</b> games, all three` },
      `for you, ${esc(t.names[0])} and ${esc(t.names[1])}`);
  }
  // the rival
  const rv = d.rivals.find(r => r.games >= 8);
  if (rv) {
    const diff = rv.myWins - rv.theirWins;
    const m = Math.abs(diff) <= 2 ? WR_FILMS.rivalEven : diff < 0 ? WR_FILMS.rivalBehind : WR_FILMS.rivalAhead;
    add('rival', 0.52 + Math.min(0.25, rv.games / 80), m,
      { pair: [d.playerName, rv.name], vs: true, cap: `You vs ${esc(rv.name)}: <b>${rv.myWins}&ndash;${rv.theirWins}</b>` }, `for you vs ${esc(rv.name)}`);
  }
  // their day of the week
  const dow = d.favDow ? WR_DOW.indexOf(d.favDow.name) : -1;
  if (dow >= 0 && N >= 12 && d.favDow.count / N >= 0.38) add('day', 0.4 + 0.6 * d.favDow.count / N, WR_FILM_DAYS[dow],
    { word: WR_DOW[dow], cap: `<b>${pct(d.favDow.count, N)}%</b> of your plays` }, `for your ${WR_DOW[dow]}s`);
  // late nights
  if (x.timed >= 10 && x.late / x.timed >= 0.55) add('late', 0.3 + 0.5 * x.late / x.timed, WR_FILMS.late,
    { word: '22:00', cap: `<b>${pct(x.late, x.timed)}%</b> of your games started after 10 pm` }, 'for the late nights');
  // a number from the year that is a film title
  // (headline numbers count for more than the small print)
  const nums = [[d.totalPlays, 'plays this year', 0.78], [d.hours, 'hours at the table', 0.78], [d.distinct, 'different games', 0.7],
    [x.bestScore && x.bestScore.s, x.bestScore ? `points, your best score, in ${esc(gname(x.bestScore))}` : '', 0.72],
    [d.wins, 'wins', 0.55], [x.days, 'days at the table', 0.5], [d.winStreak, 'wins in a row', 0.55], [d.newCount, 'games new to you', 0.5]];
  for (const [n, label, w] of nums) {
    const hit = n >= 7 && WR_FILM_NUMBERS.find(f => f[0] === n);
    if (!hit) continue;
    add('number', n >= 20 ? w : w - 0.15, [hit[1], hit[2], `${n} ${label.replace(/<[^>]+>/g, '')}. There was only one film for that.`],
      { big: n, cap: label }, `for your ${n} ${label.split(',')[0]}`);
    break;
  }
  // records
  if (d.winStreak >= 8) add('streak', 0.5 + Math.min(0.15, (d.winStreak - 8) * 0.02), WR_FILMS.streak,
    { big: d.winStreak, cap: 'wins in a row' }, `for that ${d.winStreak}-win streak`);
  if (x.pvpDecided >= 15 && x.pvpWins / x.pvpDecided <= 0.3) add('underdog', 0.55, WR_FILMS.underdog,
    { big: pct(x.pvpWins, x.pvpDecided) + '%', cap: `wins in ${x.pvpDecided} competitive games` }, 'for every loss you shrugged off');
  if (d.coopDecided >= 15) {
    const r = d.coopWins / d.coopDecided;
    if (r <= 0.4) add('coopLost', 0.55, WR_FILMS.coopLost, { big: Math.round(r * 100) + '%', cap: `of ${d.coopDecided} co-op games won` }, 'for your team record');
    else if (r >= 0.75) add('coopWon', 0.5, WR_FILMS.coopWon, { big: Math.round(r * 100) + '%', cap: `of ${d.coopDecided} co-op games won` }, 'for your team record');
  }
  if (N >= 10 && d.solo / N >= 0.5) add('solo', 0.8, WR_FILMS.solo, { big: pct(d.solo, N) + '%', cap: 'of your plays were solo' }, 'for the solo nights');
  if (d.newCount >= 15 && d.newCount / Math.max(1, d.distinct) >= 0.6) add('explorer', 0.55, WR_FILMS.explorer,
    { big: d.newCount, cap: `of your ${d.distinct} games were new to you` }, 'for all the new boxes');
  const cp = d.campaignPush, co = d.campaignOpen;
  if ((cp && cp.gained >= 5) || (co && co.count >= 8)) {
    const c = (cp && cp.gained >= 5) ? cp : co;
    add('campaign', 0.5, WR_FILMS.campaign, { img: c.bggId, cap: `a year of <b>${esc(gname(c))}</b>` }, `for ${esc(gname(c))}`);
  }
  if (d.avgWeight >= 3.2 && N >= 10) add('heavy', 0.6, WR_FILMS.heavy, { big: d.avgWeight.toFixed(2), cap: 'average weight of your games' }, 'for the heavy boxes');
  else if (d.avgWeight && d.avgWeight < 1.8 && N >= 20) add('light', 0.45, WR_FILMS.light, { big: d.avgWeight.toFixed(2), cap: 'average weight of your games' }, 'for the light ones');
  // the genre
  if (d.topCat) {
    const th = WR_MOVIE_THEMES.find(([re]) => re.test(d.topCat[0]));
    if (th) add('genre', 0.3, th[1], { word: d.topCat[0], cap: `in <b>${pct(d.topCat[1], N)}%</b> of your plays` }, `for all the ${esc(d.topCat[0].toLowerCase())}`);
  }
  const fb = _wrMovieOf(top, true);
  if (!C.length) add('game0', 0.1, [fb.title, fb.year, fb.hook, fb.series ? 'series' : ''],
    { img: top.bggId, cap: `<b>${top.count}</b> play${top.count === 1 ? '' : 's'} of ${esc(gname(top))}` }, `for ${esc(gname(top))}`);

  C.sort((a, b) => b.w - a.w);
  const main = C[0];
  const second = C.find(c => c.group !== main.group && c.title !== main.title) || C.find(c => c.title !== main.title) || null;
  return { main, second, all: C.length };
}

// Coming next year: a base game on Στιβ's shelf this player has never played,
// closest to the mechanics, categories and weight of what they did play, at
// their usual table size.
function _wrShelfPick(playerName, plays, mech, cat, avgWeight, topGames) {
  if (typeof GAMES === 'undefined' || plays.length < 5) return null;
  const ever = new Set();
  for (const bid in PLAY_HISTORY) {
    for (const p of PLAY_HISTORY[bid]) if (p && Array.isArray(p.sc) && p.sc.some(s => s && s.n === playerName)) { ever.add(Number(bid)); break; }
  }
  const sizes = plays.map(p => p.sc.length).sort((a, b) => a - b);
  const size = sizes[Math.floor(sizes.length / 2)] || 2;
  const n = plays.length;
  // a game of a family they already play isn't news (The Crew → The Crew: Mission Deep Sea)
  const fam = (nm) => String(nm || '').split(/:| \(|\s[-\u2013]\s/)[0].trim().toLowerCase();
  const families = new Set();
  ever.forEach(id => { const g = findGameByBggId(id); if (g && g.name) families.add(fam(g.name)); });
  const ranked = [];
  for (const g of GAMES) {
    if (!g || !g.bggId || ever.has(Number(g.bggId)) || (typeof isExpansion === 'function' && isExpansion(g))) continue;
    if (families.has(fam(g.name))) continue;
    const ms = g.mechanics || [], cs = g.categories || [];
    if (!ms.length) continue;
    const r = String(g.players || '').match(/\d+/g);
    if (r && (size < Number(r[0]) || size > Number(r[r.length - 1]))) continue;
    let sc = ms.reduce((a, m) => a + (mech[m] || 0) / n, 0) / Math.sqrt(ms.length);
    if (cs.length) sc += 0.5 * cs.reduce((a, c) => a + (cat[c] || 0) / n, 0) / Math.sqrt(cs.length);
    if (avgWeight && g.complexity) sc -= 0.35 * Math.abs(g.complexity - avgWeight);
    if (g.bggRating) sc += 0.08 * (g.bggRating - 7);
    ranked.push({ g, sc });
  }
  ranked.sort((a, b) => b.sc - a.sc);
  if (!ranked.length || ranked[0].sc <= 0.05) return null;
  // one of the close top three, the same one every time for this player, so
  // a whole group doesn't get the same box
  const close = ranked.slice(0, 3).filter(r => r.sc >= ranked[0].sc * 0.85);
  let h = 0;
  for (const ch of playerName) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const best = close[h % close.length];
  const pm = best.g.mechanics || [];
  const skip = /^(Cooperative Game|Solo \/ Solitaire Game)$/;
  let like = null;
  for (const t of topGames.slice(0, 8)) {
    const shared = ((t.game && t.game.mechanics) || []).filter(m => pm.includes(m) && !skip.test(m));
    if (shared.length && (!like || shared.length > like.shared.length)) like = { t, shared };
  }
  const via = like ? like.shared.slice().sort((a, b) => (mech[b] || 0) - (mech[a] || 0))[0] : null;
  const g = best.g;
  return { bggId: g.bggId, game: g, like: like ? like.t : null, via, coop: typeof isCoop === 'function' && isCoop(best.g) };
}

function computeWrapped(playerName, year) {
  year = String(year || _wrappedYear());
  const isOwner = _origCanon(playerName) === WRAPPED_OWNER || playerName === WRAPPED_OWNER;
  // people kept out on this device (You → Settings, js/log-play.js): never named
  // here (companions, the quiz, rivals, the duo); their games still count
  const leftOut = new Set((typeof lpLessList === 'function' ? lpLessList() : []).map(n => _origCanon(n)));
  const DOW = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  const plays = [];
  for (const bggId in PLAY_HISTORY) {
    for (const p of PLAY_HISTORY[bggId]) {
      if (!p || !p.date || p.date.slice(0, 4) !== year || !Array.isArray(p.sc)) continue;
      const me = p.sc.find(s => s && s.n === playerName);
      if (!me) continue;
      plays.push({ bggId: Number(bggId), date: p.date, t: p.t, e: p.e, sc: p.sc, me, b: p.b, l: p.l, orig: p });
    }
  }
  const totalPlays = plays.length;
  let wins = 0, decided = 0, minutes = 0, coop = 0, coopDecided = 0, pvp = 0, solo = 0, coopWins = 0, maxTable = 0;
  let biggestTablePlay = null;
  const gameCount = {}, gameWins = {}, gameDecided = {}, comp = {}, mech = {}, cat = {}, byDate = {}, byDow = {}, byMonth = {}, byLoc = {}, byDateMin = {}, designer = {};
  const gameMin = {}, compMin = {};   // time per game, time with each companion
  let wSum = 0, wN = 0, heaviest = null, lightest = null;
  let oldest = null, newest = null;
  const rivalStats = {}; // opponent → {games, myWins, theirWins}
  // for the movie night: co-op / competitive plays with each companion, late
  // starts, competitive record, the best score
  const compCoop = {}, compPvp = {};
  let late = 0, timed = 0, pvpDecided = 0, pvpWins = 0, bestScore = null;
  const pairCount = {};   // two companions at the same play → how often
  const expCount = {}, expBase = {}; // expansion bggId → plays, → its base game's bggId

  for (const p of plays) {
    const g = findGameByBggId(p.bggId);
    const est = playTimeEstimate(p.orig);   // the same estimate as the profile's Time at the table
    const mins = est ? est.min : _estPlayMinutes(g);
    // A play with no result is neither a win nor a loss.
    const noResult = isNoResultPlay(p.orig, p.bggId, p.me);   // a storyteller's too
    if (p.me.w) wins++;
    if (!noResult) { decided++; gameDecided[p.bggId] = (gameDecided[p.bggId] || 0) + 1; }
    minutes += mins;
    gameMin[p.bggId] = (gameMin[p.bggId] || 0) + mins;
    gameCount[p.bggId] = (gameCount[p.bggId] || 0) + 1;
    gameWins[p.bggId] = (gameWins[p.bggId] || 0) + (p.me.w ? 1 : 0);
    if (g && g.complexity) { wSum += g.complexity; wN++;
      if (!heaviest || g.complexity > heaviest.complexity) heaviest = g;
      if (!lightest || g.complexity < lightest.complexity) lightest = g;
    }
    if (typeof playExpansionsOf === 'function') {
      for (const exId of playExpansionsOf(p.bggId, p.orig)) { expCount[exId] = (expCount[exId] || 0) + 1; expBase[exId] = p.bggId; }
    }
    if (g && g.year && g.year > 1900) {
      if (!oldest || g.year < oldest.year) oldest = g;
      if (!newest || g.year > newest.year) newest = g;
    }
    if (g && g.designer) String(g.designer).split(',').forEach(name => {
      const dn = name.trim(); if (dn) designer[dn] = (designer[dn] || 0) + 1;
    });
    if (g && Array.isArray(g.mechanics)) g.mechanics.forEach(m => mech[m] = (mech[m] || 0) + 1);
    if (g && Array.isArray(g.categories)) g.categories.forEach(c => cat[c] = (cat[c] || 0) + 1);
    const [yy, mm, dd] = p.date.split('-').map(Number);
    byDate[p.date] = (byDate[p.date] || 0) + 1;
    byDateMin[p.date] = (byDateMin[p.date] || 0) + mins;
    byDow[new Date(yy, mm - 1, dd).getDay()] = (byDow[new Date(yy, mm - 1, dd).getDay()] || 0) + 1;
    byMonth[mm - 1] = (byMonth[mm - 1] || 0) + 1;
    if (p.l) byLoc[p.l] = (byLoc[p.l] || 0) + 1;

    const tableSize = p.sc.filter(s => s && s.n).length;
    if (tableSize > maxTable) { maxTable = tableSize; biggestTablePlay = { game: g, bggId: p.bggId, date: p.date, size: tableSize }; }
    const isSolo = p.sc.length === 1;
    if (isSolo) solo++;
    const rs = resultSeats(p.sc);
    const allSame = rs.every(s => !!s.w === !!rs[0].w);
    // (a competitive game's play marked no result stays competitive)
    const isCoop = !isSolo && allSame && !(noResult && !isNoResultGame(p.bggId));
    if (isCoop) { coop++; if (p.me.w) coopWins++; if (!noResult) coopDecided++; }
    const isPvP = !isSolo && !isCoop;
    if (isPvP) pvp++;
    if (isPvP && !noResult) { pvpDecided++; if (p.me.w) pvpWins++; }
    const hm = String(p.t || '').match(/ (\d\d):(\d\d):(\d\d)$/);
    if (hm && !/ (10:00:00|12:34:05)$/.test(p.t)) { timed++; const h = Number(hm[1]); if (h >= 22 || h < 4) late++; }
    const myS = Number(p.me.s);
    if (p.me.s !== '' && p.me.s != null && Number.isFinite(myS) && myS > 0 && (!bestScore || myS > bestScore.s)) bestScore = { s: myS, bggId: p.bggId, game: g };
    p.kind = isCoop ? 'coop' : isPvP ? 'pvp' : 'solo';
    const atTable = [];
    for (const s of p.sc) {
      if (!s || !s.n || s.n === playerName || HIDDEN_PLAYERS.has(s.n)) continue;
      if (leftOut.has(_origCanon(s.n))) continue;
      const isOwnerCo = _origCanon(s.n) === WRAPPED_OWNER || s.n === WRAPPED_OWNER;
      // the owner is in everyone's crew too, under one name for all his spellings
      const who = isOwnerCo ? WRAPPED_OWNER : s.n;
      if (atTable.includes(who)) continue;
      atTable.push(who);
      comp[who] = (comp[who] || 0) + 1;
      compMin[who] = (compMin[who] || 0) + mins;
      if (isCoop) compCoop[who] = (compCoop[who] || 0) + 1;
      if (isPvP) compPvp[who] = (compPvp[who] || 0) + 1;
      if (!isOwner && isOwnerCo) continue; // …but never someone's nemesis: that stays one of the crew
      const sameTeam = p.me.tm && s.tm && String(s.tm) === String(p.me.tm);
      if (isPvP && !noResult && !isNoResultSeat(s) && !sameTeam) {
        const r = rivalStats[s.n] || (rivalStats[s.n] = { games: 0, myWins: 0, theirWins: 0 });
        r.games++; if (p.me.w) r.myWins++; if (s.w) r.theirWins++;
      }
    }
    // two people who sit down with you together: the trio
    for (let i = 0; i < atTable.length; i++) for (let j = i + 1; j < atTable.length; j++) {
      const k = [atTable[i], atTable[j]].sort().join('\u0001');
      pairCount[k] = (pairCount[k] || 0) + 1;
    }
    p.atTable = atTable;
  }

  const sortEnt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const topGames = Object.keys(gameCount).map(b => ({ bggId: Number(b), count: gameCount[b], min: gameMin[b] || 0, game: findGameByBggId(b) })).sort((a, b) => b.count - a.count);
  const topByTime = topGames.slice().sort((a, b) => b.min - a.min);
  const companions = sortEnt(comp).map(([name, count]) => ({ name, count, min: compMin[name] || 0 }));
  const rivals = Object.keys(rivalStats).map(n => ({ name: n, ...rivalStats[n] })).sort((a, b) => b.games - a.games);

  // The trio: the two people most often at the table with you at the same
  // time (for most people the owner and whoever comes with him), when it's a
  // real habit; with the game they're most often over and how it goes
  let trio = null;
  const topPair = sortEnt(pairCount)[0];
  if (topPair && topPair[1] >= 8 && topPair[1] / totalPlays >= 0.2) {
    const names = topPair[0].split('\u0001').sort((a, b) => (comp[b] || 0) - (comp[a] || 0));
    const tg = {};
    let tCoop = 0, tCoopWon = 0, tPvp = 0, tMine = 0;
    for (const p of plays) {
      if (!names.every(n => p.atTable.includes(n))) continue;
      tg[p.bggId] = (tg[p.bggId] || 0) + 1;
      if (p.kind === 'coop') { tCoop++; if (p.me.w) tCoopWon++; }
      if (p.kind === 'pvp') { tPvp++; if (p.me.w) tMine++; }
    }
    const tTop = sortEnt(tg)[0];
    trio = { names, count: topPair[1], share: topPair[1] / totalPlays, coop: tCoop, coopWon: tCoopWon, pvp: tPvp, pvpMine: tMine,
      topGame: tTop ? { bggId: Number(tTop[0]), count: tTop[1], game: findGameByBggId(tTop[0]) } : null };
  }

  // first-ever play per game (all history) → which were new this year
  const firstEver = {};
  for (const bggId in PLAY_HISTORY) for (const p of PLAY_HISTORY[bggId]) {
    if (!p || !p.date || !Array.isArray(p.sc) || !p.sc.some(s => s && s.n === playerName)) continue;
    const k = Number(bggId);
    if (!(k in firstEver) || p.date < firstEver[k]) firstEver[k] = p.date;
  }
  const newToMe = Object.keys(firstEver).filter(k => firstEver[k].slice(0, 4) === year).map(Number);

  const avgWeight = wN ? wSum / wN : 0;
  const topMech = sortEnt(mech)[0] || null;
  const topCat = sortEnt(cat)[0] || null;
  const busiestDay = sortEnt(byDate)[0] || null;
  const favDow = sortEnt(byDow)[0] || null;
  const favMonth = sortEnt(byMonth)[0] || null;
  const favLoc = sortEnt(byLoc)[0] || null;
  const winRate = decided ? Math.round(wins / decided * 100) : 0;
  const coopRatio = totalPlays ? coop / totalPlays : 0;
  const newRatio = topGames.length ? newToMe.length / topGames.length : 0;
  const topDesigner = sortEnt(designer)[0] || null;
  const topExpId = sortEnt(expCount)[0] || null;
  const topExpansion = topExpId ? { bggId: topExpId[0], count: topExpId[1], baseBggId: expBase[topExpId[0]],
    name: _wrExpansionName(topExpId[0], expBase[topExpId[0]]) } : null;
  const mechCount = Object.keys(mech).length;
  const marathon = sortEnt(byDateMin)[0] || null; // [date, minutes]

  // Longest consecutive-win run (over plays that had a winner), chronological.
  const chrono = plays.slice().sort(byPlayOrder);
  let winStreak = 0, curStreak = 0;
  for (const p of chrono) {
    const someoneWon = p.sc.some(s => s && s.w);
    if (!someoneWon) continue;
    if (p.me.w) { curStreak++; if (curStreak > winStreak) winStreak = curStreak; }
    else curStreak = 0;
  }

  // Bogey (most-played low-win game) & specialty (most-played high-win game).
  let bogey = null, specialty = null;
  for (const bId in gameCount) {
    const c = gameDecided[bId] || 0; if (c < 5) continue;
    const wr = (gameWins[bId] || 0) / c;
    const g = findGameByBggId(bId);
    if (wr <= 0.30 && (!bogey || wr < bogey.wr || (wr === bogey.wr && c > bogey.count))) bogey = { game: g, bggId: Number(bId), count: c, wins: gameWins[bId] || 0, wr };
    if (wr >= 0.70 && (!specialty || wr > specialty.wr || (wr === specialty.wr && c > specialty.count))) specialty = { game: g, bggId: Number(bId), count: c, wins: gameWins[bId] || 0, wr };
  }

  // "Love at first play" — a game discovered this year and then played a lot.
  let loveAtFirst = null;
  for (const id of newToMe) {
    const c = gameCount[id] || 0;
    if (c >= 5 && (!loveAtFirst || c > loveAtFirst.count)) loveAtFirst = { game: findGameByBggId(id), bggId: id, count: c, firstDate: firstEver[id] };
  }

  // Plays last year (for year-over-year) and rank among players this year.
  const ly = String(Number(year) - 1);
  let lastYearPlays = 0, lastYearMin = 0;
  const yearCounts = {}; // every non-hidden player's plays this year (for ranking)
  for (const bggId in PLAY_HISTORY) for (const p of PLAY_HISTORY[bggId]) {
    if (!p || !p.date || !Array.isArray(p.sc)) continue;
    const yr = p.date.slice(0, 4);
    if (yr === ly && p.sc.some(s => s && s.n === playerName)) {
      lastYearPlays++;
      lastYearMin += (playTimeEstimate(p) || { min: 0 }).min;
    }
    if (yr === year) for (const s of p.sc) {
      if (!s || !s.n || HIDDEN_PLAYERS.has(s.n)) continue;
      yearCounts[s.n] = (yearCounts[s.n] || 0) + 1;
    }
  }
  // rank: exclude the owner from the field for everyone but the owner themselves
  const field = Object.keys(yearCounts).filter(n => isOwner || !(_origCanon(n) === WRAPPED_OWNER || n === WRAPPED_OWNER));
  field.sort((a, b) => yearCounts[b] - yearCounts[a]);
  const rankPos = field.indexOf(playerName) + 1;
  const rank = rankPos > 0 ? { pos: rankPos, of: field.length } : null;

  const firstPlay = chrono[0] ? { game: findGameByBggId(chrono[0].bggId), bggId: chrono[0].bggId, date: chrono[0].date } : null;

  // Milestones reached this year: 10th+ plays of a game and overall play counts,
  // biggest first.
  const milestones = playerMilestones(playerName).list
    .filter(h => h.date.slice(0, 4) === year && h.kind !== 'first')
    .sort((a, b) => (b.kind === 'all') - (a.kind === 'all') || b.n - a.n);

  let ch = null; try { ch = computeChallenges(playerName, year); } catch (_) {}

  // ── Campaigns: how far you pushed this year ──
  // Read from PLAY_HISTORY only (no Firebase), so Wrapped stays instant; a
  // franchise's deeper state (Associate Status, Perk Points, villains
  // beaten…) stays on its own tab. Nothing after the year counts: Wrapped
  // stays open into January, when the new year's plays already exist.
  //  - Staged (CAMPAIGN_PROGRESS, js/config.js: Bomb Busters, Take Time,
  //    Oathsworn, The Crew, the Fellowship, Cozy Stickerville): a known
  //    length, so where this player stood on 1 January vs on 31 December,
  //    from their own plays, as campaignProgress() reads them (the game
  //    page's bar). Someone who joined part-way is counted from where they
  //    joined, not from stage 1.
  //  - Finished (the `complete` ones: Jaws of the Lion, Frosthaven, Aeon's
  //    End Legacy): only when the campaign's finale (`finished`) fell in this
  //    year and this player was at the table for it.
  //  - Open (no fixed length: Clank! Legacy, Mini Rogue, Codenames: Critical
  //    Role Adventures): the sessions this year and the latest one's number
  //    (not the highest: Mini Rogue's chapters are a gamebook's, branching).
  //    Mini Rogue's sessions are attempts (a death replays a chapter).
  const yStart = `${year}-01-01`, yEnd = `${year}-12-31`;
  let campaignPush = null, campaignFinished = null, campaignOpen = null;
  if (typeof CAMPAIGN_PROGRESS !== 'undefined' && typeof campaignProgress === 'function') {
    const stageName = (cfg, idx) => {
      if (cfg.format === 'folder-clock') {
        const per = cfg.perFolder || 1, f = Math.ceil(idx / per);
        return `Folder ${f}, clock ${idx - (f - 1) * per}`;
      }
      return `${cfg.label || 'Stage'} ${idx}`;
    };
    for (const bid in CAMPAIGN_PROGRESS) {
      const cfg = CAMPAIGN_PROGRESS[bid];
      const all = (PLAY_HISTORY[bid] || []).filter(p => p && p.date && Array.isArray(p.sc) && p.date <= yEnd);
      const mine = all.filter(p => p.sc.some(s => s && s.n === playerName));
      const thisYear = mine.filter(p => p.date >= yStart);
      if (!thisYear.length) continue;
      if (cfg.complete) {
        const end = cfg.finished || all.reduce((a, p) => (p.date > a ? p.date : a), '');
        if (end < yStart || end > yEnd || !mine.some(p => p.date === end)) continue;
        const upTo = (ps) => ps.filter(p => p.date <= end).length;
        const cand = { bggId: Number(bid), game: findGameByBggId(bid), mine: upTo(mine), total: upTo(all),
          oneYear: all.every(p => p.date >= yStart || p.date > end) };
        if (!campaignFinished || cand.mine > campaignFinished.mine) campaignFinished = cand;
        continue;
      }
      const cpThrough = campaignProgress(bid, mine);
      if (!cpThrough) continue;
      const before = mine.filter(p => p.date < yStart);
      const cpBefore = campaignProgress(bid, before);
      // where they stood on 1 January: their furthest stage then, or (new to
      // it, or no stage reached yet) just before their first stage this year
      const from = cpBefore ? cpBefore.current : Math.max(0, (cpThrough.first || 1) - 1);
      const gained = cpThrough.current - from;
      if (gained > 0 && (!campaignPush || gained > campaignPush.gained)) {
        campaignPush = { bggId: Number(bid), game: findGameByBggId(bid), gained, pct: cpThrough.pct, stageText: cpThrough.stageText,
          fromName: from ? stageName(cfg, from) : '', toName: stageName(cfg, cpThrough.current),
          joinedName: !before.length && from ? stageName(cfg, from + 1) : '', newToIt: !before.length,
          justFinished: cpThrough.complete && !(cpBefore && cpBefore.complete) };
      }
    }
  }
  const WR_OPEN_CAMPAIGNS = {
    266507: { re: /(?:^|／|\s)Game\s*0*(\d+)\b/i, label: 'Game', unit: 'game' },          // Clank! Legacy: Acquisitions Incorporated
    417020: { re: /(?:^|／|\s)Chapter\s*0*(\d+)\b/i, label: 'Chapter', unit: 'session' }, // Mini Rogue: The Council
    311715: { re: /(?:^|／|\s)Chapter\s*0*(\d+)\b/i, label: 'Chapter', unit: 'session' }, // Mini Rogue
    465849: { re: /(?:^|／|\s)Mission\s*0*(\d+)\b/i, label: 'Mission', unit: 'session' }, // Codenames: Critical Role Adventures
    459928: { re: /^(?!.*Arcade)Floor\s*0*(\d+)\b/i, label: 'Floor', unit: 'session' },     // Dungeon Crawler Carl: Unstoppable (its campaign, not Arcade runs)
  };
  for (const bid in WR_OPEN_CAMPAIGNS) {
    const cfgO = WR_OPEN_CAMPAIGNS[bid];
    const thisYear = (PLAY_HISTORY[bid] || []).filter(p => p && p.date && p.date >= yStart && p.date <= yEnd && Array.isArray(p.sc) && p.sc.some(s => s && s.n === playerName));
    if (!thisYear.length) continue;
    let latest = 0;
    for (const p of thisYear.slice().sort(byPlayOrder)) { const m = String(p.b || '').match(cfgO.re); if (m) latest = Number(m[1]); }
    const cand = { bggId: Number(bid), game: findGameByBggId(bid), count: thisYear.length, latest, label: cfgO.label, unit: cfgO.unit };
    if (!campaignOpen || cand.count > campaignOpen.count) campaignOpen = cand;
  }

  const bsNames = (typeof _allBoardSouthVoterNames === 'function') ? _allBoardSouthVoterNames() : new Set();
  const isBoardSouth = bsNames.has(playerName) || (typeof playerName === 'string' && playerName.includes(' - BS'));
  const isIlioupoli = (typeof ILIOUPOLI_MEMBERS !== 'undefined') && ILIOUPOLI_MEMBERS.has(playerName);

  // gamer archetype
  const arch = (() => {
    if (totalPlays < 5) return { title: 'The Newcomer', sub: 'Your table legend is just beginning.' };
    if (coopRatio >= 0.6) return { title: 'The Team Player', sub: 'You win together — or not at all.' };
    if (avgWeight >= 3.2) return { title: 'The Heavyweight', sub: 'The crunchier the rulebook, the better.' };
    if (newRatio >= 0.5) return { title: 'The Explorer', sub: 'Always chasing the next new box.' };
    if (winRate >= 65) return { title: 'The Closer', sub: 'You came to win. And you did.' };
    if (avgWeight && avgWeight < 1.9) return { title: 'The Socialite', sub: 'Light games, loud table, big laughs.' };
    return { title: 'The All-Rounder', sub: 'A little of everything, mastered.' };
  })();

  const shelfPick = _wrShelfPick(playerName, plays, mech, cat, avgWeight, topGames);

  const out = {
    playerName, year, isOwner, totalPlays, wins, winRate, minutes, shelfPick,
    hours: Math.round(minutes / 60), distinct: topGames.length,
    topGames, companions, rivals, trio, newToMe, newCount: newToMe.length,
    avgWeight, heaviest, lightest, topMech, topCat,
    busiestDay, favDow: favDow ? { name: DOW[favDow[0]], count: favDow[1] } : null,
    favMonth: favMonth ? { name: MON[favMonth[0]], count: favMonth[1] } : null,
    favLoc: favLoc ? { name: favLoc[0], count: favLoc[1] } : null,
    coop, coopDecided, pvp, solo, coopWins, ch, isBoardSouth, isIlioupoli, arch,
    // newer slices
    firstPlay, loveAtFirst, winStreak, bogey, specialty,
    biggestTable: biggestTablePlay,
    marathonHours: marathon ? Math.round(marathon[1] / 60) : 0, marathonDate: marathon ? marathon[0] : null,
    marathonPlays: marathon ? byDate[marathon[0]] : 0,
    lastYearPlays, lastYearHours: Math.round(lastYearMin / 60), rank, topDesigner, mechCount, oldest, newest,
    topByTime, milestones, topExpansion, campaignPush, campaignFinished, campaignOpen
  };
  out.movie = _wrFilms(out, { compCoop, compPvp, late, timed, pvpDecided, pvpWins, bestScore, days: Object.keys(byDate).length });
  return out;
}

function buildWrappedBanner(playerName) {
  if (!_wrappedAvailable()) return '';
  const d = computeWrapped(playerName);
  if (!d.totalPlays) return '';
  return `<div class="wr-banner" id="wrapped-banner" role="button" tabindex="0">
    <div class="wr-banner-spark">&#10024;</div>
    <div class="wr-banner-text">
      <div class="wr-banner-title">${d.year} Wrapped is here</div>
      <div class="wr-banner-sub">${d.totalPlays} plays. ${d.distinct} games. One unforgettable year &mdash; tap to relive it.</div>
    </div>
    <div class="wr-banner-go">&rsaquo;</div>
  </div>`;
}

function openWrappedModal(playerName, isOwnProfile) {
  const overlay = document.getElementById('wrapped-overlay');
  if (!overlay) return;
  const d = computeWrapped(playerName);
  const cover = (bggId) => `images/${bggId}.jpg`;
  // count-up number (animated from 0 when its slide becomes active)
  const cnum = (val, dec = 0) => `<span class="wr-count" data-count="${val}" data-dec="${dec}">${dec ? (0).toFixed(dec) : '0'}</span>`;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // an interactive guess slide: options carry data-correct; the prebaked
  // result reveals (with count-ups) when an option is tapped.
  // ...drawn as a quiz sticker (Instagram stories): tap an answer and every
  // option shows its real number as a filling bar, the right one turns green
  // with a tick, a wrong pick red with a shake.
  const guessSlide = (kicker, question, options, revealHtml) => {
    const max = Math.max(1, ...options.map(o => o.val || 0));
    return `
    <div class="wr-kicker">${kicker}</div>
    <div class="wr-quiz">
      <div class="wr-quiz-q">${question.replace(/<br\s*\/?>/g, ' ')}</div>
      <div class="wr-guess">
        ${options.map((o, i) => `<button class="wr-guess-opt" data-correct="${o.correct ? 1 : 0}" style="--p:${Math.max(4, Math.round((o.val || 0) / max * 100))}%">
          <i class="wr-gfill"></i><span class="wr-gl">${'ABCD'[i]}</span><span class="wr-gt">${_escapeHtml(o.label)}</span><span class="wr-gv">${_escapeHtml(o.show || '')}</span></button>`).join('')}
      </div>
    </div>
    <div class="wr-guess-result"><span class="wr-verdict"></span><span class="wr-fact">${revealHtml}</span><div class="wr-taphint" style="margin-top:0.6rem">tap to continue &rsaquo;</div></div>`;
  };

  // ── Build slides ──
  const slides = [];
  const G = {
    purple: 'linear-gradient(155deg,#7928ca 0%,#b14bff 45%,#ff0080 100%)',
    sunset: 'linear-gradient(155deg,#ee0979 0%,#ff6a00 60%,#ffd200 100%)',
    teal:   'linear-gradient(155deg,#0cebeb 0%,#11998e 50%,#38ef7d 100%)',
    pink:   'linear-gradient(155deg,#fc466b 0%,#a020f0 55%,#3f5efb 100%)',
    blue:   'linear-gradient(155deg,#00c6ff 0%,#0072ff 55%,#5f2c82 100%)',
    forest: 'linear-gradient(155deg,#11998e 0%,#1f7a44 45%,#aef359 100%)',
    gold:   'linear-gradient(155deg,#f7971e 0%,#ff5e62 55%,#ffd200 100%)',
    night:  'linear-gradient(160deg,#0f0c29 0%,#302b63 50%,#9d50bb 100%)'
  };
  const slide = (bg, body) => slides.push({ bg, body });

  slide(G.night, `
    <div class="wr-kicker">${_escapeHtml(d.year)} WRAPPED</div>
    <div class="wr-big" style="font-size:2.3rem;line-height:1.15">${_escapeHtml(d.playerName)}'s<br>Year at the Table</div>
    <div class="wr-lead">A year of dice, cards, and questionable alliances. Let's relive it.</div>
    <div class="wr-taphint">tap to begin &rsaquo;</div>`);

  slide(G.purple, `
    <div class="wr-kicker">YOU SHOWED UP</div>
    <div class="wr-num">${cnum(d.totalPlays)}</div>
    <div class="wr-label">plays logged in ${_escapeHtml(d.year)}</div>
    <div class="wr-lead">${d.totalPlays >= 200 ? "That's borderline professional." : d.totalPlays >= 80 ? "A seriously well-played year." : d.totalPlays >= 30 ? "A great year of gaming." : "Every session counts."}</div>`);

  const lastY = Number(d.year) - 1;
  const hoursVs = d.lastYearHours >= 10 && d.hours !== d.lastYearHours
    ? ` ${Math.abs(d.hours - d.lastYearHours)} hours ${d.hours > d.lastYearHours ? 'more' : 'fewer'} than in ${lastY}.` : '';
  const daysFlavor = `That's about ${Math.max(1, Math.round(d.hours / 24))} full day${Math.round(d.hours / 24) === 1 ? '' : 's'} of pure gaming${d.hours >= 100 ? " — no regrets." : "."}${hoursVs}`;
  if (isOwnProfile && d.hours >= 20) {
    // Guess your hours
    const H = d.hours;
    const cand = Array.from(new Set([H, Math.max(5, Math.round(H * 0.45)), Math.round(H * 0.75), Math.round(H * 1.6)]));
    while (cand.length < 4) cand.push(Math.round(H * (1.2 + cand.length * 0.5)));
    const opts = shuffle(cand.slice(0, 4).map(v => ({ label: `~${v} hours`, correct: v === H, val: v })));
    slide(G.teal, guessSlide('TIME WELL SPENT', 'How many hours do you<br>think you played?', opts,
      `You spent about ${cnum(d.hours)} hours at the table. ${daysFlavor}`));
  } else {
    slide(G.teal, `
      <div class="wr-kicker">TIME WELL SPENT</div>
      <div class="wr-num">${cnum(d.hours)}</div>
      <div class="wr-label">hours around the table</div>
      <div class="wr-lead">${daysFlavor}</div>`);
  }

  slide(G.forest, `
    <div class="wr-kicker">YOUR LIBRARY</div>
    <div class="wr-num">${cnum(d.distinct)}</div>
    <div class="wr-label">different games played</div>
    <div class="wr-lead">${d.newCount} of them you tried for the very first time this year.</div>`);

  // How it began (first play of the year)
  if (d.totalPlays >= 8 && d.firstPlay) {
    slide(G.night, `
      <div class="wr-kicker">HOW IT ALL BEGAN</div>
      <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(d.firstPlay.bggId)}" onerror="__imgFallback(this, ${d.firstPlay.bggId})"></div>
      <div class="wr-big" style="font-size:1.5rem">${_escapeHtml((d.firstPlay.game && d.firstPlay.game.name) || 'a game')}</div>
      <div class="wr-label">your first play of ${_escapeHtml(d.year)}, on ${_escapeHtml(_fmtDateShort(d.firstPlay.date))}</div>
      <div class="wr-lead">Little did you know what kind of year it would become.</div>`);
  }

  // You vs last year
  if (d.lastYearPlays >= 10 && d.totalPlays >= 10) {
    const diff = d.totalPlays - d.lastYearPlays;
    const pct = Math.round(Math.abs(diff) / d.lastYearPlays * 100);
    const up = diff >= 0;
    slide(G.blue, `
      <div class="wr-kicker">YOU vs LAST YEAR</div>
      <div class="wr-num">${up ? '+' : '&minus;'}${cnum(Math.abs(diff))}</div>
      <div class="wr-label">${up ? 'more' : 'fewer'} plays than ${Number(d.year) - 1} <b>(${up ? '+' : '&minus;'}${pct}%)</b></div>
      <div class="wr-lead">${up ? (pct >= 30 ? 'You seriously leveled up this year.' : 'Trending up — nicely done.') : 'Quality over quantity, clearly.'}</div>`);
  }

  // Guess slide (own profile, enough data) — guess your #1 game
  const topG = d.topGames[0];
  if (topG && d.topGames.length >= 3) {
    if (isOwnProfile) {
      const opts = shuffle([topG, ...d.topGames.slice(1, 4)].map(x => ({
        label: (x.game && x.game.name) || ('Game #' + x.bggId), correct: x.count === topG.count, val: x.count, show: `${x.count}\u00d7`
      })));
      slide(G.gold, guessSlide('QUICK — GUESS', 'What did you play<br>the most this year?', opts,
        `You played <b>${_escapeHtml((topG.game && topG.game.name) || 'it')}</b> ${cnum(topG.count)} times.`));
    } else {
      slide(G.gold, `
        <div class="wr-kicker">MOST PLAYED</div>
        <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(topG.bggId)}" onerror="__imgFallback(this, ${topG.bggId})"></div>
        <div class="wr-big" style="font-size:1.6rem">${_escapeHtml((topG.game && topG.game.name) || 'Game')}</div>
        <div class="wr-label">${topG.count} plays</div>`);
    }
  }

  // Top games podium
  if (d.topGames.length) {
    const top5 = d.topGames.slice(0, 5);
    slide(G.sunset, `
      <div class="wr-kicker">YOUR TOP GAMES</div>
      <div class="wr-toplist">
        ${top5.map((t, i) => `<div class="wr-toprow">
          <span class="wr-toprank">${i + 1}</span>
          <img class="wr-topcover" src="${cover(t.bggId)}" onerror="__imgFallback(this, ${t.bggId})">
          <span class="wr-topname">${_escapeHtml((t.game && t.game.name) || ('Game #' + t.bggId))}</span>
          <span class="wr-topcount">${t.count}&times;</span>
        </div>`).join('')}
      </div>`);
  }

  // Where the hours went: the same games ranked by time instead of plays
  if (d.topByTime.length >= 3 && d.hours >= 10) {
    const top5 = d.topByTime.slice(0, 5);
    const byPlays = d.topGames[0], byTime = d.topByTime[0];
    const nm = t => _escapeHtml((t.game && t.game.name) || ('Game #' + t.bggId));
    const lead = byPlays.bggId === byTime.bggId
      ? `<b>${nm(byTime)}</b> won on plays <i>and</i> on hours.`
      : `<b>${nm(byPlays)}</b> got the most plays, but <b>${nm(byTime)}</b> got the most hours.`;
    slide(G.teal, `
      <div class="wr-kicker">WHERE THE HOURS WENT</div>
      <div class="wr-toplist">
        ${top5.map((t, i) => `<div class="wr-toprow">
          <span class="wr-toprank">${i + 1}</span>
          <img class="wr-topcover" src="${cover(t.bggId)}" onerror="__imgFallback(this, ${t.bggId})">
          <span class="wr-topname">${nm(t)}</span>
          <span class="wr-topcount">${Math.round(t.min / 60)}h</span>
        </div>`).join('')}
      </div>
      <div class="wr-lead">${lead}</div>`);
  }

  // Love at first play — a game discovered this year and then played a lot
  if (d.loveAtFirst) {
    const lf = d.loveAtFirst;
    slide(G.pink, `
      <div class="wr-kicker">LOVE AT FIRST PLAY</div>
      <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(lf.bggId)}" onerror="__imgFallback(this, ${lf.bggId})"></div>
      <div class="wr-big" style="font-size:1.5rem">${_escapeHtml((lf.game && lf.game.name) || 'a new game')}</div>
      <div class="wr-label">discovered ${_escapeHtml(_fmtDateShort(lf.firstDate))} &middot; played ${lf.count}&times;</div>
      <div class="wr-lead">Some games you just know from the first turn.</div>`);
  }

  // Expansion of the year — the one you reached for most
  if (d.topExpansion && d.topExpansion.name && d.topExpansion.count >= 3) {
    const ex = d.topExpansion;
    const base = findGameByBggId(ex.baseBggId);
    slide(G.pink, `
      <div class="wr-kicker">EXPANSION OF THE YEAR</div>
      <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(ex.bggId)}" onerror="__imgFallback(this, ${ex.bggId})"></div>
      <div class="wr-big" style="font-size:1.4rem">${_escapeHtml(ex.name)}</div>
      <div class="wr-label">on the table ${ex.count}&times;${base ? ` with <b>${_escapeHtml(base.name)}</b>` : ''}</div>
      <div class="wr-lead">The box never stayed closed this year.</div>`);
  }

  // Genre/decade traveler — span between oldest & newest game played
  if (d.oldest && d.newest && (d.newest.year - d.oldest.year) >= 25) {
    slide(G.forest, `
      <div class="wr-kicker">TIME TRAVELER</div>
      <div class="wr-big" style="font-size:1.6rem">${d.oldest.year} &rarr; ${d.newest.year}</div>
      <div class="wr-label">${d.newest.year - d.oldest.year} years of game design in one year of play</div>
      <div class="wr-lead">From <b>${_escapeHtml(d.oldest.name)}</b> to <b>${_escapeHtml(d.newest.name)}</b> — you play across the eras.</div>`);
  }

  // Weight class
  if (d.avgWeight) {
    const wLabel = d.avgWeight >= 3.5 ? 'Brain-Melting' : d.avgWeight >= 2.8 ? 'Heavy' : d.avgWeight >= 2.2 ? 'Medium-Heavy' : d.avgWeight >= 1.7 ? 'Medium-Light' : 'Filler-Friendly';
    slide(G.blue, `
      <div class="wr-kicker">YOUR WEIGHT CLASS</div>
      <div class="wr-num" style="font-size:3.2rem">${cnum(+d.avgWeight.toFixed(2), 2)}</div>
      <div class="wr-label">average complexity &mdash; <b>${wLabel}</b></div>
      ${d.heaviest ? `<div class="wr-lead">Your heaviest brain-burner: <b>${_escapeHtml(d.heaviest.name)}</b> (${d.heaviest.complexity}).</div>` : ''}`);
  }

  // Play style split (co-op / competitive / solo)
  if (d.totalPlays >= 10) {
    const pc = (n) => Math.round(n / d.totalPlays * 100);
    const coopP = pc(d.coop), pvpP = pc(d.pvp), soloP = pc(d.solo);
    const dominant = coopP >= pvpP && coopP >= soloP ? 'a co-op soul at heart'
      : pvpP >= coopP && pvpP >= soloP ? 'here to compete'
      : 'a master of the solo table';
    slide(G.teal, `
      <div class="wr-kicker">YOUR PLAY STYLE</div>
      <div class="wr-splitbar">
        <span style="width:${coopP}%;background:#38ef7d" title="Co-op"></span>
        <span style="width:${pvpP}%;background:#ff5e62" title="Competitive"></span>
        <span style="width:${soloP}%;background:#9d8bff" title="Solo"></span>
      </div>
      <div class="wr-splitkey">
        <span><i style="background:#38ef7d"></i>Co-op ${coopP}%</span>
        <span><i style="background:#ff5e62"></i>Competitive ${pvpP}%</span>
        <span><i style="background:#9d8bff"></i>Solo ${soloP}%</span>
      </div>
      <div class="wr-lead">You're ${dominant}.</div>`);
  }

  // Favorite mechanic
  if (d.topMech) {
    slide(G.pink, `
      <div class="wr-kicker">YOUR SIGNATURE MOVE</div>
      <div class="wr-big" style="font-size:1.9rem">${_escapeHtml(d.topMech[0])}</div>
      <div class="wr-label">your most-played mechanic</div>
      <div class="wr-lead">It showed up in ${d.topMech[1]} of your plays${d.mechCount >= 8 ? ` — across <b>${d.mechCount}</b> different mechanics in all` : ''}${d.topCat ? `. You can't resist a good <b>${_escapeHtml(d.topCat[0])}</b> game either.` : '.'}</div>`);
  }

  // Designer of the year
  if (d.topDesigner && d.topDesigner[1] >= 5) {
    slide(G.gold, `
      <div class="wr-kicker">DESIGNER OF YOUR YEAR</div>
      <div class="wr-big" style="font-size:1.8rem">${_escapeHtml(d.topDesigner[0])}</div>
      <div class="wr-label">behind ${d.topDesigner[1]} of your plays</div>
      <div class="wr-lead">When their name's on the box, you're in.</div>`);
  }

  // Crew / most played with (owner excluded for others)
  if (d.companions.length) {
    const top = d.companions.slice(0, 5);
    slide(G.purple, `
      <div class="wr-kicker">YOUR CREW</div>
      <div class="wr-big" style="font-size:1.5rem">You played most with</div>
      <div class="wr-toplist">
        ${top.map((c, i) => `<div class="wr-toprow">
          <span class="wr-toprank">${i + 1}</span>
          <span class="wr-avatar">${_escapeHtml((c.name[0] || '?').toUpperCase())}</span>
          <span class="wr-topname">${_escapeHtml(c.name)}</span>
          <span class="wr-topcount">${c.count}&times;</span>
        </div>`).join('')}
      </div>`);
  } else {
    slide(G.purple, `
      <div class="wr-kicker">LONE WOLF</div>
      <div class="wr-big" style="font-size:1.7rem">A solo year</div>
      <div class="wr-lead">Most of your battles this year were fought alone. Respect.</div>`);
  }

  // Guess your crew (own profile) — who you played with most (owner excluded)
  // (everyone plays with the owner, so for them the question is who's next)
  const quizCrew = d.isOwner ? d.companions : d.companions.filter(c => c.name !== WRAPPED_OWNER);
  if (isOwnProfile && quizCrew.length >= 3) {
    const topC = quizCrew[0];
    // a tie for first: every tied name is right
    const opts = shuffle(quizCrew.slice(0, 4).map(c => ({ label: c.name, correct: c.count === topC.count, val: c.count, show: `${c.count}\u00d7` })));
    const tiedC = quizCrew.slice(0, 4).filter(c => c.count === topC.count).map(c => `<b>${_escapeHtml(c.name)}</b>`);
    slide(G.purple, guessSlide('ONE MORE GUESS', d.isOwner ? 'Who did you share the<br>table with most?' : `Apart from ${_escapeHtml(WRAPPED_OWNER)}, who did<br>you play with most?`, opts,
      tiedC.length > 1 ? `A tie: ${tiedC.slice(0, -1).join(', ')} and ${tiedC[tiedC.length - 1]}, ${cnum(topC.count)} times each.`
        : `You played with <b>${_escapeHtml(topC.name)}</b> ${cnum(topC.count)} times.`));
  }

  // The trio: you and the two people most often at the table with you at once
  if (d.trio) {
    const t = d.trio, nm = t.names.map(_escapeHtml);
    const tg = t.topGame && t.topGame.count >= 3 ? _escapeHtml((t.topGame.game && t.topGame.game.name) || '') : '';
    const how = t.coop >= t.pvp && t.coop >= 5
      ? ` You beat the game together <b>${t.coopWon}</b> of ${t.coop} times.`
      : t.pvp >= 5 ? ` You won <b>${t.pvpMine}</b> of the ${t.pvp} you played against each other.` : '';
    slide(G.pink, `
      <div class="wr-kicker">THE USUAL SUSPECTS</div>
      <div class="wr-trio">${[d.playerName].concat(t.names).map((n, i) => `<span class="wr-avatar wr-trio-av" style="--i:${i}">${_escapeHtml((String(n)[0] || '?').toUpperCase())}</span>`).join('')}</div>
      <div class="wr-big" style="font-size:1.45rem">You, ${nm[0]} &amp; ${nm[1]}</div>
      <div class="wr-label">all three at the table <b>${cnum(t.count)}</b> times &middot; ${Math.round(t.share * 100)}% of your year</div>
      <div class="wr-lead">${tg ? `Mostly over <b>${tg}</b> (${t.topGame.count}&times;).` : 'The core of your table.'}${how}</div>`);
  }

  // Biggest table
  if (d.biggestTable && d.biggestTable.size >= 5) {
    const bt = d.biggestTable;
    slide(G.sunset, `
      <div class="wr-kicker">THE FULL HOUSE</div>
      <div class="wr-num">${cnum(bt.size)}</div>
      <div class="wr-label">players at your biggest table</div>
      <div class="wr-lead">${_escapeHtml((bt.game && bt.game.name) || 'A big game')} on ${_escapeHtml(_fmtDateShort(bt.date))} — the more the merrier.</div>`);
  }

  // Rival
  const rival = d.rivals.find(r => r.games >= 3);
  if (rival) {
    const edge = rival.myWins > rival.theirWins ? `You hold the edge: <b>${rival.myWins}&ndash;${rival.theirWins}</b>.`
      : rival.myWins < rival.theirWins ? `They've got your number: <b>${rival.myWins}&ndash;${rival.theirWins}</b>. Time for revenge.`
      : `Dead even: <b>${rival.myWins}&ndash;${rival.theirWins}</b>. The rivalry continues.`;
    slide(G.sunset, `
      <div class="wr-kicker">YOUR NEMESIS</div>
      <div class="wr-big" style="font-size:1.8rem">${_escapeHtml(rival.name)}</div>
      <div class="wr-label">faced ${rival.games} times across the table</div>
      <div class="wr-lead">${edge}</div>`);
  }

  // Your specialty (most-played high-win game)
  if (d.specialty) {
    const sp = d.specialty;
    slide(G.forest, `
      <div class="wr-kicker">YOUR SPECIALTY</div>
      <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(sp.bggId)}" onerror="__imgFallback(this, ${sp.bggId})"></div>
      <div class="wr-big" style="font-size:1.5rem">${_escapeHtml((sp.game && sp.game.name) || 'a game')}</div>
      <div class="wr-label">${Math.round(sp.wr * 100)}% wins over ${sp.count} plays</div>
      <div class="wr-lead">When this hits the table, you're the one to beat.</div>`);
  }

  // The one that got away (most-played low-win game)
  if (d.bogey) {
    const bg = d.bogey;
    slide(G.blue, `
      <div class="wr-kicker">THE ONE THAT GOT AWAY</div>
      <div class="wr-cover-wrap"><img class="wr-cover" src="${cover(bg.bggId)}" onerror="__imgFallback(this, ${bg.bggId})"></div>
      <div class="wr-big" style="font-size:1.5rem">${_escapeHtml((bg.game && bg.game.name) || 'a game')}</div>
      <div class="wr-label">${bg.count} plays &middot; only ${bg.wins} win${bg.wins === 1 ? '' : 's'}</div>
      <div class="wr-lead">Your white whale. ${Number(d.year) + 1} is for revenge.</div>`);
  }

  // Longest win streak
  if (d.winStreak >= 4) {
    slide(G.gold, `
      <div class="wr-kicker">ON FIRE</div>
      <div class="wr-num">${cnum(d.winStreak)}</div>
      <div class="wr-label">wins in a row &mdash; your hottest streak</div>
      <div class="wr-lead">For a while there, you simply could not lose.</div>`);
  }

  // Win rate
  slide(G.gold, `
    <div class="wr-kicker">THE SCOREBOARD</div>
    <div class="wr-num">${cnum(d.winRate)}<span style="font-size:2rem">%</span></div>
    <div class="wr-label">win rate &middot; ${d.wins} wins</div>
    <div class="wr-lead">${d.winRate >= 65 ? 'Ruthless. The table fears you.' : d.winRate >= 45 ? 'A worthy and balanced opponent.' : 'You play for the love of the game (and snacks).'}</div>`);

  // Co-op record
  if (d.coopDecided >= 10) {
    const cwr = Math.round(d.coopWins / d.coopDecided * 100);
    slide(G.teal, `
      <div class="wr-kicker">TEAM RECORD</div>
      <div class="wr-num">${cnum(cwr)}<span style="font-size:2rem">%</span></div>
      <div class="wr-label">co-op win rate &middot; ${d.coopWins}/${d.coopDecided} beaten</div>
      <div class="wr-lead">${cwr >= 65 ? 'Your table tackles the toughest games and wins.' : 'The games fought back — but what a ride.'}</div>`);
  }

  // Challenges, drawn: the 10×10 as a grid of dots (ten games, ten plays
  // each), the alphabet as 26 tiles, the H-index as a staircase
  if (d.ch && d.totalPlays >= 5) {
    const ch = d.ch;
    const rows = [];
    for (let r = 0; r < 10; r++) {
      const g = ch.tenTop[r];
      const n = g ? Math.min(10, g.count) : 0;
      const dots = Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'on' : ''}" style="--d:${(r * 10 + i) * 14}ms"></i>`).join('');
      rows.push(`<div class="wr-ten-row${g && g.count >= 10 ? ' done' : ''}">
        ${g ? `<img src="${cover(g.bggId)}" onerror="__imgFallback(this, ${g.bggId})" alt="">` : '<span class="wr-ten-empty">?</span>'}
        <span class="wr-ten-dots">${dots}</span>
        <span class="wr-ten-n">${g ? (g.count > 10 ? `10<small>+${g.count - 10}</small>` : g.count) : ''}</span></div>`);
    }
    const doneN = ch.tenTop.filter(g => g.count >= 10).length;
    const left = 100 - ch.tenFilled;
    slide(G.teal, `
      <div class="wr-kicker">QUEST &middot; 10&times;10</div>
      <div class="wr-big" style="font-size:1.25rem">Ten games, ten plays each</div>
      <div class="wr-ten">${rows.join('')}</div>
      <div class="wr-label">${cnum(ch.tenFilled)}<span style="opacity:0.6">/100</span> plays banked &middot; ${doneN} game${doneN === 1 ? '' : 's'} complete</div>
      <div class="wr-lead">${ch.tenComplete ? '10&times;10 complete. Legendary.' : `Each game counts up to 10 plays. ${left} to go.`}</div>`);

    const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const missing = AZ.filter(l => !ch.alpha[l]);
    const tiles = AZ.map((l, i) => {
      const a = ch.alpha[l];
      return `<span class="wr-az${a ? ' on' : ''}" style="--d:${i * 35}ms"${a ? ` title="${_escapeHtml(a.name)}"` : ''}>${a ? `<img src="${cover(a.bggId)}" alt="">` : ''}<b>${l}</b></span>`;
    }).join('');
    const hi = ch.hi || { h: 0, list: [] };
    const bars = hi.list.slice(0, Math.min(hi.list.length, hi.h + 3));
    const top = Math.max(hi.h + 2, 1);
    const need = hi.list.slice(0, hi.h + 1).reduce((s2, g) => s2 + Math.max(0, hi.h + 1 - g.count), 0) + (hi.list.length <= hi.h ? hi.h + 1 : 0);
    slide(G.blue, `
      <div class="wr-kicker">QUESTS &middot; ALPHABET &amp; H-INDEX</div>
      <div class="wr-az-grid">${tiles}</div>
      <div class="wr-label">${cnum(ch.alphaCount)}<span style="opacity:0.6">/26</span> letters, a game for each</div>
      <div class="wr-lead" style="margin-top:0.35rem">${missing.length ? `Still missing: <b>${missing.join(' ')}</b>` : 'The whole alphabet. Every letter.'}</div>
      ${hi.h ? `<div class="wr-hi">
        <div class="wr-hi-bars" style="--h:${hi.h / top * 100}%">${bars.map((g, i) => `<i class="${i < hi.h ? 'on' : ''}" style="height:${Math.min(100, g.count / top * 100)}%;--d:${i * 40}ms"></i>`).join('')}<span class="wr-hi-line"></span></div>
        <div class="wr-hi-txt"><b>H-index ${hi.h}</b>${hi.h} games played at least ${hi.h} times each, ever. Next: ${hi.h + 1} games at ${hi.h + 1}+, ${need} play${need === 1 ? '' : 's'} away.</div>
      </div>` : ''}`);
  }

  // Milestones reached this year
  if (d.milestones.length) {
    const ms = d.milestones.slice(0, 5);
    const nm = id => { const g = findGameByBggId(id); return _escapeHtml(g ? g.name : 'Game #' + id); };
    slide(G.gold, `
      <div class="wr-kicker">MILESTONES</div>
      <div class="wr-big" style="font-size:1.5rem">Round numbers, reached</div>
      <div class="wr-toplist">
        ${ms.map(h => `<div class="wr-toprow">
          <img class="wr-topcover" src="${cover(h.bggId)}" onerror="__imgFallback(this, ${h.bggId})">
          <span class="wr-topname">${h.kind === 'all' ? `Your <b>${_ordinal(h.n)}</b> play ever` : `<b>${_ordinal(h.n)}</b> ${nm(h.bggId)}`}</span>
          <span class="wr-topcount">${_escapeHtml(_fmtDateShort(h.date).replace(/, \d{4}$/, ''))}</span>
        </div>`).join('')}
      </div>
      ${d.milestones.length > ms.length ? `<div class="wr-lead">…and ${d.milestones.length - ms.length} more.</div>` : ''}`);
  }

  // Campaign finished this year: its finale fell in the year, and you were
  // there (Jaws of the Lion, Frosthaven, Aeon's End Legacy)
  if (d.campaignFinished) {
    const cf = d.campaignFinished;
    slide(G.gold, `
      <div class="wr-badge">&#127942;</div>
      <div class="wr-kicker">CAMPAIGN FINISHED</div>
      <div class="wr-big" style="font-size:1.6rem">${_escapeHtml((cf.game && cf.game.name) || 'Your campaign')}</div>
      <div class="wr-label">${cf.oneYear ? 'started and finished' : 'finished'} in ${_escapeHtml(d.year)}</div>
      <div class="wr-lead">${cf.mine === cf.total
        ? `All ${cf.total} session${cf.total === 1 ? '' : 's'}, start to credits${cf.oneYear ? ', in one year' : ''}.`
        : `You were there for ${cf.mine} of its ${cf.total} sessions, and for the finale.`}</div>`);
  }

  // Campaign push: a known length, so a real stage count (Bomb Busters,
  // Take Time, Oathsworn, The Crew, the Fellowship, Cozy Stickerville)
  if (d.campaignPush) {
    const cp = d.campaignPush;
    const lead = cp.newToIt
      ? (cp.joinedName ? `Joined at ${cp.joinedName} this year and reached ${cp.toName}.` : `Started it this year and reached ${cp.toName}.`)
      : cp.fromName ? `From ${cp.fromName} to ${cp.toName} this year &mdash; <b>+${cp.gained}</b>.`
      : `From the very start to ${cp.toName} this year.`;
    slide(G.forest, `
      <div class="wr-kicker">${cp.justFinished ? 'CAMPAIGN COMPLETE' : 'CAMPAIGN PUSH'}</div>
      <div class="wr-big" style="font-size:1.4rem">${_escapeHtml((cp.game && cp.game.name) || 'Your campaign')}</div>
      <div class="wr-label">${_escapeHtml(cp.stageText)}</div>
      <div class="wr-cpbar-wrap"><div class="wr-cpbar" style="width:${cp.pct}%"></div></div>
      <div class="wr-lead">${lead}${cp.justFinished ? ` The last one fell in ${_escapeHtml(d.year)}.` : ''}</div>`);
  }

  // Open campaign: no fixed length, so the sessions and how far (Clank!
  // Legacy, Mini Rogue, Codenames: Critical Role Adventures)
  if (d.campaignOpen) {
    const co = d.campaignOpen;
    slide(G.purple, `
      <div class="wr-kicker">STILL WRITING THE STORY</div>
      <div class="wr-num">${cnum(co.count)}</div>
      <div class="wr-label">${co.unit}${co.count === 1 ? '' : 's'} of <b>${_escapeHtml((co.game && co.game.name) || 'your campaign')}</b> this year</div>
      <div class="wr-lead">${co.latest ? `Latest: ${_escapeHtml(co.label)} ${co.latest}. ` : ''}The next one's already waiting.</div>`);
  }

  // Busiest day
  if (d.busiestDay) {
    slide(G.blue, `
      <div class="wr-kicker">YOUR BIGGEST DAY</div>
      <div class="wr-big" style="font-size:1.7rem">${_escapeHtml(_fmtDateShort(d.busiestDay[0]))}</div>
      <div class="wr-label">${d.busiestDay[1]} games in a single day</div>
      ${d.favDow ? `<div class="wr-lead"><b>${_escapeHtml(d.favDow.name)}</b> was your power day${d.favLoc ? `, usually at <b>${_escapeHtml(d.favLoc.name)}</b>.` : '.'}</div>` : ''}`);
  }

  // Marathon day (most hours in a single day)
  if (d.marathonHours >= 5 && d.marathonDate) {
    slide(G.sunset, `
      <div class="wr-kicker">MARATHON MODE</div>
      <div class="wr-num">${cnum(d.marathonHours)}</div>
      <div class="wr-label">hours of gaming in one day</div>
      <div class="wr-lead">On ${_escapeHtml(_fmtDateShort(d.marathonDate))} you played ${d.marathonPlays} game${d.marathonPlays === 1 ? '' : 's'} and went the distance. Iron stamina.</div>`);
  }

  // Where you rank among the crew
  if (d.rank && d.totalPlays >= 10 && d.rank.of >= 3) {
    const r = d.rank;
    const sup = r.pos === 1 ? '' : r.pos === 2 ? 'nd' : r.pos === 3 ? 'rd' : 'th';
    const num = r.pos === 1 ? '#1' : r.pos + sup;
    slide(G.night, `
      <div class="wr-kicker">LEADERBOARD</div>
      <div class="wr-num" style="font-size:4.2rem">${num}</div>
      <div class="wr-label">most active player of ${_escapeHtml(d.year)}${d.isOwner ? '' : ' (of the crew)'}</div>
      <div class="wr-lead">${r.pos === 1 ? 'Nobody logged more games than you. The MVP.' : `Out of ${r.of} players — a serious presence at the table.`}</div>`);
  }

  // Special badges
  if (d.isBoardSouth) {
    slide(G.forest, `
      <div class="wr-badge">&#9876;</div>
      <div class="wr-kicker">BOARD SOUTH REGULAR</div>
      <div class="wr-big" style="font-size:1.7rem">A true Souther</div>
      <div class="wr-lead">You're part of the Board South crew that keeps the table alive.</div>`);
  }
  if (d.isIlioupoli) {
    slide(G.night, `
      <div class="wr-badge">&#127968;</div>
      <div class="wr-kicker">ILIOUPOLI BROS</div>
      <div class="wr-big" style="font-size:1.7rem">Inner circle</div>
      <div class="wr-lead">One of the Ilioupoli Bros — the games hit different at home.</div>`);
  }
  const duo = d.companions[0];
  if (duo && duo.count >= 40 && !(d.trio && !d.isOwner && duo.name === WRAPPED_OWNER)) {
    slide(G.pink, `
      <div class="wr-badge">&#129309;</div>
      <div class="wr-kicker">DYNAMIC DUO</div>
      <div class="wr-big" style="font-size:1.6rem">You &amp; ${_escapeHtml(duo.name)}</div>
      <div class="wr-label">${duo.count} games together this year${duo.min >= 120 ? ` &middot; about ${Math.round(duo.min / 60)} hours` : ''}</div>
      <div class="wr-lead">Some partnerships are just meant to be.</div>`);
  }

  // The year as a movie: the reason first (a box, a person, a weekday, a
  // number), then a dissolve into the film's poster, then the title and why
  if (d.movie && d.totalPlays >= 3) {
    const mv = d.movie.main, sec = d.movie.second, fr = mv.frame;
    const poster = typeof WR_POSTERS !== 'undefined' ? WR_POSTERS[mv.title + '|' + mv.year] : null;
    const av = (n) => `<span class="wr-reel-av">${_escapeHtml((String(n)[0] || '?').toUpperCase())}</span>`;
    const shot = fr.img != null
      ? `<img class="wr-reel-blur" src="${cover(fr.img)}" alt=""><img class="wr-reel-cover" src="${cover(fr.img)}" onerror="__imgFallback(this, ${fr.img})" alt="">`
      : fr.pair ? `<div class="wr-reel-pair">${av(fr.pair[0])}<span class="wr-reel-and">${fr.vs ? 'vs' : '&amp;'}</span>${av(fr.pair[1])}</div>`
      : fr.word ? `<div class="wr-reel-word">${_escapeHtml(fr.word)}</div>`
      : `<div class="wr-reel-big">${typeof fr.big === 'number' ? cnum(fr.big) : _escapeHtml(String(fr.big))}</div>`;
    slide('linear-gradient(170deg,#050507 0%,#15121f 55%,#2a1730 100%)', `
      <div class="wr-kicker">IF YOUR YEAR WERE A MOVIE</div>
      <div class="wr-reel${poster ? '' : ' noimg'}">
        <div class="wr-reel-b">
          <div class="wr-reel-alt"><b>${_escapeHtml(mv.title)}</b><span>${mv.year}</span></div>
          ${poster ? `<img class="wr-reel-poster" src="${_escapeHtml(poster)}" alt="" referrerpolicy="no-referrer" onerror="this.closest('.wr-reel').classList.add('noimg');this.remove()">` : ''}
        </div>
        <div class="wr-reel-a">${shot}<div class="wr-reel-cap">${fr.cap}</div></div>
        <i class="wr-reel-flash"></i><i class="wr-reel-grain"></i><i class="wr-reel-bar top"></i><i class="wr-reel-bar bot"></i>
      </div>
      <div class="wr-film">
        <div class="wr-film-title">${_escapeHtml(mv.title)}</div>
        <div class="wr-film-year">${mv.series ? 'the series &middot; ' : ''}${mv.year}</div>
        <div class="wr-film-why">${_escapeHtml(mv.hook)}</div>
        ${sec ? `<div class="wr-film-second">Double feature: <b>${_escapeHtml(sec.title)}</b> (${sec.series ? 'the series, ' : ''}${sec.year}), ${sec.why}.</div>` : ''}
      </div>`);
  }

  // Coming next year: a game on the shelf they've never played
  if (d.shelfPick) {
    const sp = d.shelfPick;
    const like = sp.like ? _escapeHtml((sp.like.game && sp.like.game.name) || '') : '';
    const why = like
      ? `If you liked <b>${like}</b>, it shares its ${_escapeHtml(String(sp.via || 'feel').toLowerCase())}${sp.coop ? ', and it&rsquo;s co-op' : ''}.`
      : sp.coop ? 'It&rsquo;s co-op, right up your street.' : '';
    slide(G.forest, `
      <div class="wr-kicker">COMING IN ${Number(d.year) + 1}</div>
      <div class="wr-cover-wrap wr-gift"><span class="wr-rays"></span><img class="wr-cover" src="${cover(sp.bggId)}" onerror="__imgFallback(this, ${sp.bggId})"></div>
      <div class="wr-big" style="font-size:1.5rem">${_escapeHtml(sp.game.name)}</div>
      <div class="wr-label">${d.isOwner ? 'on your shelf, and never played' : `on ${_escapeHtml(WRAPPED_OWNER)}&rsquo;s shelf, and you&rsquo;ve never played it`}</div>
      <div class="wr-lead">${why} ${d.isOwner ? 'It has waited long enough.' : 'Ask for it next game night.'}</div>`);
  }

  // Finale + archetype + download
  slide(G.purple, `
    <div class="wr-kicker">YOUR ${_escapeHtml(d.year)} PERSONA</div>
    <div class="wr-big" style="font-size:2.1rem;background:linear-gradient(90deg,#ffd86b,#ff9ec7);-webkit-background-clip:text;background-clip:text;color:transparent">${_escapeHtml(d.arch.title)}</div>
    <div class="wr-lead">${_escapeHtml(d.arch.sub)}</div>
    <div class="wr-finale-stats">
      <span>${d.totalPlays} plays</span><span>${d.distinct} games</span><span>${d.hours}h</span><span>${d.winRate}% wins</span>
    </div>
    <button class="wr-download" id="wr-download">&#11015; Download your card</button>
    <div class="wr-taphint" id="wr-replay">tap to close &times;</div>`);

  // ── Render ──
  let idx = 0;
  const bars = slides.map((_, i) => `<div class="wr-bar" data-i="${i}"><span></span></div>`).join('');
  overlay.innerHTML = `
    <div class="wr-modal">
      <div class="wr-bars">${bars}</div>
      <button class="wr-close" id="wr-close" aria-label="Close">&times;</button>
      <div class="wr-stage" id="wr-stage">
        ${slides.map((s, i) => `<div class="wr-slide" data-idx="${i}" style="background:${s.bg}"><div class="wr-slide-inner">${s.body}</div></div>`).join('')}
      </div>
      <div class="wr-nav wr-nav-prev" id="wr-prev"></div>
      <div class="wr-nav wr-nav-next" id="wr-next"></div>
    </div>`;
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');

  const slideEls = Array.from(overlay.querySelectorAll('.wr-slide'));
  const barEls = Array.from(overlay.querySelectorAll('.wr-bar'));
  const isFinale = (i) => i === slides.length - 1;
  const show = (n) => {
    idx = Math.max(0, Math.min(slides.length - 1, n));
    slideEls.forEach((el, i) => { el.classList.toggle('active', i === idx); el.classList.toggle('past', i < idx); });
    barEls.forEach((el, i) => el.classList.toggle('seen', i <= idx));
    const cur = slideEls[idx];
    cur.querySelectorAll('.wr-count').forEach(_wrCountUp);
    if (isFinale(idx)) _wrConfetti(cur);
  };
  show(0);

  const close = () => {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    overlay.innerHTML = '';
    if (overlay._wrKey) { document.removeEventListener('keydown', overlay._wrKey); overlay._wrKey = null; }
    overlay._wrClose = null;
    navOverlayClosed('wrapped');
  };
  overlay._wrClose = close;
  navOverlayOpened('wrapped');   // back closes it (nav.js)
  const next = () => { if (idx >= slides.length - 1) { close(); } else { show(idx + 1); } };
  const prev = () => show(idx - 1);

  overlay.querySelector('#wr-next').addEventListener('click', next);
  // swipe: left/right between slides, down to close
  const stage = overlay.querySelector('.wr-modal');
  let tx = null, ty = 0;
  stage.addEventListener('touchstart', (e) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (tx === null) return;
    const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
    tx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { e.preventDefault(); dx < 0 ? next() : prev(); }
    else if (dy > 90 && dy > Math.abs(dx) * 1.5) { e.preventDefault(); close(); }
  });
  overlay.querySelector('#wr-prev').addEventListener('click', prev);
  overlay.querySelector('#wr-close').addEventListener('click', (e) => { e.stopPropagation(); close(); });

  // Guess interactions (any number of guess slides). Each reveals its own
  // prebaked result with count-ups; a correct answer fires confetti.
  overlay.querySelectorAll('.wr-guess').forEach(gw => {
    gw.querySelectorAll('.wr-guess-opt').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (gw.dataset.done) return;
        gw.dataset.done = '1';
        gw.classList.add('revealed');
        btn.classList.add('picked');
        const correct = btn.dataset.correct === '1';
        gw.querySelectorAll('.wr-guess-opt').forEach(b => {
          b.classList.add('locked');
          if (b.dataset.correct === '1') b.classList.add('right');
          else if (b === btn) b.classList.add('wrong');
        });
        const res = gw.closest('.wr-slide-inner').querySelector('.wr-guess-result');
        if (res) {
          const v = res.querySelector('.wr-verdict');
          if (v) v.innerHTML = correct ? '&#127881; Nailed it! ' : 'Not quite! ';
          res.classList.add('show');
          res.querySelectorAll('.wr-count').forEach(_wrCountUp);
        }
        if (correct) _wrConfetti(gw.closest('.wr-slide'));
      });
    });
  });

  // Download
  const dl = overlay.querySelector('#wr-download');
  if (dl) dl.addEventListener('click', (e) => { e.stopPropagation(); _downloadWrapped(d); });

  // Keyboard
  overlay._wrKey = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
  };
  document.addEventListener('keydown', overlay._wrKey);
}

// Animate a number from 0 → its data-count when its slide appears.
function _wrCountUp(el) {
  const target = parseFloat(el.dataset.count) || 0;
  const dec = parseInt(el.dataset.dec, 10) || 0;
  const fmt = (v) => dec ? v.toFixed(dec) : Math.round(v).toLocaleString();
  if (target === 0) { el.textContent = fmt(0); return; }
  const dur = 900, start = performance.now();
  const step = (t) => {
    let p = Math.min(1, (t - start) / dur);
    p = 1 - Math.pow(1 - p, 3); // ease-out cubic
    el.textContent = fmt(target * p);
    if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(target);
  };
  requestAnimationFrame(step);
}

// A short, lightweight confetti burst inside a slide.
function _wrConfetti(slideEl) {
  if (!slideEl || slideEl._confettied) return;
  slideEl._confettied = true;
  const colors = ['#ffd86b', '#ff7ab6', '#5bd6c0', '#9d8bff', '#ff9e6b', '#7af0c0'];
  const layer = document.createElement('div');
  layer.className = 'wr-confetti';
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.5) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    layer.appendChild(p);
  }
  slideEl.appendChild(layer);
  setTimeout(() => { if (layer.parentNode) layer.remove(); }, 3600);
}

// Render the year's highlights to a shareable PNG (story size). Same-origin
// covers draw without tainting the canvas, so toBlob works.
async function _downloadWrapped(d) {
  try {
    const W = 1080, H = 1920;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#3a1c71'); grad.addColorStop(0.55, '#6a2c9c'); grad.addColorStop(1, '#b34bd4');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.font = '700 56px sans-serif'; ctx.fillText(`${d.year} WRAPPED`, W / 2, 150);
    ctx.font = '800 84px sans-serif'; ctx.fillText(d.playerName, W / 2, 250);

    const loadImg = (src) => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    const top3 = d.topGames.slice(0, 3);
    const imgs = await Promise.all(top3.map(t => loadImg(`images/${t.bggId}.jpg`)));
    const cw = 240, gap = 60, startX = (W - (cw * 3 + gap * 2)) / 2, y = 360;
    top3.forEach((t, i) => {
      const x = startX + i * (cw + gap);
      ctx.save();
      if (imgs[i]) ctx.drawImage(imgs[i], x, y, cw, cw * 1.3);
      else { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, y, cw, cw * 1.3); }
      ctx.restore();
      ctx.fillStyle = '#ffd86b'; ctx.font = '700 40px sans-serif';
      ctx.fillText(`${t.count}×`, x + cw / 2, y + cw * 1.3 + 50);
    });

    const stats = [[d.totalPlays, 'PLAYS'], [d.distinct, 'GAMES'], [d.hours + 'h', 'PLAYED'], [d.winRate + '%', 'WINS']];
    const sy = 1080;
    stats.forEach((s, i) => {
      const x = (i % 2 === 0) ? W * 0.3 : W * 0.7;
      const yy = sy + Math.floor(i / 2) * 230;
      ctx.fillStyle = '#fff'; ctx.font = '800 110px sans-serif'; ctx.fillText(String(s[0]), x, yy);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '600 38px sans-serif'; ctx.fillText(s[1], x, yy + 56);
    });

    ctx.fillStyle = '#ffd86b'; ctx.font = '800 76px sans-serif'; ctx.fillText(d.arch.title, W / 2, 1640);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '400 38px sans-serif'; ctx.fillText(d.arch.sub, W / 2, 1700);
    if (d.movie && d.movie.main) {
      const mv = d.movie.main;
      let line = `Movie of the year: ${mv.title} (${mv.year})`;
      ctx.font = '600 34px sans-serif';
      while (ctx.measureText(line).width > W - 120 && line.length > 20) line = line.slice(0, -5) + '\u2026';
      ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.fillText(line, W / 2, 1772);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '600 34px sans-serif'; ctx.fillText('Board Game Library', W / 2, 1850);

    cv.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${d.playerName}-wrapped-${d.year}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, 'image/png');
  } catch (e) { console.warn('Wrapped download failed:', e); }
}

// ── Ilioupoli Bros — Δημητρης's private library shelf ──
// Tab visible only to these players.
