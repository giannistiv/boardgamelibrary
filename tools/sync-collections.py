#!/usr/bin/env python3
"""Keep the friends' game lists in data/games.js in step with their BGG collections.

    python3 tools/sync-collections.py             # sync now
    python3 tools/sync-collections.py --dry-run   # only show what would change
    python3 tools/sync-collections.py --auto      # what the pre-commit hook runs

The lists and the BGG collections that feed them:
    GIANNIS_GAMES   JohnnyDgame   Board South votes
    LGEORGE_GAMES   kukugames     Board South votes
    DIMITRIS_GAMES  Rhogarj       Ilioupoli Bros shelf
Anyone else signed in to the site gets theirs too, in data/collections.js:
the BGG username they linked in Profile settings (users/{uid}/bgg), or the
one js/players.js's BGG_USERS has for their player (see sync_accounts).
Στιβ's GAMES isn't synced like those: it's the physical shelf, with
hand-placed cubbies, and his BGG collection doesn't match it. Instead, a game
that newly appears among his owned games on BGG (johnstiv) is added as a "new
arrival": on no shelf yet (row 0), shown first in the library, waiting to be
placed. What BGG listed last time is kept in tools/owned-baseline.json; the
first run only records it. What he says on a game's page in the app counts the
same way (libraries/{his uid}/{bggId}.at: above zero he added it, below zero he
doesn't have it any more; the user, 24 Dec 2026), whatever BGG lists; each
change is acted on once (appMarks in the baseline). A game he marks "It arrived" in the app (a
backing: Library → Backed) becomes a new arrival the same way, once, even if
BGG doesn't list it as owned (the user, 4 Dec 2026); the baseline keeps the
ones done, so one sold later doesn't come back. A shelf game he marks "Previously owned" on BGG
(and doesn't own again) leaves GAMES for EXTRA_GAMES' sold section, so its
plays keep their details, and any Board South votes for it go too. BGG's
"owned" alone can't say a game left: many shelf games aren't marked owned.

A game the collection marks as owned but the list lacks is added (name, year,
players, play time and rating from the collection, weight from the game's BGG
entry; Δημητρης's also get a spine colour and a box size from the weight). A
listed game no longer marked owned is removed, and so are any Board South votes
for it in that library (everyone else's ranking keeps its order). If the votes
can't be updated, the game stays until next time. Entries already in a list
are never rewritten, so hand edits survive.

BGG's XML API needs a token since July 2025. Register an app at
https://boardgamegeek.com/applications, create a token for it and save it in
tools/.bgg-token (gitignored, never commit it) or in the BGG_TOKEN environment
variable. Without a token --auto does nothing.

--auto checks at most once an hour, stages data/games.js when it changes and
never fails the commit. It leaves data/games.js alone when that file has
unstaged edits, so it can't sweep them into the commit.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAMES_JS = os.path.join(ROOT, 'data', 'games.js')
TOKEN_FILE = os.path.join(ROOT, 'tools', '.bgg-token')
STAMP_FILE = os.path.join(ROOT, 'tools', '.collections-synced')
FIREBASE = 'https://boardgamelibrary0-default-rtdb.europe-west1.firebasedatabase.app'
XMLAPI = 'https://boardgamegeek.com/xmlapi2'
UA = 'boardgamelibrary-sync/1.0 (+https://github.com/giannistiv/boardgamelibrary)'

LISTS = [  # (const in data/games.js, BGG username, Firebase votes path or None)
    ('GIANNIS_GAMES', 'JohnnyDgame', 'boardSouthVotesGiannis'),
    ('LGEORGE_GAMES', 'kukugames', 'boardSouthVotesLGeorge'),
    ('DIMITRIS_GAMES', 'Rhogarj', None),
]
SHELF_LISTS = {'DIMITRIS_GAMES'}  # drawn as spines, so entries need spineColor + boxSize
SPINE_COLORS = ['#2e3a6e', '#2e5a7a', '#2e7a73', '#3a6e3a', '#3b7a4f', '#444b6e',
                '#5a2e7a', '#6e2e2e', '#6e4a2e', '#7a2e52', '#7a3b2e', '#7a6b2e']
SHELF_OWNER = 'johnstiv'   # Στιβ's BGG account, for new arrivals on GAMES
BASELINE_FILE = os.path.join(ROOT, 'tools', 'owned-baseline.json')
COLLECTIONS_JS = os.path.join(ROOT, 'data', 'collections.js')
PLAYERS_JS = os.path.join(ROOT, 'js', 'players.js')
COLLECTIONS_HEAD = ('// What the signed-in people own on BGG: the username they linked in Profile settings, or the\n'
                    '// one js/players.js knows for their player. Written by tools/sync-collections.py; don\'t edit by hand.\n')
# BGG categories the shelf's own tags use (plus Co-op from the mechanic)
SHELF_TAGS = {'Card Game': 'Card Game', 'Party Game': 'Party', 'Deduction': 'Deduction', 'Puzzle': 'Puzzle',
              'Abstract Strategy': 'Abstract', 'Dice': 'Dice', 'Adventure': 'Adventure', 'Fantasy': 'Fantasy'}
MIN_INTERVAL = 3600   # --auto: seconds between syncs
QUEUE_WAIT = 45       # seconds to wait for BGG to build a collection (it answers 202 meanwhile)
DELAY = 1.0           # seconds between BGG requests
THING_BATCH = 20      # BGG's limit on ids per /thing request


class Pending(Exception):
    """BGG is still preparing the collection; it will be ready next time."""


class AuthError(Exception):
    pass


def read_token():
    token = os.environ.get('BGG_TOKEN', '').strip()
    if not token:
        try:
            with open(TOKEN_FILE) as f:
                token = f.read().strip()
        except FileNotFoundError:
            pass
    return token or None


def curl(url, token=None, timeout=30):
    """(status, body). The token goes in through curl's stdin config, so it
    never shows up in the process list."""
    cmd = ['curl', '-sS', '--max-time', str(timeout), '-A', UA, '-w', '\n%{http_code}', '-K', '-', url]
    config = f'header = "Authorization: Bearer {token}"\n' if token else ''
    r = subprocess.run(cmd, input=config.encode(), capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(f'curl exit {r.returncode}: {r.stderr.decode().strip()[:120]}')
    body, _, status = r.stdout.decode('utf-8', 'replace').rpartition('\n')
    return int(status), body


def bgg(path, token):
    """GET an XML API path, riding out BGG's 202 'queued' and 429/5xx answers."""
    url = f'{XMLAPI}/{path}'
    deadline, pause = time.time() + QUEUE_WAIT, 2
    while True:
        status, body = curl(url, token)
        time.sleep(DELAY)
        if status == 200:
            root = ET.fromstring(body)
            if root.tag == 'errors' or root.find('error') is not None:
                msg = root.findtext('.//message') or 'unknown error'
                raise RuntimeError(f'BGG said: {msg.strip()}')
            return root
        if status == 401:
            raise AuthError('BGG rejected the token (401): check tools/.bgg-token')
        if status in (202, 429) or status >= 500:
            if time.time() + pause > deadline:
                raise Pending(f'BGG still preparing it (HTTP {status})')
            time.sleep(pause)
            pause = min(pause * 2, 10)
            continue
        raise RuntimeError(f'HTTP {status} for {url}')


