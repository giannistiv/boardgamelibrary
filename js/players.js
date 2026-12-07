// =============================================
// PLAY HISTORY - Imported from BGStats
// =============================================





// Canonical-name → BGG username map. Profiles for these players render a
// "View collection on BGG" button that links to
//   https://boardgamegeek.com/collection/user/{USERNAME}?own=1&subtype=boardgame&gallery=large&ff=1
const BGG_USERS = {
  'Στιβ':                  'johnstiv',
  'Γιαννης Φωτοπουλος':    'JohnnyDgame',
  'LGeorge':               'kukugames',
  'Bill':                  'airmil',
  'Γιαννης Αγγουριδακης':  'petinis',
  'Δημητρης':              'Rhogarj',
  'Δημητρης Σελιτσιανος':  'aristomenes',
  'Πανος':                 'panowar',
  'Γιωργος Γεωργιαδης':    'GiorGeo',
  'Κωστας Ρεταλης':        'Fabregus',
  'Οδυσσεας Ηλιοπουλος':   'BlizzBoy',
  'Σωτηρης - Argo':        'S0tiris',
};
function _bggCollectionUrl(playerName) {
  const u = BGG_USERS[playerName];
  return u ? `https://boardgamegeek.com/collection/user/${u}?own=1&subtype=boardgame&gallery=large&ff=1` : null;
}

// Auto-convert old Latin player names to Greek when new data is uploaded
const NAME_MAP = {
  'Aggelos - BS':'Αγγελος - BS','Aggelos Bellos':'Αγγελος Μπελλος',
  'Akis - BS':'Ακης - BS','Alexis - BS':'Αλεξης - BS',
  'Andreas - BS':'Αντρεας - BS','Antonis':'Αντωνης',
  'Antreas Papan':'Αντρεας','Apostolis':'Αποστολης',
  'Chap - filos Dimitri':'Τσαπ','Danai Xristou':'Δαναη',
  'Despoina Antrea':'Δεσποινα','Dimitris - Argo':'Δημητρης Σελιτσιανος',
  'Dimitris - BS':'Δημητρης - BS','Dimitris Christodoulou':'Δημητρης',
  'Elena Bezz':'Ελενα Bezz','Euag':'Ευαγγελια',
  'Foivos':'Φοιβος','Fokionas Dimitri':'Φωκιωνας',
  'George Ios - BS':'Γιωργος Ιος - BS','Giannis A - Argo':'Γιαννης Αγγουριδακης',
  'Giannis Fot - BS':'Γιαννης Φωτοπουλος','Giannis Frantz':'Γιαννης Φρατζεσκακης',
  'Giannis Giaour - BS':'Γιαννης Γιαουριδακης','Giannis Kz':'Γιαννης Κζ',
  'Giorgos - Argo':'Γιωργος Γεωργιαδης','Giorgos - Sleeping':'Γιωργος - Sleeping',
  // The shared friend-of-Dimitri tag is the real Τσερβενης; Giorgos 2 has his
  // own tag. Older logs that break this rule are fixed in PLAY_NAME_OVERRIDES.
  'Giorgos - filos Dimitri':'Γιωργος Τσερβενης',
  'Γιωργος - φιλος Δημητρη':'Γιωργος Τσερβενης',
  'Giorgos 2 - filos Dimitri':'Γιωργος 2 - φιλος Δημητρη',
  'Iasonas':'Ιασονας','Ilias - BS':'Ηλιας - BS','Javier':'Javi',
  'Kornilia':'Κορνηλια','Kostas - Argo':'Κωστας Ρεταλης',
  'Kostas - BS':'Κωστας - BS','Kostas Kornilias':'Κωστας Κορνηλιας',
  'Madrileña':'Μαρια','Mantsos':'Μαντσος','Maria Karts':'Μαρια Καρτσωνακη',
  'Mimikos':'Μιμικος','Nikolleta Dimitri':'Νικολετα',
  'Nikos - BS':'Νικος Παπακης - BS','Nikos Xristou':'Νικος Χρηστου',
  'Odisseas I - Argo':'Οδυσσεας Ηλιοπουλος','Olga':'Ολγα',
  'Olga Fotopoulou':'Ολγα Σιδερη',
  'Panagiota-Kostantina':'Παναγιωτα Μπευ','Panos':'Πανος',
  'Panos Mantsou':'Πανος Μαντσου','Paulos - filos Dimitri':'Παυλος - φιλος Δημητρη',
  'Peliroja':'Μαρια Peliroja','Sakis - filos Mantsou':'Σακης - φιλος Μαντσου',
  'Skrekas':'Σκρεκας','Sotiris - Argo':'Σωτηρης - Argo',
  'Spiros - BS':'Σπυρος - BS','Stavros - Argo':'Σταυρος - Argo',
  'Stefanos Kirito':'Στεφανος','Stiv':'Στιβ','Tasos':'Τασος',
  'Thanasis - BS':'Θανασης - BS','Thanasis kanali':'Θανασης youtuber',
  'Thanos':'Θανος','Vaggelis - Argo':'Βαγγελης - Argo',
  'Valantis':'Βαλαντης - Argo','Vasilis - Argo':'Βασιλης - Argo',
  'Vlasis - Argo':'Βλασης - Argo','Xristina Marias':'Χριστινα Πελεκανου',
  'Xristos Antoni':'Χρηστος Σταυρακακης','Xristos Apostolou':'Χρηστος Αποστολου',
  'Xristos Madrileñas':'Χρηστος Ρετσος','Anastasiia Deel':'Anastasia Deel',
  'Χρηστος Καραφουλιδης':'Χρηστος Ρετσος',
  'Leonidas Marias':'Λεωνιδας',
  'Γιώργος':'George-Alex',
  // Renamed 1 Oct 2026, when Δημητρης's own uploads were matched to these people.
  'Βασιλης - Argo':'Bill','Στεφανος':'Στεφανος Σαριδακης',
  'Vaggelis - filos Dimitri':'Βαγγελης Καραφανταλος',
  'Smirliadis Giannis - BS':'Γιαννης Σμυρλιαδης - BS',
  'Aleksandros - Argo':'Αλεξανδρος - Argo','Νικολετα':'Νικολεττα',
  'Παυλος - φιλος Δημητρη':'Παυλος Σακελλαριδης','Αντωνης':'Αντωνης Τσαγκαρακης'
};
const LOCATION_MAP = {
  'South Board': 'Board South',
  'Home': "Stiv's Home",
  'Spiti': 'Σπιτι φιλου',
};
// Δημητρης moved out of his parents' house on 28 Oct 2024: earlier plays at
// "Dimitri's Home" were at what is now "Dimitri's Old Home".
const DIMITRI_MOVED = '2024-10-28';

