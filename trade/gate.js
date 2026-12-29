// WOLF device gate, app side (owner, 17 Dec 2026). Loaded first, before the app draws anything.
// Only phones the owner gave an access code to may use WOLF. A shared link alone shows only the lock screen.
// The owner can take access back any time (Settings > Phones & access); that phone locks at its next open or check.
// Server side: server/gate.js on the WOLF server.
// Security review 20 (19 Dec 2026): the lock no longer opens by itself when the server answers "not found" or has an error, and the
// app data no longer falls back to an old public copy: no clear "yes" from the WOLF server = locked / "data has not arrived".
// ===== WOLF security helpers (security review, 19 Dec 2026). Loaded with gate.js, before the app. Everything stays on this device. =====
// 1) PIN of the app lock: PBKDF2-SHA256 (600,000 rounds, a random salt per device) instead of one plain SHA-256. An old PIN record
//    is upgraded at the next start without asking. Wrong PINs are braked: 5 wrong = 5 minutes wait, then longer each time (max 1 hour).
// 2) eToro keys at rest: never plain text in storage any more. They are encrypted (AES-GCM) with a key that lives in this browser's
//    key store and cannot be exported (so a copy of the storage, a backup or a sync is useless), and, when the app lock has a PIN,
//    ALSO with a key made from the PIN: then the keys can only be opened after the PIN was typed in this session.
//    What this cannot do (a web app has no hardware key safe): code that runs inside this page while the keys are open can use them.
// 3) Real-money BUYS are blocked (here, and at the broker bridge once it is deployed); selling stays possible. Demo practice remains available.
//    Local sizing limits are informational only; they are not a durable financial risk limit.
(function () {
  var W = {}, subtle = window.crypto && window.crypto.subtle;
  var ITER = 600000, LK = 'wt_lock', LF = 'wt_lockf', EK = 'wt_etoro', DAY = 'wt_etday', CAP = 'wt_etcap';
  var te = new TextEncoder(), td = new TextDecoder();
  var b64 = function (a) { var u = new Uint8Array(a), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s) };
  var ub64 = function (s) { var r = atob(s), u = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u };
  var rnd = function (n) { return crypto.getRandomValues(new Uint8Array(n)) };
  var lsGet = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } };
  var lsSet = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };

  // ---------- PIN ----------
  // The old record was SHA-256("wolf|" + PIN). The new one runs PBKDF2 over that same value, so an old record can be upgraded
  // without knowing the PIN. From the PBKDF2 result two things are made (HKDF): a check value (stored) and the key for the eToro keys (memory only).
  function legacy(pin) { return subtle.digest('SHA-256', te.encode('wolf|' + pin)) }
  async function master(legacyBytes, salt, iter) {
    var k = await subtle.importKey('raw', legacyBytes, 'PBKDF2', false, ['deriveBits']);
    return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, k, 256);
  }
  async function hk(m) { return subtle.importKey('raw', m, 'HKDF', false, ['deriveBits', 'deriveKey']) }
  async function verifier(m) { return b64(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('wolf-pin-check') }, await hk(m), 256)) }
  async function pinKeyOf(m) { return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('wolf-etoro-key') }, await hk(m), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) }
  async function pkFromLegacy(legacyBytes) { var salt = rnd(16), m = await master(legacyBytes, salt, ITER); return { pk: { v: 2, s: b64(salt), i: ITER, h: await verifier(m) }, m: m } }
  var same = function (a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0 };
  var pinKey = null, pinSalt = '';   // memory only, after a right PIN in this session

  // brake for wrong PINs (kept on the device, survives a reload)
  function waitMs() { var f = lsGet(LF) || {}; return Math.max(0, (+f.until || 0) - Date.now()) }
  function fail() { var f = lsGet(LF) || {}; f.n = (+f.n || 0) + 1; if (f.n >= 5) f.until = Date.now() + Math.min(60, 5 * Math.pow(2, f.n - 5)) * 60000; lsSet(LF, f); return f }
  var waitMsg = function (ms) { return 'Too many wrong PINs. Try again in ' + Math.max(1, Math.ceil(ms / 60000)) + ' min.' };

  W.pinMake = async function (pin) { var r = await pkFromLegacy(await legacy(pin)); pinKey = await pinKeyOf(r.m); pinSalt = r.pk.s; lsSet(LF, null); try { await reseal() } catch (e) { } return r.pk };
  // checks a typed PIN against the saved lock. { ok, msg }
  W.pinTry = async function (pin) {
    var c = lsGet(LK); if (!c) return { ok: true };
    var w = waitMs(); if (w > 0) return { ok: false, msg: waitMsg(w), wait: w };
    pin = String(pin == null ? '' : pin); if (!pin) return { ok: false, msg: 'Type your PIN.' };
    var good = false;
    try {
      if (c.pk && c.pk.h) { var m = await master(await legacy(pin), ub64(c.pk.s), +c.pk.i || ITER); good = same(await verifier(m), c.pk.h); if (good) { pinKey = await pinKeyOf(m); pinSalt = c.pk.s } }
      else if (c.pin) { good = same(b64(await legacy(pin)), c.pin); if (good) { var r = await pkFromLegacy(await legacy(pin)); delete c.pin; c.pk = r.pk; lsSet(LK, c); pinKey = await pinKeyOf(r.m); pinSalt = r.pk.s } }
    } catch (e) { return { ok: false, msg: 'This browser cannot check the PIN.' } }
    if (!good) { var f = fail(); return { ok: false, msg: f.until > Date.now() ? waitMsg(f.until - Date.now()) : 'Wrong PIN. ' + (5 - f.n) + ' more ' + (5 - f.n === 1 ? 'try' : 'tries') + ' before a 5 minute wait.' } }
    lsSet(LF, null);
    try { await openWithPin() } catch (e) { }
    return { ok: true };
  };
  W.pinOff = async function () { lsSet(LF, null); pinKey = null; pinSalt = ''; try { if (state === 'open') await seal(mem) } catch (e) { } };
  W.pinWait = waitMs;
  // old record -> new record, without the PIN (runs once at start)
  async function pinUpgrade() { var c = lsGet(LK); if (!c || !c.pin || c.pk || !subtle) return; var r = await pkFromLegacy(ub64(c.pin)); var c2 = lsGet(LK); if (!c2 || c2.pin !== c.pin) return; delete c2.pin; c2.pk = r.pk; lsSet(LK, c2) }

  // ---------- device key (cannot be exported) ----------
  function idb() { return new Promise(function (ok, bad) { try { var r = indexedDB.open('wolf-sec', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k') }; r.onsuccess = function () { ok(r.result) }; r.onerror = function () { bad(r.error) }; r.onblocked = function () { bad(new Error('blocked')) } } catch (e) { bad(e) } }) }
  function idbGet(db, k) { return new Promise(function (ok, bad) { var q = db.transaction('k').objectStore('k').get(k); q.onsuccess = function () { ok(q.result) }; q.onerror = function () { bad(q.error) } }) }
  function idbPut(db, k, v) { return new Promise(function (ok, bad) { var t = db.transaction('k', 'readwrite'); t.objectStore('k').put(v, k); t.oncomplete = function () { ok() }; t.onerror = function () { bad(t.error) }; t.onabort = function () { bad(t.error) } }) }
  var dkP = null;
  function devKey(make) {
    if (!dkP || make) dkP = (async function () {
      var db = await idb(), k = await idbGet(db, 'dk');
      if (!k && make) { k = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await idbPut(db, 'dk', k); k = await idbGet(db, 'dk') }
      return k || null;
    })().catch(function () { return null });
    return dkP;
  }
  async function enc(key, obj) { var iv = rnd(12); return { iv: b64(iv), ct: b64(await subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, te.encode(JSON.stringify(obj)))) } }
  async function dec(key, box) { return JSON.parse(td.decode(await subtle.decrypt({ name: 'AES-GCM', iv: ub64(box.iv) }, key, ub64(box.ct)))) }

  // ---------- eToro keys ----------
  // state: none (not connected) · wait (still opening) · open (keys in memory) · locked (PIN needed) · lost (cannot be opened on this device: connect again)
  // The saved record is re-read on every use, so a change from another tab (or a disconnect) is seen at once.
  var mem = null, state = 'none', meta = null, lastRaw, gen = 0, readyP = Promise.resolve();
  var acctOf = function (K) { var e = K && K.env === 'real' ? 'real' : 'demo', s = e + '|' + String(K && K.usr || ''), h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return e + ':' + h.toString(36) };
  function rawGet() { try { return localStorage.getItem(EK) } catch (e) { return null } }
  function rawSet(rec) { var expected = rec == null ? null : JSON.stringify(rec); try { if (rec == null) localStorage.removeItem(EK); else localStorage.setItem(EK, expected) } catch (e) { } lastRaw = rawGet(); return lastRaw === expected }
  function fire() { try { document.dispatchEvent(new CustomEvent('wsec')) } catch (e) { } }
  async function seal(k) {
    var g = gen, inner = { api: k.api, usr: k.usr }, pin = null;
    if (pinKey) { inner = { p: await enc(pinKey, inner) }; pin = { s: pinSalt, i: ITER } }
    var dk = await devKey(true), rec = { v: 2, env: k.env === 'real' ? 'real' : 'demo', acct: acctOf(k), pin: pin };
    if (dk) { var b = await enc(dk, inner); rec.iv = b.iv; rec.ct = b.ct; rec.dk = 1 }
    else if (pin) { rec.iv = inner.p.iv; rec.ct = inner.p.ct; rec.dk = 0 }   // no key store in this browser: the PIN key alone
    else return false;                                                       // no key store and no PIN: nothing to encrypt with
    if (g !== gen || rawGet() !== lastRaw) return false;                     // the keys were changed or removed meanwhile: do not write old ones back
    if (!rawSet(rec)) return false; meta = rec; return true;
  }
  async function reseal() { sync(); if (state === 'open' && mem) await seal(mem) }
  async function openWithPin() {
    sync(); var rec = meta; if (!rec || rec.v !== 2) return;
    if (state === 'open') { if (pinKey && (!rec.pin || rec.pin.s !== pinSalt)) await seal(mem); return }   // add the PIN layer / move to the new PIN
    if (state !== 'locked' || !pinKey || !rec.pin || rec.pin.s !== pinSalt) return;
    var g = gen, box = { iv: rec.iv, ct: rec.ct };
    if (rec.dk) { var dk = await devKey(false); if (!dk) { if (g === gen) state = 'lost'; return } box = (await dec(dk, box)).p }
    var k = await dec(pinKey, box); if (g !== gen) return; mem = { api: k.api, usr: k.usr, env: rec.env }; state = 'open'; fire();
  }
  async function openRec() {
    var g = gen, rec = meta;
    if (!subtle) { state = 'lost'; return }
    try {
      if (rec.pin) { var st = rec.dk && !(await devKey(false)) ? 'lost' : 'locked'; if (g !== gen) return; state = st; if (st === 'locked' && pinKey && rec.pin.s === pinSalt) await openWithPin(); return }
      var dk = await devKey(false); if (!dk) { if (g === gen) state = 'lost'; return }
      var k = await dec(dk, { iv: rec.iv, ct: rec.ct }); if (g !== gen) return; mem = { api: k.api, usr: k.usr, env: rec.env }; state = 'open';
    } catch (e) { if (g === gen) state = 'lost' }
  }
  function sync() {
    var raw = rawGet(); if (raw === lastRaw) return; lastRaw = raw; gen++;
    var rec = null; try { rec = JSON.parse(raw || 'null') } catch (e) { }
    meta = rec;
    if (!rec || typeof rec !== 'object' || (rec.v !== 2 && !(rec.api && rec.usr))) { mem = null; state = 'none'; meta = null; return }
    if (rec.v !== 2) {                                          // old plain record: use it now, encrypt it in the background
      mem = { api: rec.api, usr: rec.usr, env: rec.env === 'real' ? 'real' : 'demo' }; state = 'open';
      // Migrate legacy records once; if secure storage cannot be opened, discard the legacy plaintext rather than keeping it.
      var m = mem, g0 = gen;
      readyP = (subtle ? seal(m) : Promise.resolve(false)).catch(function () { return false }).then(function (ok) {
        if (!ok && g0 === gen && rawGet() === raw) { rawSet(null); mem = null; meta = null; state = 'none' }
        fire()
      });
      return;
    }
    mem = null; state = 'wait'; var g = gen;
    readyP = openRec().catch(function () { }).then(function () { if (g === gen && state === 'wait') state = 'lost'; fire() });
  }
  sync();
  if (subtle) pinUpgrade().catch(function () { });
  Object.defineProperty(W, 'ready', { get: function () { sync(); return readyP } });
  W.state = function () { sync(); return state };
  // for the app's ETK(): the keys when open; a stand-in without keys ({locked:true}) while they are closed, so the app still knows eToro is connected
  W.etk = function () {
    sync();
    if (state === 'open' && mem) return mem;
    if ((state === 'wait' || state === 'locked' || state === 'lost') && meta) return { env: meta.env, acct: meta.acct, locked: true, lost: state === 'lost', api: '', usr: '' };
    return null;
  };
  var lastTap = 0; document.addEventListener('click', function () { lastTap = Date.now() }, true); document.addEventListener('keydown', function () { lastTap = Date.now() }, true);
  // the real keys for one call to eToro. Asks for the PIN only right after a tap of the user (never from a background check).
  W.keys = async function () {
    await W.ready;
    if (state === 'open') return mem;
    if (state === 'none') return null;
    if (state === 'lost') { var e = new Error('lost'); e.wsec = 'lost'; throw e }
    if (Date.now() - lastTap > 10000) { var e2 = new Error('locked'); e2.wsec = 'locked'; throw e2 }
    await pinAsk();
    if (state !== 'open') { var e3 = new Error('locked'); e3.wsec = 'locked'; throw e3 }
    return mem;
  };
  W.keysSave = async function (k) {
    sync(); gen++; var g = gen; mem = { api: String(k.api), usr: String(k.usr), env: k.env === 'real' ? 'real' : 'demo' }; state = 'open';
    var okSeal = false; try { okSeal = subtle ? await seal(mem) : false } catch (e) { }
    if (!okSeal) {
      if (g === gen) { mem = null; state = 'none'; meta = null; lastRaw = undefined; sync() }
      fire(); throw new Error('Secure key storage is unavailable; broker keys were not saved.')
    }
    fire(); return true;
  };
  W.keysDrop = function () { gen++; mem = null; meta = null; state = 'none'; rawSet(null); lsSet('wt_etrid', null); fire() };
  W.lockedMsg = function (e) { return e && e.wsec === 'lost' ? 'The saved eToro keys cannot be opened on this device any more. Disconnect eToro and connect it again.' : 'eToro is locked. Enter your PIN to use it.' };
  W.sealed = function () { return !!(meta && meta.v === 2) };
  W.pinLayer = function () { return !!(meta && meta.v === 2 && meta.pin) };

  // ---------- small sheets (own styles, no app CSS needed) ----------
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) };
  var BTN = 'width:100%;padding:14px;border-radius:14px;font-weight:800;font-size:16px;cursor:pointer;margin-top:10px;';
  function sheet(id, html) {
    var o = document.createElement('div'); o.id = id; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147481000;background:rgba(0,0,0,.72);display:flex;align-items:flex-end;justify-content:center';
    o.innerHTML = '<div style="width:100%;max-width:520px;max-height:92vh;overflow:auto;background:var(--bg,#0b1020);color:var(--ink,#eef1f4);border-radius:20px 20px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom));font-size:15px;line-height:1.45">' + html + '</div>';
    document.body.appendChild(o); return o;
  }
  var INP = 'width:100%;box-sizing:border-box;margin-top:8px;padding:13px;border-radius:12px;border:1px solid var(--line,#2b3646);background:var(--card,#141b2b);color:inherit;font-size:18px;font-weight:800;text-align:center';
  var asking = null;
  function pinAsk() {
    if (asking) return asking;
    asking = new Promise(function (done) {
      var o = sheet('wsPin', '<b style="font-size:18px">Enter your PIN to use eToro</b><div style="font-size:13px;opacity:.75;margin-top:4px">Your eToro keys are locked with the PIN of the app lock. They open for this session only.</div>' +
        '<input id="wsP" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN" style="' + INP + '"><div id="wsM" role="alert" style="min-height:1.3em;margin-top:6px;font-size:13px;color:#fca5a5"></div>' +
        '<button id="wsOk" style="' + BTN + 'border:0;background:#22c55e;color:#06210f">Unlock eToro</button><button id="wsNo" style="' + BTN + 'border:1px solid var(--line,#2b3646);background:transparent;color:inherit;font-weight:600">Cancel</button>');
      var end = function () { o.remove(); asking = null; done() }, inp = o.querySelector('#wsP'), msg = o.querySelector('#wsM'), busy = false;
      var go = async function () {
        if (busy) return; busy = true; msg.textContent = '';
        try {
          var rec = lsGet(EK), c = lsGet(LK), w = waitMs();
          if (w > 0) { msg.textContent = waitMsg(w); return }
          if (!inp.value) { msg.textContent = 'Type your PIN.'; return }
          if (c && c.pk && rec && rec.pin && rec.pin.s === c.pk.s) { var r = await W.pinTry(inp.value); if (!r.ok) { msg.textContent = r.msg; return } }
          else {   // the keys were locked with an earlier PIN: try the typed PIN on the keys themselves
            var m = await master(await legacy(inp.value), ub64(rec.pin.s), +rec.pin.i || ITER), pk = await pinKeyOf(m), box = { iv: rec.iv, ct: rec.ct };
            try { if (rec.dk) box = (await dec(await devKey(false), box)).p; var k = await dec(pk, box); sync(); mem = { api: k.api, usr: k.usr, env: rec.env }; state = 'open'; lsSet(LF, null); await seal(mem); fire() }
            catch (e) { var f = fail(); msg.textContent = f.until > Date.now() ? waitMsg(f.until - Date.now()) : 'Wrong PIN. Use the PIN you had when you connected eToro, or disconnect eToro and connect it again.'; return }
          }
          if (state === 'open') end(); else msg.textContent = 'Could not open the keys. Disconnect eToro and connect it again.';
        } catch (e) { msg.textContent = 'Could not open the keys.' } finally { busy = false }
      };
      o.querySelector('#wsOk').onclick = go; o.querySelector('#wsNo').onclick = end;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go() } });
      setTimeout(function () { try { inp.focus() } catch (e) { } }, 100);
    });
    return asking;
  }

  // ---------- real-money limits on this phone ----------
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
  var money = function (n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US') };
  W.capDay = function () { var d = lsGet(DAY); return d && d.d === today() ? { usd: +d.usd || 0, n: +d.n || 0 } : { usd: 0, n: 0 } };
  W.capNote = function (usd) { var d = W.capDay(); lsSet(DAY, { d: today(), usd: d.usd + (+usd || 0), n: d.n + 1 }) };
  // the limits: what the person set in the eToro sheet, otherwise 20% of a dollar budget per order (at least $50), otherwise $500; per day = twice the order limit
  W.capLimits = function (o) {
    o = o || {}; var c = lsGet(CAP) || {}, b = o.budget, usdBud = o.cur === '$' && b && +b.amt > 0 ? +b.amt : 0;
    var order = +c.order > 0 ? +c.order : usdBud ? Math.max(50, Math.round(usdBud * 0.2)) : 500;
    var day = +c.day > 0 ? +c.day : order * 2;
    var usual = usdBud ? usdBud * (+b.pct > 0 ? +b.pct : 0.1) : (+o.last > 0 ? +o.last : 100);
    return { order: order, day: day, usual: usual, set: +c.order > 0 };
  };
  W.capSet = function (order, day) { order = +order; day = +day; if (!(order > 0)) { lsSet(CAP, null); return } lsSet(CAP, { order: Math.round(order), day: day > 0 ? Math.round(day) : null }) };
  // { ok:false, msg } = blocked · { ok:true, retype, why:[...] } = may go on (retype: the amount must be typed again)
  W.capCheck = function (o) {
    var usd = +o.usd; if (!(usd > 0)) return { ok: false, msg: 'Enter an amount first.' };
    if (o.env !== 'real') return usd > 100000 ? { ok: false, msg: 'That amount is too large for a practice order (max $100,000).' } : { ok: true, retype: false, why: [] };
    return { ok: false, msg: 'Real-money buys are switched off in WOLF for now. Nothing was sent. You can still sell here, or buy in eToro itself.' };
  };
  // the last screen before a real-money order. Resolves true only when the person confirmed (and typed the amount when asked).
  W.confirmReal = function (o) {
    return new Promise(function (done) {
      var usd = +o.usd, row = function (a, b, c) { return '<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--line,#2b3646)"><span style="opacity:.75">' + a + '</span><b style="text-align:end' + (c ? ';color:' + c : '') + '">' + b + '</b></div>' };
      var s = sheet('wsReal', '<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#dc2626;color:#fff;font-weight:800;font-size:12.5px;letter-spacing:.04em">REAL MONEY</div>' +
        '<div style="font-size:19px;font-weight:800;margin:8px 0 6px">Buy ' + esc(o.t) + ' for ' + esc(money(usd)) + '?</div>' +
        row('Account', 'eToro · real money') + row('Order', 'Buy at market price, no leverage') + row('Amount', esc(money(usd))) +
        row('Stop-loss', o.stop ? esc(String(o.stop)) + ' (sent with the order)' : 'NONE', o.stop ? '' : '#f87171') +
        (o.why && o.why.length ? '<div style="margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(250,204,21,.14);font-size:13.5px">' + o.why.map(esc).join('<br>') + '</div>' : '') +
        (o.retype ? '<label for="wsA" style="display:block;margin-top:12px;font-size:13.5px">Type the amount in dollars again to confirm</label><input id="wsA" inputmode="decimal" autocomplete="off" placeholder="' + esc(String(usd)) + '" style="' + INP + '">' : '') +
        '<div id="wsE" role="alert" style="min-height:1.3em;margin-top:6px;font-size:13px;color:#fca5a5"></div>' +
        '<button id="wsGo" style="' + BTN + 'border:0;background:#16a34a;color:#fff">Buy with real money</button><button id="wsNo" style="' + BTN + 'border:1px solid var(--line,#2b3646);background:transparent;color:inherit;font-weight:600">Cancel</button>');
      var end = function (v) { s.remove(); done(v) };
      s.querySelector('#wsNo').onclick = function () { end(false) };
      s.querySelector('#wsGo').onclick = function () {
        if (o.retype) { var v = parseFloat(String(s.querySelector('#wsA').value).replace(',', '.').replace(/[^0-9.]/g, '')); if (!(Math.abs(v - usd) < 0.005)) { s.querySelector('#wsE').textContent = 'The amount does not match ' + money(usd) + '. Nothing was sent.'; return } }
        end(true);
      };
      var a = s.querySelector('#wsA'); if (a) { a.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); s.querySelector('#wsGo').click() } }); setTimeout(function () { try { a.focus() } catch (e) { } }, 100) }
    });
  };
  window.WSEC = W;
})();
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
    '#wgate h1{margin:14px 0 4px;font-size:22px;color:#C9A45C}#wgate p{margin:6px 0;color:#9aa6b1;font-size:14.5px}' +
    '#wgate input{width:100%;box-sizing:border-box;margin-top:16px;padding:15px;border-radius:14px;border:1px solid #2b3646;background:#111827;color:#fff;font-size:20px;letter-spacing:.12em;text-align:center;text-transform:uppercase}' +
    '#wgate button{width:100%;margin-top:10px;padding:15px;border:0;border-radius:14px;background:#C9A45C;color:#141414;font-weight:800;font-size:16px;cursor:pointer}' +
    '#wgate button.s{background:transparent;color:#9aa6b1;border:1px solid #2b3646;font-weight:600}#wgate .e{color:#ff8a80;min-height:1.4em;margin-top:8px;font-size:14px}';
  function addCss() { if (document.getElementById('wgcss')) return; var s = document.createElement('style'); s.id = 'wgcss'; s.textContent = css; (document.head || document.documentElement).appendChild(s) }
  function whenBody(f) { if (document.body) f(); else document.addEventListener('DOMContentLoaded', f) }
  var icon = /\/trade\//.test(location.pathname) ? 'icon180.png' : 'trade/icon180.png';
  // ---------- iPhone and iPad: the first step (scorecard row 39, 29 Dec 2026) ----------
  // Alerts reach an iPhone only when WOLF stands on the Home Screen, and the app there keeps its own memory: a code typed in Safari is used up and the
  // Home Screen app asks for a new one. So the step comes before the code, with a picture, in the words of the phone's own menus. Also used by account.js and remind.js.
  var HOME = (function () {
    var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var app = function () { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches } catch (e) { return false } };
    var inApp = /FBAN|FBAV|Instagram|Snapchat|LinkedInApp|Line\/|TikTok|musical_ly|GSA\//.test(ua), other = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua), v = +(/Version\/(\d+)/.exec(ua) || [])[1] || 0, pad = !/iPhone|iPod/.test(ua);
    var G = '#E9C46A', box = function (x) { return '<svg viewBox="0 0 72 56" width="72" height="56" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 72px">' + x + '</svg>' };
    var share = function (x, y, c) { return '<g stroke="' + c + '" stroke-width="2"><path d="M' + (x - 4) + ' ' + (y - 2) + 'h-2.500v10h13v-10h-2.500"/><path d="M' + x + ' ' + (y + 3) + 'v-11M' + (x - 3.5) + ' ' + (y - 4.5) + 'l3.500-3.500 3.500 3.500"/></g>' };
    var dots = '<rect x="3" y="33" width="66" height="19" rx="9.500"/><path d="M12 42.500h32" opacity=".5"/><circle cx="58" cy="42.500" r="8.500" stroke="' + G + '" stroke-width="2"/><g fill="' + G + '" stroke="none"><circle cx="54" cy="42.500" r="1.500"/><circle cx="58" cy="42.500" r="1.500"/><circle cx="62" cy="42.500" r="1.500"/></g>' + '<path d="M58 8v18M53 21l5 5 5-5" stroke="' + G + '"/>';
    var bar = '<rect x="3" y="24" width="66" height="28" rx="7"/><path d="M13 38l-3 0M10 38l3-3M10 38l3 3M59 34h4v8h-4z" opacity=".5"/>' + share(36, 38, G) + '<path d="M36 4v12M32 12l4 4 4-4" stroke="' + G + '"/>';
    var add = '<rect x="3" y="4" width="66" height="48" rx="7"/><path d="M10 13h26M10 43h20" opacity=".4"/><rect x="6" y="20" width="60" height="16" rx="5" stroke="' + G + '" stroke-width="2"/><path d="M12 28h30" stroke="' + G + '"/><rect x="51" y="23" width="10" height="10" rx="2.500" stroke="' + G + '"/><path d="M56 25.500v5M53.500 28h5" stroke="' + G + '"/>';
    var home = '<rect x="20" y="2" width="32" height="52" rx="7"/><g opacity=".4"><rect x="25" y="9" width="6" height="6" rx="1.500"/><rect x="41" y="9" width="6" height="6" rx="1.500"/><rect x="25" y="40" width="6" height="6" rx="1.500"/><rect x="41" y="40" width="6" height="6" rx="1.500"/></g><rect x="28.500" y="19" width="15" height="15" rx="4" stroke="' + G + '" stroke-width="2"/><path d="M38.500 22.500a4.600 4.600 0 1 0 1.500 6.200 3.800 3.800 0 0 1-1.500-6.200z" fill="' + G + '" stroke="none"/>';
    var one = inApp ? ['Open this page in <b>Safari</b>. This app cannot put WOLF on your Home Screen.', bar] : other ? ['Tap <b>Share</b>, the square with the arrow, beside the address.', bar] : v >= 26 && !pad ? ['Tap the <b>three dots</b> beside the address, then <b>Share</b>.', dots] : ['Tap <b>Share</b>, the square with the arrow, at the ' + (pad ? 'top' : 'bottom') + ' of the screen.', bar];
    var row = function (n, t, pic) { return '<li style="display:flex;gap:14px;align-items:center;padding:12px 0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent);text-align:start;font-size:16px;font-weight:400;line-height:1.4">' + box(pic) + '<span style="font-weight:400">' + n + '. ' + t.replace(/<b>/g, '<b style="font-weight:700">') + '</span></li>' };
    return {
      need: function () { return ios && !app() },
      steps: function (code) { return ('<ol class="whS" data-nofold style="list-style:none;margin:14px 0 4px;padding:0">' + row(1, one[0], one[1]) + row(2, 'Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.', add) + row(3, 'Open WOLF from your Home Screen' + (code ? ' and type your code there.' : '.'), home) + '</ol>').split(G).join(!code && document.documentElement.getAttribute('data-theme') === 'nordic' ? '#8A5A00' : G) }
    }
  })();
  window.WHOME = HOME;
  function lock(mode, msg) {
    addCss(); document.documentElement.classList.add('wg-lock');
    whenBody(function () {
      var w = document.getElementById('wgate'); if (!w) { w = document.createElement('div'); w.id = 'wgate'; document.body.appendChild(w) }
      if (mode === 'wait') { w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF</h1><p>Checking access…</p></div>'; return }
      if (mode === 'offline') {
        w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF</h1><p>Connect to the internet once so WOLF can confirm this phone still has access.</p><button id="wgR">Try again</button></div>';
        w.querySelector('#wgR').onclick = function () { lock('wait'); check(true) }; return
      }
      if (HOME.need() && !lock.here) {
        w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>First, put WOLF on your Home Screen</h1><p style="font-size:16px">Alerts reach your phone only from there.</p><div style="color:#fff">' + HOME.steps(true) + '</div>' +
          '<p style="font-size:16px">Do not type your code here. It works once, and the app on your Home Screen would need a new one.</p>' + (msg ? '<p class="e" role="alert">' + msg + '</p>' : '') + '<button id="wgH" class="s">Use WOLF in the browser, without alerts</button></div>';
        w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Put WOLF on your Home Screen');
        w.querySelector('#wgH').onclick = function () { lock.here = true; lock(mode, msg); var i = document.getElementById('wgC'); if (i) i.focus() }; return
      }
      w.innerHTML = '<div class="b"><img src="' + icon + '" alt=""><h1>WOLF is private</h1>' +
        '<p>' + (msg || 'This app works only on devices that got their own access code (phone or computer).') + '</p>' +
        '<p>Ask the person who gave you WOLF for a code. Each code works on one device, once.</p>' +
        (faceOK() ? '<button id="wgF" style="margin-top:14px">🔓 Sign in with Face ID</button><p style="font-size:13px;color:#9aa6b1;margin:6px 0 0">If you turned on Face ID sign-in before, no code is needed.</p>' : '') +
        '<label for="wgC" style="display:block;text-align:start;margin-top:16px;font-size:14px;color:#cfd6dd">Access code for this device</label>' +
        '<input id="wgC" style="margin-top:6px" placeholder="XXXXX-XXXXX or XXXXXX-XXXXXX" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="24" aria-describedby="wgE">' +
        '<button id="wgJ">Unlock this device</button><button id="wgP" class="s">Paste code</button><div class="e" id="wgE" role="alert"></div>' +
        '<details style="text-align:start;margin-top:14px;font-size:14px;color:#9aa6b1"><summary style="cursor:pointer;color:#cfd6dd">Need help? New phone, used code, lost phone</summary>' +
        '<p><b>New phone or computer:</b> each device needs its own new code. Ask the owner for one; the old device keeps working until the owner turns it off.</p>' +
        '<p><b>"Code already used":</b> a code works once. If it was used on another device, ask for a new code.</p>' +
        '<p><b>Lost or stolen phone:</b> tell the owner. They turn that phone off in Phones & access and give you a new code. Your trades are saved only on the old phone unless you made a backup (⚙️ Backup).</p>' +
        '<p><b>Code not accepted:</b> check the 10 letters and numbers, and that you are online. Codes expire after 7 days.</p></details></div>';
      w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'WOLF is private');
      var inp = w.querySelector('#wgC'), btn = w.querySelector('#wgJ'), er = w.querySelector('#wgE'), pb = w.querySelector('#wgP');
      var fb = w.querySelector('#wgF'); if (fb) fb.onclick = function () {
        fb.disabled = true; er.textContent = '';
        faceLogin().then(function (j) {
          if (j.ok && j.token) { setDev({ t: j.token, role: j.role, name: j.name, ok: Date.now() }); ls.set(ON, '1'); location.reload(); return }
          er.textContent = (j.why || 'Face ID sign-in did not work. Use your access code.'); fb.disabled = false
        }).catch(function (e) { er.textContent = e && e.name === 'NotAllowedError' ? 'Face ID was cancelled or no saved sign-in was found on this phone. Use your access code.' : 'Face ID sign-in did not work. Use your access code.'; fb.disabled = false })
      };
      pb.onclick = function () { try { navigator.clipboard.readText().then(function (t) { inp.value = String(t || '').trim().slice(0, 14); inp.focus() }).catch(function () { er.textContent = 'Paste was blocked. Long-press the box and paste.' }) } catch (e) { er.textContent = 'Paste was blocked. Long-press the box and paste.' } };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); btn.click() } });
      btn.onclick = function () {
        var c = inp.value.trim(); if (c.replace(/[^A-Za-z0-9]/g, '').length < 8) { er.textContent = 'Type the whole code.'; return }
        btn.disabled = true; btn.textContent = 'Checking…'; er.textContent = '';
        api('join', { code: c }).then(function (j) {
          if (j.ok && j.token) {
            setDev({ t: j.token, role: j.role, name: j.name, ok: Date.now() }); ls.set(ON, '1');
            var go = function () { location.reload() };
            if (faceOK() && confirm('Use Face ID / Touch ID to sign in next time? You will not need a code again on this phone.')) faceRegister(j.token).then(go, go); else go();
            return
          }
          er.textContent = j.why ? j.why.charAt(0).toUpperCase() + j.why.slice(1) + '.' : 'That did not work. Try again.'; btn.disabled = false; btn.textContent = 'Unlock this device'
        }).catch(function () { er.textContent = 'No connection to the WOLF server. Try again.'; btn.disabled = false; btn.textContent = 'Unlock this device' })
      };
      setTimeout(function () { try { inp.focus() } catch (e) { } }, 200)
    })
  }
  // ---------- Face ID / Touch ID sign-in (passkey, 21 Dec 2026) ----------
  function b64u(buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c) }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
  function unb64u(t) { t = String(t).replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer }
  function faceOK() { return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create) }
  function faceRegister(tok) {   // needs this phone's device key; stores only the PUBLIC key on the server
    return api('pk-reg-begin', {}, tok).then(function (b) {
      if (!b.ok) throw new Error(b.why || 'no');
      return navigator.credentials.create({ publicKey: { rp: { id: b.rpId, name: 'WOLF' }, user: { id: unb64u(b.user.id), name: b.user.name, displayName: b.user.displayName }, challenge: unb64u(b.challenge),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 60000,
        excludeCredentials: (b.exclude || []).map(function (i) { return { type: 'public-key', id: unb64u(i) } }) } });
    }).then(function (c) {
      return api('pk-reg-finish', { id: b64u(c.rawId), clientDataJSON: b64u(c.response.clientDataJSON), attestationObject: b64u(c.response.attestationObject) }, tok);
    }).then(function (j) { if (!j.ok) throw new Error(j.why || 'no'); return true });
  }
  function faceLogin() {
    return api('pk-login-begin', {}).then(function (b) {
      if (!b.ok) throw new Error(b.why || 'no');
      return navigator.credentials.get({ publicKey: { challenge: unb64u(b.challenge), rpId: b.rpId, userVerification: 'required', timeout: 60000 } });
    }).then(function (c) {
      return api('pk-login-finish', { id: b64u(c.rawId), clientDataJSON: b64u(c.response.clientDataJSON), authenticatorData: b64u(c.response.authenticatorData), signature: b64u(c.response.signature) });
    });
  }
  function faceSetup() {
    var d = dev(); if (!d || !d.t) { alert('This phone is not unlocked yet.'); return }
    if (!faceOK()) { alert('This browser cannot use Face ID / Touch ID sign-in.'); return }
    faceRegister(d.t).then(function () { alert('Face ID sign-in is on. If this phone is ever logged out, tap "Sign in with Face ID" instead of typing a code.') })
      .catch(function (e) { alert(e && e.name === 'NotAllowedError' ? 'Face ID was cancelled.' : 'Could not turn on Face ID sign-in' + (e && e.message ? ': ' + e.message : '') + '.') });
  }
  function unlock() { document.documentElement.classList.remove('wg-lock'); var w = document.getElementById('wgate'); if (w) w.remove() }

  // ---------- the check ----------
  function check(blocking) {
    var d = dev();
    return api('me', null, d && d.t).then(function (j) {
      if (j.ok === true && j._s === 200) { if (d) { ls.set(ON, '1'); d.ok = Date.now(); d.role = j.role; d.name = j.name; setDev(d) } unlock(); return }   // only a clear yes from the server opens
      if (j._s === 401) {
        ls.set(ON, '1');                                                 // no key, or access taken back
        var was = !!d; setDev(null); pushOff();
        lock('code', was ? 'The owner has turned off WOLF on this phone.' : ''); return
      }
      if (blocking) lock('offline')                                       // 404, 5xx or anything unclear: like offline, never "open"
    }).catch(function () { if (blocking) lock('offline') });
  }
  var d0 = dev();
  if (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { window.WG = { key: function () { return '' }, owner: function () { return false }, panel: function () { }, srv: SRV, wsq: function () { return Promise.resolve('') } }; return }   // local copy / tests (no key, so no data from the server either)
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
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 0;border-top:1px solid var(--line,#2b3646)"><span>🎟 ' + esc(v.name) + ' <span class="mut" style="font-size:12.5px">· ' + (v.perm ? 'permanent · ' + (v.devices || 0) + ' phone(s)' : 'ends ' + new Date(v.exp).toLocaleDateString()) + '</span></span><button style="' + B + '" data-a="cancel" data-i="' + v.id + '">Cancel code</button></div>'
        }).join('');
        h += '<button id="wgN" style="' + B + ';width:100%;margin-top:14px;padding:14px;background:#C9A45C;color:#141414;border:0">＋ New access code for a phone</button><div id="wgCode"></div>' +
          '<button id="wgP" style="' + B + ';width:100%;margin-top:10px;padding:13px">♾ Permanent code for a person (e.g. family)</button>' +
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
        function mkCode(perm) {
          var n = prompt(perm ? 'Whose permanent code? (e.g. Ali)' : 'Whose phone is this for? (e.g. Ali)'); if (!n) return;
          api('invite', { name: n, perm: perm }, d.t).then(function (r) {
            if (!r.ok) { alert(r.why || 'Did not work'); return }
            var msg = 'Your WOLF access code: ' + r.code + '\nOpen ' + location.origin + '/wolf/trade/ and type it in. ' + (r.perm ? 'It is permanent and works on up to 5 of your phones.' : 'It works on one phone, once.');
            var C = P.querySelector('#wgCode');
            C.innerHTML = '<div style="margin-top:12px;padding:14px;border-radius:14px;border:2px dashed #C9A45C;text-align:center"><div class="mut" style="font-size:13px">Code for ' + esc(n) + (r.perm ? ' (permanent: up to 5 phones, never expires; take it back here any time)' : ' (works once, until ' + new Date(r.exp).toLocaleDateString() + ')') + '</div>' +
              '<div style="font-size:28px;font-weight:800;letter-spacing:.12em;margin:6px 0;user-select:all">' + esc(r.code) + '</div>' +
              '<div style="display:flex;gap:6px"><button id="wgCp" style="' + B + ';flex:1">Copy</button>' + (navigator.share ? '<button id="wgSh" style="' + B + ';flex:1">Send…</button>' : '') + '</div></div>';
            C.querySelector('#wgCp').onclick = function () { try { navigator.clipboard.writeText(msg); this.textContent = 'Copied ✓' } catch (e) { } };
            var sh = C.querySelector('#wgSh'); if (sh) sh.onclick = function () { navigator.share({ text: msg }).catch(function () { }) };
          }).catch(function () { alert('No connection to the WOLF server') })
        }
        P.querySelector('#wgN').onclick = function () { mkCode(false) };
        P.querySelector('#wgP').onclick = function () { mkCode(true) };
      }).catch(function () { P.querySelector('#wgL').textContent = 'No connection to the WOLF server.' })
    }
    draw()
  }
  // ---------- closed data (owner, 17 Dec 2026): app data comes from the WOLF server, only with this phone's key ----------
  // data/... of the Trade app -> SRV/data/trade/..., data/... of the Value Hunter page -> SRV/data/root/...,
  // the "wide" search data -> SRV/data/wide/... .
  // Security review 20 + engineering review (19 Dec 2026): there is NO fallback to an old public copy any more. If the server says
  // 404 / 5xx or cannot be reached, the app gets exactly that answer and shows "data has not arrived" (old public files could be
  // stale signals). The request is sent as "no-cache": the browser keeps the last copy and asks the server "changed?" with the
  // file's fingerprint; "not changed" (304) costs almost nothing instead of 1.8 MB every 2 minutes.
  var F0 = window.fetch && window.fetch.bind(window);
  function vaultUrl(u) {
    var m;
    if (u.host === 'mandanamkl-eng.github.io' || u.origin === location.origin) {
      if ((m = /^\/(?:wolf\/trade|preview)\/data\/(.+)$/.exec(u.pathname))) return SRV + '/data/trade/' + m[1];   // /preview/ = the owner's private preview on the WOLF server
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
          return F0(v, { headers: h, cache: 'no-cache', signal: ac ? ac.signal : (init && init.signal) || undefined }).then(function (r) {
            clearTimeout(tm);
            if (r.status === 401) check(false);
            return r
          }, function (e) { clearTimeout(tm); throw e })
        }
      }
    } catch (e) { }
    return F0(input, init)
  };
  // address ending for the live price socket (security review 16): a one-time ticket from the server instead of the device key in
  // the address. Only a server that does not know tickets yet (404) still gets the old "?k=" form.
  function wsq() {
    var d = dev(); if (!d || !d.t) return Promise.resolve('');
    return api('ticket', {}, d.t).then(function (j) {
      if (j.ok && j.ticket) return '?t=' + encodeURIComponent(j.ticket);
      if (j._s === 401) { check(false); return '' }
      return j._s === 404 ? '?k=' + encodeURIComponent(d.t) : '';
    }, function () { return '' });
  }
  // when did a data file change on the WOLF server? (ms, 0 = no answer). HEAD: the server sends no body, and the service worker keeps nothing
  function when(rel) {
    var d = dev(), v = d && d.t && vaultUrl(new URL(rel, location.href)); if (!v || !F0) return Promise.resolve(0);
    return F0(v, { method: 'HEAD', headers: { Authorization: 'Bearer ' + d.t }, cache: 'no-store' }).then(function (r) { if (r.status === 401) check(false); return r.ok && Date.parse(r.headers.get('last-modified') || '') || 0 }, function () { return 0 });
  }
  window.WG = { when: when, face: faceSetup, faceOK: faceOK, key: function () { var d = dev(); return d && d.t || '' }, owner: function () { var d = dev(); return !!(d && d.role === 'owner') }, panel: panel, srv: SRV, wsq: wsq };
})();