def _int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def _float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def owned_games(username, token):
    """{bggId: info} for everything the user marks as owned (expansions included,
    like the CSV exports the lists were first built from)."""
    root = bgg(f'collection?username={username}&own=1&stats=1', token)
    games = {}
    for item in root.findall('item'):
        status = item.find('status')
        if status is None or status.get('own') != '1':
            continue
        stats = item.find('stats')
        stats = stats if stats is not None else ET.Element('stats')
        average = stats.find('rating/average')
        games.setdefault(_int(item.get('objectid')), {
            'name': (item.findtext('name') or '').strip(),
            'year': _int(item.findtext('yearpublished')),
            'minp': _int(stats.get('minplayers')),
            'maxp': _int(stats.get('maxplayers')),
            'time': _int(stats.get('playingtime')),
            'rating': _float(average.get('value') if average is not None else None),
        })
    return games


def weights(ids, token):
    """{bggId: (primary name, average weight)} straight from each game's entry."""
    out = {}
    ids = sorted(ids)
    for i in range(0, len(ids), THING_BATCH):
        root = bgg('thing?stats=1&id=' + ','.join(map(str, ids[i:i + THING_BATCH])), token)
        for item in root.findall('item'):
            name = next((n.get('value') for n in item.findall('name') if n.get('type') == 'primary'), '')
            w = item.find('statistics/ratings/averageweight')
            out[_int(item.get('id'))] = (name, _float(w.get('value')) if w is not None else 0.0)
    return out


