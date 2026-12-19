// Test helper (preload): node -r ./_offline.js some_test.js ../../index.html
// Serves https://mandanamkl-eng.github.io/wolf/... from this checkout so browser tests never touch the network,
// and aborts every other outside host (brokers, Yahoo, push servers). A test's own page.route() still wins.
const path=require('path'),fs=require('fs');const pw=require('playwright');
const ROOT=path.resolve(__dirname,'../../..');   // repo root (folder that holds trade/)
// owner, 17 Dec 2026: app data is closed (WOLF server only), so trade/data and data/ are no longer in the repo.
// Tests read a private local copy: WOLF_TEST_DATA=<folder that holds trade/data and data> (e.g. the snapshot in the project files).
const DROOT=process.env.WOLF_TEST_DATA?path.resolve(process.env.WOLF_TEST_DATA):ROOT;
const TYPES={'.html':'text/html','.json':'application/json','.js':'text/javascript','.png':'image/png','.css':'text/css','.md':'text/plain'};
async function wire(ctx){
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/,async r=>{const u=new URL(r.request().url());
    if(u.hostname==='mandanamkl-eng.github.io'&&u.pathname.startsWith('/wolf/')){let p=decodeURIComponent(u.pathname.slice('/wolf/'.length));if(p===''||p.endsWith('/'))p+='index.html';
      const R=/^(trade\/)?data\//.test(p)?DROOT:ROOT,f=path.join(R,p);if(f.startsWith(R)&&fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});return r.fulfill({status:404,body:''})}
    // phone lock (gate.js) in tests: the fake WOLF server says "this phone has access". (Since 19 Dec 2026 a 404 or an error no longer opens the app.)
    if(u.hostname==='vps-ac631ce1.vps.ovh.net'&&u.pathname==='/gate/me')return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"role":"user","name":"Test","id":"test"}',headers:{'access-control-allow-origin':'*'}});
    if(u.hostname==='vps-ac631ce1.vps.ovh.net'&&u.pathname.startsWith('/gate/'))return r.fulfill({status:404,body:'not found',headers:{'access-control-allow-origin':'*'}});
    return r.abort()})}
const L=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async(...a)=>{const b=await L(...a);const nc=b.newContext.bind(b),np=b.newPage.bind(b);
  b.newContext=async(...o)=>{const c=await nc(...o);await wire(c);return c};
  b.newPage=async(...o)=>{const p=await np(...o);await wire(p.context());return p};return b};
