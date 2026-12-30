// Test helper (preload): node -r ./_offline.js some_test.js ../../index.html
// Serves https://mandanamkl-eng.github.io/wolf/... from this checkout so browser tests never touch the network,
// and aborts every other outside host (brokers, Yahoo, push servers). A test's own page.route() still wins.
const path=require('path'),fs=require('fs');const pw=require('playwright');
const ROOT=path.resolve(__dirname,'../../..');   // repo root (folder that holds trade/)
// owner, 17 Dec 2026: app data is closed (WOLF server only), so trade/data and data/ are no longer in the repo.
// Where the tests read data from, first match wins:
//   1. WOLF_TEST_DATA=<folder that holds trade/data and data>   (a full private snapshot)
//   2. the checkout itself, when it still holds trade/data/elc.json   (old checkouts)
//   3. tests/fixture: a small committed copy (see fixture/README.md), so CI needs no secrets and no private files
const FIX=path.join(__dirname,'fixture');
const DROOT=process.env.WOLF_TEST_DATA?path.resolve(process.env.WOLF_TEST_DATA):fs.existsSync(path.join(ROOT,'trade/data/elc.json'))?ROOT:FIX;
if(!fs.existsSync(path.join(DROOT,'trade/data/elc.json'))){console.error('_offline.js: no test data in '+DROOT+' (trade/data/elc.json is missing): failed');process.exit(2)}
// WOLF_TEST_LOG=<file>: every data file a test asks for is appended there (used to rebuild the fixture: fixture/build.py)
const LOG=process.env.WOLF_TEST_LOG;const seen=new Set();const logp=(p,hit)=>{if(!LOG||seen.has(p))return;seen.add(p);try{fs.appendFileSync(LOG,(hit?'+ ':'- ')+p+'\n')}catch(e){}};
// a test that dies half-way (missing element, timeout) must end with a clear line and a non-zero exit code
process.on('unhandledRejection',e=>{console.error(e&&e.stack||e);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
// the app page and its service worker, for tests started without arguments
global.WOLF_INDEX=path.join(ROOT,'trade/index.html');global.WOLF_SW=path.join(ROOT,'trade/sw.js');
// Buy-flow fixture (see fixture/flow_rules.js). Judge 23 Dec 2026: every test runs on the REAL page unless it is named in fixture/flow_gate_tests.txt.
// Only those named tests get a copy of the page in which Swing, Crypto and Trend 4h may say BUY NOW, because they check the mechanics of a buy
// (card, stop, ticket, alert tap) and need some signal as their example. WOLF_REAL_GATE=1 switches the copy off for them too.
const FLOWT=fs.readFileSync(path.join(FIX,'flow_gate_tests.txt'),'utf8').split('\n').map(x=>x.trim().split(/\s/)[0]).filter(x=>x&&x[0]!=='#');
const FLOW=!process.env.WOLF_REAL_GATE&&FLOWT.includes(path.basename(process.argv[1]||''));const FR=require('./fixture/flow_rules.js');
if(FLOW){const own=/\.html$/.test(process.argv[2]||''),src=path.resolve(own?process.argv[2]:global.WOLF_INDEX),dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'wolf-flow-')),cp=path.join(dir,'index.html');
  fs.writeFileSync(cp,FR.html(fs.readFileSync(src,'utf8')));global.WOLF_INDEX=cp;if(own)process.argv[2]=cp;global.WOLF_INDEX_REAL=src}
const TYPES={'.html':'text/html','.json':'application/json','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.css':'text/css','.md':'text/plain'};
async function wire(ctx){
  // The Moonlight layout shows one section at a time (moon.js). Tests that read whole pages get every section open;
  // the layout itself is checked by moonlight_test.js, which sets WOLF_ML=1.
  if(!process.env.WOLF_ML)await ctx.addInitScript(()=>{window.mlAll=true});
  // GitHub Pages does not serve names that begin with _ or . : past/_home.json was missing on the live app for 8 days while every test was green (30 Dec 2026). So neither does this one
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/,async r=>{const u=new URL(r.request().url());
    if(u.hostname==='mandanamkl-eng.github.io'&&u.pathname.startsWith('/wolf/')){let p=decodeURIComponent(u.pathname.slice('/wolf/'.length));if(p===''||p.endsWith('/'))p+='index.html';
      const isD=/^(trade\/)?data\//.test(p),R=isD?DROOT:ROOT,f=path.join(R,p),hid=/(^|\/)[_.]/.test(p),hit=!hid&&f.startsWith(R)&&fs.existsSync(f)&&fs.statSync(f).isFile();if(isD)logp(p,hit);if(hit&&FLOW&&p==='trade/index.html')return r.fulfill({body:fs.readFileSync(global.WOLF_INDEX),contentType:'text/html'});if(hit&&FLOW&&/(^|\/)data\/claims\.json$/.test(p))return r.fulfill({body:FR.claims(fs.readFileSync(f,'utf8')),contentType:'application/json'});if(hit)return r.fulfill({body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});return r.fulfill({status:404,body:''})}
    // phone lock (gate.js) in tests: the fake WOLF server says "this phone has access". (Since 19 Dec 2026 a 404 or an error no longer opens the app.)
    if(u.hostname==='vps-ac631ce1.vps.ovh.net'&&u.pathname==='/gate/me')return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"role":"user","name":"Test","id":"test"}',headers:{'access-control-allow-origin':'*'}});
    if(u.hostname==='vps-ac631ce1.vps.ovh.net'&&u.pathname.startsWith('/gate/'))return r.fulfill({status:404,body:'not found',headers:{'access-control-allow-origin':'*'}});   // phone lock (gate.js) off in tests
    return r.abort()});
  // live price sockets (Yahoo, Binance, the WOLF server) never leave the machine either; a test's own page.routeWebSocket() still wins
  if(ctx.routeWebSocket)await ctx.routeWebSocket(/^wss?:\/\/(?!127\.0\.0\.1|localhost)/,ws=>{ws.close({code:1001,reason:'offline test'})})}
