// Code review, 25 Dec 2026 (build 1798126000): function bugs that were reproduced in a browser. Each check failed on that build.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('window.__wt={','window.__ev=s=>eval(s);window.__wt={'),b=await chromium.launch(),errs=[];
const mk=async(lv,hash,pre)=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));if(pre)await pre(p);
 await p.addInitScript(l=>{localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_fav','["NVDA","BTC"]')},lv);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+(hash||''),{waitUntil:'domcontentloaded'});return {c,p}};
// 7. Watchlist "Add": the editor shows its search box, names and Done on every level
for(const lv of ['beg','adv','pro']){const {c,p}=await mk(lv);await p.waitForTimeout(2500);await p.evaluate(()=>window.__ev("go('watch')"));await p.waitForTimeout(700);
 const has=await p.locator('#wled').count();if(has){await p.locator('#wled').first().click();await p.waitForTimeout(700)}
 const r=await p.evaluate(()=>{const v=document.getElementById('view'),vis=e=>!!e&&e.getBoundingClientRect().height>0&&getComputedStyle(e).display!=='none';return {inp:[...v.querySelectorAll('input')].filter(vis).length,hid:[...v.querySelectorAll('.fdH')].length,btn:[...v.querySelectorAll('button')].filter(vis).map(e=>e.textContent.trim()).filter(x=>/Done/.test(x)).join('|').slice(0,60)}});
 ok(has>0&&r.inp>=1&&r.hid===0&&/Done/.test(r.btn),lv+': Watchlist Add shows the editor (inputs '+r.inp+', hidden parts '+r.hid+', buttons '+r.btn+')');
 // a title that carries an info sign opens and closes with a tap
 const t=await p.evaluate(()=>{window.__ev("go('news')");return 1});await p.waitForTimeout(900);
 const d=await p.evaluate(()=>{const h=[...document.querySelectorAll('#view [data-fd]')].find(e=>e.getBoundingClientRect().height>0);if(!h)return null;const a=h.querySelector('.fdb').getAttribute('aria-expanded');h.click();const b2=h.querySelector('.fdb').getAttribute('aria-expanded');h.click();return [a,b2,h.querySelector('.fdb').getAttribute('aria-expanded')]});
 ok(!d||(d[0]!==d[1]&&d[0]===d[2]),lv+': a section title on News opens and closes with a tap '+JSON.stringify(d));await c.close()}
// 1. a newer elc.json must not take away the charts of the open page
{let newer=false;const {c,p}=await mk('pro','#NVDA',async p=>{await p.route(/data\/elc\.json/,async r=>{const j=JSON.parse(fs.readFileSync(TD+'elc.json','utf8'));if(newer)j.at=new Date(Date.parse(j.at)+60e3).toISOString().replace('.000Z','Z');r.fulfill({body:JSON.stringify(j),contentType:'application/json'})})});
 await p.waitForTimeout(4000);const a=await p.evaluate(()=>{const it=window.__wt.D.items.NVDA;return {ch:it.ch,vh:Object.values(it.tf).filter(x=>x&&x.vh).length,at:window.__wt.D.at}});
 newer=true;await p.evaluate(()=>window.wtRetry());await p.waitForTimeout(1500);
 const z=await p.evaluate(()=>{const it=window.__wt.D.items.NVDA;return {ch:it.ch,vh:Object.values(it.tf).filter(x=>x&&x.vh).length,at:window.__wt.D.at}});
 ok(a.vh>0&&z.at!==a.at&&z.ch&&z.vh===a.vh,'after a newer data file the open stock keeps its chart data '+JSON.stringify([a,z]));
 await p.evaluate(()=>window.__ev("detail('NVDA')"));await p.waitForTimeout(1200);const tx=await p.evaluate(()=>{document.querySelectorAll('#view details').forEach(d=>d.open=true);return {load:/Loading…/.test(document.getElementById('view').innerText),svg:document.querySelectorAll('#view svg[data-cx]').length}});
 ok(!tx.load&&tx.svg>=3,'and the page still draws its charts after a redraw '+JSON.stringify(tx));
 // 6 + 2. Back from a stock page stays in WOLF; an address with a symbol opens that symbol
 await p.evaluate(()=>window.__ev("go('trade')"));await p.waitForTimeout(600);const len0=await p.evaluate(()=>history.length);
 await p.evaluate(()=>window.__ev("open('AMD')"));await p.waitForTimeout(1200);const o1=await p.evaluate(()=>({cur:window.__ev('cur'),hash:location.hash,len:history.length}));
 ok(o1.cur==='AMD'&&o1.hash==='#AMD'&&o1.len===len0+1,'opening a stock adds one step to the history '+JSON.stringify(o1)+' from '+len0);
 await p.goBack().catch(()=>{});await p.waitForTimeout(900);const o2=await p.evaluate(()=>({cur:window.__ev('cur'),href:location.href,bk:!!document.getElementById('bk')}));
 ok(o2.cur===null&&/\/wolf\/trade\//.test(o2.href)&&!o2.bk,'Back from a stock page returns to the page before, inside WOLF '+JSON.stringify(o2));
 await p.evaluate(()=>window.__ev("open('AMD')"));await p.waitForTimeout(900);await p.locator('#bk').click();await p.waitForTimeout(700);const o3=await p.evaluate(()=>({cur:window.__ev('cur'),hash:location.hash}));
 ok(o3.cur===null&&o3.hash==='','the page\'s own back arrow still returns to the list '+JSON.stringify(o3));
 await p.evaluate(()=>{location.hash='#GD'});await p.waitForTimeout(1500);const o4=await p.evaluate(()=>({cur:window.__ev('cur'),bk:!!document.getElementById('bk')}));
 ok(o4.cur==='GD'&&o4.bk,'an address that names a symbol opens its page (Open GD in the inbox) '+JSON.stringify(o4));
 // 4. a new version never reloads the page while she types
 await p.evaluate(()=>window.__ev("go('trade')"));await p.waitForTimeout(500);let nav=0;p.on('framenavigated',f=>{if(f===p.mainFrame())nav++});
 await p.route(/version\.json/,r=>r.fulfill({body:'{"v":"9999999999"}',contentType:'application/json'}));
 await p.evaluate(()=>{const i=document.getElementById('q');i.focus();i.value='NV';return window.__ev('chkVer()')});await p.waitForTimeout(1200);
 ok(nav===0&&await p.evaluate(()=>document.getElementById('q').value)==='NV','a new version does not reload the page while a text field has the focus (reloads '+nav+')');await c.close()}
// 5. slow server: the buttons work before the data arrives, and a symbol link opens when it does
{const {c,p}=await mk('beg','#NVDA',async p=>{await p.route(/data\/elc\.json/,async r=>{await new Promise(z=>setTimeout(z,7000));r.fulfill({body:fs.readFileSync(TD+'elc.json','utf8'),contentType:'application/json'})})});
 await p.waitForTimeout(4000);const e=await p.evaluate(()=>({bell:typeof document.getElementById('bell').onclick,inbox:typeof document.getElementById('inbox').onclick,items:Object.keys(window.__wt.D.items||{}).length}));
 ok(e.items===0&&e.bell==='function','with the data 7 s late, the bell works after 4 s '+JSON.stringify(e));
 await p.waitForTimeout(6500);const g=await p.evaluate(()=>({items:Object.keys(window.__wt.D.items||{}).length,cur:window.__ev('cur'),none:!!document.getElementById('symNone'),bk:!!document.getElementById('bk')}));
 ok(g.items>50&&g.cur==='NVDA'&&!g.none&&g.bk,'and the symbol of the link opens when the data arrives '+JSON.stringify(g));await c.close()}
// T1, T2 (readers): a paused rule and an index give a page no state; 8: date formatters are built once; 12: damaged saved data never blanks Home; 9: price-line alerts are in the backup
{const {c,p}=await mk('adv','',async p=>{await p.addInitScript(()=>{if(sessionStorage.getItem('z'))return;sessionStorage.setItem('z','1');localStorage.setItem('wt_done','{}');localStorage.setItem('wt_pos','{"NVDA|4h|x":null}')})});
 await p.addInitScript(()=>{localStorage.setItem('wt_fav','{"a":1}')});await p.reload({waitUntil:'domcontentloaded'});await p.waitForTimeout(3500);
 const h=await p.evaluate(()=>({len:(document.getElementById('view').innerText||'').length,fav:Array.isArray(window.__wt.FAV)}));ok(h.len>200&&h.fav,'Home is drawn with damaged saved values '+JSON.stringify(h));
 // the name is found by its state: a living stock with a SELL of the paused rule and no other call; without one the paused SELL is put on a waiting stock (17 Dec 2026: only IRDM had one, and IRDM left the market)
 const pn=await p.evaluate(()=>window.__ev(`(()=>{const L=Object.keys(D.items).filter(t=>kind(t)!=='crypto'&&!stopD(t)&&!TNOT.test(t)&&Object.entries(D.items[t].sig||{}).every(([k,s])=>/^30m/.test(k)||s.state==='wait')),S=t=>(D.items[t].sig['30mb']||{}).state==='sell',o=L.find(S);if(o)return o;const t=L.find(t=>(D.items[t].sig||{})['30mb']),x=D.items[t];x.sig['30mb']=Object.assign({},x.sig['30mb'],{state:'sell',near:false,last:{ev:'sell',why:'sell',buy_at:'2026-12-16 13:30',at:'2026-12-16 15:30',entry:x.px,px:x.px,r:.8}});delete x.sig['30m'];return t})()`));
 const st=await p.evaluate(pn=>{const f=t=>{const it=window.__wt.D.items[t];return it?window.__ev('actU("'+t+'",D.items["'+t+'"]).a'):'none'};const raw=t=>Object.entries((window.__wt.D.items[t]||{}).sig||{}).filter(([k,v])=>v.state==='sell').map(x=>x[0]).join();return {a:f(pn),raw:raw(pn),vix:f('VIX'),tag:window.__ev('clm("30mb").tag')}},pn);
 ok(st.a==='wait'&&/30m/.test(st.raw)&&st.tag==='paused'&&st.vix==='wait','paused Scalp gives '+pn+' no SELL state, VIX has no state '+JSON.stringify(st));
 const own=await p.evaluate(pn=>{const k=pn+'|30mb|2026-12-10 10:00';window.__ev(`POS["${k}"]={t:"${pn}",px:45,ts:1}`);const a=window.__ev(`act(D.items["${pn}"]).a`);window.__ev(`delete POS["${k}"]`);return a},pn);
 ok(own==='sell','a reader who holds a trade of the paused rule still sees its SELL ('+own+')');
 const n=await p.evaluate(()=>{const O=Intl.DateTimeFormat;let k=0;Intl.DateTimeFormat=function(...a){k++;return new O(...a)};Intl.DateTimeFormat.prototype=O.prototype;for(let i=0;i<300;i++){window.__ev('nyParts(new Date('+(1798000000000+i*6e4)+'))');window.__ev('nyMs("2026-12-17 10:30")')}Intl.DateTimeFormat=O;return k});
 ok(n<=2,'600 New York time calls build at most 2 date formatters (before: one each) '+n);
 const bk=await p.evaluate(()=>window.__ev('BK.includes("wt_lines")&&BK.includes("wt_rem")'));ok(bk&&/'wt_rem','wt_ho','wt_lines'\]/.test(fs.readFileSync(require('path').join(__dirname,'..','..','account.js'),'utf8')),'own price-line alerts and the sell reminders are in both backup lists');
const sw=fs.readFileSync(require('path').join(__dirname,'..','..','sw.js'),'utf8');ok(/mode === 'navigate'/.test(sw)&&/HERE = '.\/'/.test(sw)&&/caches\.match\(HERE\)/.test(sw),'offline, a tapped alert opens the app from the cache (played for real in sw_shell_test.js)');
 // D1, D10: rows of data are never folded into an info sign
 const fo=await p.evaluate(()=>{const v=document.getElementById('view');const d=document.createElement('div');d.className='sum';d.innerHTML='<b>T</b><div class="mdLi">'+'word '.repeat(30)+'</div><div class="jr">'+'word '.repeat(30)+'</div><p>'+'word '.repeat(30)+'</p>';v.appendChild(d);window.__ev('tidyNotes(document.getElementById("view"))');const r={li:!!d.querySelector('details .mdLi'),jr:!!d.querySelector('details .jr'),p:!!d.querySelector('details p')};d.remove();return r});
 ok(!fo.li&&!fo.jr&&fo.p,'long rows of Models and Journal stay open, a long note still folds '+JSON.stringify(fo));await c.close()}
// 13: a missing m4.json is not "0 open trades"; 3: Restore from the account also restores "no currency chosen"
{const {c,p}=await mk('pro','',async p=>{await p.route(/data\/m4\.json/,r=>r.fulfill({status:404,body:'no'}))});await p.waitForTimeout(3000);await p.evaluate(()=>window.__ev("go('sig')"));await p.waitForTimeout(900);
 const t=await p.evaluate(()=>{document.querySelectorAll('#view .fdH').forEach(e=>e.classList.remove('fdH'));document.querySelectorAll('#view details').forEach(d=>d.open=true);return (document.getElementById('view').innerText||'').replace(/\s+/g,' ')});
 ok(/has not arrived yet/.test(t)&&!/running now \(0\)/.test(t)&&!/No open trade\./.test(t),'without m4.json Signals says the list has not arrived, not "(0) · No open trade" | '+(t.match(/running now.{0,120}/)||[''])[0]);
 ok(!/code review|\/\/ /.test(t.slice(0,3000)),'no code comment is printed on the page');
 ok(!/k!=='wt_lvl'&&k!=='wt_cur'/.test(fs.readFileSync(require('path').join(__dirname,'..','..','account.js'),'utf8')),'account Restore clears the currency when the copy has none');await c.close()}
// D6: price tags at the right edge of the candle chart never lie on each other
{const {c,p}=await mk('pro','#NVDA');await p.waitForTimeout(3500);let n=0,bad=[];
 for(const t of ['NVDA','TSLA','BTC','AMD']){await p.evaluate(t=>window.__ev("open('"+t+"')"),t);await p.waitForTimeout(1800);await p.evaluate(t=>window.__ev("wolfChart('"+t+"')"),t);await p.waitForTimeout(1500);
  const r=await p.evaluate(()=>{let n=0,m=99;document.querySelectorAll('svg[data-wcsvg]').forEach(g=>{const R=[...g.querySelectorAll('rect[data-ptag]')].map(e=>+e.getAttribute('y')+(e.getAttribute('fill')==='var(--line)'?.5:0)).sort((a,b)=>a-b);n+=R.length;for(let i=1;i<R.length;i++)m=Math.min(m,R[i]-R[i-1])});return {n,m}});
  n+=r.n;if(r.n>1&&r.m<12.9)bad.push(t+' '+r.m.toFixed(1));await p.evaluate(()=>{const f=document.getElementById('wcFS');if(f)f.remove()})}
 ok(n>=6&&!bad.length,'candle chart: '+n+' price tags on 4 names, none closer than one tag height | '+bad.join(', '));await c.close()}
// 14: closed rows keep their answer line after a title is tapped; T3: "could not look" is said, with Try again and a visible Home button
{const {c,p}=await mk('beg','',async p=>{await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}})});await p.waitForTimeout(3000);await p.evaluate(()=>{window.__ev("COSYM='NVDA';go('company')")});await p.waitForTimeout(3000);
 const cnt=()=>p.evaluate(()=>[...document.querySelectorAll('#view .mlH')].filter(e=>e.getBoundingClientRect().height>0&&!e.classList.contains('fdH')).length);
 const a0=await cnt();await p.evaluate(()=>{const h=[...document.querySelectorAll('#view [data-fd]')].filter(e=>e.getBoundingClientRect().height>0).pop();if(h){h.click();h.click()}});await p.waitForTimeout(600);const a1=await cnt();
 ok(a0>=1&&a1===a0,'Company: the '+a0+' answer lines of closed rows are still there after a title is opened and closed ('+a1+')');
 await p.evaluate(()=>window.__ev("open('GOOG')"));await p.waitForTimeout(3500);
 const g=await p.evaluate(()=>{const b=document.getElementById('bkN'),r=document.getElementById('rtN'),v=e=>!!e&&e.getBoundingClientRect().height>0;return {tx:(document.getElementById('view').innerText||'').replace(/\s+/g,' ').slice(0,200),bk:v(b),rt:v(r),fd:document.querySelectorAll('#symNone .fdH').length}});
 ok(/could not look for/.test(g.tx)&&!/did not find/.test(g.tx)&&g.bk&&g.rt&&g.fd===0,'a name outside the main list while the wider list does not answer: "could not look", Try again and Home visible '+JSON.stringify(g));
 await p.evaluate(()=>window.__ev("symNone('ZZZQX')"));const z=await p.evaluate(()=>({bk:document.getElementById('bkN').getBoundingClientRect().height>0,fd:document.querySelectorAll('#symNone .fdH').length}));ok(z.bk&&z.fd===0,'the message page never folds its text and button '+JSON.stringify(z));await c.close()}
