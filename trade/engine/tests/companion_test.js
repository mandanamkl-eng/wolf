// The Decision companion page (companion.html): facts before a buy, the promise, the line being reached, the ledger. Made-up prices served to the page; no network.
// run: node companion_test.js [SHOTS_DIR]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..','..'),SHOTS=process.argv[2];let px=138.11;
const fake={'/gate.js':()=>'','/data/elc.json':()=>({at:'2026-12-23T12:00:00Z',items:{NVDA:{px:138.11}}}),'/data/px.json':()=>({at:'2026-12-23T12:05:00Z',px:{NVDA:px}}),'/data/company.json':()=>({co:{NVDA:{next:'2027-02-24'}}})};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(fake[u]){const v=fake[u]();r.writeHead(200,{'content-type':u.endsWith('.js')?'text/javascript':'application/json'});return r.end(typeof v==='string'?v:JSON.stringify(v))}
  const f=path.join(ROOT,path.normalize(u));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}`;
  const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),c=await b.newContext({viewport:{width:390,height:844},permissions:['microphone']}),p=await c.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&err.push(m.text()));p.on('dialog',d=>d.accept());
  const text=s=>p.locator(s).innerText(),shot=n=>SHOTS&&p.screenshot({path:`${SHOTS}/${n}.png`,fullPage:true});
  await p.goto(base+'/companion.html?t=NVDA');
  await p.fill('#amt','2000');await p.click('#look');await p.waitForSelector('#seal');
  let f=await text('#facts');assert(f.includes('$138.11'),'price');assert(f.includes('than 9%')&&f.includes('$180'),'past fall from past/NVDA.json: '+f);assert(f.includes('2027-02-24'),'earnings');assert(f.includes('not known'),'share unknown with no open trades');
  await p.fill('#lvl','150');await p.click('#seal');assert((await text('#msg2')).includes('below'),'a line above the price is refused');
  await p.fill('#lvl','128');await p.fill('#words','I sell. <b>No hoping.</b>');await p.click('#rec');await p.waitForTimeout(900);await p.click('#rec');await p.waitForFunction(()=>document.querySelector('#msg2').textContent.includes('saved'));
  await shot('1-before');await p.click('#seal');await p.waitForSelector('#open .card');
  assert((await text('#open')).includes('<b>No hoping.</b>'),'words shown as text, not as HTML');
  await p.click('[data-a=test]');await shot('2-rehearsal');assert(!(await p.$('#sold')),'rehearsal records nothing');await p.click('#shut');
  px=126;await p.reload();await p.waitForSelector('[data-a=hit]');await p.click('[data-a=hit]');await p.click('#hear');await shot('3-howl');
  await p.click('#sold');await p.fill('#sp','127.5');await p.click('#ok');await p.waitForSelector('#ledger .row');
  px=120;await p.reload();await p.waitForSelector('#ledger .row');let l=await text('#ledger');
  assert(l.includes('1 of 1')&&l.includes('$109')&&l.includes('▲'),'kept: (127.5-120)*2000/138.11 = $109: '+l);
  px=140;await p.reload();await p.waitForSelector('#ledger .row');l=await text('#ledger');assert(l.includes('Holding would have been')&&l.includes('$181'),'kept and price rose: said honestly: '+l);
  await p.evaluate(()=>localStorage.setItem('wt_lang','fa'));await p.reload();await p.waitForSelector('#ledger .row');assert(!/[\u0600-\u06FF]/.test(await text('body')),'English only, also when the app language is fa');await shot('4-ledger');
  await p.setViewportSize({width:320,height:700});assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=320,'fits 320');
  assert.deepStrictEqual(err,[]);console.log('companion test passed');await b.close();srv.close()})().catch(e=>{console.error(e.message);process.exit(1)});