def thing_details(ids, token):
    """{bggId: details} for a shelf entry, from BGG's /thing (20 ids a call)."""
    out = {}
    ids = sorted(ids)
    for i in range(0, len(ids), THING_BATCH):
        root = bgg('thing?stats=1&id=' + ','.join(map(str, ids[i:i + THING_BATCH])), token)
        for item in root.findall('item'):
            name = item.find("name[@type='primary']")
            links = lambda t: [l.get('value') for l in item.findall(f"link[@type='{t}']")]
            val = lambda tag: (item.find(tag).get('value') if item.find(tag) is not None else '')
            w = item.find('statistics/ratings/averageweight')
            r = item.find('statistics/ratings/average')
            desc = re.sub(r'\s+', ' ', (item.findtext('description') or '')).strip()
            out[_int(item.get('id'))] = {
                'name': name.get('value') if name is not None else '', 'year': _int(val('yearpublished')),
                'minp': _int(val('minplayers')), 'maxp': _int(val('maxplayers')),
                'tmin': _int(val('minplaytime')), 'tmax': _int(val('maxplaytime')),
                'weight': _float(w.get('value')) if w is not None else 0.0,
                'rating': _float(r.get('value')) if r is not None else 0.0,
                'designers': links('boardgamedesigner'), 'mechanics': links('boardgamemechanic'),
                'categories': links('boardgamecategory'), 'description': desc,
            }
    return out


def _short(text, limit=320):
    """The first sentences of a description, within `limit` characters."""
    out = ''
    for sentence in re.split(r'(?<=[.!?])\s+', text):
        if out and len(out) + len(sentence) > limit:
            break
        out = (out + ' ' + sentence).strip()
    return out[:limit]


def shelf_line(gid, d, taken):
    """A GAMES entry for a new arrival: on no shelf yet (row 0), dated today."""
    slug = re.sub(r'[^a-z0-9]+', '_', d['name'].lower()).strip('_')[:40] or 'game'
    ident = slug if slug not in taken else f'{slug}_{gid}'
    taken.add(ident)
    tags = (['Co-op'] if 'Cooperative Game' in d['mechanics'] else []) + \
           [SHELF_TAGS[c] for c in d['categories'] if c in SHELF_TAGS]
    lo, hi = d['minp'] or d['maxp'], d['maxp'] or d['minp']
    t = f"{d['tmin']} min" if d['tmin'] == d['tmax'] or not d['tmax'] else f"{d['tmin']}-{d['tmax']} min"
    j = lambda v: json.dumps(v, ensure_ascii=False)
    parts = [f'id:{j(ident)}', f'name:{j(d["name"])}', f'bggId:{gid}', f'year:{d["year"]}',
             f'designer:{j(", ".join(d["designers"][:3]))}', 'row:0', 'col:0',
             f'newArrival:{j(time.strftime("%Y-%m-%d"))}', f'categories:{j(tags)}',
             f'players:{j(str(lo) if lo == hi else f"{lo}-{hi}")}', f'playTime:{j(t if d["tmin"] else "")}',
             f'complexity:{round(d["weight"], 2)}', f'bggRating:{round(d["rating"], 1)}',
             f'spineColor:{j(spine_color(gid))}', f'boxSize:{j(box_size(d["weight"]))}',
             f'mechanics:{j(d["mechanics"][:6])}', f'description:{j(_short(d["description"]))}']
    return '  {' + ','.join(parts) + '},'


NEW_ARRIVALS_HEAD = '  // ── New arrivals: owned on BGG, not on a shelf yet (row 0) ──'
SHELF_PLAYER = 'Στιβ'          # the player whose account's backings fill GAMES
ARRIVED_KEY = 'arrivedBackings'
MARKS_KEY = 'appMarks'         # what he said in the app, as last acted on: {bggId: at}
NOT_BGG = 9000000              # data/backed.js's made-up ids (no BGG page)


def arrived_backings():
    """The games Στιβ marked "It arrived" in the app: backing/{bggId}/{uid}
    with arrived, uid being his account (users/{uid}.player). None when
    Firebase can't be read."""
    try:
        s1, users = curl(f'{FIREBASE}/users.json', timeout=10)
        s2, backing = curl(f'{FIREBASE}/backing.json', timeout=10)
    except RuntimeError:
        return None
    if s1 != 200 or s2 != 200:
        return None
    uids = {uid for uid, u in (json.loads(users) or {}).items() if isinstance(u, dict) and u.get('player') == SHELF_PLAYER}
    out = set()
    for gid, by in (json.loads(backing) or {}).items():
        if not str(gid).isdigit() or int(gid) >= NOT_BGG or not isinstance(by, dict):
            continue
        if any(uid in uids and isinstance(e, dict) and e.get('s') == 'backed' and e.get('arrived') for uid, e in by.items()):
            out.add(int(gid))
    return out


