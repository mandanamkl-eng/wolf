/* WOLF Trade trust layer (P0). Pure functions, no DOM, no network: used by index.html and by node tests.
 * - Decimal money arithmetic (no float rounding in amounts shown to people)
 * - US exchange calendar + Oslo/local time, crypto 24/7
 * - Strategy registry lookups (strategies.json): rules, version in force at a time, stop policy wording
 * - Logical signal identity, duplicate reconciliation, idempotent ledger
 * - Three independent state dimensions (data health, signal life, user state) and the Today priority
 * - Cost and feasibility check, scenario maths
 * - Copy in English, Norwegian Bokmål and Persian for the new wording
 */
(function (root, factory) { const T = factory(); if (typeof module === 'object' && module.exports) module.exports = T; else root.Trust = T })(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* ---------------- Decimal (fixed point, 10 decimals, BigInt) ---------------- */
const SC = 10n ** 10n;
function D(x) {
  if (x instanceof Dec) return x;
  if (x == null || x === '' || (typeof x === 'number' && !isFinite(x))) throw new Error('bad number ' + x);
  let s = typeof x === 'number' ? x.toPrecision(15) : String(x).trim();
  if (/e/i.test(s)) s = Number(s).toFixed(12);
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s); if (!m) throw new Error('bad number ' + x);
  const fr = ((m[3] || '') + '0000000000').slice(0, 10), extra = (m[3] || '').slice(10);
  let v = BigInt(m[2] || '0') * SC + BigInt(fr);
  if (extra && +extra[0] >= 5) v += 1n;
  return new Dec(m[1] === '-' ? -v : v);
}
function Dec(v) { this.v = v }
const rdiv = (a, b) => { const q = a / b, r = a % b; if (r === 0n) return q; const neg = (a < 0n) !== (b < 0n); return (2n * (r < 0n ? -r : r) >= (b < 0n ? -b : b)) ? (neg ? q - 1n : q + 1n) : q };
Dec.prototype = {
  add(o) { return new Dec(this.v + D(o).v) }, sub(o) { return new Dec(this.v - D(o).v) },
  mul(o) { return new Dec(rdiv(this.v * D(o).v, SC)) },
  div(o) { const b = D(o).v; if (b === 0n) throw new Error('division by zero'); return new Dec(rdiv(this.v * SC, b)) },
  neg() { return new Dec(-this.v) }, abs() { return new Dec(this.v < 0n ? -this.v : this.v) },
  cmp(o) { const b = D(o).v; return this.v < b ? -1 : this.v > b ? 1 : 0 }, isZero() { return this.v === 0n }, sign() { return this.v < 0n ? -1 : this.v > 0n ? 1 : 0 },
  max(o) { return this.cmp(o) >= 0 ? this : D(o) }, min(o) { return this.cmp(o) <= 0 ? this : D(o) },
  floor() { const q = this.v / SC, r = this.v % SC; return new Dec((r < 0n ? q - 1n : q) * SC) },
  round(dp) { const f = 10n ** BigInt(10 - dp); return new Dec(rdiv(this.v, f) * f) },
  toFixed(dp) { const r = this.round(dp).v, neg = r < 0n, a = neg ? -r : r, ip = a / SC, fp = (a % SC).toString().padStart(10, '0').slice(0, dp); return (neg && (ip > 0n || /[1-9]/.test(fp)) ? '-' : '') + ip.toString() + (dp ? '.' + fp : '') },
  toNumber() { return Number(this.toFixed(10)) }, toString() { return this.toFixed(10).replace(/\.?0+$/, '') }
};

