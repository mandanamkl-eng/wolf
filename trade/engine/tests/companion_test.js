// The Decision companion page (companion.html): facts before a buy, the promise, the line being reached, the ledger. Made-up prices served to the page; no network.
// run: node companion_test.js [SHOTS_DIR]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..','..'),SHOTS=process.argv[2];let px=138.11,stamp=new Date().toISOString();
// candles: flat at 100, one fall (low 90, close 91, open 95) at bar 40, then 85 = selling was better; made up on purpose
const K=(n,step,j)=>{const pc=[],pl=[],po=[],ph=[],tm=[],t0=29958060-step*(n-1);for(let i=0;i<n;i++){pc.push(i<j?100:i===j?91:85);pl.push(i===j?90:pc[i]-.5);po.push(i===j?95:pc[i]);ph.push(pc[i]+.5);tm.push(t0+i*step)}return {pc,pl,po,ph,tm}};
const cand={'1d':K(100,1440,40),'1w':K(100,10080,40)};
const fake={'/gate.js':()=>'','/data/elc.json':()=>({at:'2026-12-01T12:00:00Z',items:{NVDA:{px:138.11}}}),'/data/px.json':()=>({at:stamp,px:{NVDA:px}}),'/data/c/NVDA.json':()=>cand,'/data/names.json':()=>({NVDA:'NVIDIA Corporation'}),'/data/company.json':()=>({co:{NVDA:{next:'2027-02-24'}}})};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(fake[u]){const v=fake[u]();r.writeHead(200,{'content-type':u.endsWith('.js')?'text/javascript':'application/json'});return r.end(typeof v==='string'?v:JSON.stringify(v))}
  const f=path.join(ROOT,path.normalize(u));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}`;
  const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),c=await b.newContext({viewport:{width:390,height:844},permissions:['microphone']}),p=await c.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&!/(ZZZZ|NVIDIA|wide\/elc)/.test(m.location().url)&&err.push(m.text()+' '+m.location().url));p.on('dialog',d=>d.accept());
  const text=s=>p.locator(s).innerText(),shot=async n=>SHOTS&&(await p.waitForTimeout(600),1)&&p.screenshot({path:`${SHOTS}/${n}.png`,fullPage:true});
  const h1=async s=>p.waitForFunction(x=>document.querySelector('#view h1')?.textContent.includes(x),s,{timeout:9000}),has=(s,x)=>p.waitForFunction(([a,b])=>document.querySelector(a)?.textContent.includes(b),[s,x],{timeout:9000}),fit=async n=>{const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);assert(o[0]<=0&&o[1]<=0,n+' fits one phone screen: '+o)};
  const set=(id,v)=>p.$eval(id,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},v),store=k=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  await p.goto(base+'/companion.html?t=NVDA');await h1('Stop watching prices');await fit('start');await shot('1-start');await p.click('#new');
  await fit('symbol');await p.fill('#sym','ZZZZ');await p.click('#ok');await has('#err','No price');
  await p.fill('#sym','nvidia');await p.click('#ok');await h1('How much money');await p.fill('#amt','0');await p.click('#ok');assert((await text('#err')).includes('amount'),'no amount is refused');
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
  await p.click('#ok');await h1('All quiet.');await has('#sub','Nothing to decide today');await fit('home');await shot('5-quiet');await p.click('#list .row');await h1('Quiet. Nothing to do');await fit('stock');await shot('6-stock');await p.click('#ok');
  const wake=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  px=126;await wake();await h1('NVDA is calling you.');await shot('7-calling');await p.click('#new');await h1('No hoping');assert((await text('#view')).includes('now $1,825'),'126/138.11*2000');await fit('moment');await shot('8-moment');
  await p.click('#stay');await p.fill('#why','New contract');await p.click('#ok');await h1('When should WOLF');assert((await store('wt_lines')).length===0,'old alerts removed');await p.click('#ok');await h1('What will you tell');await p.click('#sk');await h1('WOLF is watching');
  await p.click('#ok');await h1('All quiet.');px=140;await wake();await h1('NVDA is calling');await p.click('#new');await h1('NVDA rose to $140');await p.click('#sold');await p.fill('#sp','139');await p.click('#ok');await h1('Stop watching');assert((await store('wt_lines')).length===0,'no alerts left');
  await p.click('#led');await h1('You kept 0 of 1 promise.');await has('#rows','Waiting $203 better');assert((await text('#rows')).includes('28 days left')&&(await text('#rows')).includes('New contract'),'only falls count, (140-126)*2000/138.11');
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w[0].out.at=new Date((29958060-1440*20)*6e4-28*864e5).toISOString();localStorage.setItem('wt_word',JSON.stringify(w))});
  await p.reload();await p.click('#led');await has('#rows','Selling $594 better');await has('#sum','Waiting past it: −$594');await has('#rows','final');
  // an old price is never called quiet; an entry saved before the upper price existed still works
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w.push({id:'x1',lid:'L|NVDA|x1',t:'NVDA',amt:2000,entry:138.11,line:100,words:'x',made:new Date().toISOString(),out:null});localStorage.setItem('wt_word',JSON.stringify(w))});
  stamp='2026-12-10T12:00:00Z';await p.reload();await h1('WOLF cannot see all prices');stamp=new Date().toISOString();await wake();await h1('All quiet.');await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));for(const x of w){x.made=new Date(Date.now()-21.2*864e5).toISOString();if(x.out)x.out.at=x.made}localStorage.setItem('wt_word',JSON.stringify(w))});await p.reload();await has('#sub','Nothing to decide for 21 days');
  await p.click('#list .row');await p.click('summary');await p.click('#del');assert(await p.$('#del'),'one tap does not remove');await p.click('#del');await h1('Stop watching');
  await p.setViewportSize({width:320,height:640});assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=320,'fits 320');
  assert(!/[\u0600-\u06FF]/.test(await text('body')),'English only');
  assert.deepStrictEqual(err,[]);console.log('companion test passed');await b.close();srv.close()})().catch(e=>{console.error(e.message);process.exit(1)});