def app_marks():
    """{bggId: at} for Στιβ's account: the games he added on their page in the
    app (at above zero) or said he doesn't have any more (below). None when
    Firebase can't be read."""
    try:
        s1, users = curl(f'{FIREBASE}/users.json', timeout=10)
        s2, libs = curl(f'{FIREBASE}/libraries.json', timeout=10)
    except RuntimeError:
        return None
    if s1 != 200 or s2 != 200:
        return None
    libs = json.loads(libs) or {}
    out = {}
    for uid, u in (json.loads(users) or {}).items():
        if not isinstance(u, dict) or u.get('player') != SHELF_PLAYER:
            continue
        for gid, e in (libs.get(uid) or {}).items():
            if str(gid).isdigit() and isinstance(e, dict) and isinstance(e.get('at'), (int, float)) and e['at']:
                out[int(gid)] = int(e['at'])
    return out


def new_arrivals(token, src):
    """(games now owned on BGG, True on the first run, new GAMES lines,
    the arrived backings handled so far, what he said in the app, and which
    games he's said there that he doesn't have any more)."""
    owned = owned_games(SHELF_OWNER, token)
    if not owned:
        raise RuntimeError('the collection came back empty (private, or a BGG hiccup)')
    try:
        with open(BASELINE_FILE, encoding='utf-8') as f:
            base = json.load(f)
        before = set(base.get(SHELF_OWNER, []))
        done = set(base.get(ARRIVED_KEY, []))
        seen = {int(k): v for k, v in base.get(MARKS_KEY, {}).items()}
    except FileNotFoundError:
        before, done, seen = None, set(), {}
    block = re.search(r'const GAMES = \[\n(.*?)\n\];', src, re.S).group(1)
    on_shelf = {int(x) for x in re.findall(r'bggId:(\d+)', block)}
    taken = set(re.findall(r'\bid:"([^"]+)"', block))
    fresh = [] if before is None else sorted(set(owned) - before - on_shelf)
    arrived = arrived_backings()
    if arrived is not None:
        fresh = sorted(set(fresh) | (arrived - done - on_shelf))
        done |= arrived
    marks = app_marks()
    if marks is None:
        marks, news = seen, {}
    else:
        news = {gid: at for gid, at in marks.items() if seen.get(gid) != at}
    fresh = sorted((set(fresh) | ({gid for gid, at in news.items() if at > 0} - on_shelf)) - {gid for gid, at in marks.items() if at < 0})
    details = thing_details(fresh, token) if fresh else {}
    lines = [shelf_line(gid, details[gid], taken) for gid in fresh if gid in details and details[gid]['name']]
    # one BGG had no details for just now is tried again next time
    marks = {gid: at for gid, at in marks.items() if not (gid in fresh and gid not in details)}
    return set(owned), before is None, lines, done, marks, {gid for gid, at in marks.items() if at < 0}


def read_votes(path):
    """Board South votes for a library: {voter key: [bggId, ...] in ranked
    order}. None when Firebase can't be read, so nothing gets removed on a guess."""
    status, body = curl(f'{FIREBASE}/{path}.json', timeout=8)
    if status != 200:
        return None
    out = {}
    for voter, picks in (json.loads(body) or {}).items():
        if isinstance(picks, dict):   # an array Firebase stored as {"0": id, …}
            picks = [picks[k] for k in sorted(picks, key=lambda k: int(k) if str(k).isdigit() else 0)]
        out[voter] = [int(v) for v in picks or [] if str(v).isdigit()]
    return out


def drop_votes(path, votes, ids):
    """Take `ids` out of every voter's list (keeping the rest in order).
    True when every changed list was saved."""
    ok = True
    for voter, picks in votes.items():
        keep = [v for v in picks if v not in ids]
        if len(keep) == len(picks):
            continue
        url = f'{FIREBASE}/{path}/{urllib.parse.quote(voter, safe="")}.json'
        r = subprocess.run(['curl', '-sS', '--max-time', '10', '-X', 'PUT', '-d', json.dumps(keep),
                            '-o', '/dev/null', '-w', '%{http_code}', url], capture_output=True)
        ok = ok and r.returncode == 0 and r.stdout.decode().strip() == '200'
    return ok


def box_size(weight):
    # the bands the existing shelf entries were sized with; unknown weight -> md
    if not weight:
        return 'md'
    return 'sm' if weight < 1.6 else 'md' if weight < 2.6 else 'lg' if weight < 3.6 else 'xl'


def spine_color(gid):
    return SPINE_COLORS[(gid * 2654435761 >> 7) % len(SPINE_COLORS)]


