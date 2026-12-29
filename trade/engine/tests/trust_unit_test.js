// Unit tests for trade/trust.js (no browser, no network):  node trust_unit_test.js
const T = require('../../trust.js'); const fs = require('fs'); const path = require('path');
T.setRegistry(JSON.parse(fs.readFileSync(path.join(__dirname, '../../strategies.json'), 'utf8')));
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m) } };
const eq = (a, b, m) => ok(String(a) === String(b), m + ' -> got ' + a + ' expected ' + b);
const ms = s => Date.parse(s);

// ---- 09 / 10: EL fixture (20,000 NOK plan, 10%, weak market 1/2, entry 110.03, stop 93.50, ref 114.20)
const s = T.sizing('20000', '0.10', '0.5');
eq(s.amount.toFixed(2), '1000.00', 'size 20,000 x 10% x 0.5 applied exactly once'); ok(s.reduced, 'reduction flagged as already included');
eq(T.sizing('20000', '0.10', '0.5').amount.mul(1).toFixed(2), '1000.00', 'no second halving when re-read');
eq(T.sizing('30', '0.10', 1).amount.toFixed(2), '3.00', 'small budget is not rounded up (old code showed 5)');
const sd = T.scenario('1000', '110.03', '93.50'), su = T.scenario('1000', '110.03', '114.20');
eq(sd.change.toFixed(2), '-150.23', 'loss at stop level'); eq(sd.pct.toFixed(2), '-15.02', 'loss % of exposure');
eq(sd.change.div('20000').mul(100).toFixed(2), '-0.75', 'loss % of equity');
eq(su.change.toFixed(2), '37.90', 'gain at reference'); eq(su.pct.toFixed(2), '3.79', 'gain %');
const sched = { min: '49', pct: '0.2', cur: 'NOK', source: 'Nordnet Mini US (example, verify)' };
const cc = T.costCheck({ amount: '1000', accountCur: 'NOK', quoteCur: 'NOK', entry: '110.03', fractional: true, fees: sched, equity: '20000', exits: [{ label: 'stop', px: '93.50' }, { label: 'ref', px: '114.20' }] });
eq(cc.scenarios[0].fees.toFixed(2), '98.00', 'round trip fees 49 + 49'); eq(cc.scenarios[1].net.toFixed(2), '-60.10', 'higher example is still -60.10 after fees');
ok(cc.problems.includes('costs_exceed_move'), 'costs exceed the illustrated move -> flagged');
eq(cc.scenarios[0].eqPct.toFixed(2), '-0.75', 'equity % in cost check');
// whole shares at hypothetical FX 10 NOK/USD
const wh = T.costCheck({ amount: '1000', accountCur: 'NOK', quoteCur: 'USD', entry: '110.03', fx: { rate: '10', at: '2026-12-14T21:00Z' }, fractional: false, fees: sched, exits: [] });
eq(wh.sharePx.toFixed(2), '1100.30', 'one share costs 1,100.30 NOK'); ok(wh.problems.includes('below_one_share') && !wh.ok, 'budget below one whole share'); eq(wh.qty.toFixed(0), '0', 'zero shares -> no order');
// unknowns fail safe
const uf = T.costCheck({ amount: '1000', accountCur: 'NOK', quoteCur: 'NOK', entry: '110.03', fractional: true, fees: null, exits: [{ px: '114.20' }] });
ok(uf.problems.includes('costs_unknown') && uf.scenarios[0].net === null, 'unknown fee -> "Costs unknown", never zero');
const zp = T.costCheck({ amount: '1000', accountCur: 'NOK', quoteCur: 'NOK', entry: 0, fees: sched });
ok(!zp.ok && zp.problems.includes('no_price'), 'zero price fails safely');
const kr = T.costCheck({ amount: '1000', accountCur: 'kr', quoteCur: 'USD', entry: '110', fees: sched });
ok(kr.problems.includes('currency_unclear') && kr.problems.includes('fx_unknown'), 'bare "kr" is not assumed to be NOK');
const nofx = T.costCheck({ amount: '1000', accountCur: 'NOK', quoteCur: 'USD', entry: '110', fees: sched });
ok(nofx.problems.includes('fx_unknown') && nofx.qty === undefined, 'no FX -> no quantity');
ok(T.costCheck({ amount: '1000', accountCur: 'USD', quoteCur: 'USD', entry: '110', fees: sched }).problems.includes('fractional_unknown'), 'fractional availability not assumed');
eq(T.D('0.1').add('0.2').toFixed(2), '0.30', 'decimal 0.1 + 0.2'); eq(T.D('2.675').round(2).toFixed(2), '2.68', 'half-up rounding');
ok(/NOK/.test(T.money('1000', 'NOK', 'en')) && /\(currency\?\)/.test(T.money('1000', 'kr', 'en')), 'money shows ISO code, never bare kr');

