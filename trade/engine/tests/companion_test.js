// The Decision companion page (companion.html): facts before a buy, the promise, the line being reached, the ledger. Made-up prices served to the page; no network.
// run: node companion_test.js [SHOTS_DIR]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..','..'),SHOTS=process.argv[2];let px=138.11;
// candles: flat at 100, one fall (low 90, close 91, open 95) at bar 40, then 85 = selling was better; made up on purpose
const K=(n,step,j)=>{const pc=[],pl=[],po=[],tm=[],t0=29958060-step*(n-1);for(let i=0;i<n;i++){pc.push(i<j?100:i===j?91:85);pl.push(i===j?90:pc[i]-.5);po.push(i===j?95:pc[i]);tm.push(t0+i*step)}return {pc,pl,po,tm}};
const cand={'1d':K(100,1440,40),'1w':K(100,10080,40)};
const fake={'/gate.js':()=>'','/data/elc.json':()=>({at:'2026-12-23T12:00:00Z',items:{NVDA:{px:138.11}}}),'/data/px.json':()=>({at:'2026-12-23T12:05:00Z',px:{NVDA:px}}),'/data/c/NVDA.json':()=>cand,'/data/names.json':()=>({NVDA:'NVIDIA Corporation'}),'/data/company.json':()=>({co:{NVDA:{next:'2027-02-24'}}})};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(fake[u]){const v=fake[u]();r.writeHead(200,{'content-type':u.endsWith('.js')?'text/javascript':'application/json'});return r.end(typeof v==='string'?v:JSON.stringify(v))}
  const f=path.join(ROOT,path.normalize(u));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,ok));const base=`http://localhost:${srv.address().port}`;
  const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),c=await b.newContext({viewport:{width:390,height:844},permissions:['microphone']}),p=await c.newPage(),err=[];
  p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&!/(ZZZZ|NVIDIA|wide\/elc)/.test(m.location().url)&&err.push(m.text()+' '+m.location().url));p.on('dialog',d=>d.accept());
  const text=s=>p.locator(s).innerText(),shot=async n=>SHOTS&&(await p.waitForTimeout(600),1)&&p.screenshot({path:`${SHOTS}/${n}.png`,fullPage:true});
  const h1=async s=>p.waitForFunction(x=>document.querySelector('#view h1')?.textContent.includes(x),s,{timeout:9000}),fit=async n=>{const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);assert(o[0]<=0&&o[1]<=0,n+' fits one phone screen: '+o)};
  await p.goto(base+'/companion.html?t=NVDA');await h1('Try a bad day');await fit('home');await shot('1-home');await p.click('#new');
  await fit('symbol');await shot('2-symbol');await p.fill('#sym','ZZZZ');await p.click('#ok');await p.waitForFunction(()=>document.querySelector('#err').textContent.includes('No price'));
  await p.fill('#sym','nvidia');await p.click('#ok');await h1('How much money');await p.fill('#amt','0');await p.click('#ok');assert((await text('#err')).includes('amount'),'no amount is refused');
  await fit('amount');await p.fill('#amt','$2,000');await shot('3-amount');await p.click('#ok');await h1('How much could you lose');
  assert((await text('#pct'))==='$160'&&(await text('#lp')).includes('$127.1'),'8% of 2000');const lt=await text('#lt');
  assert(lt.includes('in 92 past weeks')&&lt.includes('4 times')&&lt.includes('up to $140 more'),'(85-92)/100*2000 = -$140: '+lt);await fit('limit');await shot('4-limit');
  await p.click('summary');const ev=await text('#ev');assert(ev.includes('Worse 4 times')&&ev.includes('Better 0 times')&&ev.includes('went −15%')&&ev.includes('Not a reason to skip your stop')&&ev.includes('since 2005')&&ev.includes('over −9%'),'evidence: '+ev);await shot('4b-numbers');
  await p.$eval('#sl',e=>{e.value=40;e.dispatchEvent(new Event('input'))});assert((await text('#lt')).includes('never fell'),'far limit');
  await p.click('#ok');await h1('What will you tell');assert(!(await p.$('#ok')),'no real fall: not offered');await p.click('#back');await h1('How much could you lose');
  await p.$eval('#sl',e=>{e.value=8;e.dispatchEvent(new Event('input'))});await p.click('#ok');await h1('What will you tell');
  await p.fill('#w','I sell. <b>No hoping.</b>');await p.click('#rec');await p.waitForTimeout(700);await p.click('#rec');await p.waitForFunction(()=>document.querySelector('#rec').textContent.includes('Voice saved'));await fit('words');await shot('5-words');
  await p.click('#ok');await p.waitForSelector('#s1',{timeout:9000});assert((await text('#val'))==='$1,840','money at the limit');assert((await text('#cap')).includes('<b>No hoping.</b>'),'words shown as text, not as HTML');await fit('fall');await shot('6-fall');
  await p.click('#s2');await h1('Selling was $140 better');const e1=await text('#view');assert(e1.includes('$1,840')&&e1.includes('$1,700')&&e1.includes('One fall proves nothing'),'both sides: '+e1);await fit('ending');await shot('7-ending');
  assert(await p.evaluate(()=>!localStorage.getItem('wt_word')),'trying a fall saves nothing');
  await p.click('#ok');await h1('Promise saved');assert((await text('#view')).includes('Turn on the bell'),'bell off is said');await fit('saved');await shot('8-saved');
  const ln=await p.evaluate(()=>JSON.parse(localStorage.getItem('wt_lines')));assert(ln.length===1&&/^L\|NVDA\|[a-z0-9]+$/.test(ln[0].id)&&ln[0].b===138.11&&ln[0].lv===127.1,'limit handed to the app alert list');
  await p.click('#ok');await p.waitForFunction(()=>document.querySelector('#list .row b').textContent.includes('8.7% above'));await shot('9-promises');await p.click('#list .row');await h1('No hoping');await p.click('#hear');await fit('promise');
  px=126;await p.goto(base+'/companion.html');await p.waitForFunction(()=>document.querySelector('#list .row b').textContent.includes('at your limit'));await p.click('#list .row');await h1('No hoping');await shot('10-moment');await fit('moment');
  await p.click('#sold');await p.fill('#sp','127.5');await p.click('#ok');await h1('You kept 1 of 1 promise.');assert((await p.evaluate(()=>localStorage.getItem('wt_lines')))==='[]','alert removed after the decision');
  px=120;await p.reload();await p.click('#led');await p.waitForFunction(()=>document.querySelector('#rows').textContent.includes('Selling $109 better'));assert((await text('#rows')).includes('28 days left'),'not final yet');
  px=140;await p.reload();await p.click('#led');await p.waitForFunction(()=>document.querySelector('#rows').textContent.includes('Waiting $181 better'));
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w[0].out.at=new Date((29958060-1440*20)*6e4-28*864e5).toISOString();localStorage.setItem('wt_word',JSON.stringify(w))});
  await p.reload();await p.click('#led');await p.waitForFunction(()=>/Selling \$615 better/.test(document.querySelector('#rows').textContent)&&/final/.test(document.querySelector('#rows').textContent));await shot('11-record');
  await p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('wt_word'));w.push({...w[0],id:'x1',lid:'L|NVDA|x1',out:null});localStorage.setItem('wt_word',JSON.stringify(w))});await p.reload();await p.click('#list .row');await p.click('#del');assert(await p.$('#del'),'one tap does not remove');await p.click('#del');await h1('Try a bad day');
  await p.setViewportSize({width:320,height:640});assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=320,'fits 320');
  assert(!/[\u0600-\u06FF]/.test(await text('body')),'English only');
  assert.deepStrictEqual(err,[]);console.log('companion test passed');await b.close();srv.close()})().catch(e=>{console.error(e.message);process.exit(1)});