def entry_line(gid, g, weight, shelf):
    parts = [f'name:{json.dumps(g["name"], ensure_ascii=False)}', f'bggId:{gid}']
    if shelf:
        parts += [f'spineColor:"{spine_color(gid)}"', f'boxSize:"{box_size(weight)}"']
    parts.append(f'year:{g["year"]}')
    if weight:
        parts.append(f'complexity:{round(weight, 2)}')
    if g['minp'] or g['maxp']:
        lo, hi = g['minp'] or g['maxp'], g['maxp'] or g['minp']
        parts.append(f'players:"{lo}"' if lo == hi else f'players:"{lo}-{hi}"')
    if g['time']:
        parts.append(f'playTime:"{g["time"]} min"')
    if g['rating']:
        parts.append(f'bggRating:{round(g["rating"], 1)}')
    return f'  {gid}:{{{",".join(parts)}}},'


def list_block(src, const):
    m = re.search(r'const ' + const + r' = \{\n(.*?)\n\};', src, re.S)
    if not m:
        raise RuntimeError(f'{const} not found in data/games.js')
    return m


def _line_id(line):
    return int(re.match(r'\s*(\d+):', line).group(1))


def _line_name(line):
    return json.loads(re.search(r'name:("(?:[^"\\]|\\.)*")', line).group(1))