/* ---------------- Calendar ---------------- */
// NYSE full holidays and 13:00 early closes (published NYSE calendar 2026-2027; extend each year).
const NYSE_HOLIDAYS = ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'];
const NYSE_EARLY = ['2026-11-27', '2026-12-24', '2027-11-26'];
const CAL_END = '2027-12-31';
function zparts(d, tz) { const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d).forEach(p => o[p.type] = p.value); return o }
// UTC ms for a wall-clock time in a zone (handles DST: US and Europe switch on different dates)
function zoned(ymd, hh, mm, tz) {
  const [y, m, d] = ymd.split('-').map(Number); let t = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 3; i++) { const p = zparts(new Date(t), tz); const w = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); t += Date.UTC(y, m - 1, d, hh, mm) - w }
  return t;
}
const ymdOf = (ms, tz) => { const p = zparts(new Date(ms), tz); return p.year + '-' + p.month + '-' + p.day };
const addDays = (ymd, k) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10) };
const weekday = ymd => new Date(ymd + 'T12:00:00Z').getUTCDay();
function isTradingDay(ymd) { const w = weekday(ymd); return w >= 1 && w <= 5 && !NYSE_HOLIDAYS.includes(ymd) }
function sessionOf(ymd) { if (!isTradingDay(ymd)) return null; return { day: ymd, open: zoned(ymd, 9, 30, 'America/New_York'), close: zoned(ymd, NYSE_EARLY.includes(ymd) ? 13 : 16, 0, 'America/New_York'), early: NYSE_EARLY.includes(ymd) } }
// Next session whose OPEN is strictly after ms
function nextSession(ms) { let d = ymdOf(ms, 'America/New_York'); for (let k = 0; k < 15; k++) { const s = sessionOf(addDays(d, k)); if (s && s.open > ms) return s } return null }
function currentSession(ms) { const s = sessionOf(ymdOf(ms, 'America/New_York')); return s && ms >= s.open && ms < s.close ? s : null }
function market(ms, type) {
  if (type === 'crypto') return { st: 'open', calendar: '24/7', known: true };
  const day = ymdOf(ms, 'America/New_York');
  if (day > CAL_END) return { st: 'unknown', known: false, reason: 'calendar-ended' };
  const cur = currentSession(ms); if (cur) return { st: 'open', session: cur, closesAt: cur.close, known: true };
  const nx = nextSession(ms); const today = sessionOf(day);
  return { st: today && ms < today.open ? 'pre' : today && ms >= today.close ? 'post' : 'closed', next: nx, opensAt: nx && nx.open, known: true };
}
function fmtTime(ms, tz, lang) { try { return new Intl.DateTimeFormat(lang === 'nb' ? 'nb-NO' : lang === 'fa' ? 'fa-IR' : 'en-GB', { timeZone: tz || 'Europe/Oslo', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms)) } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' } }

/* ---------------- Strategy registry ---------------- */
let REG = null;
function setRegistry(r) { REG = r; return r }
function strategies() { return (REG && REG.strategies) || [] }
function strategyById(id) { return strategies().find(s => s.id === id) || null }
// pid tag ('m4','m4x','4h','4hb','30m','30mb','8h','tps','radar') -> strategy. For 'm4' the instrument type decides swing vs crypto.
function strategyFor(tag, instrumentType) {
  if (tag === 'm4' || tag === 'M4') return strategyById(instrumentType === 'crypto' ? 'wolf-crypto' : 'wolf-swing');
  return strategies().find(s => s.pidTag === tag) || null;
}
function versionAt(st, iso) {
  if (!st) return null; const vs = st.versions || []; if (!iso) return vs.find(v => v.v === st.current) || vs[vs.length - 1] || null;
  const at = t => { let hit = null; for (const v of vs) { const a = v.from ? Date.parse(v.from) : -Infinity, b = v.to ? Date.parse(v.to) : Infinity; if (t >= a && t < b) hit = v } return hit };
  const s = String(iso);
  if (s.length <= 10) {   // a date only (daily signal): the engine runs after the US close, the exact minute is not stored
    const a = at(Date.parse(s + 'T20:00:00Z')), b = at(Date.parse(s + 'T23:59:00Z'));
    if (a && b && a.v !== b.v) return Object.assign({}, b, { ambiguous: [a.v, b.v] });
    return b || a;
  }
  return at(Date.parse(s.replace(' ', 'T') + (/[zZ+]/.test(s.slice(10)) ? '' : 'Z')));
}
// stop facts: policy of the rule + what the user has actually done. Never one combined "protected" flag.
function stopFacts(st, level, user) {
  const policy = st ? st.stopPolicy : 'unknown';
  const f = { policy: policy || 'unknown', level: level != null ? level : null, alert: !!(user && user.alert), manual: !!(user && user.stopReported), broker: !!(user && user.brokerConfirmed) };
  f.key = f.broker ? 'stop_broker' : f.manual ? 'stop_manual' : f.alert ? 'stop_alert' : f.policy === 'none' ? 'stop_none' : f.policy === 'fixed' && f.level != null ? 'stop_suggested' : f.policy === 'suggested' ? 'stop_suggested' : 'stop_unknown';
  return f;
}
// Beginner journey shows only rules with a known stop policy; no-stop and unknown rules are research-only there.
function beginnerEligible(st) { return !!st && !st.researchOnly && st.stopPolicy === 'fixed' && st.status === 'live' }

/* ---------------- Signal identity, duplicates, idempotent ledger ---------------- */
function utcBar(at) { if (!at) return ''; const s = String(at); return s.length <= 10 ? s : s.slice(0, 16).replace('T', ' ') }
function logicalId(s) { return [s.venue || 'US', s.symbol, s.strategy, s.version || '?', s.tf || '', s.side || 'long', utcBar(s.trigger), s.leg || 'L1'].join('|') }
// list of raw signal records (may contain repeated deliveries) -> distinct alerts + duplicate report + grouping by instrument
function reconcile(list) {
  const by = new Map(), dups = [];
  for (const r of list) { const id = r.id || logicalId(r); if (by.has(id)) { by.get(id).copies++; dups.push(id) } else by.set(id, Object.assign({}, r, { id, copies: 1 })) }
  const rows = [...by.values()], groups = new Map();
  for (const r of rows) { const k = (r.venue || 'US') + ':' + r.symbol; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r) }
  const variants = new Set(rows.map(r => r.strategy + '@' + (r.version || '?')));
  return { rows, dups, groups: [...groups.entries()].map(([k, v]) => ({ key: k, symbol: v[0].symbol, items: v, overlapping: v.length > 1 })), counts: { deliveries: list.length, distinct: rows.length, instruments: groups.size, variants: variants.size } };
}
const idemKey = (recipient, signalId, transition, channel) => [recipient || 'anon', signalId, transition, channel || 'app'].join('#');
// A ledger that ignores replays: one row, one alert, one statistical observation per key
function Ledger() { this.seen = new Set(); this.rows = []; this.alerts = []; this.obs = [] }
Ledger.prototype.apply = function (ev) {
  const k = idemKey(ev.recipient, ev.id, ev.transition, ev.channel); if (this.seen.has(k)) return false; this.seen.add(k);
  if (ev.transition === 'publish') { if (!this.rows.find(r => r.id === ev.id)) this.rows.push({ id: ev.id, symbol: ev.symbol }); this.alerts.push(k) }
  if (ev.transition === 'close' && !this.obs.find(o => o.id === ev.id)) this.obs.push({ id: ev.id, r: ev.r });
  return true;
};

