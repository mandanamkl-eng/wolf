// My TradingView -> WOLF (owner, 18 Dec 2026): "whoever has TradingView can connect it; whoever does not just sees the WOLF chart".
// Two things, both optional, both only INTO WOLF (nothing of WOLF goes to TradingView, so the Mandana Line stays private):
//  1. Alerts: a private link per phone (server/tvhook.js). The user pastes it into a TradingView alert as "Webhook URL".
//     Each alert shows as a small blue TV marker on the WOLF chart and in "All alerts" (archive, no red number, no phone push).
//  2. Watchlist: TradingView's "Export list" .txt file (or pasted symbols) is added to ⭐ My watchlist.
// Loaded after the main app script; uses window.WT_TV (set in index.html) and the global sheet().
(function () {
  var ls = {
    get: function (k) { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: function (k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k) } catch (e) { } }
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

  function drawA(m) {
    var el = m.querySelector('#tvA'); if (!el) return;
    if (!key() || !srv()) { el.innerHTML = box('🔔 My TradingView alerts', '<div class="mut" style="font-size:13px;margin-top:6px">This needs the WOLF server and an approved phone. Not available on this copy.</div>'); return }
    var link = ls.get('wt_tv_link');
    var steps = '<ol style="margin:8px 0 0;padding-inline-start:20px;font-size:13.5px;line-height:1.55">' +
      '<li>In TradingView, make an alert (⏰) on any chart, line or indicator.</li>' +
      '<li>Open <b>Notifications</b>, tick <b>Webhook URL</b> and paste your link.</li>' +
      '<li>In <b>Message</b>, paste the message (📋 Copy message). Change "my alert" to your own note; write <b>buy</b> or <b>sell</b> in it to get ▲ or ▼ on the chart.</li></ol>' +
      '<div class="mut" style="font-size:12px;margin-top:6px">TradingView sends alerts to a link (webhook) only on its paid plans, with 2-step login turned on (TradingView\'s rule, not WOLF\'s).</div>';
    var body;
    if (linked && link) {
      body = '<div style="margin-top:6px;font-size:13.5px">✅ Connected · last alert: <b>' + tm(lastAt) + '</b> · ' + A.length + ' saved</div>' +
        '<div class="mut" style="font-size:12.5px;margin-top:10px">Your private link (keep it to yourself)</div>' +
        '<div style="margin-top:4px;padding:9px;border-radius:10px;border:1px dashed var(--line);font-size:12px;word-break:break-all;user-select:all">' + E(link) + '</div>' + copyBtn('tvCL', '📋 Copy link') +
        '<div class="mut" style="font-size:12.5px;margin-top:10px">Message for the alert</div>' +
        '<div style="margin-top:4px;padding:9px;border-radius:10px;border:1px dashed var(--line);font-size:12px;word-break:break-all;user-select:all;font-family:ui-monospace,monospace">' + E(TPL) + '</div>' + copyBtn('tvCM', '📋 Copy message') + steps +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px"><button class="chip" id="tvTest" style="padding:11px;font-weight:700">Check now</button><button class="chip" id="tvNew" style="padding:11px;font-weight:700">New link</button>' +
        '<button class="chip" id="tvClr" style="padding:11px;font-weight:700">Delete received</button><button class="chip" id="tvOff" style="padding:11px;font-weight:700;color:#f87171">Disconnect</button></div><div id="tvMsg" class="mut" style="font-size:12.5px;margin-top:6px"></div>';
    } else if (linked) {
      body = '<div style="margin-top:6px;font-size:13.5px">✅ Connected from another phone or an older setup · last alert: <b>' + tm(lastAt) + '</b></div><div class="mut" style="font-size:12.5px;margin-top:4px">For safety the link is shown only once. Make a new link to see it here (the old one then stops: paste the new one into your TradingView alerts).</div>' +
        '<button class="chip" id="tvNew" style="' + B + '">Make a new link</button><button class="chip" id="tvOff" style="' + B + ';font-weight:600;color:#f87171">Disconnect</button><div id="tvMsg" class="mut" style="font-size:12.5px;margin-top:6px"></div>';
    } else {
      body = '<div class="mut" style="font-size:13px;margin-top:6px;line-height:1.45">Get a private link for this phone. Every TradingView alert you send to it appears here as a blue TV mark on the WOLF chart. WOLF never sends anything to TradingView.</div>' +
        '<button class="chip" id="tvNew" style="' + B + ';background:#2962ff;color:#fff;border-color:#2962ff">🔗 Make my private link</button><div id="tvMsg" class="mut" style="font-size:12.5px;margin-top:6px"></div>' + steps;
    }
    el.innerHTML = box('🔔 My TradingView alerts', body);
    var q = function (s) { return el.querySelector(s) }, msg = function (t) { var x = q('#tvMsg'); if (x) x.textContent = t };
    if (q('#tvCL')) q('#tvCL').onclick = function () { copy(link, this) };
    if (q('#tvCM')) q('#tvCM').onclick = function () { copy(TPL, this) };
    if (q('#tvTest')) q('#tvTest').onclick = function () { msg('Checking…'); pull().then(function () { drawA(m); var x = m.querySelector('#tvMsg'); if (x) x.textContent = A.length ? 'Newest: ' + tm(A[A.length - 1].at) + ' · ' + (A[A.length - 1].sym || '') : 'Nothing received yet. Make an alert in TradingView with the link, then check again.' }) };
    if (q('#tvNew')) q('#tvNew').onclick = function () {
      if (linked && !confirm('Make a new link? The old link stops working: paste the new one into your TradingView alerts.')) return;
      msg('Making your link…');
      api('link', true).then(function (j) {
        if (!j.ok || !j.secret) { msg(j.why || 'That did not work (server ' + j._s + '). Try again later.'); return }
        ls.set('wt_tv_link', srv() + '/tv/hook/' + j.secret); ls.set('wt_tv_on', '1'); linked = true;
        if (!window.__wtTvPoll) { window.__wtTvPoll = setInterval(function () { if (linked && !document.hidden) pull() }, 60000) }
        drawA(m);
      }).catch(function () { msg('No connection to the WOLF server. Try again.') });
    };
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
