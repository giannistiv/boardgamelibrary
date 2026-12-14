#!/usr/bin/env python3
"""Year in Review's movie night: find each film's poster on Wikipedia.

Reads every film in js/wrapped.js (the ['Title', year, ...] and
[n, 'Title', year] tuples), looks each up on English Wikipedia ("Title (year
film)", then "Title (film)", then "Title"; "(TV series)" for a show), and keeps
the page image of the first page whose description says film/series and names
the year. Writes data/movie-posters.js: WR_POSTERS["Title|year"] = image URL
(upload.wikimedia.org, loaded by the browser; nothing is downloaded here).

  python3 tools/build-movie-posters.py          # all films
  python3 tools/build-movie-posters.py --show   # also print what each matched
"""
import json, re, subprocess, sys, time, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'js' / 'wrapped.js'
OUT = ROOT / 'data' / 'movie-posters.js'
API = 'https://en.wikipedia.org/w/api.php'
UA = 'BoardGameLibrary-build/1.0'

# Wikipedia's spelling where it differs from the title shown
WIKI = {
    'WALL·E': 'WALL-E',
    '(500) Days of Summer': '500 Days of Summer',
}


def unjs(t):
    t = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), t)
    return t.replace("\\'", "'")


def films():
    src = SRC.read_text(encoding='utf8')
    out = {}
    # ['Title', 1994, 'why', 'series'?]
    for m in re.finditer(r"\[\s*'((?:[^'\\]|\\.)+)'\s*,\s*(\d{4})\s*,\s*'(?:[^'\\]|\\.)*'\s*(?:,\s*'(series)')?\s*\]", src):
        out[(unjs(m.group(1)), int(m.group(2)))] = bool(m.group(3))
    # [7, 'Title', 1960]
    for m in re.finditer(r"\[\s*\d+\s*,\s*'((?:[^'\\]|\\.)+)'\s*,\s*(\d{4})\s*\]", src):
        out.setdefault((unjs(m.group(1)), int(m.group(2))), False)
    return out


def candidates(title, year, series):
    base = WIKI.get(title, title).replace('\u2019', "'")
    return [f'{base} (TV series)', base] if series else [f'{base} ({year} film)', f'{base} (film)', base]


def query(titles):
    """One API call for up to 50 page titles (Wikipedia rate-limits anonymous
    callers, so batches, a pause between them and a long wait on 429)."""
    q = urllib.parse.urlencode({
        'action': 'query', 'format': 'json', 'redirects': 1, 'titles': '|'.join(titles),
        'prop': 'pageimages|description', 'piprop': 'thumbnail', 'pithumbsize': 500, 'pilicense': 'any'})
    # curl (not urllib): uses the system certificate store, like fetch-covers.py
    for attempt in range(5):
        r = subprocess.run(['curl', '-sSL', '--fail', '--max-time', '30', '-A', UA, f'{API}?{q}'],
                           capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout)['query']
        time.sleep(15 + attempt * 15)
    raise SystemExit('Wikipedia did not answer; try again later')


def pick(data, title, year, series):
    alias = {}
    for k in ('normalized', 'redirects'):
        for x in data.get(k, []):
            alias[x['from']] = x['to']
    pages = {p.get('title'): p for p in data.get('pages', {}).values()}
    kind = 'series' if series else 'film'
    for c in candidates(title, year, series):
        t = c
        while t in alias:
            t = alias[t]
        p = pages.get(t)
        if not p or 'missing' in p or 'thumbnail' not in p:
            continue
        desc = (p.get('description') or '').lower()
        if kind not in desc and not (series and 'television' in desc):
            continue
        if not series and str(year) not in desc and re.search(r'\b(19|20)\d\d\b', desc):
            continue
        return p['thumbnail']['source'].split('?')[0], t, desc
    return None, None, None


def main():
    show = '--show' in sys.argv
    found, missing = {}, []
    todo = sorted(films().items())
    for i in range(0, len(todo), 15):
        chunk = todo[i:i + 15]
        data = query([c for (t, y), sr in chunk for c in candidates(t, y, sr)])
        for (title, year), series in chunk:
            url, page, desc = pick(data, title, year, series)
            if url:
                found[f'{title}|{year}'] = url
                if show:
                    print(f'ok   {title} ({year}) -> {page} [{desc}]')
            else:
                missing.append(f'{title} ({year})')
        time.sleep(3)
    body = json.dumps(found, ensure_ascii=False, indent=0, sort_keys=True)
    OUT.write_text('// Film posters for Year in Review (tools/build-movie-posters.py): "Title|year" -> image\n'
                   f'const WR_POSTERS = {body};\n', encoding='utf8')
    print(f'{len(found)} posters, {len(missing)} missing')
    for m in missing:
        print('  missing:', m)


if __name__ == '__main__':
    main()
