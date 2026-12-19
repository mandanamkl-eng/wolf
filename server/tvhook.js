'use strict';
// TradingView -> WOLF chart (owner, 18 Dec 2026): "whoever has TradingView can connect it; whoever does not just sees the WOLF chart".
// Data only flows INTO WOLF: nothing of WOLF (no signal, no Mandana Line, no formula) is ever sent to TradingView.
//
// - Each approved phone (gate.js device key) can make its own secret link:  https://<host>/tv/hook/<secret>
//   The user pastes it into a TradingView alert (Notifications > Webhook URL). TradingView then POSTs the alert message here.
// - The alert is stored for that phone only and shows as a marker on the WOLF chart + in "All alerts" (no phone push:
//   pushes are only for WOLF's own tested BUY/SELL).
// - App API (device key as Bearer): POST /tv/link (new link, the old one stops), POST /tv/unlink, POST /tv/clear,
//   GET /tv/alerts?since=<ms>  -> {ok, linked, items:[{id,at,sym,px,side,text}]}
// - The server stores only a SHA-256 hash of the secret, so the link is shown once (the app keeps it on the phone).
// TradingView rules: only ports 80/443, request is cancelled after 3 s, body is JSON when valid JSON, else text/plain.
// Storage: TV_FILE (default /var/lib/wolf/tv.json), written atomically.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = process.env.TV_FILE || '/var/lib/wolf/tv.json';
const KEEP = +(process.env.TV_KEEP || 300);            // alerts kept per phone
const KEEP_DAYS = +(process.env.TV_KEEP_DAYS || 30);
const PER_MIN = +(process.env.TV_PER_MIN || 30);         // max alerts per link per minute
// TradingView's own sending addresses (tradingview.com support 43000529348). Off by default: the 256-bit secret is the lock;
// set TV_IP_CHECK=1 to also accept only these addresses.
const TV_IPS = (process.env.TV_IPS || '52.89.214.238,34.212.75.30,54.218.53.128,52.32.178.7').split(',').map(s => s.trim());
const IP_CHECK = process.env.TV_IP_CHECK === '1';
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const now = () => Date.now();

let db = null;
function load() {
  if (db) return db;
  try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch (e) { db = {} }
  db.links = db.links || [];   // [{dev, h, made}]
  db.alerts = db.alerts || {}; // dev -> [{id, at, sym, px, side, text}]
  return db;
}
let saveT = null;
function saveNow() {
  clearTimeout(saveT); saveT = null;
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + '.tmp' + process.pid;
    fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
  } catch (e) { console.log('tvhook save', e.message) }
}
const save = () => { if (!saveT) saveT = setTimeout(saveNow, 300) };