// Many tests change a line of the page before they open it, and the browser would refuse a changed script (index.html names its own scripts by fingerprint, tools/csp.js).
// So the rule of the page is off in tests, except in the two that check the rule itself, on the unchanged page.
const RULE=/^(csp|wsec)_test\.js$/.test(path.basename(process.argv[1]||'')),open=o=>RULE||(o[0]&&'bypassCSP' in o[0])?o:[{...(o[0]||{}),bypassCSP:true},...o.slice(1)];
// every browser engine the tests may use (chromium, webkit = Safari engine, firefox) goes through the same offline wiring
for(const eng of ['chromium','webkit','firefox']){const T=pw[eng];if(!T)continue;const L=T.launch.bind(T);
T.launch=async(...a)=>{const b=await L(...a);const nc=b.newContext.bind(b),np=b.newPage.bind(b);
  b.newContext=async(...o)=>{const c=await nc(...open(o));await wire(c);return c};
  b.newPage=async(...o)=>{const p=await np(...open(o));await wire(p.context());return p};return b}}
// the same data files the page gets, for the test script itself: wolfData('trade/data/elc.json')
global.WOLF_ROOT=ROOT;global.wolfData=p=>JSON.parse(fs.readFileSync(path.join(DROOT,p),'utf8'));
// ---- shared set-up for tests that need a BUY the app accepts right now ----
// The app offers a buy only while the signal is inside its entry window, the market is open and prices are fresh (decide() = READY).
// WOLF_T0 is a Thursday, US market open, inside the 30-minute entry window of a WOLF Swing signal dated 16 Dec 2026.
// wolfReady(page,{m4,px}) fixes the page clock there and serves a matching m4.json, a 2-minute-old px.json and an elc.json scanned 10 minutes ago.
global.WOLF_T0=Date.parse('2026-12-17T14:50:00Z');global.WOLF_SIG_D='2026-12-16';
const J=o=>({contentType:'application/json',body:JSON.stringify(o)});
global.wolfSrc=(syms,px,T0=WOLF_T0)=>{let d=new Date(T0);for(;;){const w=d.getUTCDay(),c=Date.parse(d.toISOString().slice(0,10)+'T21:00:00Z');if(w>0&&w<6&&T0>c+6e5)break;d=new Date(d.getTime()-864e5)}
  const day=d.toISOString().slice(0,10),close=Date.parse(day+'T21:00:00Z')/1000;return Object.fromEntries(syms.map(t=>{const v=px[t]||100;return [t,{sym:t,px:v,ch:1,lv:{},ft:{},sig:{},tf:{'5m':{ind:{t:[close-300],c:[v]}},'1d':{ind:{t:[Date.parse(day+'T05:00:00Z')/1000],c:[v]}}}}]}))};
global.wolfReady=async(pg,o={})=>{const T0=o.T0||WOLF_T0;if(o.clock!==false)await pg.clock.install({time:T0});
  if(o.px)await pg.route(/data\/px\.json/,r=>r.fulfill(J({at:new Date(T0-120e3).toISOString().slice(0,19)+'Z',ses:'reg',px:o.px})));
  // since 22 Dec 2026 a BUY needs a second price source (daily close = last 5-minute candle of the last finished session): give every mocked open idea those two candles
  if(o.elc!==false)await pg.route(/data\/elc\.json/,r=>r.fulfill(J(o.elc||{at:new Date(T0-600e3).toISOString(),n:0,items:wolfSrc(Object.keys((o.m4||{}).open||{}),o.px||{},T0)})));
  if(o.m4)await pg.route(/data\/m4\.json/,r=>r.fulfill(J(o.m4)))};
