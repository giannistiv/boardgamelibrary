// ── Board Game Library → BoardGameGeek: the bookmark's helper ──
// Loaded by a bookmark the person taps on boardgamegeek.com (js/bgg-plays.js
// in the app says why it's done this way). It runs in their own signed-in
// BGG page: shows the plays the app put in the link's #, looks up what BGG has
// for each game and day so nothing is logged twice, and on "Send" logs the
// rest one at a time through the page's own play form, as SPLU does. It reads
// no password or cookie and talks to no other site.
(function () {
  if (window.__bglHelper) { window.__bglHelper(); return; }
  // back to the app this file came from, and nowhere else, whatever a link says
  var HOME = 'https://giannistiv.github.io/boardgamelibrary/';
  try { var me = new URL('.', document.currentScript.src); if (me.hostname === 'localhost') HOME = me.href; } catch (_) {}
  var PAUSE = 2500;   // between two plays: no quicker than a person
  var T = 'font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f4ece1;';
  function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
  function read(raw) {
    var m = String(raw || '').match(/bgl=([A-Za-z0-9_-]+)/) || [null, String(raw || '').trim()];
    var s = m[1].replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var o = JSON.parse(new TextDecoder().decode(bytes));
    if (!o || o.v !== 1 || !Array.isArray(o.plays)) throw new Error('not a list of plays');
    return o;
  }
  var fold = function (x) { return String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  function ask(path, body) {
    return fetch(path, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', body: body || undefined,
      headers: body ? { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json, text/plain, */*' } : { Accept: 'application/json, text/plain, */*' },
    }).then(function (r) {
      if (!r.ok) throw new Error('BGG answered ' + r.status);
      return r.text().then(function (t) { try { return JSON.parse(t); } catch (_) { throw new Error('BGG answered something unexpected'); } });
    });
  }
  // the same play there: the same people (by name or BGG user), and the same scores where both have them
  function same(play, there) {
    var ps = there.players ? (Array.isArray(there.players) ? there.players : Object.values(there.players)) : [];
    if (ps.length !== play.p.length) return false;
    var left = ps.slice();
    return play.p.every(function (x) {
      var i = left.findIndex(function (y) { return (x.u && fold(y.username) === fold(x.u)) || fold(y.name) === fold(x.n); });
      if (i < 0) return false;
      var y = left.splice(i, 1)[0];
      if (y.win != null && !!Number(y.win) !== !!x.w) return false;
      return !x.s || y.score == null || y.score === '' || Number(y.score) === Number(x.s);
    });
  }
  var had = {};   // what BGG has, by game and day: asked once
  function find(play) {
    var q = '/geekplay.php?action=getplays&ajax=1&currentUser=true&objecttype=thing&objectid=' + play.g + '&mindate=' + play.d + '&maxdate=' + play.d + '&pageID=1&showcount=50';
    var key = play.g + '/' + play.d;
    return (had[key] ? Promise.resolve(had[key]) : ask(q)).then(function (o) {
      if (!o || !Array.isArray(o.plays)) throw new Error('BGG didn\u2019t say which plays it has');
      had[key] = o;
      var hits = o.plays.filter(function (t) { return same(play, t); });
      return hits.length > (play.k || 0) ? hits[play.k || 0].playid : 0;
    });
  }
  function form(play) {
    var f = new URLSearchParams();
    var set = function (k, v) { f.append(k, v == null ? '' : String(v)); };
    set('ajax', 1); set('action', 'save'); set('version', 2); set('objecttype', 'thing'); set('objectid', play.g);
    set('playdate', play.d); set('dateinput', play.d); set('length', play.m || ''); set('location', play.l || '');
    set('quantity', 1); set('incomplete', 0); set('nowinstats', 0); set('twitter', 0);
    play.p.forEach(function (x, i) {
      var k = 'players[' + (i + 1) + ']';
      set(k + '[name]', x.n); set(k + '[username]', x.u || ''); set(k + '[color]', x.c || ''); set(k + '[position]', '');
      set(k + '[score]', x.s || ''); set(k + '[rating]', ''); set(k + '[new]', 0); set(k + '[win]', x.w ? 1 : 0);
    });
    set('comments', play.c || '');
    return f.toString();
  }
  function open() {
    had = {};
    var old = document.getElementById('bgl-helper');
    if (old) old.remove();
    var back = el('div', 'position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:14px;');
    back.id = 'bgl-helper';
    var box = el('div', T + 'box-sizing:border-box;width:100%;max-width:460px;max-height:88vh;overflow:auto;padding:18px;border-radius:16px;background:#1a1612;border:1px solid rgba(255,232,200,.24);');
    back.appendChild(box);
    document.body.appendChild(back);
    var head = el('div', 'display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;');
    head.appendChild(el('b', 'font-size:18px;', 'Your plays, to BGG'));
    var x = el('button', T + 'font-size:22px;background:none;border:0;cursor:pointer;min-width:44px;min-height:44px;', '\u00d7');
    x.setAttribute('aria-label', 'Close');
    x.onclick = function () { back.remove(); };
    head.appendChild(x);
    box.appendChild(head);
    var say = el('div', 'margin-bottom:10px;color:#cfc6b8;');
    say.setAttribute('role', 'status');
    box.appendChild(say);
    var list = el('div'), foot = el('div', 'position:sticky;bottom:-18px;margin:14px -18px -18px;padding:12px 18px 18px;background:#1a1612;display:flex;flex-direction:column;gap:10px;');
    box.appendChild(list); box.appendChild(foot);
    var big = function (t) { return el('button', 'min-height:50px;border:0;border-radius:13px;background:#e8b04b;color:#241703;font:700 16px system-ui,sans-serif;cursor:pointer;', t); };
    var data = null, done = {};
    var paste = function (why) {
      say.textContent = why;
      var ta = el('textarea', 'width:100%;box-sizing:border-box;min-height:80px;border-radius:10px;padding:10px;font:14px monospace;');
      ta.placeholder = 'Paste the link here';
      var b = big('Show my plays');
      b.onclick = function () { try { data = read(ta.value); ta.remove(); b.remove(); start(); } catch (_) { say.textContent = 'That isn\u2019t the app\u2019s link. Tap Send to BGG in the app again.'; } };
      foot.appendChild(ta); foot.appendChild(b);
    };
    try { data = read(location.hash); } catch (_) { paste('Open this page from the app\u2019s \u201cSend to BGG\u201d button, or paste its link.'); return; }
    start();

    function start() {
      say.textContent = 'Checking who\u2019s signed in\u2026';
      ask('/api/users/current').then(function (u) {
        if (!u || !u.loggedIn) { say.textContent = 'You\u2019re not signed in on BGG in this browser. Sign in, then tap the bookmark again.'; return; }
        if (data.u && fold(u.username) !== fold(data.u)) { say.textContent = 'You\u2019re signed in on BGG as ' + u.username + ', but these are ' + data.u + '\u2019s plays.'; return; }
        rows();
        look(0);
      }).catch(function (e) { say.textContent = 'Couldn\u2019t reach BGG: ' + e.message + '.'; });
    }
    function rows() {
      list.textContent = '';
      data.plays.forEach(function (p) {
        var r = el('div', 'display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid rgba(255,232,200,.12);');
        var a = el('div', 'min-width:0;');
        a.appendChild(el('div', 'font-weight:600;', p.name));
        a.appendChild(el('div', 'font-size:12.5px;color:#a89f91;', p.d.split('-').reverse().map(Number).join('/') + ' \u00b7 ' + p.p.map(function (y) { return y.n + (y.s ? ' ' + y.s : '') + (y.w ? ' \u2605' : ''); }).join(', ')));
        p.el = el('div', 'flex:0 0 auto;font-size:13px;color:#a89f91;', '\u2026');
        r.appendChild(a); r.appendChild(p.el);
        list.appendChild(r);
      });
    }
    function look(i) {   // what's there already, one question at a time
      if (i === 0) say.textContent = 'Checking what BGG has already\u2026';
      if (i >= data.plays.length) { ready(); return; }
      var p = data.plays[i];
      find(p).then(function (on) {
        if (on) { done[p.id] = on; p.el.textContent = 'there already'; } else p.el.textContent = 'new';
        var nx = data.plays[i + 1];
        setTimeout(function () { look(i + 1); }, nx && had[nx.g + '/' + nx.d] ? 0 : 600);
      }).catch(function (e) { say.textContent = 'Stopped: ' + e.message + '. Nothing was sent.'; finish(); });
    }
    function ready() {
      var todo = data.plays.filter(function (p) { return !done[p.id]; });
      if (!todo.length) { say.textContent = 'BGG has all of these already.'; finish(); return; }
      say.textContent = todo.length + (todo.length === 1 ? ' play' : ' plays') + ' to log on BGG as ' + (data.u || 'you') + '.';
      var b = big('Send ' + todo.length + (todo.length === 1 ? ' play' : ' plays'));
      b.onclick = function () { b.remove(); send(todo, 0); };
      foot.appendChild(b);
    }
    function send(todo, i) {
      if (i >= todo.length) { say.textContent = 'Done.'; finish(); return; }
      var p = todo[i];
      say.textContent = 'Sending ' + (i + 1) + ' of ' + todo.length + '\u2026';
      p.el.textContent = 'sending\u2026';
      ask('/geekplay.php', form(p)).then(function (o) {
        if (!o || !o.playid) throw new Error(o && o.error ? String(o.error) : 'BGG didn\u2019t confirm it');
        done[p.id] = o.playid;
        p.el.textContent = '\u2713 logged';
        p.el.style.color = '#5ad68a';
        setTimeout(function () { send(todo, i + 1); }, PAUSE);
      }).catch(function (e) {   // stop at the first trouble: the rest stay in the app's list
        p.el.textContent = 'not sent';
        p.el.style.color = '#f47c7c';
        say.textContent = 'Stopped: ' + e.message + '. The ones not sent stay in the app\u2019s list.';
        finish();
      });
    }
    function finish() {
      var ids = Object.keys(done);
      if (!ids.length) return;
      var a = big('Back to the app');
      a.onclick = function () { location.href = HOME + '?bgg=' + ids.map(function (id) { return id + '~' + done[id]; }).join('.'); };
      foot.appendChild(a);
      foot.appendChild(el('div', 'font-size:12.5px;color:#a89f91;text-align:center;', 'So the app knows they\u2019re on BGG.'));
    }
  }
  window.__bglHelper = open;
  open();
})();
