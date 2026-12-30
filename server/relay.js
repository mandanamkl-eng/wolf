'use strict';
// WOLF live price relay (owner, 16 Dec 2026). Runs on the small always-on server.
// Sources:  stocks  = Alpaca free "IEX" feed: websocket trades for up to 30 "hot" symbols (open model trades, market strip,
//                     most-watched) + REST snapshots for every other symbol every few seconds (free plan: 200 calls/min).
//           crypto  = Binance public market-data stream (no key).
// Clients (the WOLF app) connect to wss://<host>/ws, send {"sub":["AAPL","BTC",...]} (or {"sub":"*"}) and get
// {"t":"px","d":{"AAPL":[price,timeMs],...}} about once a second with only the prices that changed.
// This file holds NO model formulas: it only moves public prices.
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const gate = require('./gate');
const accounts = require('./accounts'); // owner, 21 Dec 2026: accounts on top of the device gate (see accounts.js)     // owner, 17 Dec 2026: only approved phones (see gate.js)
const vault = require('./vault');   // owner, 17 Dec 2026: app data lives here, only for approved phones (see vault.js)
const tvhook = require('./tvhook'); // owner, 18 Dec 2026: TradingView alerts -> WOLF chart (see tvhook.js)
const GATE_PRICES = (process.env.GATE_PRICES || '1') !== '0';   // prices only for approved phones

const ENV = process.env;
const KEY = ENV.ALPACA_KEY_ID || '', SEC = ENV.ALPACA_SECRET_KEY || '';
const PORT = +(ENV.PORT || 8080);
const ORIGINS = (ENV.ALLOW_ORIGINS || 'https://mandanamkl-eng.github.io').split(',').map(s => s.trim()).filter(Boolean);
const SYMBOLS_URL = ENV.SYMBOLS_URL || 'https://raw.githubusercontent.com/mandanamkl-eng/wolf/main/trade/engine/symbols.txt';
const MODELS_URL = ENV.MODELS_URL || 'https://raw.githubusercontent.com/mandanamkl-eng/wolf/main/trade/data/models.json';
const FEED = ENV.ALPACA_FEED || 'iex';
const WS_MAX = +(ENV.ALPACA_WS_MAX || 30);           // free plan: 30 symbols on the stock websocket
const REST_PER_MIN = +(ENV.ALPACA_REST_PER_MIN || 150); // stay under the free 200/min
const MARKET = (ENV.MARKET_SYMS || 'SPY,QQQ,IWM,DIA,GLD,UUP').split(',');
const CR = { BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', XRP: 'XRPUSDT', ADA: 'ADAUSDT', DOGE: 'DOGEUSDT', BNB: 'BNBUSDT',
  AVAX: 'AVAXUSDT', LINK: 'LINKUSDT', LTC: 'LTCUSDT', SUI: 'SUIUSDT', DOT: 'DOTUSDT' };   // same list as the app
const CRR = Object.fromEntries(Object.entries(CR).map(([k, v]) => [v, k]));

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const px = new Map();        // sym -> {p, ts, pc, src}
const dirty = new Set();     // syms changed since the last push
const stat = { started: Date.now(), alpacaWs: 'off', alpacaWsAt: 0, binance: 'off', binanceAt: 0, restAt: 0, restErr: '', restCalls: 0, hot: [] };
let universe = [];           // stock symbols from symbols.txt
let openTrades = [];         // stock symbols of open model trades

function setPx(sym, p, ts, src) {
  if (!(p > 0)) return;
  const o = px.get(sym);
  if (o && o.ts > ts) return;                 // never go back in time
  if (o && o.p === p && o.ts === ts) return;
  px.set(sym, { p, ts, pc: o ? o.pc : undefined, src });
  dirty.add(sym);
}
const isStock = s => /^[A-Z][A-Z0-9.]{0,9}$/.test(s) && !CR[s];
function nyParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const o = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
  return { wd: o.weekday, hm: (+o.hour % 24) * 60 + +o.minute };
}
// stocks trade (incl. pre/after market on IEX) roughly 04:00-20:00 New York on weekdays
function stockHours() { const n = nyParts(); return !['Sat', 'Sun'].includes(n.wd) && n.hm >= 4 * 60 && n.hm < 20 * 60; }