// ---------- reading a TradingView alert message ----------
const SYM_RE = /^(?:[A-Z0-9_]{2,20}:)?[A-Z][A-Z0-9.\-!]{0,19}$/;   // AAPL, NASDAQ:AAPL, BINANCE:BTCUSDT, BRK.B
function cleanSym(s) {
  s = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  return SYM_RE.test(s) ? s : '';
}
function sideOf(s) {
  s = String(s || '').toLowerCase();
  if (/\b(buy|long|bull(ish)?|kj(ø|o)p)\b/.test(s)) return 'buy';
  if (/\b(sell|short|bear(ish)?|exit|selg)\b/.test(s)) return 'sell';
  return '';
}
function num(v) { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(',', '.')); return isFinite(n) && n > 0 ? n : null }
function parse(raw, ctype) {
  raw = String(raw || '').slice(0, 4000);
  let j = null;
  if (/^\s*\{/.test(raw)) { try { j = JSON.parse(raw) } catch (e) { j = null } }
  if (j && typeof j === 'object' && !Array.isArray(j)) {
    const pick = (...k) => { for (const x of k) if (j[x] != null && j[x] !== '') return j[x]; return null };
    const sym = cleanSym(pick('sym', 'ticker', 'symbol', 'tickerid'));
    const ex = cleanSym(pick('exchange'));
    const text = String(pick('text', 'message', 'msg', 'comment', 'alert', 'name') || '').slice(0, 300);
    const sd = pick('side', 'action', 'order', 'signal');
    return {
      sym: sym && ex && !sym.includes(':') ? ex + ':' + sym : sym,
      px: num(pick('price', 'close', 'px', 'last')),
      side: sideOf(sd) || sideOf(text),
      text
    };
  }
  // plain text: the first word that looks like a ticker, the first number after it as the price
  const t = raw.replace(/\s+/g, ' ').trim();
  let sym = '', px = null;
  for (const w of t.split(' ')) {
    const c = w.replace(/[,;]+$/, '');
    if (!sym && /[A-Z]/.test(c) && c === c.toUpperCase() && cleanSym(c) && !/^(BUY|SELL|LONG|SHORT|EXIT|ALERT|TV|USD)$/.test(c)) { sym = cleanSym(c); continue }
    if (sym && px == null && num(c.replace(/^[$@=]/, '')) != null && /^[$@=]?\d/.test(c)) px = num(c.replace(/^[$@=]/, ''));
  }
  return { sym, px, side: sideOf(t), text: t.slice(0, 300) };
}

// ---------- hook (TradingView -> server) ----------
const hits = new Map();   // link hash -> [times]
function hook(secret, raw, ip, ctype) {
  if (!secret || secret.length < 20 || secret.length > 100) return [404, 'not found'];
  if (IP_CHECK && !TV_IPS.includes(ip)) return [403, 'not from TradingView'];
  load();
  const h = sha(secret), ln = db.links.find(l => l.h === h);
  if (!ln) return [404, 'not found'];
  const t = now(), a = (hits.get(h) || []).filter(x => t - x < 60000);
  if (a.length >= PER_MIN) { hits.set(h, a); return [429, 'too many alerts, max ' + PER_MIN + ' per minute'] }
  a.push(t); hits.set(h, a);
  const p = parse(raw, ctype);
  if (!p.sym && !p.text) return [400, 'empty alert'];
  const it = { id: crypto.randomBytes(5).toString('hex'), at: t, sym: p.sym, px: p.px, side: p.side, text: p.text };
  const L = db.alerts[ln.dev] = (db.alerts[ln.dev] || []).filter(x => t - x.at < KEEP_DAYS * 864e5);
  L.push(it); if (L.length > KEEP) L.splice(0, L.length - KEEP);
  ln.last = t; save();
  return [200, 'ok'];
}

// ---------- app API (approved phones only) ----------
function app(dev, op, q) {
  if (!dev || dev.off) return [401, { ok: false, why: 'no access' }];
  load();
  const mine = db.links.find(l => l.dev === dev.id);
  if (op === 'alerts') {
    const since = +(q.since || 0) || 0;
    return [200, { ok: true, linked: !!mine, last: mine && mine.last || 0, items: (db.alerts[dev.id] || []).filter(x => x.at > since) }];
  }
  if (op === 'link') {
    const secret = crypto.randomBytes(32).toString('base64url');
    db.links = db.links.filter(l => l.dev !== dev.id);
    db.links.push({ dev: dev.id, h: sha(secret), made: now(), last: 0 });
    saveNow();
    return [200, { ok: true, secret }];
  }
  if (op === 'unlink') { db.links = db.links.filter(l => l.dev !== dev.id); saveNow(); return [200, { ok: true }] }
  if (op === 'clear') { delete db.alerts[dev.id]; saveNow(); return [200, { ok: true }] }
  return [404, { ok: false, why: 'unknown' }];
}

function readRaw(req, max) {
  return new Promise(res => {
    let s = '', big = false;
    req.on('data', c => { if (big) return; s += c; if (s.length > max) { big = true; s = s.slice(0, max) } });
    req.on('end', () => res(s)); req.on('error', () => res(s));
  });
}
const bearer = req => { const a = req.headers.authorization || ''; return a.startsWith('Bearer ') ? a.slice(7).trim() : '' };
// the real caller address is the LAST one in X-Forwarded-For (added by Caddy); earlier ones are typed by the caller (security review 15)
const ipOf = req => { const a = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); return a.length ? a[a.length - 1] : String(req.socket.remoteAddress || '') };

// handles /tv/* ; okOrigin = relay's origin check (only for the app API, TradingView sends no Origin)
function handle(req, res, u, gate, okOrigin) {
  if (!u.pathname.startsWith('/tv/')) return false;
  res.setHeader('Cache-Control', 'no-store');
  const m = /^\/tv\/hook\/([A-Za-z0-9_\-]+)$/.exec(u.pathname);
  if (m) {
    res.setHeader('Content-Type', 'text/plain');
    if (req.method !== 'POST') { res.statusCode = 405; res.end('use POST\n'); return true }
    readRaw(req, 8192).then(raw => {
      try { const [c, t] = hook(m[1], raw, ipOf(req), req.headers['content-type']); res.statusCode = c; res.end(t + '\n') }
      catch (e) { res.statusCode = 500; res.end('error\n') }
    });
    return true;
  }
  res.setHeader('Content-Type', 'application/json');
  if (req.headers.origin && okOrigin && !okOrigin(req.headers.origin)) { res.statusCode = 403; res.end('{}'); return true }
  const op = u.pathname.slice(4);
  const send = ([c, j]) => { res.statusCode = c; res.end(JSON.stringify(j)) };
  const dev = gate.deviceByToken(bearer(req));
  if (op === 'alerts' && req.method === 'GET') { send(app(dev, op, Object.fromEntries(u.searchParams))); return true }
  if (req.method !== 'POST' || !['link', 'unlink', 'clear'].includes(op)) { send([404, { ok: false }]); return true }
  readRaw(req, 1024).then(() => { try { send(app(dev, op, {})) } catch (e) { send([500, { ok: false, why: 'server error' }]) } });
  return true;
}

module.exports = { handle, hook, app, parse, _reset: () => { db = null; hits.clear() }, _flush: saveNow };