// A play's place under its current name.
function canonLocation(l, date) {
  if (!l) return l;
  l = LOCATION_MAP[l] || l;
  return l === "Dimitri's Home" && date && date < DIMITRI_MOVED ? "Dimitri's Old Home" : l;
}

// Resolve remap chains once (a→b, b→c ⇒ a→c) so a single application always
// gives the final name, no matter how many times NAME_MAP is applied later.
// Re-run after profile renames fold into NAME_MAP (see _applyProfileOverrides).
function _resolveNameMapChains() {
  for (const k in NAME_MAP) {
    let v = NAME_MAP[k];
    const seen = new Set([k]);
    while (NAME_MAP[v] !== undefined && NAME_MAP[v] !== v && !seen.has(v)) { seen.add(v); v = NAME_MAP[v]; }
    NAME_MAP[k] = v;
  }
}
_resolveNameMapChains();

// One name for a character, wonder or faction a game's plays spell two ways
// (the user, 29 Nov 2026: 7 Wonders Architects' "Gizah" from BG Stats, "Giza"
// logged here: keep Giza). Applied wherever plays come in: the built-in ones
// here, uploads (firebase-data.js) and plays logged in the app (log-play.js).
const ROLE_MAP = {
  346703: { Gizah: 'Giza' },   // 7 Wonders: Architects
  // (7 Dec 2026, going through the Characters tables: one name each)
  295770: { Deathwalker: 'Valrath Deathwalker', Boneshaper: 'Aesther Boneshaper' },   // Frosthaven: two plays without the race
  191189: { Myst: 'Mist' },                                                            // Aeon's End
  30549: { Dispacher: 'Dispatcher' },                                                  // Pandemic
  421006: { Shauron: 'Sauron' },                                                       // LotR: Duel for Middle-earth
  270844: { Panuk: 'Panuk Clan', Mckinnon: 'Mackinnon Clan', Boudicca: 'Boudicca Clan' },   // Imperial Settlers: Empires of the North
};
function canonRole(bggId, r) {
  const m = ROLE_MAP[Number(bggId)];
  if (!m || !r) return r;
  return String(r).split('／').map(x => m[x.trim()] || x).join('／');
}