/* ---------------- States ---------------- */
// Data health from the newest verified quote time. allowance = disclosed delay (vendor).
function dataHealth(asOfMs, nowMs, o) {
  o = o || {}; if (asOfMs == null || !isFinite(asOfMs)) return { st: o.failed ? 'unavailable' : 'unknown' };
  if (o.failed) return { st: 'unavailable', asOf: asOfMs };
  const age = (nowMs - asOfMs) / 1000, allow = o.allowanceSec != null ? o.allowanceSec : 20 * 60, stale = o.staleSec != null ? o.staleSec : 45 * 60;
  if (o.coverage != null && o.coverage < 1) return { st: 'partial', asOf: asOfMs, age, coverage: o.coverage };
  if (!o.marketOpen) return { st: 'current', asOf: asOfMs, age, closed: true };   // closed market: the last close is the current price
  return { st: age <= 120 ? 'current' : age <= allow ? 'delayed' : age <= stale ? 'stale' : 'stale', asOf: asOfMs, age };
}
// Signal life. entry window: 'next-session' = tested fill at the next open, expires at that session's close;
// 'next-bar' = valid until the next bar closes (approx. one bar length) and only while the market is open.
const BAR_MS = { '30m': 30 * 6e4, '4h': 4 * 36e5, '8h': 8 * 36e5, '1d': 864e5 };
function signalLife(sig, st, nowMs, o) {
  o = o || {}; if (sig.closed) return { life: 'closed' }; if (sig.exitMet) return { life: 'exit-condition-met' }; if (sig.cancelled) return { life: 'cancelled' };
  if (!st) return { life: 'candidate', reason: 'unknown-strategy' };
  const crypto = st.instrumentType === 'crypto', pub = sig.publishedMs;
  if (pub == null || !isFinite(pub)) return { life: 'candidate', reason: 'unknown-time' };
  if (st.entryWindow === 'next-session' && !crypto) {
    const s = nextSession(pub); if (!s) return { life: 'candidate', reason: 'calendar-ended' };
    if (nowMs < s.open) return { life: 'scheduled', opensAt: s.open, expiresAt: s.close };
    if (nowMs < s.close) return { life: 'valid', expiresAt: s.close, opensAt: s.open, late: nowMs > s.open + 15 * 6e4 };
    return { life: 'expired', expiredAt: s.close };
  }
  if (st.entryWindow === 'next-session' && crypto) { const open = Math.ceil(pub / 864e5) * 864e5, end = open + 864e5; return nowMs < end ? { life: 'valid', expiresAt: end } : { life: 'expired', expiredAt: end } }
  const bar = BAR_MS[(st.timeframe || '').slice(0, 3).trim()] || BAR_MS[st.timeframe] || 4 * 36e5;
  if (crypto) { const end = pub + bar; return nowMs < end ? { life: 'valid', expiresAt: end } : { life: 'expired', expiredAt: end } }
  const m = market(nowMs, 'stock');
  if (!m.known) return { life: 'candidate', reason: 'calendar-ended' };
  // intraday rules: the alert price is the candle close; outside the session nobody can fill near it
  const cur = currentSession(pub), end = cur ? Math.min(pub + bar, cur.close) : null;
  if (end && nowMs < end) return { life: 'valid', expiresAt: end };
  if (!cur) { const s = nextSession(pub); if (s && nowMs < s.open) return { life: 'scheduled', opensAt: s.open, expiresAt: s.open + bar }; if (s && nowMs < s.open + bar) return { life: 'valid', expiresAt: s.open + bar } }
  return { life: 'expired', expiredAt: end || pub + bar };
}
// user state for a signal key: following | simulated | manual | broker | skipped | unrecorded
function userState(pid, POS, SKIP, PRACTICE) {
  if (POS && POS[pid]) return POS[pid].broker ? 'broker-confirmed' : 'manual';
  if (PRACTICE && PRACTICE[pid]) return 'simulated'; if (SKIP && SKIP[pid]) return 'skipped'; return 'unrecorded';
}
// Today priority: 1 unresolved exits for recorded positions + critical data warnings, 2 material changes, 3 one eligible idea or a waiting state
function today(m) {
  const out = { exits: m.exits || [], warnings: [], changes: m.changes || [], idea: null, waiting: null, headline: null };
  const h = m.health || { st: 'unknown' };
  if (['stale', 'unavailable', 'unknown', 'partial'].includes(h.st)) out.warnings.push({ key: 'w_data_' + h.st, asOf: h.asOf, coverage: h.coverage });
  const fresh = !out.warnings.length;
  const ideas = (m.ideas || []).filter(i => i.life === 'valid' || i.life === 'scheduled');
  if (fresh && ideas.length) out.idea = ideas.find(i => i.life === 'valid') || ideas[0];
  if (out.exits.length) out.headline = out.exits.length === 1 ? { key: 'h_exit1', t: out.exits[0].symbol } : { key: 'h_exitN', n: out.exits.length };
  else if (!fresh) out.headline = { key: 'h_data' };
  else if (out.idea) out.headline = out.idea.life === 'scheduled' ? { key: 'h_wait_open', t: out.idea.symbol, at: out.idea.opensAt } : { key: 'h_idea', t: out.idea.symbol, until: out.idea.expiresAt };
  else out.headline = m.nextCheck ? { key: 'h_none_next', at: m.nextCheck } : { key: 'h_none' };
  // ideas never replace an exit; a feed problem never says "no opportunities"
  if (!fresh) out.idea = null;
  return out;
}

