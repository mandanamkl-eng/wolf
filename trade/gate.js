// WOLF device gate, app side (owner, 17 Dec 2026). Loaded first, before the app draws anything.
// Only phones the owner gave an access code to may use WOLF. A shared link alone shows only the lock screen.
// The owner can take access back any time (Settings > Phones & access); that phone locks at its next open or check.
// Server side: server/gate.js on the WOLF server. If the server does not have the gate yet (old version answers 404),
// the app stays open as before, so this file can ship before the server update.
(function () {
  var SRV = 'https://vps-ac631ce1.vps.ovh.net';
  var PUSH_URL = 'https://wolf-push.wolf5b66b5.workers.dev';
  var K = 'wt_dev', ON = 'wt_gate_on', GRACE = 7 * 864e5;   // offline: keep working up to 7 days since the last OK check
  var ls = {
    get: function (k) { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: function (k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k) } catch (e) { } }
  };
  function dev() { try { return JSON.parse(ls.get(K) || 'null') } catch (e) { return null } }
  function setDev(d) { if (d) ls.set(K, JSON.stringify(d)); else ls.del(K); swNote(d) }
  // the service worker reads the key from its cache so it can stop alerts on a phone whose access was taken back
  function swNote(d) { try { caches.open('wt-pend').then(function (c) { return d ? c.put('dev', new Response(JSON.stringify({ t: d.t, srv: SRV }), { headers: { 'Content-Type': 'application/json' } })) : c.delete('dev') }) } catch (e) { } }
  function api(path, body, tok) {
    var h = {}; if (tok) h.Authorization = 'Bearer ' + tok; if (body) h['Content-Type'] = 'application/json';
    var ctl = window.AbortController ? new AbortController() : null; var tm = setTimeout(function () { ctl && ctl.abort() }, 9000);
    return fetch(SRV + '/gate/' + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t) } catch (e) { } j._s = r.status; return j }) });
  }
  function pushOff() {
    try { if (!('serviceWorker' in navigator)) return; navigator.serviceWorker.ready.then(function (r) { return r.pushManager && r.pushManager.getSubscription() }).then(function (s) {
      if (!s) return; fetch(PUSH_URL + '/unsub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(function () { }); s.unsubscribe() }).catch(function () { }) } catch (e) { }
    ls.del('wt_push');
  }

  // ---------- lock screen ----------
  var css = 'html.wg-lock body>*:not(#wgate){display:none!important}html.wg-lock body{overflow:hidden}' +
    '#wgate{position:fixed;inset:0;z-index:2147483000;background:#070b14;color:#eef1f4;display:flex;align-items:center;justify-content:center;padding:24px;font:16px/1.5 -apple-system,"Vazirmatn",Segoe UI,Tahoma,sans-serif}' +
    '#wgate .b{width:100%;max-width:360px;text-align:center}#wgate img{width:84px;height:84px;border-radius:20px;box-shadow:0 4px 14px #0009}' +
    '#wgate h1{margin:14px 0 4px;font-size:22px;color:#ffd84a}#wgate p{margin:6px 0;color:#9aa6b1;font-size:14.5px}' +
    '#wgate input{width:100%;box-sizing:border-box;margin-top:16px;padding:15px;border-radius:14px;border:1px solid #2b3646;background:#111827;color:#fff;font-size:20px;letter-spacing:.12em;text-align:center;text-transform:uppercase}' +
    '#wgate button{width:100%;margin-top:10px;padding:15px;border:0;border-radius:14px;background:#ffd84a;color:#141414;font-weight:800;font-size:16px;cursor:pointer}' +
    '#wgate button.s{background:transparent;color:#9aa6b1;border:1px solid #2b3646;font-weight:600}#wgate .e{color:#ff8a80;min-height:1.4em;margin-top:8px;font-size:14px}';
  function addCss() { if (document.getElementById('wgcss')) return; var s = document.createElement('style'); s.id = 'wgcss'; s.textContent = css; (document.head || document.documentElement).appendChild(s) }
  function whenBody(f) { if (document.body) f(); else document.addEventListener('DOMContentLoaded', f) }
  var icon = /\/trade\//.test(location.pathname) ? 'icon180.png' : 'trade/icon180.png';
  function lock(mode, msg) {
    addCss(); document.documentElement.classList.add('wg-lock');
    whenBody(function () {
      var w = document.getElementById('wgate'); if (!w) { w = document.createElement('div'); w.id = 'wgate'; document.body.appendChild(w) }
      if (mode === 'wait') { w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF</h1><p>Checking access…</p></div>'; return }
      if (mode === 'offline') {
        w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF</h1><p>Connect to the internet once so WOLF can confirm this phone still has access.</p><button id="wgR">Try again</button></div>';
        w.querySelector('#wgR').onclick = function () { lock('wait'); check(true) }; return
      }
      w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF is private</h1>' +
        '<p>' + (msg || 'This app works only on devices that got their own access code (phone or computer).') + '</p>' +
        '<p>Ask the person who gave you WOLF for a code. Each code works on one device, once.</p>' +
        '<label for="wgC" style="display:block;text-align:start;margin-top:16px;font-size:14px;color:#cfd6dd">Access code for this device</label>' +
        '<input id="wgC" style="margin-top:6px" placeholder="XXXXX-XXXXX" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="14" aria-describedby="wgE">' +
        '<button id="wgJ">Unlock this device</button><button id="wgP" class="s">Paste code</button><div class="e" id="wgE" role="alert"></div>' +
        '<details style="text-align:start;margin-top:14px;font-size:14px;color:#9aa6b1"><summary style="cursor:pointer;color:#cfd6dd">Need help? New phone, used code, lost phone</summary>' +
        '<p><b>New phone or computer:</b> each device needs its own new code. Ask the owner for one; the old device keeps working until the owner turns it off.</p>' +
        '<p><b>"Code already used":</b> a code works once. If it was used on another device, ask for a new code.</p>' +
        '<p><b>Lost or stolen phone:</b> tell the owner. They turn that phone off in Phones & access and give you a new code. Your trades are saved only on the old phone unless you made a backup (⚙️ Backup).</p>' +
        '<p><b>Code not accepted:</b> check the 10 letters and numbers, and that you are online. Codes expire after 7 days.</p></details></div>';
      w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'WOLF is private');
      var inp = w.querySelector('#wgC'), btn = w.querySelector('#wgJ'), er = w.querySelector('#wgE'), pb = w.querySelector('#wgP');
      pb.onclick = function () { try { navigator.clipboard.readText().then(function (t) { inp.value = String(t || '').trim().slice(0, 14); inp.focus() }).catch(function () { er.textContent = 'Paste was blocked. Long-press the box and paste.' }) } catch (e) { er.textContent = 'Paste was blocked. Long-press the box and paste.' } };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); btn.click() } });
      btn.onclick = function () {
        var c = inp.value.trim(); if (c.replace(/[^A-Za-z0-9]/g, '').length < 8) { er.textContent = 'Type the whole code.'; return }
        btn.disabled = true; btn.textContent = 'Checking…'; er.textContent = '';
        api('join', { code: c }).then(function (j) {
          if (j.ok && j.token) { setDev({ t: j.token, role: j.role, name: j.name, ok: Date.now() }); ls.set(ON, '1'); location.reload(); return }
          er.textContent = j.why ? j.why.charAt(0).toUpperCase() + j.why.slice(1) + '.' : 'That did not work. Try again.'; btn.disabled = false; btn.textContent = 'Unlock this device'
        }).catch(function () { er.textContent = 'No connection to the WOLF server. Try again.'; btn.disabled = false; btn.textContent = 'Unlock this device' })
      };
      setTimeout(function () { try { inp.focus() } catch (e) { } }, 200)
    })
  }
  function unlock() { document.documentElement.classList.remove('wg-lock'); var w = document.getElementById('wgate'); if (w) w.remove() }

  // ---------- the check ----------
  function check(blocking) {
    var d = dev();
    return api('me', null, d && d.t).then(function (j) {
      if (j._s === 404 && !ls.get(ON)) { unlock(); return }            // server has no gate yet: app stays as it was
      ls.set(ON, '1');
      if (j.ok) { d.ok = Date.now(); d.role = j.role; d.name = j.name; setDev(d); unlock(); return }
      if (j._s === 401) {                                                 // no key, or access taken back
        var was = !!d; setDev(null); pushOff();
        lock('code', was ? 'The owner has turned off WOLF on this phone.' : ''); return
      }
      if (blocking) lock('offline')                                       // server error: like offline
    }).catch(function () { if (blocking) lock('offline') });
  }
  var d0 = dev();
  if (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { window.WG = { key: function () { return '' }, owner: function () { return false }, panel: function () { }, srv: SRV }; return }   // local copy / tests
  if (d0 && d0.t && Date.now() - (d0.ok || 0) < GRACE) { check(false) }   // known phone: open at once, check in the background
  else if (d0 && d0.t) { lock('wait'); check(true) }                      // long offline: must confirm first
  else if (ls.get(ON)) { lock('code') }                                    // gate known to be on and no key: lock at once
  else { addCss(); document.documentElement.classList.add('wg-lock'); var t = setTimeout(function () { lock('wait') }, 500); check(true).then(function () { clearTimeout(t) }) }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && dev()) check(false) });
  setInterval(function () { if (dev()) check(false) }, 10 * 60000);

  // ---------- owner panel: Settings > Phones & access ----------
  function ago(t) { if (!t) return 'never'; var m = (Date.now() - t) / 60000; return m < 2 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago' }
  function kind(ua) { ua = ua || ''; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '' }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function panel() {
    var d = dev(); if (!d || d.role !== 'owner') return;
    var bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;z-index:2147482000;background:#000a;display:flex;align-items:flex-end;justify-content:center';
    bg.innerHTML = '<div id="wgP" style="width:100%;max-width:520px;max-height:88vh;overflow:auto;background:var(--bg,#0b1020);color:var(--ink,#eef1f4);border-radius:20px 20px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));font-size:15px"></div>';
    document.body.appendChild(bg); bg.onclick = function (e) { if (e.target === bg) bg.remove() };
    var P = bg.querySelector('#wgP');
    var B = 'padding:9px 12px;border-radius:11px;border:1px solid var(--line,#2b3646);background:var(--card,#141b2b);color:inherit;font-weight:700;cursor:pointer;font-size:14px';
    function draw() {
      P.innerHTML = '<div style="font-size:28px">👥</div><b style="font-size:19px">Phones & access</b><p class="mut" style="margin:4px 0 10px;font-size:13.5px">Only these phones can open WOLF. Each code works on one phone, once. Take access back any time.</p><div id="wgL">Loading…</div>';
      api('list', {}, d.t).then(function (j) {
        var L = P.querySelector('#wgL'); if (!j.ok) { L.textContent = j.why || 'Could not load.'; return }
        var h = j.devices.map(function (x) {
          var me = x.id === j.me, st = x.off ? '<span style="color:#ff6b63">⛔ No access</span>' : '<span style="color:#4fd08a">✅ Has access</span>';
          return '<div style="padding:12px;margin-top:8px;border-radius:14px;border:1px solid var(--line,#2b3646);background:var(--card,#141b2b)">' +
            '<div style="display:flex;justify-content:space-between;gap:8px"><b>' + (x.role === 'owner' ? '👑 ' : '📱 ') + esc(x.name) + (me ? ' (this phone)' : '') + '</b>' + st + '</div>' +
            '<div class="mut" style="font-size:12.5px;margin-top:2px">' + (kind(x.ua) ? esc(kind(x.ua)) + ' · ' : '') + 'last used ' + ago(x.seen) + ' · joined ' + new Date(x.made).toLocaleDateString() + '</div>' +
            (me ? '' : '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">' + (x.off ? '<button style="' + B + '" data-a="allow" data-i="' + x.id + '">Give access back</button><button style="' + B + '" data-a="forget" data-i="' + x.id + '">Remove from list</button>' : '<button style="' + B + ';border-color:#ff6b63;color:#ff6b63" data-a="revoke" data-i="' + x.id + '">⛔ Take access</button>') + '<button style="' + B + '" data-a="rename" data-i="' + x.id + '">Rename</button></div>') + '</div>'
        }).join('');
        if (j.invites.length) h += '<div class="mut" style="font-size:12.5px;margin:14px 0 2px">Codes not used yet</div>' + j.invites.map(function (v) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-top:1px solid var(--line,#2b3646)"><span>🎟 ' + esc(v.name) + ' <span class="mut" style="font-size:12.5px">· ends ' + new Date(v.exp).toLocaleDateString() + '</span></span><button style="' + B + '" data-a="cancel" data-i="' + v.id + '">Cancel code</button></div>'
        }).join('');
        h += '<button id="wgN" style="' + B + ';width:100%;margin-top:14px;padding:14px;background:#ffd84a;color:#141414;border:0">＋ New access code for a phone</button><div id="wgCode"></div>' +
          '<button id="wgX" style="' + B + ';width:100%;margin-top:10px;padding:13px">Close</button>';
        L.innerHTML = h;
        P.querySelector('#wgX').onclick = function () { bg.remove() };
        P.querySelectorAll('[data-a]').forEach(function (b) {
          b.onclick = function () {
            var a = b.dataset.a, i = b.dataset.i, body = { id: i };
            if (a === 'revoke' && !confirm('Take WOLF access away from this phone? It locks the next time it opens or within 10 minutes.')) return;
            if (a === 'rename') { var n = prompt('New name'); if (!n) return; body.name = n }
            b.disabled = true; api(a, body, d.t).then(function (r) { if (!r.ok) alert(r.why || 'Did not work'); draw() }).catch(function () { alert('No connection'); b.disabled = false })
          }
        });
        P.querySelector('#wgN').onclick = function () {
          var n = prompt('Whose phone is this for? (e.g. Ali)'); if (!n) return;
          api('invite', { name: n }, d.t).then(function (r) {
            if (!r.ok) { alert(r.why || 'Did not work'); return }
            var msg = 'Your WOLF access code: ' + r.code + '\nOpen ' + location.origin + '/wolf/trade/ and type it in. It works on one phone, once.';
            var C = P.querySelector('#wgCode');
            C.innerHTML = '<div style="margin-top:12px;padding:14px;border-radius:14px;border:2px dashed #ffd84a;text-align:center"><div class="mut" style="font-size:13px">Code for ' + esc(n) + ' (works once, until ' + new Date(r.exp).toLocaleDateString() + ')</div>' +
              '<div style="font-size:28px;font-weight:800;letter-spacing:.12em;margin:6px 0;user-select:all">' + esc(r.code) + '</div>' +
              '<div style="display:flex;gap:6px"><button id="wgCp" style="' + B + ';flex:1">Copy</button>' + (navigator.share ? '<button id="wgSh" style="' + B + ';flex:1">Send…</button>' : '') + '</div></div>';
            C.querySelector('#wgCp').onclick = function () { try { navigator.clipboard.writeText(msg); this.textContent = 'Copied ✓' } catch (e) { } };
            var sh = C.querySelector('#wgSh'); if (sh) sh.onclick = function () { navigator.share({ text: msg }).catch(function () { }) };
          }).catch(function () { alert('No connection to the WOLF server') })
        }
      }).catch(function () { P.querySelector('#wgL').textContent = 'No connection to the WOLF server.' })
    }
    draw()
  }
  // ---------- closed data (owner, 17 Dec 2026): app data comes from the WOLF server, only with this phone's key ----------
  // data/... of the Trade app -> SRV/data/trade/..., data/... of the Value Hunter page -> SRV/data/root/...,
  // the "wide" search data -> SRV/data/wide/... . While the server does not have a file yet (404) or cannot be reached,
  // the old public copy is used, so nothing breaks during the move.
  var F0 = window.fetch && window.fetch.bind(window);
  function vaultUrl(u) {
    var m;
    if (u.host === 'mandanamkl-eng.github.io' || u.origin === location.origin) {
      if ((m = /^\/wolf\/trade\/data\/(.+)$/.exec(u.pathname))) return SRV + '/data/trade/' + m[1];
      if ((m = /^\/wolf\/data\/(.+)$/.exec(u.pathname))) return SRV + '/data/root/' + m[1];
    }
    if (u.host === 'raw.githubusercontent.com' && (m = /^\/mandanamkl-eng\/wolf\/wide\/(.+)$/.exec(u.pathname))) return SRV + '/data/wide/' + m[1];
    return null;
  }
  if (F0) window.fetch = function (input, init) {
    try {
      var d = dev(), url = typeof input === 'string' ? input : input && input.url;
      if (d && d.t && url && (!init || !init.method || init.method === 'GET') && (typeof input === 'string' || input.method === 'GET')) {
        var v = vaultUrl(new URL(url, location.href));
        if (v) {
          var h = new Headers((init && init.headers) || {}); h.set('Authorization', 'Bearer ' + d.t);
          // panel engineering 1 (19 Dec 2026): a server that does not answer within 12 seconds counts as "no answer", so the app can say so instead of hanging
          var ac = (typeof AbortController !== 'undefined' && !(init && init.signal)) ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort() }, 12000) : 0;
          return F0(v, { headers: h, cache: 'no-store', signal: ac ? ac.signal : (init && init.signal) || undefined }).then(function (r) {
            clearTimeout(tm);
            if (r.status === 401) { check(false); return r }
            if (r.status === 404) return F0(input, init);
            return r
          }, function () { clearTimeout(tm); return F0(input, init) })
        }
      }
    } catch (e) { }
    return F0(input, init)
  };
  window.WG = { key: function () { var d = dev(); return d && d.t || '' }, owner: function () { var d = dev(); return !!(d && d.role === 'owner') }, panel: panel, srv: SRV };
})();
