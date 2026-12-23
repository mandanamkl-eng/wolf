// The Decision companion page (companion.html): facts before a buy, the promise, the line being reached, the ledger. Made-up prices served to the page; no network.
// run: node companion_test.js [SHOTS_DIR]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..','..'),SHOTS=process.argv[2];let px=138.11,stamp=new Date().toISOString(),subs=[],subCode=200;
// the app itself, as far as this page needs it: its pushSync hands wt_lines to the watcher. Here a stand-in that posts them to this test server.
const APP=`<!doctype html><script>window.pushSync=async()=>{await fetch('/sub',{method:'POST',body:localStorage.getItem('wt_lines')||'[]'})}</script>`;
// candles: flat at 100, one fall (low 90, close 91, open 95) at bar 40, then 85 = selling was better; made up on purpose
const K=(n,step,j)=>{const pc=[],pl=[],po=[],ph=[],tm=[],t0=29958060-step*(n-1);for(let i=0;i<n;i++){pc.push(i<j?100:i===j?91:85);pl.push(i===j?90:pc[i]-.5);po.push(i===j?95:pc[i]);ph.push(pc[i]+.5);tm.push(t0+i*step)}return {pc,pl,po,ph,tm}};
const cand={'1d':K(100,1440,40),'1w':K(100,10080,40)};
const fake={'/gate.js':()=>'','/data/elc.json':()=>({at:'2026-12-01T12:00:00Z',items:{NVDA:{px:138.11}}}),'/data/px.json':()=>({at:stamp,px:{NVDA:px}}),'/data/c/NVDA.json':()=>cand,'/data/names.json':()=>({NVDA:'NVIDIA Corporation',NVO:'Novo Nordisk A/S',AMD:'Advanced Micro Devices',OLD:'Old Mine Corp'}),'/data/company.json':()=>({co:{NVDA:{next:'2027-02-24'}}})};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];
  if(u==='/sub'){let b='';q.on('data',c=>b+=c);q.on('end',()=>{subs.push(JSON.parse(b));r.writeHead(subCode);r.end('{}')});return}
  if(u==='/'){r.writeHead(200,{'content-type':'text/html'});return r.end(APP)}
