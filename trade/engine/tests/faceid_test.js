// Face ID / passkey sign-in end to end: real gate.js (server) + trade/gate.js (client) + a virtual platform authenticator (Chromium CDP).
// Run: NODE_PATH=... node faceid_test.js   (needs ws? no)   The page is served on https://wolf.test (gate on), the server API is bridged to a local http server.
const pw=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wolffid-'));process.env.GATE_FILE=path.join(tmp,'gate.json');
const gate=require('../../../server/gate.js');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const srv=http.createServer((q,s)=>{const u=new URL(q.url,'http://x');if(!gate.handle(q,s,u)){s.statusCode=404;s.end()}}).listen(0);await new Promise(r=>srv.on('listening',r));const PORT=srv.address().port;
const b=await pw.chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:800}});const p=await ctx.newPage();
const cdp=await ctx.newCDPSession(p);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
const ORIGIN='https://wolf.test';
await p.route('https://vps-ac631ce1.vps.ovh.net/**',async r=>{const q=r.request(),u=new URL(q.url());const h={origin:ORIGIN,'content-type':'application/json'};if(q.headers().authorization)h.authorization=q.headers().authorization;
  const x=await fetch('http://127.0.0.1:'+PORT+u.pathname,{method:q.method(),headers:h,body:q.method()==='POST'?q.postData():undefined});await r.fulfill({status:x.status,body:await x.text(),headers:{'content-type':'application/json','access-control-allow-origin':ORIGIN,'access-control-allow-headers':'*'}})});
await p.route(ORIGIN+'/**',r=>{const u=new URL(r.request().url());if(u.pathname==='/gate.js')return r.fulfill({body:fs.readFileSync(path.join(__dirname,'../../gate.js'),'utf8'),contentType:'text/javascript'});r.fulfill({body:'<!doctype html><html><head><meta charset=utf-8><script src="/gate.js"></script></head><body><div id=app>APP OPEN</div></body></html>',contentType:'text/html'})});
let dl=[];p.on('dialog',d=>{dl.push(d.message());d.accept()});
const code=gate.makeInvite('Wife','user').code;
await p.goto(ORIGIN+'/');await p.waitForSelector('#wgC',{timeout:15000});
ok(await p.locator('#wgF').count()===1,'lock screen offers Face ID sign-in button');
await p.fill('#wgC',code);await p.click('#wgJ');
await p.waitForFunction(()=>document.getElementById('app')&&!document.getElementById('wgate'),null,{timeout:20000}).catch(()=>{});
ok(dl.some(m=>/Face ID/.test(m)),'after the first code the phone is offered Face ID next time');
const st=JSON.parse(fs.readFileSync(process.env.GATE_FILE,'utf8'));
ok((st.passkeys||[]).length===1&&!JSON.stringify(st.passkeys).includes('"d"'),'passkey stored on the server (public key only)');
ok(await p.evaluate(()=>document.body.innerText.includes('APP OPEN')&&!document.getElementById('wgate')),'app is open after the first code');
// storage wiped (Safari 7-day cleanup)
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear()});await p.reload();await p.waitForSelector('#wgF',{timeout:15000});
ok(true,'after wiping storage the lock screen shows again');
await p.click('#wgF');
await p.waitForFunction(()=>!document.getElementById('wgate'),null,{timeout:20000}).catch(()=>{});
ok(await p.evaluate(()=>document.body.innerText.includes('APP OPEN')&&!document.getElementById('wgate')),'Face ID alone signs the phone back in (no code)');
const st2=JSON.parse(fs.readFileSync(process.env.GATE_FILE,'utf8'));ok(st2.devices.length>=2&&st2.devices.every(d=>d.name==='Wife'&&d.role==='user'),'new device record: same person, same role');
// owner takes the first phone back -> Face ID dead
const orig=st2.devices.find(d=>!d.pk);const og=gate.makeInvite('Owner','owner').code,[,ow]=gate.join(og,'op','9.9.9.9');gate.ownerApi(gate.deviceByToken(ow.token),'revoke',{id:orig.id});
await p.evaluate(()=>{localStorage.clear()});await p.reload();await p.waitForSelector('#wgF',{timeout:15000});await p.click('#wgF');await p.waitForTimeout(2500);
ok(await p.evaluate(()=>!!document.getElementById('wgate')&&/Face ID|code/i.test(document.getElementById('wgE').textContent)),'after the owner takes access back, Face ID sign-in is refused');
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});console.log('face id: '+P+' passed, '+F+' failed');process.exit(F?1:0)})().catch(e=>{console.log('ERROR',e);process.exit(1)});
