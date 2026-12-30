// The app opens from the phone itself, updates as one whole, and still opens without a line. Real service worker, local server.
const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright');const S=ms=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html','.json':'application/json','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};const DR=process.env.WOLF_TEST_DATA||path.join(__dirname,'fixture');
let P=0,F=0;const ok=(c,m,x)=>{if(c)P++;else{F++;console.log('FAIL',m,x===undefined?'':x)}};
const H0=fs.readFileSync(path.join(WOLF_ROOT,'trade/index.html'),'utf8'),B0=/const BUILD='(\d+)'/.exec(H0)[1];
let build=B0,down=false,slow=0,broken='',log=[];
const srv=http.createServer(async(q,r)=>{if(down){q.socket.destroy();return}const full=q.url;let u=decodeURIComponent(q.url.split('?')[0]).replace(/^\/wolf\//,'');if(u.endsWith('/'))u+='index.html';log.push(full);
  if(u==='trade/version.json'){r.writeHead(200,{'Content-Type':'application/json'});return r.end(JSON.stringify({v:build}))}
  if(broken&&u.endsWith(broken)){r.writeHead(500);return r.end()}
  const f=path.join(/^(trade\/)?data\//.test(u)?DR:WOLF_ROOT,u);if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}
  let b=fs.readFileSync(f);if(u==='trade/index.html'){if(slow)await S(slow);b=Buffer.from(H0.replace("const BUILD='"+B0+"'","const BUILD='"+build+"'"))}
  const et='"'+u+build+'"';if(q.headers['if-none-match']===et){r.writeHead(304,{ETag:et});return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'text/plain',ETag:et,'Cache-Control':'max-age=0'});r.end(b)});
(async()=>{await new Promise(r=>srv.listen(0,r));const U=`http://localhost:${srv.address().port}/wolf/trade/`,b=await chromium.launch(),c=await b.newContext({viewport:{width:390,height:844}});
  await c.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')});
  await c.route(/^https:/,r=>r.request().url().includes('/gate/me')?r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"role":"user","name":"T","id":"t"}',headers:{'access-control-allow-origin':'*'}}):r.abort());
  const open=async(x='',w=2500)=>{const p=await c.newPage();const t=Date.now();await p.goto(U+x,{waitUntil:'commit',timeout:15000});p.t0=Date.now()-t;await S(w);return p};
  const info=p=>p.evaluate(()=>({b:BUILD,js:[...document.scripts].map(s=>s.src).filter(s=>/moon\.js/.test(s))[0],ml:document.documentElement.classList.contains('ml'),txt:document.body.innerText.length,q:location.search}));
  let p=await open('',5000);const keys=await p.evaluate(async()=>{const o=[];for(const k of await caches.keys())if(k!=='wt-pend')for(const r of await (await caches.open(k)).keys())o.push(r.url.split('/wolf/trade/')[1]);return o});
  const need=await p.evaluate(()=>[...document.scripts].map(s=>s.src).concat([...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.href)).filter(s=>s.startsWith(location.origin)).map(s=>s.split('/wolf/trade/')[1]));
  const miss=[...need,''].filter(x=>!keys.includes(x));ok(!miss.length&&need.length>10,'every script and style the page uses is kept on the phone',miss);ok(!keys.some(k=>/^index\.html/.test(k)),'the page is kept once, not twice');await p.close();
  slow=6000;log=[];p=await open('',1500);let i=await info(p);ok(p.t0<1500&&i.txt>200,'a server that needs 6 s for the page does not hold the app back',[p.t0,i.txt]);ok(log.some(x=>/^\/wolf\/trade\/data\/elc\.json/.test(x)),'the signals still come from the network at every start');await S(6000);await p.close();slow=0;
  build='1999999999';p=await open('',5000);i=await info(p);ok(i.b===build&&/v=1999999999/.test(i.js),'a new version is on the screen within seconds, page and scripts of the same version',i);await p.close();
  log=[];p=await open('',2500);i=await info(p);ok(i.b===build&&!i.q&&/v=1999999999/.test(i.js),'the next start comes from the phone in the new version',i);await p.close();
  build='2000000000';broken='moon.js';p=await open('',4000);await p.close();broken='';down=true;p=await open('',2500);i=await info(p);ok(i.ml&&/v=(1999999999|2000000000)/.test(i.js)&&i.js.includes(i.b),'an update that broke half-way leaves a whole app',i);await p.close();
  p=await open('',9500);{const h=await p.evaluate(()=>{const m=document.getElementById('mth');return m?m.innerText:''});ok(/WOLF tries again by itself|tries again by itself/.test(h)&&!/Nothing to|^Buy/.test(h),'without a line the saved copy is never shown as today\'s answer',h);down=false;await S(21000);const z=await p.evaluate(()=>[!!document.querySelector('#mth .wtR'),document.getElementById('mth').innerText,typeof tdMiss==='function'&&tdMiss().join()]);ok(!z[0],'when the line is back the answer comes by itself',z);down=true}await p.close();
  for(const x of ['#NVDA','?buy=NVDA%7C4h%7Cx','?radar=1','index.html','?v=1799&r=1']){p=await c.newPage();let e='';await p.goto(U+x,{timeout:9000}).catch(z=>e=z.message.split('\n')[0]);await S(1500);ok(!e&&await p.evaluate(()=>document.documentElement.classList.contains('ml')&&document.body.innerText.length>150).catch(()=>false),'opens without a line: '+x,e);await p.close()}
  down=false;log=[];p=await c.newPage();const r=await p.goto(U+'manifest.json');ok(r&&/"name"/.test(await r.text()),'another address in the folder is not answered with the app');await p.close();
  console.log(`sw shell: ${P} passed, ${F} failed`);await b.close();srv.close();process.exit(F?1:0)})();