// ---- 02: calendar, after hours, weekend, holiday, early close, DST mismatch, crypto
eq(T.market(ms('2026-12-14T21:42:00Z')).st, 'post', 'Mon 16:42 New York = after hours');
eq(new Date(T.market(ms('2026-12-14T21:42:00Z')).opensAt).toISOString(), '2026-12-15T14:30:00.000Z', 'next open Tue 15:30 Oslo');
eq(new Date(T.market(ms('2026-12-19T12:00:00Z')).opensAt).toISOString(), '2026-12-21T14:30:00.000Z', 'weekend -> Monday open');
eq(new Date(T.market(ms('2026-12-24T19:00:00Z')).opensAt).toISOString(), '2026-12-28T14:30:00.000Z', 'Christmas Eve early close at 13:00 NY, Christmas holiday, opens Monday 28th');
eq(T.market(ms('2026-12-24T17:30:00Z')).st, 'open', 'Dec 24 12:30 NY still open'); eq(T.market(ms('2026-12-24T18:30:00Z')).st, 'post', 'Dec 24 13:30 NY closed (early close)');
eq(T.market(ms('2026-11-26T16:00:00Z')).st, 'closed', 'Thanksgiving closed');
// 9 March 2026: New York already on summer time, Oslo not yet (until 29 March): open is 13:30 UTC = 14:30 Oslo
eq(new Date(T.sessionOf('2026-03-09').open).toISOString(), '2026-03-09T13:30:00.000Z', 'US/Oslo DST mismatch week');
eq(T.fmtTime(T.sessionOf('2026-03-09').open, 'Europe/Oslo', 'en').slice(-5), '14:30', 'shown as 14:30 Oslo in the mismatch week');
eq(T.market(ms('2026-12-19T12:00:00Z'), 'crypto').st, 'open', 'crypto has its own 24/7 schedule');
eq(T.market(ms('2028-01-03T15:00:00Z')).st, 'unknown', 'beyond the loaded calendar -> unknown, not open');

// ---- 02: signal life for the observed after-hours case
const sw = T.strategyFor('m4', 'stock'), s4 = T.strategyFor('4h', 'stock');
eq(sw.id, 'wolf-swing', 'm4 stock = WOLF Swing'); eq(s4.id, 'swing-4h', '4h = Swing 4h, a different rule');
const evrg = T.signalLife({ publishedMs: ms('2026-12-14T21:20:00Z') }, sw, ms('2026-12-14T21:42:00Z'));
eq(evrg.life, 'scheduled', 'EVRG next-open setup after hours = scheduled (wait for the open), not BUY now');
eq(T.signalLife({ publishedMs: ms('2026-12-14T21:20:00Z') }, sw, ms('2026-12-15T15:00:00Z')).life, 'valid', 'valid during the next session');
eq(T.signalLife({ publishedMs: ms('2026-12-14T21:20:00Z') }, sw, ms('2026-12-15T21:30:00Z')).life, 'expired', 'expired after that session');
const sb = T.signalLife({ publishedMs: ms('2026-12-12T21:00:00Z') }, s4, ms('2026-12-14T21:42:00Z'));
eq(sb.life, 'expired', 'a 4h alert from Friday is expired on Monday evening');
eq(T.signalLife({ publishedMs: ms('2026-12-14T18:30:00Z') }, s4, ms('2026-12-14T19:00:00Z')).life, 'valid', '4h alert valid within the session');
eq(T.signalLife({ publishedMs: ms('2026-12-14T21:00:00Z') }, s4, ms('2026-12-14T21:30:00Z')).life, 'scheduled', '4h alert at the close -> scheduled for the next open');

// ---- 03 / 07: stop states have distinct wording
const W = new Set(['stop_unknown', 'stop_none', 'stop_suggested', 'stop_alert', 'stop_manual', 'stop_broker'].map(k => T.t(k, { p: '1' })));
eq(W.size, 6, 'six stop states, six different sentences');
eq(T.stopFacts(T.strategyById('wolf-90'), null).key, 'stop_none', 'WOLF 90 = no stop by design');
eq(T.stopFacts(sw, 93.5).key, 'stop_suggested', 'WOLF Swing = suggested level, not placed');
eq(T.stopFacts(sw, 93.5, { stopReported: true }).key, 'stop_manual', 'user-reported stop is a separate fact');
eq(T.stopFacts(null, null).key, 'stop_unknown', 'unknown strategy -> unknown stop');
ok(!T.beginnerEligible(T.strategyById('wolf-90')) && !T.beginnerEligible(T.strategyById('intense-buy')), 'no-stop rules are research-only in the beginner journey');
ok(T.beginnerEligible(sw), 'WOLF Swing allowed in beginner journey');
ok(!/every.*stop|safety stop on every/i.test(JSON.stringify(T.STR.en)), 'no universal stop claim in the new copy');

