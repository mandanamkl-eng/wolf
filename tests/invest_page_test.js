// The Invest page (root index.html) with small made-up reports: missing data, old price, next-open entry, neutral volume words.
// node tests/invest_page_test.js      (needs playwright)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'); const ROOT = path.resolve(__dirname, '..');
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10); let ok = 0, bad = 0;
const t = (n, c, x) => { c ? ok++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(x).slice(0, 300))) };
function rep(T, over = {}) {
  const wk = Array.from({ length: 60 }, (_, i) => ({ d: day(420 - i * 7), c: 100 + i, hi: 102 + i, lo: 98 + i, v: 1e6 })), c = { p10: 80, p25: 90, p50: 110, p75: 130, p90: 150, n_sep: 9 };
  return Object.assign({ t: T, sym: T, name: T + ' Inc', at: new Date().toISOString(), date: day(0), px: 100, price_date: day(1), mode: 'investable', verdict_code: 'bargain', verdict: 'x', risk_score: 20, risk_codes: [], risk_missing: [], position_pct_of_capital: 8,
    money_per_step_usd: [240, 240, 320], quality: 70, quality_grade: 'B', quality_why: [], warnings: [], crash_count: 0, value: 150, value_how: [], steps: [101, 90, 80], steps_hit: [true, false, false], sell: [225, 300], profile: {}, price: { ath: 160, from_ath_pct: -30, crashes: [], yearly: [] },
    chart: { weekly: wk, zones: [{ lo: 100, hi: 105, k: 'green' }], events: [{ d: wk[5].d, p: 105, ret: -7, vr: 2, k: 'sell' }] }, future: { cone: { '12m': c, '3m': c } },
    trade: { step: { levels: [1, 2, 3], hit: [false, false, false], sell_pct: 8, max_days: 120, win: 90, avg: 5 }, quick: { ok: true }, swing: { ok: false }, panic: { ok: false }, hi20: 120, from_hi20: -17, ma200: 90, rsi2: 5 },
    signals: { rule: 'all', tgt: .03, stop: .1, mx: 10, fill: 'next-open', buys: [], sells: [], n: 0, pending: { d: day(1), p: 100 }, candles: [[day(2), 99, 101, 98, 100], [day(1), 100, 101, 99, 100]] },
    fundamentals: { de: 40, fcf: 1, dilution_pct: 0, beta: 1, n_years: 10, profit_years: 10 } }, over);
}
const legacy = rep('OLDR', { quality_why: ['posfcf', 'lowdebt', 'nodilution'],  fundamentals: { fcf: 1, dilution_pct: 0, beta: 1, n_years: 10, profit_years: 10 } }); delete legacy.risk_missing; delete legacy.price_date; legacy.signals = { ...legacy.signals, fill: undefined, pending: undefined };
const R = { FULL: rep('FULL'), MISS: rep('MISS', { risk_missing: ['debt', 'vol'], position_pct_of_capital: null, money_per_step_usd: [null, null, null] }), STAL: rep('STAL', { price_date: day(9) }), OLDR: legacy };
const items = {}; for (const [k, d] of Object.entries(R)) items[k] = { t: k, name: d.name, px: d.px, mode: d.mode, vc: d.verdict_code, hit: true, at: d.at, pd: d.price_date, q: 'B', step1: 101, risk: 20 };
const idx = { at: new Date().toISOString(), items, shard: Object.fromEntries(Object.keys(R).map(k => [k, 's00.json'])), market: {} };
(async () => {
  const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const j = o => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(o)) };
    if (u === '/data/index.json') return j(idx); if (u === '/data/s00.json') return j(R); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { s.statusCode = 404; return s.end() } s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); s.end(fs.readFileSync(f)) }).listen(0);
  const b = await chromium.launch(), base = 'http://localhost:' + srv.address().port + '/';
  const open = async (T, L) => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(l => { localStorage.setItem('lang', l); localStorage.setItem('more', '1') }, L); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.route(u => !u.href.startsWith(base), r => r.abort());
    await p.goto(base + '#a=' + T); await p.waitForSelector('#out h2', { timeout: 15000 }); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); p.txt = await p.evaluate(() => document.getElementById('out').innerText); p.side = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${T}-${L}.png`, fullPage: false }); return p };
  const J = {}; await Promise.all(['FULL', 'MISS', 'STAL', 'OLDR'].flatMap(T => ['en', 'fa'].map(async L => { J[T + L] = await open(T, L) })));
  for (const [k, p] of Object.entries(J)) t(k + ': no script error, no side scroll, no "null/NaN/undefined"', !p.errs.length && p.side <= 0 && !/\bnull\b|NaN|undefined/.test(p.txt), p.errs + ' ' + p.side + ' ' + (p.txt.match(/.{30}(null|NaN|undefined).{30}/) || ''));
  const { FULLen: F, MISSen: M, STALen: S, OLDRen: O } = J;
  t('complete data: risk number and share of money', /20\/100 → 8%/.test(F.txt) && /% of your money/.test(F.txt), F.txt.slice(0, 900));
  t('missing data: unknown, names what is missing, no share', /unknown/.test(M.txt) && /No data for debt, volatility/.test(M.txt) && !/% of your money/.test(M.txt), M.txt.slice(0, 900));
  t('older report without the field: missing debt still found', /No data for debt/.test(O.txt) && !/% of your money/.test(O.txt), O.txt.slice(0, 900));
  t('older report says it bought at the same close', /bought at the same close that gave the signal, so/.test(O.txt)); t('new report: next-open entry + pending signal', /opening price of the day after/.test(F.txt) && /buy at the next trading day/.test(F.txt));
  t('old price: said clearly, no buy signal, no step reached', /The price is old/i.test(S.txt) && /No buy signal today/.test(S.txt) && !/✅ reached/.test(S.txt) && !/New signal/.test(S.txt), S.txt.slice(0, 900)); t('old price: no order in the step list, no green tick on the trade rule',/place no order/.test(S.txt)&&!/TRADE \+[35]% ✅/.test(S.txt.replace(/\s+/g,' ')),S.txt.slice(0,900));
  t('missing data: no zero, null or invented amount anywhere',!/· 0% of money|x null|~null/.test(M.txt),M.txt.slice(0,900)); t('older report: no "low debt" when the debt number is missing, the other praise stays',!/low debt/.test(O.txt)&&/no share dilution/.test(O.txt),O.txt.slice(0,1500));
  for(const p of [F,M,S,O]){const D=[...new Set([...p.txt.matchAll(/price (?:from|on) (\d{4}-\d\d-\d\d)/g)].map(m=>m[1]))];t('one date for one price',D.length===1,D)} t('fresh price: no such warning', !/The price is old/i.test(F.txt) && /TRADE rule matched/.test(F.txt));
  t('price date is shown', F.txt.includes('price from ' + day(1)) && S.txt.includes(day(9)));
  for (const p of [F, J.FULLfa]) t('volume text claims no buyers or sellers', !/piled in|unloaded|panic-selling|strong-buying|buyer band|باند خریدار|باند فروشنده|وحشت‌زده/.test(p.txt)); t('volume text says what it cannot show', /does not show who bought or who sold/.test(F.txt));
  t('separate periods next to the ranges', /9 separate periods/.test(F.txt)); t('win rate comes from the re-test and names the cost', /win in the re-test; at 1% total cost the average loses/.test(F.txt));
  const list = await F.evaluate(async () => { document.querySelector('[data-m=invest]').click(); await new Promise(r => setTimeout(r, 300)); return document.getElementById('ideas').innerText }); t('"Today" list leaves out the stock with an old price', /FULL/.test(list) && !/STAL/.test(list), list.slice(0, 300));
  const te = await F.evaluate(async () => { document.querySelector('[data-v=te]').click(); await new Promise(r => setTimeout(r, 300)); return document.getElementById('te').innerText }); t('Tests page opens with the three limits', /old crypto numbers did not hold/.test(te) && /overlap/.test(te), te.slice(0, 200));
  t('Tests page shows the re-tested value and crypto numbers', /15\.6/.test(te) && /44\.5/.test(te) && /Any month, no condition/.test(te) && !/196|16\.5|undefined|NaN/.test(te), te);
  await b.close(); srv.close(); console.log(`\ninvest page: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
