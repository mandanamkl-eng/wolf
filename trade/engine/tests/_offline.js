// Test helper (preload): node -r ./_offline.js some_test.js ../../index.html
// Serves https://mandanamkl-eng.github.io/wolf/... from this checkout so browser tests never touch the network,
// and aborts every other outside host (brokers, Yahoo, push servers). A test's own page.route() still wins.
const path=require('path'),fs=require('fs');const pw=require('playwright');
const ROOT=path.resolve(__dirname,'../../..');   // repo root (folder that holds trade/)
const TYPES={'.html':'text/html','.json':'application/json','.js':'text/javascript','.png':'image/png','.css':'text/css','.md':'text/plain'};
async function wire(ctx){
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/,async r=>{const u=new URL(r.request().url());
    if(u.hostname==='mandanamkl-eng.github.io'&&u.pathname.startsWith('/wolf/')){let p=decodeURIComponent(u.pathname.slice('/wolf/'.length));if(p===''||p.endsWith('/'))p+='index.html';
      const f=path.join(ROOT,p);if(f.startsWith(ROOT)&&fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:TYPES[path.extname(f)]||'application/octet-stream'});return r.fulfill({status:404,body:''})}
    if(u.hostname==='vps-ac631ce1.vps.ovh.net'&&u.pathname.startsWith('/gate/'))return r.fulfill({status:404,body:'not found',headers:{'access-control-allow-origin':'*'}});   // phone lock (gate.js) off in tests
    return r.abort()})}
const L=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async(...a)=>{const b=await L(...a);const nc=b.newContext.bind(b),np=b.newPage.bind(b);
  b.newContext=async(...o)=>{const c=await nc(...o);await wire(c);return c};
  b.newPage=async(...o)=>{const p=await np(...o);await wire(p.context());return p};return b};