// Apply name + location conversions to PLAY_HISTORY
for (const bggId in PLAY_HISTORY) {
  for (const play of PLAY_HISTORY[bggId]) {
    for (const s of play.sc) {
      if (NAME_MAP[s.n]) s.n = NAME_MAP[s.n];
      if (s.r) s.r = canonRole(bggId, s.r);
    }
    if (play.l) play.l = canonLocation(play.l, play.date);
  }
}

// ── Per-play identity corrections ──
// For logs whose name can't tell two people apart, list the exact plays:
// game (bggId) + date + the post-NAME_MAP name to replace → the right person.
// Applied after NAME_MAP (static load, every import, and after profile renames);
// idempotent since no `to` name is ever a `from`.
const PLAY_NAME_OVERRIDES = [
  // 2022-23 logs of the Sleeping George that were saved as "Γιωργος Τσερβενης".
  { b: 161970, d: '2022-02-27', from: 'Γιωργος Τσερβενης', to: 'Γιωργος - Sleeping' },
  { b: 275974, d: '2023-02-21', from: 'Γιωργος Τσερβενης', to: 'Γιωργος - Sleeping' },
  { b: 304783, d: '2022-07-13', from: 'Γιωργος Τσερβενης', to: 'Γιωργος - Sleeping' },
  { b: 316554, d: '2022-07-13', from: 'Γιωργος Τσερβενης', to: 'Γιωργος - Sleeping' },
  // Giorgos 2 logged under the shared friend-of-Dimitri tag, before he had his own.
  { b: 253344, d: '2024-08-19', from: 'Γιωργος Τσερβενης', to: 'Γιωργος 2 - φιλος Δημητρη' },
  { b: 279537, d: '2025-09-04', from: 'Γιωργος Τσερβενης', to: 'Γιωργος 2 - φιλος Δημητρη' },
  { b: 454103, d: '2026-08-06', from: 'Γιωργος Τσερβενης', to: 'Γιωργος 2 - φιλος Δημητρη' },
];
const _playOverrideIndex = new Map(PLAY_NAME_OVERRIDES.map(o => [o.b + '|' + o.d + '|' + o.from, o.to]));
function _applyPlayOverrides(bggId, play) {
  if (!play || !Array.isArray(play.sc)) return;
  for (const s of play.sc) {
    if (!s) continue;
    const to = _playOverrideIndex.get(Number(bggId) + '|' + play.date + '|' + s.n);
    if (to) s.n = to;
  }
}
function _applyAllPlayOverrides() {
  for (const bggId in PLAY_HISTORY)
    for (const play of PLAY_HISTORY[bggId])
      _applyPlayOverrides(bggId, play);
}
_applyAllPlayOverrides();

// Games with play history that aren't on the shelf (for stats/modal)


// Cubby configuration

// ── Profile photos ──
// A player can add a photo in their profile settings: a small square JPEG
// kept with their profile (_saveProfilePhoto in boot.js). Wherever a player's
// initial sits in a circle, the photo shows instead. Only a plain base64
// image data URL is accepted, so nothing else can reach the page this way.
const _PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function playerPhoto(name) {
  if (!name || typeof PROFILE_DATA === 'undefined') return null;
  const orig = typeof _origCanon === 'function' ? _origCanon(name) : name;
  const e = PROFILE_DATA[orig] || PROFILE_DATA[name];
  return e && typeof e.photo === 'string' && _PHOTO_RE.test(e.photo) ? e.photo : null;
}
// What goes inside an avatar circle: the photo, else the initial.
function avatarInner(name) {
  const photo = playerPhoto(name);
  return photo ? `<img class="avatar-photo" src="${photo}" alt="">` : `<span class="avatar-letter">${_escapeHtml(String(name || '?').charAt(0).toUpperCase())}</span>`;
}
