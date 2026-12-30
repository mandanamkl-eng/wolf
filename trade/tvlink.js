// My TradingView -> WOLF (owner, 18 Dec 2026): "whoever has TradingView can connect it; whoever does not just sees the WOLF chart".
// Two things, both optional, both only INTO WOLF (nothing of WOLF goes to TradingView, so the Cycle Line stays private):
//  1. Alerts: a private link per phone (server/tvhook.js). The user pastes it into a TradingView alert as "Webhook URL".
//     Each alert shows as a small blue TV marker on the WOLF chart and in "All alerts" (archive, no red number, no phone push).
//  2. Watchlist: TradingView's "Export list" .txt file (or pasted symbols) is added to ⭐ My watchlist.
// Loaded after the main app script; uses window.WT_TV (set in index.html) and the global sheet().
(function () {
  var ls = {
    get: function (k) { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: function (k, v) { try { localStorage.setItem(k, v) } catch(e){__quiet(e)} },
    del: function (k) { try { localStorage.removeItem(k) } catch(e){__quiet(e)} }
  };
  var srv = function () { return window.WG && WG.srv || '' };
  var key = function () { return window.WG && WG.key ? WG.key() : '' };
  var TPL = '{"sym":"{{ticker}}","price":{{close}},"text":"my alert"}';
  var W = function () { return window.WT_TV || {} };
  var E = function (s) { return W().E ? W().E(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) };
  var A = []; try { A = JSON.parse(ls.get('wt_tva') || '[]') || [] } catch (e) { A = [] }
  var linked = ls.get('wt_tv_on') === '1', lastAt = 0;
  window.WT_TVA = A;

  function api(path, post) {
    var h = { Authorization: 'Bearer ' + key() }; if (post) h['Content-Type'] = 'application/json';
    return fetch(srv() + '/tv/' + path, { method: post ? 'POST' : 'GET', headers: h, body: post ? '{}' : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {} }).then(function (j) { j._s = r.status; return j }) });
  }
  // TradingView symbol -> WOLF key (NASDAQ:AAPL -> AAPL, BINANCE:BTCUSDT -> BTC, BRK.B -> BRK-B when that is WOLF's name)
  function wsym(raw) {
    var k = W().tvKey ? W().tvKey(raw) : String(raw || '').toUpperCase().split(':').pop();
    var it = W().items ? W().items() : {};
    if (it[k]) return k;
    var k2 = k.replace('.', '-'); if (it[k2]) return k2;
    var k3 = k.replace('-', '.'); if (it[k3]) return k3;
    return k;
  }
  window.wtTvSym = wsym;

  function pull() {
    if (!key() || !srv()) return Promise.resolve();
    return api('alerts').then(function (j) {
      if (j._s === 401 || !j.ok) return;
      linked = !!j.linked; lastAt = j.last || 0; ls.set('wt_tv_on', linked ? '1' : '');
      A = (j.items || []).slice(-300); window.WT_TVA = A; ls.set('wt_tva', JSON.stringify(A));
    }).catch(function () { });
  }
  if (linked) { pull(); setInterval(function () { if (linked && !document.hidden) pull() }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && linked) pull() }) }

  // ---------- for the inbox (index.html loadInbox) ----------
  window.wtTvInbox = function () {
    return A.map(function (a) {
      var k = a.sym ? wsym(a.sym) : '', s = a.side === 'buy' ? ' ▲ buy' : a.side === 'sell' ? ' ▼ sell' : '';
      return { at: new Date(a.at).toISOString(), kind: 'tv', sym: k, title: '📈 TradingView' + (k ? ' · ' + k : '') + s,
        body: (a.text || '') + (a.px ? '\nPrice in the alert: ' + a.px : '') + '\nYour own TradingView alert. WOLF did not make or test it.', url: k ? '#' + k : '' };
    });
  };

  // ---------- markers on the WOLF chart (index.html wcSvg) ----------
  window.wtTvMarks = function (t, x, X, Y, nl, lo, hi) {
    if (!A.length || !x || !x.t || !x.t.length) return '';
    var mine = A.filter(function (a) { return a.sym && wsym(a.sym) === t }).slice(-40); if (!mine.length) return '';
    var g = '', esc = E;
    mine.forEach(function (a) {
      var ts = a.at / 1000; if (ts < x.t[0]) return;
      var i = 0; for (var j = 0; j <= nl; j++) { if (x.t[j] != null && x.t[j] <= ts) i = j; else if (x.t[j] > ts) break }   // the candle the alert came in (newest = live candle)
      var cx = X(i), sell = a.side === 'sell', buy = a.side === 'buy', hv = x.h[i], lv = x.l[i]; if (hv == null || lv == null) return;
      var y = buy ? Math.min(Y(lo) - 2, Y(lv) + 11) : Math.max(Y(hi) + 2, Y(hv) - 11), col = buy ? '#38bdf8' : sell ? '#f472b6' : '#2962ff';
      var tip = 'TradingView alert ' + new Date(a.at).toLocaleString('en-GB', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' Oslo' + (a.px ? ' · ' + a.px : '') + (a.text ? ' · ' + a.text : '');
      var sh = buy ? 'M' + (cx - 4.5) + ' ' + (y + 4) + 'L' + cx + ' ' + (y - 4) + 'L' + (cx + 4.5) + ' ' + (y + 4) + 'Z'
        : sell ? 'M' + (cx - 4.5) + ' ' + (y - 4) + 'L' + cx + ' ' + (y + 4) + 'L' + (cx + 4.5) + ' ' + (y - 4) + 'Z' : '';
      g += '<g data-tvm="1"><title>' + esc(tip) + '</title>' + (sh ? '<path d="' + sh + '" fill="' + col + '" stroke="#0b1220" stroke-width=".8"/>' : '<circle cx="' + cx + '" cy="' + y + '" r="4" fill="' + col + '" stroke="#0b1220" stroke-width=".8"/>') +
        '<text x="' + cx + '" y="' + (buy ? y + 12 : y - 7) + '" fill="' + col + '" font-size="6.5" font-weight="800" text-anchor="middle">TV</text></g>';
    });
    return g;
  };

  // ---------- watchlist import ----------
  function importList(txt) {
    var it = W().items ? W().items() : {}, add = [], miss = [], fav = W().fav ? W().fav() : [];
    String(txt || '').split(/[\s,;]+/).forEach(function (w) {
      w = w.trim(); if (!w || w.indexOf('###') === 0) return;   // ###Section names from TradingView
      var k = wsym(w); if (!k) return;
      if (it[k]) { if (add.indexOf(k) < 0) add.push(k) } else if (miss.indexOf(k) < 0) miss.push(k);
    });
    var nw = add.filter(function (k) { return fav.indexOf(k) < 0 });
    if (nw.length && W().addFav) W().addFav(nw);
    return { nw: nw, had: add.length - nw.length, miss: miss };
  }
  window.wtTvImport = importList;

  // ---------- Settings > 📈 My TradingView ----------
  var B = 'width:100%;margin-top:8px;padding:12px;font-weight:800';
  function tvSheet() {
    var m = sheet('<div style="position:sticky;top:-4px;z-index:2;display:flex;margin:-4px 0 6px"><button class="chip tvX" style="padding:8px 14px;font-weight:800;background:var(--card)">✕ Close</button></div>' +
      '<div style="font-size:28px">📈</div><b style="font-size:19px">My TradingView</b>' +
      '<div class="mut" style="font-size:13px;margin-top:6px;line-height:1.45">Only if you use TradingView. Your own TradingView alerts then show on the WOLF chart and in 📬 All alerts, and you can bring in your TradingView watchlist. No TradingView? Nothing changes: the WOLF chart works as it is.</div>' +
      '<div id="tvA"></div><div id="tvW"></div><button class="chip tvX" style="' + B + ';font-weight:600">Close</button>');
    m.querySelectorAll('.tvX').forEach(function (b) { b.onclick = function () { m.remove() } });
    drawA(m); drawW(m);
  }
  window.tvLinkSheet = tvSheet;

  function box(title, inner) { return '<div style="margin-top:14px;padding:13px;border-radius:14px;background:var(--card);border:1px solid var(--line)"><b style="font-size:15.5px">' + title + '</b>' + inner + '</div>' }
  function copyBtn(id, label) { return '<button class="chip" id="' + id + '" style="' + B + '">' + label + '</button>' }
  function copy(txt, b) { try { navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copied ✓' }, function () { b.textContent = 'Copy blocked: select the text above' }) } catch (e) { b.textContent = 'Copy blocked: select the text above' } }
  function tm(t) { return t ? new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' Oslo' : 'none yet' }

  // owner, 18 Dec 2026 ("too hard, make it one step"): ONE button makes the link and copies it. In TradingView the user only pastes it
  // into Webhook URL. TradingView's own default message ("AAPL Crossing 190.00") is understood, so no message to copy.
  // (No TradingView username/password: TradingView has no login for other apps, and keeping people's passwords is unsafe.)
  function makeLink() {
    return api('link', true).then(function (j) {
      if (!j.ok || !j.secret) throw new Error(j.why || 'server ' + j._s);
      var l = srv() + '/tv/hook/' + j.secret; ls.set('wt_tv_link', l); ls.set('wt_tv_on', '1'); linked = true;
      if (!window.__wtTvPoll) window.__wtTvPoll = setInterval(function () { if (linked && !document.hidden) pull() }, 60000);
      return l;
    });
  }
  // copy inside the tap itself (iPhone allows clipboard only there): ClipboardItem with a promise, else copy after the answer
  function connectAndCopy() {
    var p = makeLink();
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        return navigator.clipboard.write([new ClipboardItem({ 'text/plain': p.then(function (l) { return new Blob([l], { type: 'text/plain' }) }) })]).then(function () { return p.then(function () { return true }) }, function () { return p.then(function () { return false }) });
      }
    } catch(e){__quiet(e)}
    return p.then(function (l) { return navigator.clipboard.writeText(l).then(function () { return true }, function () { return false }) }).catch(function (e) { throw e });
  }
  var GUIDE = '<div style="margin-top:10px;display:grid;gap:6px;font-size:14px;line-height:1.4">' +
    '<div>1️⃣ In TradingView make an alert (⏰).</div><div>2️⃣ Tap <b>Notifications</b> › turn on <b>Webhook URL</b>.</div><div>3️⃣ <b>Paste</b>. Done ✅</div></div>' +
    '<div class="mut" style="font-size:12px;margin-top:6px">Webhook needs a paid TradingView plan with 2-step login (TradingView\'s rule).</div>';
  function drawA(m, note) {
    var el = m.querySelector('#tvA'); if (!el) return;
    if (!key() || !srv()) { el.innerHTML = box('🔔 My TradingView alerts', '<div class="mut" style="font-size:13px;margin-top:6px">This needs the WOLF server and an approved phone. Not available on this copy.</div>'); return }
    var link = ls.get('wt_tv_link'), body;
    if (linked && link) {
      body = (note ? '<div style="margin-top:8px;padding:10px;border-radius:10px;background:#16a34a22;border:1px solid #16a34a;font-size:14px;font-weight:700">' + note + '</div>' : '') +
        '<div style="margin-top:8px;font-size:13.5px">✅ Connected · last alert: <b>' + tm(lastAt) + '</b> · ' + A.length + ' saved</div>' + GUIDE +
        '<button class="chip" id="tvCL" style="' + B + ';background:#2962ff;color:#fff;border-color:#2962ff">📋 Copy my link again</button>' +
        '<button class="chip" id="tvTest" style="' + B + ';font-weight:600">Check for new alerts</button><div id="tvMsg" class="mut" style="font-size:12.5px;margin-top:6px"></div>' +
        '<details style="margin-top:10px"><summary style="cursor:pointer;font-size:13px" class="mut">More</summary>' +
        '<div class="mut" style="font-size:12.5px;margin-top:8px">Want ▲/▼ on the chart? Write <b>buy</b> or <b>sell</b> in the alert\'s Message. For full detail you can use this message:</div>' +
        '<div style="margin-top:4px;padding:8px;border-radius:10px;border:1px dashed var(--line);font-size:12px;word-break:break-all;user-select:all;font-family:ui-monospace,monospace">' + E(TPL) + '</div>' +
        '<div class="mut" style="font-size:12px;margin-top:8px;word-break:break-all">Your private link (keep it to yourself): ' + E(link) + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px"><button class="chip" id="tvNew" style="padding:10px;font-weight:700">New link</button><button class="chip" id="tvClr" style="padding:10px;font-weight:700">Delete alerts</button><button class="chip" id="tvOff" style="padding:10px;font-weight:700;color:#f87171">Disconnect</button></div></details>';
    } else {
      body = '<div class="mut" style="font-size:13px;margin-top:6px;line-height:1.45">' + (linked ? 'Connected from another phone. Tap once to get the link on this phone too (the old link stops).' : 'One tap. Your TradingView alerts then show as blue TV marks on the WOLF chart. WOLF never sends anything to TradingView.') + '</div>' +
        '<button class="chip" id="tvGo" style="' + B + ';padding:15px;font-size:16px;background:#2962ff;color:#fff;border-color:#2962ff">🔗 Connect TradingView</button><div id="tvMsg" class="mut" style="font-size:12.5px;margin-top:6px"></div>' + GUIDE;
    }
    el.innerHTML = box('🔔 My TradingView alerts', body);
    var q = function (s) { return el.querySelector(s) }, msg = function (t) { var x = q('#tvMsg'); if (x) x.textContent = t };
    var go = function () {
      msg('Connecting…');
      connectAndCopy().then(function (copied) { drawA(m, copied ? '✅ Link copied. Now paste it in TradingView (steps below).' : '✅ Connected. Tap “Copy my link again”, then paste it in TradingView.') })
        .catch(function (e) { msg('That did not work (' + (e && e.message || 'no connection') + '). Try again.') });
    };
    if (q('#tvGo')) q('#tvGo').onclick = go;
    if (q('#tvCL')) q('#tvCL').onclick = function () { copy(link, this) };
    if (q('#tvTest')) q('#tvTest').onclick = function () { msg('Checking…'); pull().then(function () { drawA(m); var x = m.querySelector('#tvMsg'); if (x) x.textContent = A.length ? 'Newest: ' + tm(A[A.length - 1].at) + ' · ' + (A[A.length - 1].sym || '') : 'Nothing received yet. Make an alert in TradingView with the link, then check again.' }) };
    if (q('#tvNew')) q('#tvNew').onclick = function () { if (confirm('Make a new link? The old link stops working: paste the new one into your TradingView alerts.')) go() };
    if (q('#tvOff')) q('#tvOff').onclick = function () {
      if (!confirm('Disconnect TradingView? Your link stops working. Saved alerts stay until you delete them.')) return;
      api('unlink', true).then(function () { linked = false; ls.del('wt_tv_link'); ls.set('wt_tv_on', ''); drawA(m) }).catch(function () { msg('No connection. Try again.') });
    };
    if (q('#tvClr')) q('#tvClr').onclick = function () {
      if (!confirm('Delete all received TradingView alerts from WOLF?')) return;
      api('clear', true).then(function () { A = []; window.WT_TVA = A; ls.set('wt_tva', '[]'); drawA(m) }).catch(function () { msg('No connection. Try again.') });
    };
  }

  function drawW(m) {
    var el = m.querySelector('#tvW'); if (!el) return;
    el.innerHTML = box('⭐ My TradingView watchlist',
      '<div class="mut" style="font-size:13px;margin-top:6px;line-height:1.45">In TradingView open your watchlist, tap its name (or ⋯) and choose <b>Export list</b>. It saves a .txt file. Pick that file here, or paste the symbols.</div>' +
      '<label class="chip" style="display:block;text-align:center;' + B + ';cursor:pointer">📂 Pick the TradingView file<input id="tvF" type="file" accept=".txt,text/plain" style="display:none"></label>' +
      '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13.5px">Or paste symbols</summary><textarea id="tvP" rows="3" placeholder="NASDAQ:AAPL, NVDA, BINANCE:BTCUSDT" style="width:100%;box-sizing:border-box;margin-top:6px;font-size:16px;padding:9px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:inherit"></textarea>' +
      '<button class="chip" id="tvPA" style="' + B + '">Add to my watchlist</button></details><div id="tvWR" style="font-size:13.5px;margin-top:8px;line-height:1.45"></div>');
    var out = el.querySelector('#tvWR');
    var show = function (r) {
      out.innerHTML = (r.nw.length ? '✅ Added <b>' + r.nw.length + '</b> to ⭐ My watchlist: ' + E(r.nw.join(', ')) : '✓ Nothing new to add.') +
        (r.had ? '<div class="mut" style="font-size:12.5px">' + r.had + ' were already in your watchlist.</div>' : '') +
        (r.miss.length ? '<div class="mut" style="font-size:12.5px">Not in WOLF yet (' + r.miss.length + '): ' + E(r.miss.slice(0, 40).join(', ')) + (r.miss.length > 40 ? ' …' : '') + '</div>' : '');
    };
    el.querySelector('#tvF').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      if (f.size > 500000) { out.textContent = 'That file is too big for a watchlist.'; return }
      var rd = new FileReader(); rd.onload = function () { show(importList(rd.result)) }; rd.onerror = function () { out.textContent = 'Could not read the file.' }; rd.readAsText(f);
    };
    el.querySelector('#tvPA').onclick = function () { show(importList(el.querySelector('#tvP').value)) };
  }
})();