async function getText(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' ' + r.status);
  return r.text();
}
async function loadLists() {
  try {
    const t = await getText(SYMBOLS_URL);
    const u = [...new Set(t.split(/\s+/).filter(Boolean).filter(s => !/-USD$/.test(s)).map(s => s.replace('-', '.')).filter(isStock))];
    if (u.length) universe = u;
  } catch (e) { log('symbols', e.message); }
  try {
    const m = JSON.parse(vault.readLocal('trade/models.json') || await getText(MODELS_URL));
    openTrades = [...new Set((m.trades || []).filter(t => t.status === 'open').map(t => String(t.sym || '').replace('-', '.')).filter(isStock))];
  } catch (e) { log('models', e.message); }
}

// ---------- crypto: Binance ----------
let bws = null, btries = 0;
function binance() {
  const url = 'wss://data-stream.binance.vision/stream?streams=' + Object.values(CR).map(s => s.toLowerCase() + '@miniTicker').join('/');
  bws = new WebSocket(url);
  bws.on('open', () => { btries = 0; stat.binance = 'on'; log('binance on'); });
  bws.on('message', b => {
    try { const d = (JSON.parse(b).data) || {}; const s = CRR[d.s]; if (s) { setPx(s, +d.c, +d.E || Date.now(), 'bn'); stat.binanceAt = Date.now(); } } catch (e) { }
  });
  bws.on('close', () => { stat.binance = 'off'; setTimeout(binance, Math.min(60000, 1000 * 2 ** btries++)); });
  bws.on('error', e => log('binance', e.message));
}

// ---------- stocks: Alpaca websocket (hot symbols) ----------
let aws = null, atries = 0, aAuthed = false, aSubs = new Set();
const want = new Map();   // sym -> how many clients watch it
function hotList() {
  const pick = [...openTrades, ...MARKET];
  [...want.entries()].filter(([s]) => isStock(s)).sort((a, b) => b[1] - a[1]).forEach(([s]) => pick.push(s));
  return [...new Set(pick)].slice(0, WS_MAX);
}
function alpaca() {
  if (!KEY || !SEC) { stat.alpacaWs = 'no keys'; return; }
  aws = new WebSocket(`wss://stream.data.alpaca.markets/v2/${FEED}`);
  aAuthed = false; aSubs = new Set();
  aws.on('message', b => {
    let a; try { a = JSON.parse(b); } catch (e) { return; }
    for (const m of [].concat(a)) {
      if (m.T === 'success' && m.msg === 'connected') aws.send(JSON.stringify({ action: 'auth', key: KEY, secret: SEC }));
      else if (m.T === 'success' && m.msg === 'authenticated') { aAuthed = true; atries = 0; stat.alpacaWs = 'on'; log('alpaca ws on'); syncHot(); }
      else if (m.T === 't') { setPx(m.S, +m.p, Date.parse(m.t) || Date.now(), 'aw'); stat.alpacaWsAt = Date.now(); }
      else if (m.T === 'subscription') { aSubs = new Set(m.trades || []); stat.hot = [...aSubs]; }
      else if (m.T === 'error') { stat.alpacaWs = 'error ' + m.code + ' ' + m.msg; log('alpaca ws error', m.code, m.msg); if (m.code === 402 || m.code === 406) atries = Math.max(atries, 5); }
    }
  });
  aws.on('close', () => { aAuthed = false; if (!String(stat.alpacaWs).startsWith('error')) stat.alpacaWs = 'off'; setTimeout(alpaca, Math.min(120000, 2000 * 2 ** atries++)); });
  aws.on('error', e => log('alpaca ws', e.message));
}
function syncHot() {
  if (!aws || aws.readyState !== 1 || !aAuthed) return;
  const h = new Set(hotList()), add = [...h].filter(s => !aSubs.has(s)), del = [...aSubs].filter(s => !h.has(s));
  if (del.length) aws.send(JSON.stringify({ action: 'unsubscribe', trades: del }));
  if (add.length) aws.send(JSON.stringify({ action: 'subscribe', trades: add }));
}