// judge round 4: the time tag in Signal history stays inside its own row; the market mood line carries its day; the answer names the daily EMA 200
{const {c,p}=await mk('beg','#NVDA');await p.waitForTimeout(4500);
 const r=await p.evaluate(()=>{const R=[...document.querySelectorAll('[data-evr]')];let bad=0;R.forEach(e=>{const g=e.parentElement;[...g.children].forEach(x=>{if(x.scrollWidth>x.clientWidth+1)bad++})});const tx=document.body.innerText;return {n:R.length,bad,mk:!!document.querySelector('[data-mkat]')||!/Market: /.test(tx),e:(tx.match(/(?<!daily )EMA 200(?! \()/g)||[]).length}});
 ok(r.n>=1&&r.bad===0,'Signal history: '+r.n+' rows, no text runs out of its column ('+r.bad+')');ok(r.mk,'the market mood line says which day it was measured');await c.close();
 const q=await mk('pro','#BTC');await q.p.waitForTimeout(4500);const e=await q.p.evaluate(()=>{const tx=(document.querySelector('.actcard')||document.body).innerText;return {bare:(tx.match(/(?<!daily )EMA 200/g)||[]),d:/daily EMA 200/.test(tx)}});
 ok(e.d&&!e.bare.length,'Bitcoin answer: every EMA 200 is named daily '+JSON.stringify(e));await q.c.close()}
// readers, section B (25 Dec 2026): logging a buy and a sale, the reader's own trades, the PIN
{const {c,p}=await mk('pro','');await p.waitForTimeout(3500);const ev=x=>p.evaluate(x=>window.__ev(x),x);
 await ev("askBought(m4pid('SO',M4.open.SO),'past')");await p.waitForTimeout(700);
 const f0=await p.evaluate(()=>{const m=document.getElementById('sheet');return {tx:m.innerText.replace(/\s+/g,' '),rsk:m.querySelectorAll('.rsk').length,live:m.querySelectorAll('[data-nlive]').length,dt:!!m.querySelector('#mtDt'),px:m.querySelector('#mtPx').value}});
 ok(/Log an earlier buy of SO/.test(f0.tx)&&!/You buy at the live price|Example with \$1,000/.test(f0.tx)&&f0.rsk===0&&f0.live===0&&f0.dt&&f0.px==='','earlier buy: own title, asks the day, empty price box, no buying words, no example loss '+JSON.stringify(f0).slice(0,200));
 ok(!/from my price/.test(await p.innerText('#szL')),'earlier buy: no loss is shown before a price is typed');
 await p.fill('#mtPx','85');await p.fill('#mtA','1000');await p.waitForTimeout(2600);
 const one=await p.evaluate(()=>{const m=document.getElementById('sheet');return {n:(m.innerText.match(/at the stop|Example with/g)||[]).length+1,rsk:m.querySelectorAll('.rsk').length,sz:(m.querySelector('#szL')||{}).innerText||''}});
 ok(one.rsk===0&&/from my price/.test(one.sz)&&one.n===1,'buy form: one loss, from my price and my amount, also after the 2-second refresh '+JSON.stringify(one).slice(0,220));
 await p.click('#mtY');await p.waitForTimeout(300);ok(await ev("Object.keys(POS).length")===0&&/day you bought/.test(await p.innerText('#mtEr')),'earlier buy without a day is not saved');
 await p.evaluate(()=>{const f=document.getElementById('mtDt'),d=new Date(Date.now()+864e5);f.value=d.toLocaleDateString('en-CA')});await p.click('#mtY');await p.waitForTimeout(300);ok(await ev("Object.keys(POS).length")===0,'earlier buy dated tomorrow is refused');
 await p.fill('#mtDt','2026-12-01');await p.click('#mtY');await p.waitForTimeout(300);ok(await ev("Object.keys(POS).length")===0&&/This signal is from/.test(await p.innerText('#mtEr')),'earlier buy dated before the signal is refused | '+await p.innerText('#mtEr'));
 await p.fill('#mtDt','2026-12-17');await p.fill('#mtA','-50');await p.click('#mtY');await p.waitForTimeout(300);ok(await ev("Object.keys(POS).length")===0&&/above 0/.test(await p.innerText('#mtEr')),'amount -50 is refused with a message');
 await p.fill('#mtA','1000');await p.click('#mtY');await p.waitForTimeout(1200);
 const po=await ev("(()=>{const k=Object.keys(POS)[0],o=POS[k]||{};return {n:Object.keys(POS).length,px:o.px,amt:o.amt,d:new Date(o.ts||0).toISOString().slice(0,10)}})()");
 ok(po.n===1&&po.px===85&&po.amt===1000&&po.d==='2026-12-17','saved with the typed price, amount and day '+JSON.stringify(po));
 const hm=await p.evaluate(()=>{const e=document.getElementById('mtMine'),b=document.getElementById('mtb');return {vis:!!e&&e.getBoundingClientRect().height>40&&!e.closest('[hidden]'),tx:e?e.innerText.replace(/\s+/g,' ').slice(0,160):'',inB:b?/My trades/.test(b.innerText)&&!!b.querySelector('[data-sold]'):false}});
 ok(hm.vis&&/SO/.test(hm.tx)&&/WOLF Swing/.test(hm.tx)&&!/Trend · WOLF/.test(hm.tx),'Home: my open trade stands open with its result, named WOLF Swing '+JSON.stringify(hm));
 await ev("go('sig')");await p.waitForTimeout(1500);const sg=await p.evaluate(()=>{const r=[...document.querySelectorAll('#view b[data-t="SO"]')].map(b=>b.closest('div[style*="grid"]')).filter(Boolean).map(e=>e.textContent.replace(/\s+/g,' '));return r.join(' | ').slice(0,300)});
 {const hd=await p.evaluate(()=>{const b=document.querySelector('#view b[data-t="SO"]'),r=b&&b.closest('div[style*="grid"]');let e=r&&r.previousElementSibling,under=false;while(e){if(/Not bought, the entry time/.test(e.textContent)&&!e.querySelector('[data-t]'))under=true;e=e.previousElementSibling}return under});ok(!hd,'Signals: my own trade is not listed under "Not bought"')}
 ok(/You own it · my price 85/.test(sg)&&!/Buy at the next open/.test(sg),'Signals: the row of a stock I logged says "You own it" with my price | '+sg);
 await ev("POS['NVDA|4h|2026-12-15']={px:120,amt:500,cur:'$',ts:Date.now()-3e8};open('NVDA')");await p.waitForTimeout(2800);const ow=await p.evaluate(()=>{const e=document.querySelector('.actcard [data-own]');return e?e.textContent.replace(/\s+/g,' '):'DBG '+document.querySelectorAll('.actcard').length+' '+(document.querySelector('.actcard')||{textContent:''}).textContent.slice(0,200)});
 ok(/My trade: bought at \$120/.test(ow)&&/%/.test(ow),'stock page of a stock I own: my price and result on the answer card | '+ow);
 await ev("delete POS['NVDA|4h|2026-12-15'];askSold(Object.keys(POS)[0])");await p.waitForTimeout(600);await p.fill('#mtP','95');await p.click('#mtS');await p.waitForTimeout(900);
 const sv=await p.evaluate(()=>{const e=document.getElementById('svdT');return e?e.closest('#sheet').textContent.replace(/\s+/g,' '):'DBG '+(document.getElementById('sheet')||{textContent:'no sheet'}).textContent.slice(0,200)+' done '+localStorage.getItem('wt_done')});
 ok(/Saved: SO \+\$118/.test(sv)&&/My result/.test(sv)&&/\+11\.76%/.test(sv),'after "I sold": a sheet says it was saved, with the result and where it is | '+sv.slice(0,160));
 await p.click('#svdX');await ev("go('home')");await p.waitForTimeout(1800);
 const rs=await p.evaluate(()=>{const e=document.getElementById('rsc');return {top:!!e&&e.parentElement.id==='view',grp:e?e.dataset.mg:'',tx:e?e.innerText.replace(/\s+/g,' ').slice(0,200):''}});
 ok(rs.top&&/\+\$118/.test(rs.tx)&&/1 trade ·/.test(rs.tx)&&!/1 trades/.test(rs.tx)&&!/Well done for following/.test(rs.tx),'My result is a section of its own with my sale, without praise for a plan '+JSON.stringify(rs));
 await ev("OWNF=true;render()");await p.waitForTimeout(900);const n0=await ev("Object.keys(POS).length");await p.evaluate(()=>{const s=(i,v)=>{const e=document.getElementById(i);if(e)e.value=v};s('ofT','AMD');s('ofP','100');s('ofA','-500');document.getElementById('ofS').click()});await p.waitForTimeout(500);
 ok(await ev("Object.keys(POS).length")===n0&&!!(await p.$('#ofA')),'own trade with amount -500 is refused');
 await ev("OWNF=false;render();lockSheet()");await p.waitForTimeout(400);await p.fill('#lkN','1234');await p.fill('#lkN2','1243');await p.click('#lkOn');await p.waitForTimeout(500);
 const l1=await p.evaluate(()=>({er:document.getElementById('lkE').textContent,set:!!localStorage.getItem('wt_lock')}));ok(/not the same/.test(l1.er)&&!l1.set,'PIN typed twice: two different PINs set no lock '+JSON.stringify(l1));
 await p.fill('#lkN2','1234');await p.click('#lkOn');await p.waitForTimeout(2500);ok(await p.evaluate(()=>!!localStorage.getItem('wt_lock')),'the same PIN twice sets the lock');
 await ev("lockShow(false)");await p.waitForTimeout(400);const lf=await p.evaluate(()=>{const d=document.getElementById('lkFg');return d?d.textContent:''});ok(/Forgot the PIN/.test(lf)&&/erase WOLF/.test(lf),'lock page says what a forgotten PIN means');await c.close()}
// readers 25 Dec 2026: a name from the wider list (hourly file) is never called "live", and its day move carries the time of that list
{const J=JSON.parse(fs.readFileSync(TD+'elc.json','utf8')),W={at:new Date(Date.parse(J.at)-3*36e5).toISOString(),items:{GOOG:Object.assign({},J.items.NVDA,{sym:'GOOG'})}};
 const {c,p}=await mk('pro','',async p=>{await p.clock.install({time:new Date(Date.parse(J.at)+8*6e4)});await p.route(/raw\.githubusercontent\.com\/.*\/wide\/elc\.json/,r=>r.fulfill({body:JSON.stringify(W),contentType:'application/json'}));await p.route(/raw\.githubusercontent\.com\/.*\/wide\/c\//,r=>r.fulfill({body:fs.readFileSync(TD+'c/NVDA.json','utf8'),contentType:'application/json'}))});
 await p.waitForTimeout(3000);const st=await p.evaluate(()=>window.__ev("mktState().st"));await p.evaluate(()=>window.__ev("open('GOOG')"));await p.waitForTimeout(4000);
 const h=await p.evaluate(()=>{const e=document.querySelector('#view h2');return {tx:e?e.textContent.replace(/\s+/g,' '):'',dot:e?e.querySelectorAll('.live').length:-1,w:!!document.querySelector('[data-wold]')}});
 if(st==='open')ok(h.w&&h.dot===0&&!/\blive\b(?! price)/i.test(h.tx.replace(/not live/,''))&&/updated hourly, not live/.test(h.tx),'wide name in market hours: its price carries the time of the hourly list, no "live" '+JSON.stringify(h));
 else ok(false,'wide check needs market hours in the test clock, state '+st);await c.close()}
// readers C1 + C2 (25 Dec 2026)
{const {c,p}=await mk('adv','');await p.waitForTimeout(3000);await p.evaluate(()=>window.__ev("doneAdd([{t:'ZZ',pid:'own|ZZ|1',sys:'own',amt:1000,cur:'$',in:100,px:110,r:10,pnl:100,kind:'logged sale',src:'typed',ts:Date.now()}]);render()"));await p.waitForTimeout(1500);
 const a=await p.evaluate(()=>{const e=document.querySelectorAll('#rsc');return {n:e.length,top:!!e[0]&&e[0].parentElement.id==='view',tx:e[0]?e[0].textContent.slice(0,120):''}});ok(a.n===1&&a.top&&/\+\$100/.test(a.tx),'Advanced Home has My result with my sale '+JSON.stringify(a));await c.close();
 const q=await mk('pro','#GOOG');await q.p.waitForTimeout(6000);await q.p.evaluate(()=>window.__ev("render()"));await q.p.waitForTimeout(1500);
 const t2=await q.p.evaluate(()=>document.getElementById('view').innerText.replace(/\s+/g,' ').slice(0,160));ok(/could not look for/.test(t2)&&!/Check the spelling/.test(t2),'#GOOG by link with the wider list refused: the message stays after a redraw | '+t2);await q.c.close()}
// readers C10 + C9 (25 Dec 2026): while the wider list is on its way a link says "Looking for", also after a redraw; the top price of a wider-list stock is in sight
{const J=JSON.parse(fs.readFileSync(TD+'elc.json','utf8')),W={at:new Date(Date.parse(J.at)-3*36e5).toISOString(),items:{GOOG:Object.assign({},J.items.NVDA,{sym:'GOOG'})}};
 const {c,p}=await mk('beg','#GOOG',async p=>{await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}});await p.route(/raw\.githubusercontent\.com\/.*\/wide\/elc\.json/,async r=>{await new Promise(z=>setTimeout(z,5000));r.fulfill({body:JSON.stringify(W),contentType:'application/json'})});await p.route(/raw\.githubusercontent\.com\/.*\/wide\/c\//,r=>r.fulfill({body:fs.readFileSync(TD+'c/NVDA.json','utf8'),contentType:'application/json'}))});
 await p.waitForTimeout(2500);await p.evaluate(()=>window.__ev("render()"));await p.waitForTimeout(400);const t1=await p.evaluate(()=>document.getElementById('view').innerText.replace(/\s+/g,' ').slice(0,140));
 ok(/Looking for GOOG/.test(t1)&&!/Check the spelling/.test(t1),'link to a wider-list stock while the list loads: "Looking for", also after a redraw | '+t1);
 await p.waitForTimeout(6500);const r=await p.evaluate(()=>{const h=document.querySelector('#view h2'),e=h&&h.querySelector('[data-lp]'),d=e&&e.closest('details');return e?{v:e.getBoundingClientRect().height>0,shut:!!d&&!d.open,in:h.innerText.includes(e.textContent.trim())}:{no:1}});
 ok(!r.no&&r.v&&!r.shut&&r.in,'wider-list stock: the price is in sight at the top, not behind an info sign '+JSON.stringify(r));await c.close()}
// 25 Dec 2026: the Simple word swap made "daily 200-day average" out of "daily EMA 200"
{const {c,p}=await mk('beg','#BTC',async p=>{await p.addInitScript(()=>{try{Object.defineProperty(window,'mlAll',{get:()=>false,set(){},configurable:true})}catch(e){}})});await p.waitForTimeout(5000);
 const t=await p.evaluate(()=>document.getElementById('view').textContent);const bad=t.match(/daily \d+-(day|candle) average/g)||[];ok(/200-day average/.test(t)&&!bad.length&&!/EMA/.test((document=>0,t.match(/under its [^.]{0,30}/)||[''])[0]),'Simple Bitcoin page: "200-day average", never "daily 200-day average" | '+bad.slice(0,3).join(', '));await c.close()}
ok(errs.length===0,'no page errors '+errs.slice(0,3).join(' | '));
console.log(`function review: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})().catch(e=>{console.log(e.message);console.log('test crashed: 0 passed, 1 failed');process.exit(1)});