def plan(const, username, votes_path, token, src):
    """Work out one list's changes. Returns (new_body or None, adds, removes,
    unvote, votes, notes): `unvote` are the removed games that have Board South
    votes, which main() takes out of `votes` before writing the list."""
    lines = list_block(src, const).group(1).split('\n')
    current = {_line_id(l): l for l in lines}
    owned = owned_games(username, token)
    if not owned:
        raise RuntimeError('the collection came back empty (private, or a BGG hiccup)')
    add_ids = set(owned) - set(current)
    gone = set(current) - set(owned)
    notes, unvote, votes = [], [], {}
    if len(gone) > max(5, len(current) // 4):
        notes.append(f'{len(gone)} games would go, which looks like a bad read, so nothing was removed')
        gone = set()
    if gone and votes_path:
        votes = read_votes(votes_path)
        if votes is None:
            notes.append('could not read Board South votes, so nothing was removed')
            gone, votes = set(), {}
        else:
            unvote = sorted(gone & {v for picks in votes.values() for v in picks})
    extra = weights(add_ids, token) if add_ids else {}
    adds = []
    for gid in add_ids:
        name, weight = extra.get(gid, ('', 0.0))
        g = dict(owned[gid])
        g['name'] = g['name'] or name or f'Game #{gid}'
        adds.append(entry_line(gid, g, weight, const in SHELF_LISTS))
    if not adds and not gone:
        return None, [], [], unvote, votes, notes
    body = [l for gid, l in current.items() if gid not in gone] + adds
    body.sort(key=lambda l: _line_name(l).lower())  # the lists are kept sorted by name
    removes = [current[gid] for gid in gone]
    return '\n'.join(body), adds, removes, unvote, votes, notes


def _account_usernames():
    """The BGG usernames of the signed-in people: the one each linked, or
    BGG_USERS's for their player. None when Firebase can't be read."""
    status, body = curl(f'{FIREBASE}/users.json', timeout=10)
    if status != 200:
        return None
    try:
        with open(PLAYERS_JS, encoding='utf-8') as f:
            block = re.search(r'const BGG_USERS = \{(.*?)\};', f.read(), re.S).group(1)
        known = dict(re.findall(r"'([^']+)'\s*:\s*'([^']+)'", block))
    except (OSError, AttributeError):
        known = {}
    hand = {u.lower() for _, u, _ in LISTS} | {SHELF_OWNER.lower()}   # these have lists of their own
    out = {}
    for user in (json.loads(body) or {}).values():
        if not isinstance(user, dict):
            continue
        name = str(user.get('bgg') or known.get(str(user.get('name') or '')) or known.get(str(user.get('player') or '')) or '').strip()
        if re.fullmatch(r'[A-Za-z0-9_ .-]{1,40}', name) and name.lower() not in hand:
            out[name.lower()] = name
    return sorted(out.values(), key=str.lower)


def _collection_entry(gid, g, weight):
    e = {'name': g['name'], 'bggId': gid, 'year': g['year'] or None}
    if weight:
        e['complexity'] = round(weight, 2)
    if g['minp'] or g['maxp']:
        lo, hi = g['minp'] or g['maxp'], g['maxp'] or g['minp']
        e['players'] = str(lo) if lo == hi else f'{lo}-{hi}'
    if g['time']:
        e['playTime'] = f'{g["time"]} min'
    if g['rating']:
        e['bggRating'] = round(g['rating'], 1)
    return e


def sync_accounts(token, say, auto, dry):
    """data/collections.js: every signed-in person's BGG collection. A game
    already in it keeps its entry; new ones get their BGG data. Returns
    (written, ok)."""
    users = _account_usernames()
    if users is None:
        say('accounts: could not read Firebase; collections left as they were')
        return False, False
    try:
        with open(COLLECTIONS_JS, encoding='utf-8') as f:
            src = f.read()
        before = json.loads(src[src.index('{'):src.rindex('}') + 1])
    except (FileNotFoundError, ValueError):
        before = {}
    after, ok = {}, True
    for user in users:
        old = {int(k): v for k, v in (before.get(user) or {}).items()}
        try:
            owned = owned_games(user, token)
        except (Pending, RuntimeError) as e:
            say(f'{user}: {e}; kept as it was')
            if old:
                after[user] = {str(k): v for k, v in old.items()}
            ok = False
            continue
        if not owned and old:
            say(f'{user}: the collection came back empty (private, or a BGG hiccup); kept as it was')
            after[user] = {str(k): v for k, v in old.items()}
            continue
        gone = set(old) - set(owned)
        if len(gone) > max(5, len(old) // 4):
            say(f'{user}: {len(gone)} games would go, which looks like a bad read, so nothing was removed')
            gone = set()
        new = sorted(set(owned) - set(old))
        extra = weights(new, token) if new else {}
        games = {gid: e for gid, e in old.items() if gid not in gone}
        for gid in new:
            name, weight = extra.get(gid, ('', 0.0))
            g = dict(owned[gid])
            g['name'] = g['name'] or name or f'Game #{gid}'
            games[gid] = _collection_entry(gid, g, weight)
        if new or gone:
            say(f'{user}: +{len(new)} -{len(gone)}')
        after[user] = {str(k): games[k] for k in sorted(games)}
    if after == before:
        return False, ok
    if not dry:
        with open(COLLECTIONS_JS, 'w', encoding='utf-8') as f:
            f.write(COLLECTIONS_HEAD + 'const BGG_COLLECTIONS = ' + json.dumps(after, ensure_ascii=False, separators=(',', ':')) + ';\n')
        if auto:
            git('add', COLLECTIONS_JS)
    return True, ok


def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True)


# ── Στιβ's sold games: off the shelf ──
# The user, 13 Nov 2026: games sold still showed in the Library and on the
# shelves. New arrivals only ever added, and BGG's "owned" can't say a game
# left (69 shelf games aren't marked owned there at all). BGG's "Previously
# owned" can: a shelf game marked so, and not owned again, leaves GAMES for
# EXTRA_GAMES' sold section (so its plays keep their details), and any Board
# South votes for it in Στιβ's library go too.
SOLD_HEAD = "  // Sold from Στιβ's shelf (marked Previously owned on BGG): kept so their plays keep full details."
SOLD_PREFIX = "  // Sold from Στιβ's shelf"
SHELF_ONLY = ('row', 'col', 'otherSide', 'newArrival')   # where it stood, not what it is
SHELF_VOTES = 'boardSouthVotes'   # Στιβ's library's Board South votes (js/favorites.js)


def sold_games(username, token):
    """The ids the user marks as previously owned on BGG and doesn't own."""
    root = bgg(f'collection?username={username}&prevowned=1', token)
    out = set()
    for item in root.findall('item'):
        st = item.find('status')
        if st is not None and st.get('prevowned') == '1' and st.get('own') != '1':
            out.add(_int(item.get('objectid')))
    return out


def _js_entries(block):
    """[(start, end)] of each top-level {...} in an array's body, skipping // comments."""
    out, i, n = [], 0, len(block)
    while i < n:
        if block.startswith('//', i):
            j = block.find('\n', i)
            i = n if j < 0 else j
            continue
        if block[i] != '{':
            i += 1
            continue
        depth, j, quote = 0, i, None
        while j < n:
            ch = block[j]
            if quote:
                if ch == '\\':
                    j += 2
                    continue
                if ch == quote:
                    quote = None
            elif ch in '"\'':
                quote = ch
            elif ch == '{':
                depth += 1
            elif ch == '}':
                depth -= 1
                if depth == 0:
                    break
            j += 1
        out.append((i, j + 1))
        i = j + 1
    return out


def _js_obj(text):
    """A JS object literal as data/games.js writes them (bare keys, double
    quotes, maybe trailing commas) → a dict, keys in order."""
    out, i, quote, prev = [], 0, None, ''
    while i < len(text):
        ch = text[i]
        if quote:
            out.append(ch)
            if ch == '\\':
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch == '"':
            quote = ch
            out.append(ch)
            prev = '"'
            i += 1
            continue
        m = re.match(r'[A-Za-z_$][\w$]*', text[i:])
        if m:
            word, j = m.group(0), i + len(m.group(0))
            bare_key = prev in ('{', ',') and text[j:].lstrip().startswith(':')
            out.append(json.dumps(word) if bare_key else word)
            prev = 'w'
            i = j
            continue
        if ch in '}]':
            while out and out[-1].isspace():
                out.pop()
            if out and out[-1] == ',':
                out.pop()
        out.append(ch)
        if not ch.isspace():
            prev = ch
        i += 1
    return json.loads(''.join(out))


def _extra_line(gid, d):
    """An EXTRA_GAMES line for a game leaving the shelf: what it is, not where it stood."""
    keys = ['id', 'name', 'bggId'] + [k for k in d if k not in ('id', 'name', 'bggId') and k not in SHELF_ONLY]
    j = lambda v: json.dumps(v, ensure_ascii=False)
    return f'  {gid}:{{' + ','.join(f'{k}:{j(d[k])}' for k in keys if k in d) + '},'


def plan_sold(src, sold, owned):
    """(new src, [(bggId, name)]) with each shelf game in `sold`, and not owned
    again, moved from GAMES to EXTRA_GAMES' sold section."""
    m = re.search(r'const GAMES = \[\n(.*?)\n\];', src, re.S)
    block = m.group(1)
    leaving = []
    for a, b in _js_entries(block):
        g = re.search(r'\bbggId:\s*(\d+)', block[a:b])
        gid = int(g.group(1)) if g else 0
        if gid and gid in sold and gid not in owned:
            leaving.append((a, b, gid, _js_obj(block[a:b])))
    if not leaving:
        return src, []
    for a, b, _, _ in reversed(leaving):
        start = block.rfind('\n', 0, a) + 1   # the entry's line, its comma and newline
        end = b + (block[b:b + 1] == ',')
        while end < len(block) and block[end] in ' \t':
            end += 1
        end += block[end:end + 1] == '\n'
        if block[start - 2:start] == '\n\n' and block[end:end + 1] == '\n':
            end += 1   # one blank line between multi-line entries, not two
        block = block[:start] + block[end:]
    src = src[:m.start(1)] + block + src[m.end(1):]

    em = re.search(r'const EXTRA_GAMES = \{\n(.*?)\n\};', src, re.S)
    body = em.group(1)
    have = {int(x) for x in re.findall(r'^  (\d+):\{', body, re.M)}
    lines = [_extra_line(gid, d) for _, _, gid, d in leaving if gid not in have]
    if lines:
        head = next((l for l in body.split('\n') if l.startswith(SOLD_PREFIX)), None)
        if head is None:
            body = body + '\n' + SOLD_HEAD + '\n' + '\n'.join(lines)
        else:
            at = body.index(head) + len(head)
            body = body[:at] + '\n' + '\n'.join(lines) + body[at:]
        src = src[:em.start(1)] + body + src[em.end(1):]
    return src, [(gid, d.get('name', '?')) for _, _, gid, d in leaving]


def main():
    args = sys.argv[1:]
    auto, dry = '--auto' in args, '--dry-run' in args
    say = (lambda msg: print(f'sync-collections: {msg}')) if auto else print
    token = read_token()
    if not token:
        if not auto:
            print('No BGG token. Register an app at https://boardgamegeek.com/applications, create a\n'
                  'token for it and save it in tools/.bgg-token (or set BGG_TOKEN).')
        return
    if auto:
        try:
            if time.time() - os.path.getmtime(STAMP_FILE) < MIN_INTERVAL:
                return
        except FileNotFoundError:
            pass
        if git('diff', '--quiet', '--', 'data/games.js').returncode != 0:
            say('data/games.js has unstaged edits; skipped this commit')
            return

    with open(GAMES_JS, encoding='utf-8') as f:
        src = f.read()
    all_ok, changed = True, False
    for const, username, votes_path in LISTS:
        label = f'{const} ({username})'
        try:
            body, adds, removes, unvote, votes, notes = plan(const, username, votes_path, token, src)
        except AuthError as e:
            say(str(e))
            return
        except Pending as e:
            say(f'{label}: {e}; will try again next time')
            all_ok = False
            continue
        except Exception as e:
            say(f'{label}: skipped ({type(e).__name__}: {e})')
            all_ok = False
            continue
        for n in notes:
            say(f'{label}: warning: {n}')
        if unvote:
            voters = sorted(v for v, picks in votes.items() if set(picks) & set(unvote))
            names = ', '.join(_line_name(l) for l in removes if _line_id(l) in unvote)
            if dry:
                say(f'{label}: would remove the Board South votes for {names} ({len(voters)} voter(s))')
            elif drop_votes(votes_path, votes, set(unvote)):
                say(f'{label}: removed the Board South votes for {names} ({len(voters)} voter(s))')
            else:
                say(f'{label}: warning: could not update the Board South votes; the list is left as it was')
                all_ok = False
                continue
        if body is None:
            if not auto:
                print(f'{label}: up to date')
            continue
        say(f'{label}: +{len(adds)} -{len(removes)}')
        for l in sorted(adds, key=_line_name):
            say(f'    + {_line_id(l)} {_line_name(l)}')
        for l in sorted(removes, key=_line_name):
            say(f'    - {_line_id(l)} {_line_name(l)}')
        m = list_block(src, const)
        src = src[:m.start(1)] + body + src[m.end(1):]
        changed = True

    # everyone signed in: their own collections
    try:
        _, accounts_ok = sync_accounts(token, say, auto, dry)
        all_ok = all_ok and accounts_ok
    except AuthError as e:
        say(str(e))
        return
    except Exception as e:
        say(f'accounts: skipped ({type(e).__name__}: {e})')
        all_ok = False

    # Στιβ's new arrivals
    label = f'GAMES ({SHELF_OWNER})'
    owned_now = None
    try:
        owned_now, first, lines, arrived_done, marks, gone_app = new_arrivals(token, src)
        if first:
            say(f'{label}: noted what BGG lists as owned ({len(owned_now)} games); games added from now on become new arrivals')
        elif lines:
            say(f'{label}: +{len(lines)} new arrival{"s" if len(lines) != 1 else ""}')
            for l in lines:
                say(f'    + {_line_name(l)}')
            m = re.search(r'const GAMES = \[\n(.*?)\n\];', src, re.S)
            body = m.group(1)
            if NEW_ARRIVALS_HEAD not in body:
                body += '\n' + NEW_ARRIVALS_HEAD
            src = src[:m.start(1)] + body + '\n' + '\n'.join(lines) + src[m.end(1):]
            changed = True
        elif not auto:
            print(f'{label}: no new games')
        if not dry:
            with open(BASELINE_FILE, 'w', encoding='utf-8') as f:
                json.dump({SHELF_OWNER: sorted(owned_now), ARRIVED_KEY: sorted(arrived_done), MARKS_KEY: {str(k): marks[k] for k in sorted(marks)}}, f)
                f.write('\n')
            if auto:
                git('add', BASELINE_FILE)
    except (Pending, AuthError) as e:
        say(f'{label}: {e}; will try again next time')
        all_ok = False
    except Exception as e:
        say(f'{label}: skipped ({type(e).__name__}: {e})')
        all_ok = False

    # Στιβ's sold games: off the shelf (needs what he owns now, so a copy
    # bought again is never taken off)
    label = f'GAMES ({SHELF_OWNER}) sold'
    if owned_now is not None:
        try:
            # (said in the app: off the shelf even while BGG still lists it)
            sold_src, gone = plan_sold(src, sold_games(SHELF_OWNER, token) | gone_app, owned_now - gone_app)
            ids = {gid for gid, _ in gone}
            names = ', '.join(n for _, n in gone)
            if not gone:
                if not auto:
                    print(f'{label}: none on the shelf')
            elif dry:
                say(f'{label}: would take {len(gone)} off the shelf and out of the Board South votes: {names}')
            else:
                votes = read_votes(SHELF_VOTES)
                voted = votes is not None and any(set(picks) & ids for picks in votes.values())
                if votes is None or (voted and not drop_votes(SHELF_VOTES, votes, ids)):
                    say(f'{label}: warning: could not update the Board South votes; {names} stay on the shelf until next time')
                    all_ok = False
                else:
                    say(f'{label}: -{len(gone)} off the shelf (Previously owned on BGG)'
                        + (', and out of the Board South votes' if voted else ''))
                    for _, n in gone:
                        say(f'    - {n}')
                    src = sold_src
                    changed = True
        except (Pending, AuthError) as e:
            say(f'{label}: {e}; will try again next time')
            all_ok = False
        except Exception as e:
            say(f'{label}: skipped ({type(e).__name__}: {e})')
            all_ok = False

    if changed and not dry:
        with open(GAMES_JS, 'w', encoding='utf-8') as f:
            f.write(src)
        if auto:
            git('add', 'data/games.js')
    if dry:
        print('(dry run: nothing written)')
    elif all_ok:
        with open(STAMP_FILE, 'w') as f:
            f.write(time.strftime('%Y-%m-%d %H:%M:%S\n'))


if __name__ == '__main__':
    try:
        main()
    except Exception as e:  # the hook must never block a commit
        if '--auto' in sys.argv:
            print(f'sync-collections: warning: {type(e).__name__}: {e}')
        else:
            raise