// ---------- stocks: Alpaca REST snapshots (everything else) ----------
async function snapshots(list) {
  const H = { 'APCA-API-KEY-ID': KEY, 'APCA-API-SECRET-KEY': SEC };
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    try {
      const t = await getText(`https://data.alpaca.markets/v2/stocks/snapshots?feed=${FEED}&symbols=${encodeURIComponent(part.join(','))}`, { headers: H });
      stat.restCalls++;
      const j = JSON.parse(t);
      for (const [s, v] of Object.entries(j || {})) {
        if (!v) continue;
        const lt = v.latestTrade, pc = v.prevDailyBar && v.prevDailyBar.c;
        if (lt) setPx(s, +lt.p, Date.parse(lt.t) || 0, 'ar');
        const o = px.get(s); if (o && pc > 0 && o.pc !== pc) { o.pc = pc; dirty.add(s); }
      }
      stat.restAt = Date.now(); stat.restErr = '';
    } catch (e) { stat.restErr = e.message; log('snapshots', e.message); }
  }
}
async function restLoop() {
  for (;;) {
    const list = [...new Set([...universe, ...openTrades, ...MARKET, ...[...want.keys()].filter(isStock)])];
    const t0 = Date.now();
    if (KEY && SEC && list.length) await snapshots(list);
    const calls = Math.ceil(list.length / 100) || 1;
    const gap = stockHours() ? Math.max(3000, calls * 60000 / REST_PER_MIN) : 60000;   // slow down at night / weekends
    await new Promise(r => setTimeout(r, Math.max(500, gap - (Date.now() - t0))));
  }
}

// ---------- clients ----------
// Which web pages may call this server from a browser: only the app's own address (ALLOW_ORIGINS). A page on this very machine
// (localhost) is accepted only when ALLOW_LOCALHOST=1 is set, for testing (security hardening, 19 Dec 2026).
const LOCAL_OK = ENV.ALLOW_LOCALHOST === '1';
const okOrigin = o => !o || ORIGINS.includes(o) || (LOCAL_OK && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
function cors(req, res) { const o = req.headers.origin; res.setHeader('Vary', 'Origin'); if (o && okOrigin(o)) { res.setHeader('Access-Control-Allow-Origin', o);
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Wolf-Session'); res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS'); res.setHeader('Access-Control-Max-Age', '600'); } }
// Standard safety headers on every answer: browsers must not guess file types, must not show these answers inside another page,
// must always use https for this host, and nothing this server sends may run as a web page.
function secHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000'); res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Permissions-Policy', 'interest-cohort=()'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}
// The device key is read from the "Authorization" header only. The old way (key in the address, ?k=...) leaves the key in logs,
// so it is no longer accepted for data. For the live price socket it stays accepted until every phone has the new app (which uses
// a one-time ticket instead); ALLOW_URL_KEY=0 switches the old way off completely (security review 16).
const URL_KEY = ENV.ALLOW_URL_KEY !== '0';
const keyOf = req => { const a = req.headers.authorization || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : ''; };
// A simple brake per caller address: at most RATE_PER_MIN requests a minute (default 600; the app itself needs about 30).
// Protects the small server from a flood. Counted in memory; the list empties itself.
const RATE_PER_MIN = +(ENV.RATE_PER_MIN || 600);
const rate = new Map();   // ip -> [window start, count]
function limited(ip, n = RATE_PER_MIN, t = Date.now()) {
  if (rate.size > 20000) rate.clear();
  const r = rate.get(ip);
  if (!r || t - r[0] >= 60000) { rate.set(ip, [t, 1]); return false; }
  return ++r[1] > n;
}
const pack = syms => { const d = {}; for (const s of syms) { const o = px.get(s); if (o) d[s] = o.pc ? [o.p, o.ts, o.pc] : [o.p, o.ts]; } return d; };

