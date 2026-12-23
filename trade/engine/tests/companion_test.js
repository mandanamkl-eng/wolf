// The Decision companion page (companion.html): facts before a buy, the promise, the line being reached, the ledger. Made-up prices served to the page; no network.
// run: node companion_test.js [SHOTS_DIR]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..','..'),SHOTS=process.argv[2];let px=138.11;
// candles: flat at 100, one fall (low 90, close 91, open 95) at bar 40, then 85 = selling was better; made up on purpose
const K=(n,step,j)=>{const pc=[],pl=[],po=[],tm=[],t0=29958060-step*(n-1);for(let i=0;i<n;i++){pc.push(i<j?100:i===j?91:85);pl.push(i===j?90:pc[i]-.5);po.push(i===j?95:pc[i]);tm.push(t0+i*step)}return {pc,pl,po,tm}};
const cand={'1d':K(100,1440,40),'1w':K(100,10080,40)};
const fake={'/gate.js':()=>'','/data/elc.json':()=>({at:'2026-12-23T12:00:00Z',items:{NVDA:{px:138.11}}}),'/data/px.json':()=>({at:'2026-12-23T12:05:00Z',px:{NVDA:px}}),'/data/c/NVDA.json':()=>cand,'/data/company.json':()=>({co:{NVDA:{next:'2027-02-24'}}})};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(fake[u]){const v=fake[u]();r.writeHead(200,{'content-type':u.endsWith('.js')?'text/javascript':'application/json'});return r.end(typeof v==='string'?v:JSON.stringify(v))}
  const f=path.join(ROOT,path.normalize(u));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}`;
  const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),c=await b.newContext({viewport:{width:390,height:844},permissions:['microphone']}),p=await c.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&err.push(m.text()));p.on('dialog',d=>d.accept());
  const text=s=>p.locator(s).innerText(),shot=n=>SHOTS&&p.screenshot({path:`${SHOTS}/${n}.png`,fullPage:true});
  await p.goto(base+'/companion.html?t=NVDA');
  await p.fill('#amt','2000');await p.click('#look');await p.waitForSelector('#seal');
  let f=await text('#facts');assert(f.includes('$138.11'),'price');assert(f.includes('Since 2005')&&f.includes('than 9%')&&f.includes('$180'),'past fall from past/NVDA.json: '+f);assert(f.includes('2027-02-24'),'earnings');assert(f.includes('not known'),'share unknown with no open trades');
  const lt=await text('#lt');assert(lt.includes('each of 92 weeks')&&lt.includes('4 times')&&lt.includes('itself went −15%')&&lt.includes('Worse 4 times, at worst')&&lt.includes('−$141')&&lt.includes('Not a reason to skip your stop'),'line test with sizes: (85-92.03)/100*2000 = -$141: '+lt);
  await p.click('#live');await p.waitForSelector('#s1',{timeout:9000});assert((await text('#val'))==='$1,841','money at the line: 2000*(127.1/138.11): '+await text('#val'));await shot('2-live-line');
  await p.click('#s2');await p.waitForSelector('#bk',{timeout:9000});const e1=await text('#act');assert(e1.includes('$1,700')&&e1.includes('$1,841')&&e1.includes('This was'),'reveal, both ways: '+e1);await shot('3-live-end');await p.click('#bk');
  assert(await p.evaluate(()=>!localStorage.getItem('wt_word')),'living a fall saves nothing');
  await p.fill('#lvl','60');assert((await text('#lt')).includes('never reached'),'far line');
  await p.fill('#lvl','150');await p.click('#seal');assert((await text('#msg2')).includes('below'),'a line above the price is refused');
  await p.fill('#lvl','128');await p.fill('#words','I sell. <b>No hoping.</b>');await p.click('#rec');await p.waitForTimeout(900);await p.click('#rec');await p.waitForFunction(()=>document.querySelector('#msg2').textContent.includes('saved'));
  await shot('1-before');await p.click('#seal');await p.waitForSelector('#open .card');
  assert((await text('#open')).includes('<b>No hoping.</b>'),'words shown as text, not as HTML');
  const ln=await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_lines')));assert(ln.length===1&&/^L\|NVDA\|[a-z0-9]+$/.test(ln[0].id)&&ln[0].t==='NVDA'&&ln[0].b===138.11&&ln[0].lv===128,'line handed to the app alert list');
  assert((await text('#open')).includes('Turn on the bell'),'bell off is said');await p.evaluate(()=>localStorage.setItem('wt_push','1'));
  await p.click('[data-a=test]');await shot('4-rehearsal');assert(!(await p.$('#sold')),'rehearsal records nothing');await p.click('#shut');
  px=126;await p.reload();await p.waitForSelector('[data-a=hit]');await p.click('[data-a=hit]');await p.click('#hear');await shot('5-howl');
  await p.click('#sold');await p.fill('#sp','127.5');await p.click('#ok');await p.waitForSelector('#ledger .row');assert((await p.evaluate(()=>localStorage.getItem('wt_lines')))==='[]','alert removed after the decision');
  px=120;await p.reload();await p.waitForSelector('#ledger .row');let l=await text('#ledger');
  assert(l.includes('1 of 1')&&l.includes('$109')&&l.includes('28 days left'),'kept: (127.5-120)*2000/138.11 = $109: '+l);
  px=140;await p.reload();await p.waitForSelector('#ledger .row');l=await text('#ledger');assert(l.includes('Staying: $181 better')&&l.includes('$181'),'kept and price rose: said honestly: '+l);
  await p.evaluate(()=>localStorage.setItem('wt_lang','fa'));await p.reload();await p.waitForSelector('#ledger .row');assert(!/[\u0600-\u06FF]/.test(await text('body')),'English only, also when the app language is fa');await shot('6-ledger');
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w[0].out.at=new Date((29958060-1440*20)*6e4-28*864e5).toISOString();localStorage.setItem('wt_word',JSON.stringify(w))});await p.reload();await p.waitForSelector('#ledger .row');
  l=await text('#ledger');assert(l.includes('Final')&&l.includes('$615'),'fixed on the close 4 weeks later: (127.5-85)*2000/138.11 = $688: '+l);
  await p.setViewportSize({width:320,height:700});assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=320,'fits 320');
  await p.fill('#sym','NVDA');await p.fill('#amt','500');await p.click('#look');await p.click('#seal');await p.click('[data-a=del]');assert(await p.$('#open .card'),'one tap does not remove');await p.click('[data-a=del]');await p.waitForFunction(()=>!document.querySelector('#open .card'));
  assert.deepStrictEqual(err,[]);console.log('companion test passed');await b.close();srv.close()})().catch(e=>{console.error(e.message);process.exit(1)});