// ---- 04: version in force
eq(String(T.versionAt(sw, '2026-12-08').ambiguous), 'v2,v3', '8 Dec close: v2 or v3 (stop added 21:13 UTC, run minute not stored) -> reported as ambiguous');
eq(T.versionAt(sw, '2026-12-08T22:00:00Z').v, 'v3', 'with an exact time the version is exact');
eq(T.versionAt(sw, '2026-12-10').v, 'v4', '10 Dec = v4 (paused under trend)'); eq(T.versionAt(sw, '2026-12-14').v, 'v5', '14 Dec close = v5 (half size)');
ok(/1 new stock trade a day/.test(T.versionAt(sw).caps) && /3 a week/.test(T.versionAt(sw).caps), 'current caps 1/day, 3/week from registry');

// ---- 05 / 03 (acceptance): identity, duplicates, idempotency
const base = { symbol: 'SBUX', strategy: 'swing-4h', version: 'v1', tf: '4h', trigger: '2026-12-11 13:30' };
const rec = T.reconcile([base, Object.assign({}, base), { ...base, symbol: 'ZS' }, { ...base, symbol: 'ZS' }, { ...base, strategy: 'swing-4h-nf' }, { ...base, leg: 'L2' }]);
eq(rec.counts.deliveries, 6, 'six deliveries'); eq(rec.counts.distinct, 4, 'four distinct alerts (2 repeats removed)');
eq(rec.dups.length, 2, 'two repeated reports recorded, not deleted silently');
const sbux = rec.groups.find(g => g.symbol === 'SBUX'); ok(sbux.overlapping && sbux.items.length === 3, 'SBUX: two strategies + a real second leg are grouped, not merged');
eq(rec.counts.variants, 2, 'two model variants counted separately');
const L = new T.Ledger(), ev = { recipient: 'p1', id: T.logicalId(base), transition: 'publish', channel: 'push', symbol: 'SBUX' };
L.apply(ev); L.apply(ev); L.apply(ev); L.apply({ ...ev, transition: 'close', r: -2.1 }); L.apply({ ...ev, transition: 'close', r: -2.1 }); L.apply({ ...ev, transition: 'close', r: -2.1 });
eq(L.rows.length + '/' + L.alerts.length + '/' + L.obs.length, '1/1/1', 'replay x3 -> one row, one alert, one observation');
L.apply({ ...ev, channel: 'email' }); eq(L.alerts.length, 2, 'a different channel is its own delivery but still one row'); eq(L.rows.length, 1, 'still one row');

// ---- 05 / 06: data health and Today priority
const now = ms('2026-12-15T16:00:00Z');
eq(T.dataHealth(now - 60e3, now, { marketOpen: true }).st, 'current', 'fresh'); eq(T.dataHealth(now - 10 * 6e4, now, { marketOpen: true }).st, 'delayed', 'within disclosed delay');
eq(T.dataHealth(now - 90 * 6e4, now, { marketOpen: true }).st, 'stale', 'stale'); eq(T.dataHealth(null, now).st, 'unknown', 'no timestamp = unknown');
eq(T.dataHealth(now - 6e4, now, { failed: true }).st, 'unavailable', 'feed failure'); eq(T.dataHealth(now, now, { coverage: 0.7 }).st, 'partial', 'partial scan');
const td = T.today({ health: { st: 'stale', asOf: now - 5e6 }, exits: [{ symbol: 'PRU' }, { symbol: 'CRBG' }], ideas: [{ symbol: 'EVRG', life: 'valid' }] });
eq(td.headline.key, 'h_exitN', 'two exits -> count headline'); eq(td.exits.length, 2, 'both exits reachable'); ok(td.idea === null, 'feed problem suppresses fresh ideas');
ok(td.warnings[0].key === 'w_data_stale', 'stale warning shown');
const tq = T.today({ health: { st: 'current' }, ideas: [], nextCheck: now + 36e5 }); eq(tq.headline.key, 'h_none_next', 'valid scan, no signals -> next check');
const tn = T.today({ health: { st: 'unavailable' }, ideas: [] }); ok(tn.headline.key === 'h_data' && tn.headline.key !== 'h_none', 'feed failure never says "no opportunities"');
const tw = T.today({ health: { st: 'current' }, ideas: [{ symbol: 'EVRG', life: 'scheduled', opensAt: 1 }, { symbol: 'SBUX', life: 'expired' }] });
eq(tw.headline.key, 'h_wait_open', 'scheduled idea -> wait for the open'); eq(tw.idea.symbol, 'EVRG', 'expired ideas are not offered');

// ---- 13: copy present in three languages
for (const k of Object.keys(T.STR.en)) { ok(T.STR.nb[k], 'nb string ' + k); ok(T.STR.fa[k], 'fa string ' + k) }
eq(T.t('none_next', { t: '15:30' }, 'nb'), 'Ingen nye signaler. Neste sjekk kl. 15:30.', 'Bokmål example from the brief');

console.log(`trust unit: ${P} passed, ${F} failed`); process.exit(F ? 1 : 0);