/* ---------------- Money: size, scenario, costs ---------------- */
// Exactly one multiplication; no rounding up. regimeFactor is the only reduction.
function sizing(capital, pct, regimeFactor) {
  const c = D(capital), p = D(pct), f = D(regimeFactor == null ? 1 : regimeFactor);
  if (c.sign() <= 0 || p.sign() <= 0) return null;
  const base = c.mul(p), amt = base.mul(f).round(2);
  return { base: base.round(2), amount: amt, reduced: f.cmp(1) < 0, factor: f };
}
// account-currency exposure A, entry E, exit X, constant FX, before costs
function scenario(A, E, X) { const a = D(A), e = D(E), x = D(X); if (e.sign() <= 0) return null; const ch = a.mul(x.div(e).sub(1)); return { change: ch.round(2), pct: x.div(e).sub(1).mul(100).round(2) } }
// fee schedule {min, pct, cur} per side; returns null when unknown
function fee(sched, value) { if (!sched || sched.min == null || sched.pct == null) return null; const v = D(value); return D(sched.min).max(v.mul(D(sched.pct).div(100))).round(2) }
/* Cost and feasibility check before any hypothetical position.
 * i: {amount, accountCur, quoteCur, entry, exits:[...], fx:{rate, at}, fees:{min,pct,cur}|null, fractional:true|false|null, equity}
 * returns {ok, problems[], qty, wholeQty, notional, costs, scenarios[]} */