// 22 Dec 2026: rooms.js was not on the server yet (the installed updater did not know the new file) and the first /rooms/ request threw inside
// this handler, which ended the process: no data for any phone until the restart. Now a route that throws or rejects answers 500 / 503 for
// that request only; every other route keeps working.
let roomsMod = null;
function roomsHandle(req, res, u) {
  if (!roomsMod) { try { roomsMod = require('./rooms'); } catch (e) { log('rooms not available', e.code || e.message); res.statusCode = 503; res.setHeader('Content-Type', 'application/json'); return res.end('{"ok":false,"why":"Rooms are not switched on yet. Everything else in WOLF works."}'); } }
  return roomsMod.handle(req, res, u);
}
const failReq = (req, res, e) => { log('request failed', String(req.url || '').split('?')[0], e && e.message); try { if (!res.headersSent) { res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); } res.end('{"ok":false,"why":"server error"}'); } catch (x) { } };
const server = http.createServer((req, res) => { try { const r = route(req, res); if (r && typeof r.catch === 'function') r.catch(e => failReq(req, res, e)); } catch (e) { failReq(req, res, e); } });
function route(req, res) {
  res.setHeader('X-Wolf-Relay', '20261230a');   // which server file is running (no private information)
  secHeaders(res); cors(req, res);
  let u; try { u = new URL(req.url, 'http://x'); } catch (e) { res.statusCode = 400; return res.end('bad request\n'); }
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (!u.pathname.startsWith('/vault/') && limited(gate.ipOf(req))) { res.statusCode = 429; res.setHeader('Retry-After', '60'); return res.end('{"ok":false,"why":"too many requests"}'); }
  if (u.pathname.startsWith('/gate/')) { if (req.headers.origin && !okOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('{}'); } return gate.handle(req, res, u); }
  if (u.pathname.startsWith('/acct/')) { if (req.headers.origin && !okOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('{}'); } return accounts.handle(req, res, u); }
  if (u.pathname.startsWith('/rooms/')) { if (req.headers.origin && !okOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('{}'); } return roomsHandle(req, res, u); }
  if (u.pathname.startsWith('/data/')) { if (req.headers.origin && !okOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('{}'); } return vault.serveData(req, res, u, gate.allowed, keyOf); }
  if (u.pathname.startsWith('/care/')) { if (req.headers.origin && !okOrigin(req.headers.origin)) { res.statusCode = 403; return res.end('{}'); }   // faults of all phones in one list, sealed backups (see vault.js, care)
    vault.care.handle.names = () => Object.fromEntries((gate.ownerApi({ role: 'owner', id: '' }, 'list', {})[1].devices || []).map(d => [d.id, d.name]));
    return vault.care.handle(req, res, u, gate.deviceByToken(keyOf(req))); }
  if (u.pathname.startsWith('/tv/')) return tvhook.handle(req, res, u, gate, okOrigin);
  if (u.pathname.startsWith('/vault/')) return vault.vaultApi(req, res, u, { activeIds: gate.activeIds }).catch(() => { try { res.statusCode = 500; res.end('{}'); } catch (e) { } });
  if (u.pathname === '/health') {
    // Security review 5 (19 Dec 2026): the public answer is only "the server is up". It used to list the symbols of the open model
    // trades and the most-watched symbols, which is the same signal the phone lock protects. The full status is shown only to the
    // OWNER's phone (device key in the Authorization header).
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    const dev = gate.deviceByToken(keyOf(req));
    if (!(dev && !dev.off && dev.role === 'owner')) return res.end('{"ok":true}');
    const age = t => t ? Math.round((Date.now() - t) / 1000) : null;
    return res.end(JSON.stringify({ ok: true, up_s: age(stat.started), clients: wss.clients.size, prices: px.size, universe: universe.length,
      open_trades: openTrades, alpaca_ws: stat.alpacaWs, alpaca_ws_last_s: age(stat.alpacaWsAt), hot: stat.hot,
      alpaca_rest_last_s: age(stat.restAt), alpaca_rest_err: stat.restErr, alpaca_rest_calls: stat.restCalls,
      binance: stat.binance, binance_last_s: age(stat.binanceAt) }, null, 1));
  }
  if (u.pathname === '/px') {
    if (GATE_PRICES && !gate.allowed(keyOf(req))) { res.statusCode = 401; return res.end('{"ok":false,"why":"no access"}'); }
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    const q = u.searchParams.get('s'); const syms = q ? q.toUpperCase().split(',').slice(0, 800) : [...px.keys()];
    return res.end(JSON.stringify({ t: Date.now(), d: pack(syms) }));
  }
  res.statusCode = u.pathname === '/' ? 200 : 404; res.end(u.pathname === '/' ? 'ok\n' : 'not found\n');
}
server.headersTimeout = 20000; server.requestTimeout = 330000;   // slow or stuck callers are dropped (a data upload from the GitHub job may take minutes)
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
server.on('upgrade', (req, sock, head) => {
  const uu = new URL(req.url, 'http://x'), p = uu.pathname;
  // who is this: a one-time ticket (?t=, new app), the device key in a header (tools), or the old way (?k=, old app, until switched off)
  let devId = '';
  if (p === '/ws' && GATE_PRICES) {
    const tk = uu.searchParams.get('t'), k = keyOf(req) || (URL_KEY ? uu.searchParams.get('k') || '' : '');
    if (tk) devId = gate.useTicket(tk);
    else if (k) { const d = gate.deviceByToken(k); devId = d && !d.off ? d.id : ''; }
  }
  if (p !== '/ws' || !okOrigin(req.headers.origin) || (GATE_PRICES && !devId) || wss.clients.size >= 2000 || limited(gate.ipOf(req))) { sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return sock.destroy(); }
  wss.handleUpgrade(req, sock, head, ws => { ws.devId = devId; wss.emit('connection', ws, req); });
});
wss.on('connection', ws => {
  ws.subs = new Set(); ws.all = false; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', b => {
    const t = Date.now(); if (t - (ws.m0 || 0) > 10000) { ws.m0 = t; ws.mn = 0; } if (++ws.mn > 60) return;   // at most 60 messages per 10 s from one phone
    let m; try { m = JSON.parse(b); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.sub === '*') { ws.all = true; return ws.send(JSON.stringify({ t: 'snap', d: pack(px.keys()) })); }
    const add = [].concat(m.sub || []).map(s => String(s).toUpperCase().replace('-', '.')).filter(s => /^[A-Z][A-Z0-9.]{0,9}$/.test(s)).slice(0, 800);
    const del = [].concat(m.unsub || []).map(s => String(s).toUpperCase());
    del.forEach(s => { if (ws.subs.delete(s)) want.set(s, (want.get(s) || 1) - 1); });
    const nw = add.filter(s => !ws.subs.has(s) && ws.subs.size < 800);
    nw.forEach(s => { ws.subs.add(s); want.set(s, (want.get(s) || 0) + 1); });
    if (nw.length) ws.send(JSON.stringify({ t: 'snap', d: pack(nw) }));
  });
  ws.on('close', () => { ws.subs.forEach(s => { const n = (want.get(s) || 1) - 1; n > 0 ? want.set(s, n) : want.delete(s); }); });
});
setInterval(() => {   // push changed prices once a second
  if (!dirty.size) return;
  const ch = [...dirty]; dirty.clear();
  const all = JSON.stringify({ t: 'px', d: pack(ch) });
  for (const ws of wss.clients) {
    if (ws.readyState !== 1) continue;
    if (ws.all) { ws.send(all); continue; }
    const mine = ch.filter(s => ws.subs.has(s)); if (mine.length) ws.send(JSON.stringify({ t: 'px', d: pack(mine) }));
  }
}, 1000);
// A signal file has changed: every open app hears it in the same moment and reads that file (30 Dec 2026). The message holds only names and times, never a signal;
// the file itself still asks for the device key. An app that misses the message finds the change with its own question a few seconds later.
const SIGNAL_FILES = new Set(['trade/elc.json', 'trade/live.json', 'trade/m4.json', 'trade/dips.json']);
vault.watch(ch => {
  const f = {}; for (const c of ch) if (SIGNAL_FILES.has(c.rel)) f[c.rel.slice(6)] = c.m;
  if (!Object.keys(f).length) return;
  const s = JSON.stringify({ t: 'file', f });
  for (const ws of wss.clients) { if (ws.readyState !== 1) continue; if (GATE_PRICES && !gate.activeId(ws.devId)) { ws.terminate(); continue; } try { ws.send(s); } catch (e) { } }
});
setInterval(() => { for (const ws of wss.clients) { if (GATE_PRICES && !gate.activeId(ws.devId)) { ws.terminate(); continue; } if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch (e) { } } }, 30000);
setInterval(syncHot, 60000);
setInterval(loadLists, 10 * 60000);

if (require.main === module) {
  (async () => {
    try { vault.init(); log('vault files', vault.man.size); } catch (e) { log('vault', e.message); }
    await loadLists();
    log(`universe ${universe.length} stocks, open trades ${openTrades.length}, alpaca keys ${KEY ? 'yes' : 'NO'}`);
    binance(); alpaca(); restLoop();
    server.listen(PORT, '127.0.0.1', () => log('relay on 127.0.0.1:' + PORT));
  })();
}
module.exports = { setPx, px, hotList, nyParts, stockHours, server, wss, okOrigin, limited, secHeaders };