if(fake[u]){const v=fake[u]();r.writeHead(200,{'content-type':u.endsWith('.js')?'text/javascript':'application/json'});return r.end(typeof v==='string'?v:JSON.stringify(v))}
  const f=path.join(ROOT,path.normalize(u));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}`;
  const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),c=await b.newContext({viewport:{width:390,height:844},permissions:['microphone']}),p=await c.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&!/(ZZZZ|NVIDIA|OLD|wide\/elc|\/sub$)/.test(m.location().url)&&err.push(m.text()+' '+m.location().url));p.on('dialog',d=>d.accept());
  const text=s=>p.locator(s).innerText(),shot=async n=>SHOTS&&(await p.waitForTimeout(600),1)&&p.screenshot({path:`${SHOTS}/${n}.png`,fullPage:true});
  const h1=async s=>p.waitForFunction(x=>document.querySelector('#view h1')?.textContent.includes(x),s,{timeout:9000}),has=(s,x)=>p.waitForFunction(([a,b])=>document.querySelector(a)?.textContent.includes(b),[s,x],{timeout:9000}),fit=async n=>{const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);assert(o[0]<=0&&o[1]<=0,n+' fits one phone screen: '+o)};
  const set=(id,v)=>p.$eval(id,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},v),store=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  await p.goto(base+'/companion.html?t=NVDA');await h1('Stop watching prices');await fit('start');await shot('1-start');await p.click('#new');
  await fit('symbol');await p.fill('#sym','ZZZZ');await p.click('#ok');await has('#err','WOLF does not follow “ZZZZ”. It follows 4 stocks and coins.');
  await p.fill('#sym','OLD');await p.click('#ok');await has('#err','No price for OLD right now');
  await p.fill('#sym','nv');assert.deepStrictEqual(await p.$$eval('#sg button',l=>l.map(b=>b.dataset.t)),['NVO','NVDA'],'symbols that start with the letters');
  await p.fill('#sym','micro');assert.deepStrictEqual(await p.$$eval('#sg button',l=>l.map(b=>b.dataset.t)),['AMD'],'found by a word of the name');await fit('symbol typed');
  await p.fill('#sym','nvidia');await p.click('#sg button');await h1('How much money');await p.fill('#amt','0');await p.click('#ok');assert((await text('#err')).includes('amount'),'no amount is refused');
  await p.fill('#amt','$2,000');await fit('amount');await p.click('#ok');await h1('When should WOLF call you');
  assert((await p.inputValue('#sl'))==='3'&&(await p.inputValue('#up'))==='3','starts at the narrowest zone that was quiet in 2 of 3 months');
  await set('#sl',8);await set('#up',10);assert((await text('#lp'))==='$127.1'&&(await text('#pct'))==='−$160'&&(await text('#upp'))==='$151.9'&&(await text('#upm'))==='+$200','both prices with money');
  assert((await text('#lt')).includes('88 times of 92'),'4 of 92 months had a call: '+await text('#lt'));await fit('zone');await shot('2-zone');
  await p.click('summary');const ev=await text('#ev');assert(ev.includes('reached the lower price 4 times')&&ev.includes('Worse 4 times')&&ev.includes('−$140')&&ev.includes('Better 0 times')&&ev.includes('went −15%')&&ev.includes('Not a reason to skip your stop')&&ev.includes('since 2005')&&ev.includes('over −9%')&&/−8%\s+4 of 92\s+−7\.0%\s+−7\.0%/.test(ev),'numbers: '+ev);
  await set('#sl',40);await p.click('#ok');await h1('What will you tell');assert(!(await p.$('#ok')),'no real fall: not offered');await p.click('#back');await h1('When should WOLF');
  await set('#sl',8);await p.click('#ok');await h1('It falls to $127.1');
  await p.fill('#w','I sell. <b>No hoping.</b>');await p.click('#rec');await p.waitForTimeout(700);await p.click('#rec');await has('#rec','Voice saved');await fit('words');await shot('3-words');
  await p.click('#ok');await p.waitForSelector('#s1',{timeout:9000});assert((await text('#val'))==='$1,840','money at the limit');assert((await text('#cap')).includes('<b>No hoping.</b>'),'words shown as text, not as HTML');await fit('fall');await shot('4-fall');
  await p.click('#s2');await h1('Selling was $140 better');const e1=await text('#view');assert(e1.includes('$1,840')&&e1.includes('$1,700')&&e1.includes('One fall proves nothing'),'both sides: '+e1);await fit('ending');
  assert(!(await store('wt_word')),'trying a fall saves nothing');
  await p.click('#ok');await h1('WOLF is watching');assert((await text('#view')).includes('Turn on the bell'),'bell off is said');await fit('watching');
  const ln=await store('wt_lines');assert(ln.length===2&&ln.every(l=>/^L\|NVDA\|[a-z0-9]+$/.test(l.id)&&l.b===138.11)&&ln[0].id!==ln[1].id&&ln[0].lv===127.1&&ln[1].lv===151.9,'both prices handed to the app alert list');
  await p.click('#ok');await h1('All quiet.');await has('#sub','Nothing to decide today');await has('#seen','The bell is off, so this phone will not ring.');await fit('home');await shot('5-quiet');await p.click('#list .row');await h1('Quiet. Nothing to do');await fit('stock');await shot('6-stock');await p.click('#ok');
  const wake=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  px=126;await wake();await h1('NVDA is calling you.');await shot('7-calling');await p.click('#new');await h1('No hoping');assert((await text('#view')).includes('now $1,825'),'126/138.11*2000');await fit('moment');await shot('8-moment');
  await p.click('#stay');await p.fill('#why','New contract');await p.click('#ok');await h1('When should WOLF');assert((await store('wt_lines')).length===0,'old alerts removed');await p.click('#ok');await h1('What will you tell');await p.click('#sk');await h1('WOLF is watching');
  await p.click('#ok');await h1('All quiet.');px=140;await wake();await h1('NVDA is calling');await p.click('#new');await h1('NVDA rose to $140');await p.click('#sold');await p.fill('#sp','139');await p.click('#ok');await h1('Sold at $139.');await p.click('#ok');await h1('Stop watching');assert((await store('wt_lines')).length===0,'no alerts left');
  await p.click('#led');await h1('You kept 0 of 1 promise.');await has('#rows','Waiting $203 better');assert((await text('#rows')).includes('28 days left')&&(await text('#rows')).includes('New contract'),'only falls count, (140-126)*2000/138.11');
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w[0].out.at=new Date((29958060-1440*20)*6e4-28*864e5).toISOString();localStorage.setItem('wt_word',JSON.stringify(w))});
  await p.reload();await p.click('#led');await has('#rows','Selling $594 better');await has('#sum','Waiting past it: −$594');await has('#rows','final');
  // an old price is never called quiet; an entry saved before the upper price existed still works
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w.push({id:'x1',lid:'L|NVDA|x1',t:'NVDA',amt:2000,entry:138.11,line:100,words:'x',made:new Date().toISOString(),out:null});localStorage.setItem('wt_word',JSON.stringify(w))});
  stamp='2026-12-10T12:00:00Z';await p.reload();await h1('WOLF cannot see all prices');stamp=new Date().toISOString();await wake();await h1('All quiet.');await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));for(const x of w){x.made=new Date(Date.now()-21.2*864e5).toISOString();if(x.out)x.out.at=x.made}localStorage.setItem('wt_word',JSON.stringify(w))});await p.reload();await has('#sub','Nothing to decide for 21 days');
  await p.click('#list .row');await p.click('summary');await p.click('#del');assert(await p.$('#del'),'one tap does not remove');await p.click('#del');await h1('Stop watching');
  // ---- the judge's round: proof that the call arrives, after the call, many names
  const note=k=>p.evaluate(async k=>{const r=await (await caches.open('wt-pend')).match(k);return r?r.json():null},k);
  const add=async()=>{await p.click('#new');await p.fill('#sym','NVDA');await p.click('#ok');await h1('How much');await p.fill('#amt','2000');await p.click('#ok');await h1('When should');await set('#sl',8);await set('#up',10);await p.click('#ok');await h1('What will');await p.fill('#w','I sell.');await p.click('#sk');await h1('WOLF is watching')};
  // 1 the watcher says no: the page does not claim the phone will ring
  await p.evaluate(()=>localStorage.setItem('wt_push','1'));subCode=401;await p.reload();await h1('Stop watching');await add();await has('#ring','has not confirmed your prices yet');assert(!(await p.$('#rt')),'no test call offered when the watcher did not answer');
  assert(subs.length&&subs[subs.length-1].length===2,'the two prices were sent to the watcher: '+JSON.stringify(subs[subs.length-1]));
  // 2 the watcher says yes; the words for the call are kept on the phone for the service worker
  subCode=200;await p.click('#ok');await h1('All quiet.');await has('#seen','WOLF’s watcher has not confirmed your prices yet.');await p.evaluate(()=>localStorage.setItem('wt_quiet','new'));await p.reload();await p.waitForFunction(()=>localStorage.getItem('wt_quiet')==='ok',null,{timeout:9000});
  const W1=(await store('wt_word')).find(x=>!x.out),qn=await note('quiet');assert(qn[W1.lid].w==='I sell.'&&qn[W1.lid].id===W1.id&&qn[W1.uid].id===W1.id&&!qn[W1.uid].w,'words for the lower price only: '+JSON.stringify(qn));
  await p.click('#list .row');await has('#ring','your phone rings');await p.click('summary');assert((await text('#lr'))==='never','no test call yet');
  // 3 a test call: asked through the watcher, arrival noted by the service worker (played here), time shown; the helper line is removed again
  await p.click('#rt');await h1('WOLF is calling this phone.');const rl=(await store('wt_lines')).find(l=>l.id.startsWith('R|'));assert(rl&&rl.t==='RING'&&subs[subs.length-1].some(l=>l.id===rl.id),'the test call went to the watcher');await fit('ring');
  await p.evaluate(async id=>{const c=await caches.open('wt-pend');await c.put('ring',new Response(JSON.stringify({id,sent:Date.now(),got:parseInt(id.split('|')[2],36)+134000})))},rl.id);
  await h1('It reached this phone in 2 min.');assert(!(await store('wt_lines')).some(l=>l.id.startsWith('R|')),'helper line removed');await p.click('#ok');await h1('Quiet. Nothing');await p.click('summary');await has('#lr','· 2 min');
  // a test call that never arrives is said plainly after 10 minutes
  await p.click('#rt');await h1('WOLF is calling');await p.evaluate(()=>{const r=JSON.parse(localStorage.getItem('wt_ring'));r.asked-=601000;localStorage.setItem('wt_ring',JSON.stringify(r))});await h1('No call arrived.');await p.click('#ok');await p.click('summary');await has('#lr','did not arrive');
  // 4 a call tapped on the phone opens its one decision at once; selling ends on what WOLF remembers
  px=126;await p.goto(base+'/companion.html#call='+W1.id);await h1('I sell.');assert((await p.evaluate(()=>location.hash))==='','the link is used once');await fit('call');
  await p.click('#sold');await p.click('#ok');await h1('You kept your word.');assert((await text('#view')).includes('NVDA sold at $126. In 4 weeks WOLF shows what that was worth.'),'what WOLF remembers');await fit('after');await shot('9-after');
  await p.click('#led');await h1('You kept 1 of 2 promises.');await has('#rows','No difference yet');await p.click('#ok');
  // the price came back before the phone was opened
  px=138.11;await add();const W2=(await store('wt_word')).find(x=>!x.out);await p.evaluate(id=>{location.hash='call='+id},W2.id);await h1('It reached your price, then came back.');
  // 5 ten names: still one calm screen; a name gets a line only when it needs the owner
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word')),o=w.find(x=>!x.out);for(let i=0;i<9;i++)w.push({...o,id:'m'+i,lid:'L|NVDA|m'+i,uid:'L|NVDA|n'+i});localStorage.setItem('wt_word',JSON.stringify(w))});
  await p.goto(base+'/companion.html');await h1('All quiet.');assert((await p.$$('#list .row')).length===0,'ten quiet names, no list');await has('#seen','Prices from ');assert(!/bell|confirmed/.test(await text('#seen')),'nothing to warn about');await fit('home with ten');await shot('10-ten');
  await p.click('#all');await h1('All 10 are quiet.');assert((await p.$$('#list .row')).length===10,'all ten one tap away');await p.click('#ok');
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w.find(x=>x.id==='m3').line=139;localStorage.setItem('wt_word',JSON.stringify(w))});await p.reload();await h1('NVDA is calling you.');assert((await p.$$('#list .row')).length===1,'only the one that calls');await fit('home, one of ten calling');
  // 6 the app keeps at most 30 price alerts: said, not silently dropped
  await p.evaluate(()=>{localStorage.setItem('wt_word','[]');localStorage.setItem('wt_lines',JSON.stringify(Array.from({length:29},(x,i)=>({id:'L|X|'+i,t:'X',b:1,lv:2}))))});await p.reload();await h1('Stop watching');
  await p.click('#new');await p.fill('#sym','NVDA');await p.click('#ok');await h1('How much');await p.fill('#amt','2000');await p.click('#ok');await h1('When should');await p.click('#ok');await h1('What will');await p.click('#sk');await h1('already has 30 price alerts');assert((await store('wt_word')).length===0,'nothing half saved');
  await p.setViewportSize({width:320,height:640});assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=320,'fits 320');
  assert(!/[\u0600-\u06FF]/.test(await text('body')),'English only');
  assert.deepStrictEqual(err,[]);console.log('companion test passed');await b.close();srv.close()})().catch(e=>{console.error(e.message,String(e.stack).split('\n').filter(l=>l.includes('companion_test')).slice(0,2).join(' '));process.exit(1)});