function costCheck(i) {
  const out = { problems: [], scenarios: [] };
  if (!(i && i.amount != null && D(i.amount).sign() > 0)) { out.problems.push('no_amount'); return out }
  if (i.entry == null || !(Number(i.entry) > 0)) { out.problems.push('no_price'); return out }
  const A = D(i.amount), E = D(i.entry);
  const sameCur = i.accountCur && i.quoteCur && i.accountCur === i.quoteCur;
  const fx = sameCur ? D(1) : i.fx && i.fx.rate != null && Number(i.fx.rate) > 0 ? D(i.fx.rate) : null;   // account units per 1 quote unit
  if (!i.accountCur || /^kr$/i.test(i.accountCur)) out.problems.push('currency_unclear');
  if (!fx) out.problems.push('fx_unknown');
  out.fxAt = i.fx && i.fx.at || null;
  if (fx) {
    const sharePx = E.mul(fx); out.sharePx = sharePx.round(2);
    out.wholeQty = A.div(sharePx).floor();
    if (out.wholeQty.isZero()) out.problems.push('below_one_share');
    if (i.fractional === true) { out.qty = A.div(sharePx); out.mode = 'fractional' }
    else if (i.fractional === false) { out.qty = out.wholeQty; out.mode = 'whole' }
    else { out.qty = null; out.mode = 'unknown'; out.problems.push('fractional_unknown') }
  }
  const f1 = fee(i.fees, A);
  if (f1 == null) out.problems.push('costs_unknown');
  const eq = i.equity != null ? D(i.equity) : null;
  for (const X of (i.exits || [])) {
    const sc = scenario(A, E, X.px); if (!sc) continue;
    const exitVal = A.add(sc.change), f2 = fee(i.fees, exitVal);
    const row = { label: X.label, px: D(X.px), change: sc.change, pct: sc.pct, eqPct: eq && eq.sign() > 0 ? sc.change.div(eq).mul(100).round(2) : null };
    if (f1 != null && f2 != null) { row.fees = f1.add(f2); row.net = sc.change.sub(row.fees).round(2) } else row.net = null;
    out.scenarios.push(row);
  }
  if (f1 != null) { const up = out.scenarios.filter(s => s.change.sign() > 0); if (up.length && up.every(s => s.net.sign() <= 0)) out.problems.push('costs_exceed_move') }
  out.ok = !out.problems.some(p => ['no_amount', 'no_price', 'below_one_share'].includes(p));
  return out;
}

/* ---------------- Copy ---------------- */
const STR = {
  en: {
    stop_unknown: 'Stop policy unknown for this rule.', stop_none: 'This rule does not use a stop-loss.', stop_suggested: 'Suggested stop level {p}. Not placed by WOLF.',
    stop_alert: 'Local price alert at {p}. This is not an order.', stop_manual: 'Stop order reported by you at {p}. WOLF cannot see your broker.', stop_broker: 'Stop order confirmed by your broker at {p}.',
    no_order: 'No order or stop has been placed by WOLF.', loss_at: 'Loss if filled at this level. The actual loss may be larger.',
    wait_open: 'Wait for the open.', none_next: 'No new setups. Next check at {t}.', none: 'No new setups right now.', delayed: 'Price data is delayed. Last quote at {t}.',
    data_stale: 'Price data is stale. Last verified quote at {t}. New ideas are paused until fresh data arrives.', data_unavailable: 'Price data is unavailable. Open positions and exits stay visible below.',
    data_unknown: 'Data status unknown. New ideas are paused.', data_partial: 'Partial scan: {p}% of symbols were checked.',
    expired: 'This entry window has closed.', review: 'Review idea', practice: 'Try with practice money', log_buy: 'Log a purchase made at your broker',
    exits_n: '{n} positions need review.', exit_1: '{t}: the exit condition of the rule is met. Review your position.', all_alerts: 'See all alerts, including losses',
    recorded: 'Recorded by you', practice_tag: 'Practice', reduced_incl: '{a} in this example, reduction already included',
    costs_unknown: 'Costs unknown', below_one: 'Budget below one whole share', fx_unknown: 'Exchange rate unknown', currency_unclear: 'Choose the currency of your account (NOK, SEK, DKK, EUR or USD).',
    costs_exceed: 'Costs are larger than the illustrated move. You can practise or skip this idea.', frac_unknown: 'Fractional shares: not verified for your broker.',
    why: 'Why this appeared', costs: 'Costs and downside', cancels: 'What cancels this?', history: 'History of this rule', evidence: 'Evidence',
    ev_unavail: 'Evidence unavailable', ev_insufficient: 'Not enough data yet', research_only: 'Research only. Not part of the simple journey.',
    broker_h: 'Choose a broker shortcut', broker_sub: 'A shortcut opens your broker app or website on the right symbol. WOLF never sees your account, never asks for your password and never places orders.',
    copy_open: 'Copy symbol and open {b}', copy_manual: 'Copy the symbol by hand', real_off: 'Sending real orders is turned off in this version.',
    dismiss: 'Dismiss idea', undo: 'Undo', next_check: 'Next scheduled check', calendar_end: 'Market calendar not loaded for this date.',
    stars_note: 'Stars rank the rules by their historical test. They are not a probability.', hist_avg: 'Average past result (historical simulation, not a target)',
    ref_moving: 'Moving reference (EMA 20 today). The rule sells after the first close above it, so the exit price is not fixed.',
    weekly_h: 'This week', weekly_quiet: 'A quiet week: no new signals. That is a normal outcome.', install_menu: 'Install as an app', close: 'Close'
  },
  nb: {
    stop_unknown: 'Stopp-regelen for denne strategien er ukjent.', stop_none: 'Denne strategien bruker ikke stop-loss.', stop_suggested: 'Foreslått stoppnivå {p}. Ikke lagt inn av WOLF.',
    stop_alert: 'Lokalt kursvarsel på {p}. Dette er ikke en ordre.', stop_manual: 'Stoppordre registrert av deg på {p}. WOLF ser ikke kontoen din.', stop_broker: 'Stoppordre bekreftet av megleren på {p}.',
    no_order: 'WOLF har ikke lagt inn noen ordre eller stoppordre.', loss_at: 'Beregnet tap ved salg på dette nivået. Det faktiske tapet kan bli større.',
    wait_open: 'Vent til markedet åpner.', none_next: 'Ingen nye signaler. Neste sjekk kl. {t}.', none: 'Ingen nye signaler akkurat nå.', delayed: 'Kursene er forsinket. Siste kurs kl. {t}.',
    data_stale: 'Kursene er utdaterte. Siste bekreftede kurs kl. {t}. Nye ideer er satt på pause til ferske data kommer.', data_unavailable: 'Kursdata er utilgjengelige. Åpne posisjoner og salgssignaler vises fortsatt nedenfor.',
    data_unknown: 'Ukjent datastatus. Nye ideer er satt på pause.', data_partial: 'Delvis skanning: {p} % av symbolene ble sjekket.',
    expired: 'Tidsvinduet for kjøp er utløpt.', review: 'Se detaljer', practice: 'Prøv med fiktive penger', log_buy: 'Registrer et kjøp du har gjort hos megleren',
    exits_n: '{n} posisjoner bør gjennomgås.', exit_1: '{t}: salgsbetingelsen i regelen er oppfylt. Gå gjennom posisjonen din.', all_alerts: 'Se alle varsler, også de som endte med tap',
    recorded: 'Registrert av deg', practice_tag: 'Øving', reduced_incl: '{a} i dette eksempelet, reduksjonen er allerede tatt med',
    costs_unknown: 'Kostnader ukjent', below_one: 'Beløpet er lavere enn prisen på én hel aksje', fx_unknown: 'Valutakurs ukjent', currency_unclear: 'Velg valutaen på kontoen din (NOK, SEK, DKK, EUR eller USD).',
    costs_exceed: 'Kostnadene er større enn kursbevegelsen i eksempelet. Du kan øve eller hoppe over ideen.', frac_unknown: 'Brøkdelsaksjer: ikke bekreftet for din megler.',
    why: 'Hvorfor dette vises', costs: 'Kostnader og nedside', cancels: 'Hva avlyser dette?', history: 'Historikken til regelen', evidence: 'Dokumentasjon',
    ev_unavail: 'Dokumentasjon ikke tilgjengelig', ev_insufficient: 'Ikke nok data ennå', research_only: 'Kun analyse. Ikke en del av den enkle veiledningen.',
    broker_h: 'Velg en snarvei til megleren', broker_sub: 'En snarvei åpner meglerappen eller nettsiden på riktig symbol. WOLF ser aldri kontoen din, ber aldri om passord og legger aldri inn ordre.',
    copy_open: 'Kopier symbolet og åpne {b}', copy_manual: 'Kopier symbolet manuelt', real_off: 'Ekte ordre er slått av i denne versjonen.',
    dismiss: 'Avvis ideen', undo: 'Angre', next_check: 'Neste planlagte sjekk', calendar_end: 'Børskalenderen er ikke lastet for denne datoen.',
    stars_note: 'Stjernene rangerer reglene etter historisk test. De er ikke en sannsynlighet.', hist_avg: 'Gjennomsnittlig historisk resultat (simulering, ikke et kursmål)',
    ref_moving: 'Bevegelig referanse (EMA 20 i dag). Regelen selger etter første sluttkurs over den, så salgskursen er ikke fast.',
    weekly_h: 'Denne uken', weekly_quiet: 'En rolig uke: ingen nye signaler. Det er et normalt utfall.', install_menu: 'Installer som app', close: 'Lukk'
  },
  fa: {
    stop_unknown: 'قانون حد ضرر این استراتژی مشخص نیست.', stop_none: 'این استراتژی حد ضرر ندارد.', stop_suggested: 'سطح پیشنهادی حد ضرر {p}. WOLF آن را ثبت نکرده است.',
    stop_alert: 'هشدار قیمت محلی روی {p}. این سفارش نیست.', stop_manual: 'حد ضرری که خودتان در {p} گزارش کرده‌اید. WOLF حساب شما را نمی‌بیند.', stop_broker: 'حد ضرر تأییدشده توسط کارگزار در {p}.',
    no_order: 'WOLF هیچ سفارش یا حد ضرری ثبت نکرده است.', loss_at: 'زیان در صورت فروش در این سطح. زیان واقعی می‌تواند بیشتر باشد.',
    wait_open: 'تا باز شدن بازار صبر کنید.', none_next: 'سیگنال تازه‌ای نیست. بررسی بعدی ساعت {t}.', none: 'فعلاً سیگنال تازه‌ای نیست.', delayed: 'قیمت‌ها با تأخیرند. آخرین قیمت ساعت {t}.',
    data_stale: 'قیمت‌ها قدیمی‌اند. آخرین قیمت تأییدشده ساعت {t}. تا رسیدن دادهٔ تازه ایدهٔ جدید نشان داده نمی‌شود.', data_unavailable: 'دادهٔ قیمت در دسترس نیست. موقعیت‌های باز و هشدارهای فروش پایین‌تر دیده می‌شوند.',
    data_unknown: 'وضعیت داده نامعلوم است. ایدهٔ جدید نشان داده نمی‌شود.', data_partial: 'بررسی ناقص: {p}٪ نمادها بررسی شدند.',
    expired: 'مهلت خرید این ایده تمام شده است.', review: 'دیدن جزئیات', practice: 'امتحان با پول تمرینی', log_buy: 'ثبت خریدی که نزد کارگزار انجام داده‌اید',
    exits_n: '{n} موقعیت نیاز به بررسی دارد.', exit_1: '{t}: شرط فروش قانون برقرار شده است. موقعیت خود را بررسی کنید.', all_alerts: 'همهٔ هشدارها، از جمله زیان‌ها',
    recorded: 'ثبت‌شده توسط شما', practice_tag: 'تمرینی', reduced_incl: '{a} در این مثال، کاهش از قبل حساب شده است',
    costs_unknown: 'هزینه‌ها نامعلوم', below_one: 'مبلغ کمتر از قیمت یک سهم کامل است', fx_unknown: 'نرخ ارز نامعلوم', currency_unclear: 'ارز حساب خود را انتخاب کنید (NOK، SEK، DKK، EUR یا USD).',
    costs_exceed: 'هزینه‌ها از حرکت قیمت در این مثال بیشترند. می‌توانید تمرین کنید یا از این ایده بگذرید.', frac_unknown: 'سهم کسری: برای کارگزار شما تأیید نشده است.',
    why: 'چرا این آمد', costs: 'هزینه و ریسک', cancels: 'چه چیزی این را لغو می‌کند؟', history: 'تاریخچهٔ این قانون', evidence: 'شواهد',
    ev_unavail: 'شواهد در دسترس نیست', ev_insufficient: 'هنوز دادهٔ کافی نیست', research_only: 'فقط برای تحقیق. جزو مسیر ساده نیست.',
    broker_h: 'انتخاب میان‌بر کارگزار', broker_sub: 'میان‌بر، اپ یا سایت کارگزار را روی همان نماد باز می‌کند. WOLF حساب شما را نمی‌بیند، رمز نمی‌خواهد و سفارش ثبت نمی‌کند.',
    copy_open: 'کپی نماد و باز کردن {b}', copy_manual: 'کپی دستی نماد', real_off: 'ارسال سفارش واقعی در این نسخه خاموش است.',
    dismiss: 'کنار گذاشتن ایده', undo: 'برگرداندن', next_check: 'بررسی برنامه‌ریزی‌شدهٔ بعدی', calendar_end: 'تقویم بازار برای این تاریخ بارگذاری نشده است.',
    stars_note: 'ستاره‌ها قانون‌ها را بر اساس آزمون تاریخی رتبه می‌دهند. احتمال نیستند.', hist_avg: 'میانگین نتیجهٔ گذشته (شبیه‌سازی تاریخی، نه هدف قیمت)',
    ref_moving: 'مرجع متحرک (امروز EMA 20). قانون پس از اولین بسته‌شدن بالای آن می‌فروشد، پس قیمت خروج ثابت نیست.',
    weekly_h: 'این هفته', weekly_quiet: 'هفته‌ای آرام: سیگنال تازه‌ای نبود. این نتیجه‌ای عادی است.', install_menu: 'نصب به‌صورت اپ', close: 'بستن'
  }
};
function t(key, vars, lang) { let s = (STR[lang] || STR.en)[key]; if (s == null) s = STR.en[key]; if (s == null) return key; for (const k in (vars || {})) s = s.split('{' + k + '}').join(vars[k]); return s }
// money formatting: ISO currency, locale aware, tabular. Never shows a bare "kr".
function money(x, cur, lang) { const n = D(x).toNumber(); if (!cur || /^kr$/i.test(cur)) return D(x).toFixed(2) + ' (currency?)'; try { return new Intl.NumberFormat(lang === 'nb' ? 'nb-NO' : 'en-GB', { style: 'currency', currency: cur, currencyDisplay: 'code', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) } catch (e) { return D(x).toFixed(2) + ' ' + cur } }
const LEGACY_CUR = { '$': 'USD', '€': 'EUR', 'kr': null };   // "kr" is NOK, SEK or DKK: ask, never guess

return { D, Dec, NYSE_HOLIDAYS, NYSE_EARLY, CAL_END, zoned, ymdOf, isTradingDay, sessionOf, nextSession, currentSession, market, fmtTime,
  setRegistry, strategies, strategyById, strategyFor, versionAt, stopFacts, beginnerEligible,
  logicalId, reconcile, idemKey, Ledger, dataHealth, signalLife, userState, today,
  sizing, scenario, fee, costCheck, STR, t, money, LEGACY_CUR };
});
