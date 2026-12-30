// 30 Dec 2026: the reader of these checks has answered the three questions on Home (wt_steps); a new reader's Home is held by five_test.js
// Three-week test of the alerts (owner, 29 Dec 2026): the result page counts right, says what it does not know, and "Not financial advice" stands in every signal section.
// node -r ./_offline.js alert_results_test.js ../../index.html      (17 Dec snapshot: WOLF_TEST_DATA; SHOT=<folder> saves pictures)
process.env.WOLF_ML='1';
const {chromium}=require('playwright');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}},SH=process.env.SHOT;
const R=(at,sym,rule,kind,way,o={})=>({id:at+sym+rule,at,src:'alerts',rule,group:'stock',kind,way,sym,title:`👀 Take a look: ${sym} · 🌱 WOLF Swing`,to:'all',start:[1,1,60],after:{},...o});
const V=(v,by,pct,m)=>({verdict:{v,by,at:'2026-12-30T15:00:00Z',pct,market_pct:m}});
const D='2026-12-29T15:0';const S={v:1,at:'2027-01-05T15:00:00Z',items:[
 R(D+'0:00Z','KO','m4','buy',1,{target:75,stop:60,phones:3,...V('hit','target',4.8,1.0)}),R(D+'1:00Z','PEP','m4','buy',1,{target:75,stop:60,phones:3,...V('miss','stop',-10.2,-1.0)}),R(D+'2:00Z','<img src=x onerror=1>','m4','buy',1,{stop:60,...V('hit','sold',1.2,0.3)}),R(D+'3:00Z','GE','m4','buy',1,{stop:60}),
 R(D+'4:00Z','MU','low4','look',1,{title:'x',phones:0,...V('hit','1d',2.0,0.5)}),R(D+'5:00Z','BTC','low1','look',1,{group:'coin',title:'x',...V('miss','1d',-1.0,-0.5)}),R(D+'6:00Z','AMD','yellow','look',-1,{title:'x',...V('hit','1d',-3.0,-0.5)}),
 R(D+'7:00Z','ARM','yellow','look',1,{title:'x',to:'watchlist',...V('hit','1d',3.0,0.5)}),R(D+'8:00Z','KO','m4','sell',-1,{title:'🔴 SELL KO · WOLF Swing'}),R(D+'9:00Z','KO','hermes','look',0,{title:'⚠️ Near stop · KO · Hermes'}),
 R('2026-12-28T22:59:59Z','OLD','m4','buy',1,V('hit','target',50,0)),R('2027-01-19T23:00:00Z','NEW','m4','buy',1)]};
const b=await chromium.launch();
for(const [w,lv,look] of [[390,'beg','dark'],[320,'beg','nordic'],[320,'pro','nordic'],[390,'pro','dark']]){const n=lv+' '+w+' '+look,errs=[],p=await(await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:SH?2:1,serviceWorkers:'block',hasTouch:true})).newPage();p.on('pageerror',e=>/localStorage/.test(e.message)||errs.push(e.message));
 let mode='ok';await p.route(/data\/sent-alerts\.json/,r=>mode==='ok'?r.fulfill({contentType:'application/json',body:JSON.stringify(S)}):r.fulfill({status:mode==='bad'?500:200,contentType:'application/json',body:mode==='empty'?'{"v":1,"at":"2027-01-05T15:00:00Z","items":[]}':'oops'}));
 await p.clock.install({time:new Date('2026-12-17T20:45:00Z')});await p.addInitScript(([l,k])=>{try{for(const [a,v] of [['wt_gd','0'],['wt_steps','broker,own,alerts'],['wt_inst','1'],['wt_lvl',l],['wt_look',k]])localStorage.setItem(a,v)}catch(e){}},[lv,look]);
 const W=async ms=>{await p.clock.runFor(ms);await p.waitForTimeout(150)},go=async h=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html'+h);await p.waitForTimeout(600);await W(3000);await p.waitForTimeout(300)};
 await go('');await p.evaluate(()=>{const f=Date.now;const d=Date.parse('2027-01-05T16:00:00Z')-f();Date.now=()=>f()+d});
 const show=async()=>{await p.evaluate(()=>inboxSheet());await W(200);await p.click('#ibRes');await p.waitForTimeout(300);await W(200);return p.evaluate(()=>document.querySelector('#sheet .arS').innerText.replace(/\s+/g,' '))};
 const t=await show();ok(/Day 8 of 22/.test(t),n+': the day of the test '+t.slice(0,90));ok(/4 hit 2 missed 1 open/.test(t),n+': hit, missed, open: '+t.slice(60,220));
 const K=await p.evaluate(()=>[...document.querySelectorAll('.arK[data-ark]')].map(e=>[e.dataset.ark,e.querySelector('summary').innerText.replace(/\s+/g,' ')]));const k=q=>(K.find(x=>x[0].includes(q))||['',''])[1];
 ok(K.length===4&&K[0][0].startsWith('b|WOLF Swing'),n+': four kinds, trades first '+JSON.stringify(K.map(x=>x[0])));
 ok(/4 alerts: 2 hit, 1 missed, 1 open/.test(k('Swing'))&&/Target reached: 1 of 2 that named one/.test(k('Swing'))&&/Average −1\.4% after costs\. S&P 500 at the same time \+0\.1%/.test(k('Swing'))&&/Too few to judge: 3 of 30/.test(k('Swing')),n+': Swing '+k('Swing'));
 ok(!/of 100|Any moment/.test(t)&&/1 alert: 1 hit, 0 missed/.test(k('low4'))&&/Bitcoin at the same time −0\.5%/.test(k('low1'))&&/The price moved −3\.0% on average/.test(k('yellow')),n+': information kinds '+JSON.stringify(K));
 const rate=m=>p.evaluate(([r,m])=>window.WRES.html({v:1,at:r.at,items:[...Array(m)].map((_,i)=>({...r,id:'q'+i,verdict:{...r.verdict,v:i%3?'miss':'hit'}}))},Date.now()),[S.items[4],m]);
 const r29=await rate(29),r30=await rate(30);ok(!/of 100/.test(r29)&&/29 of 30 finished/.test(r29)&&/Hit 33 of 100\. Any moment: 50 of 100/.test(r30)&&!/Too few/.test(r30),n+': a rate only from 30 finished alerts');
 ok(!/OLD|NEW|ARM/.test(t)&&/1 older alerts? from before/.test(t),n+': before, after and watchlist-only messages are not counted');ok(/Not financial advice/.test(t),n+': not financial advice on the page');
 ok(await p.evaluate(()=>!document.querySelector('.arS img')),n+': text from the file is never markup');
 await p.evaluate(()=>document.querySelectorAll('.arK').forEach(e=>e.open=true));await W(100);const u=await p.evaluate(()=>document.querySelector('.arS').innerText.replace(/\s+/g,' '));
 ok(/reached 3 phones/.test(u)&&/reached no phone/.test(u)&&/Listed, not counted 2/.test(u)&&/fell to the stop/.test(u)&&/no result yet/.test(u),n+': every alert with its result '+u.slice(300,700));
 ok(await p.evaluate(()=>{const s=document.querySelector('#sheet .sum');return s.scrollWidth<=s.clientWidth+1}),n+': nothing wider than the sheet');
 if(SH){await p.evaluate(()=>document.querySelectorAll('.arK').forEach((e,i)=>e.open=i===0));await W(100);await p.screenshot({path:`${SH}/results-${lv}-${w}.png`})}
 await p.click('.arX');mode='empty';ok(/No alert in the test yet/.test(await show()),n+': an empty record says so');await p.click('.arX');mode='bad';ok(/could not be loaded/.test(await show()),n+': a failed load says so');await p.click('.arX');
 // Not financial advice in every section that gives a signal
 // counts what is painted: every such line gets a pure colour, then the bands of that colour are counted on a picture of the whole page (folded sections do not paint)
 const lines=async()=>{const q=await p.evaluate(()=>{document.head.insertAdjacentHTML('beforeend','<style>.zzL::after{background:#f0f!important;color:#f0f!important;opacity:1!important}#nav{display:none!important}</style>');let n=0;for(const e of document.querySelectorAll('#view *,#foot'))if(/Not financial advice/.test(getComputedStyle(e,'::after').content)){e.classList.add('zzL');n++}for(const e of document.querySelectorAll('.hdN>span:last-child')){e.style.cssText='background:#f0f!important;color:#f0f!important';n++}return n});
  const png=(await p.screenshot({fullPage:true})).toString('base64');return p.evaluate(async d=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const D=x.getImageData(0,0,c.width,c.height).data;let n=0,on=false;
   for(let y=0;y<c.height;y++){let k=0;for(let q=0;q<c.width;q++){const o=(y*c.width+q)*4;if(D[o]>240&&D[o+1]<15&&D[o+2]>240)k++}const h=k>20;if(h&&!on)n++;on=h}return n},png)};
 const nfa=()=>p.evaluate(()=>[...document.querySelectorAll('#view *')].filter(e=>(getComputedStyle(e,'::after').content.includes('Not financial advice')||!!e.querySelector(':scope>.hdN'))&&e.getClientRects().length).map(e=>e.id||e.dataset.f2||[...e.classList].join('.')));
 await go('');ok((await nfa()).includes('mtc'),n+': on Home '+JSON.stringify(await nfa()));if(lv==='beg'&&w===390)ok(await p.evaluate(()=>{const m=document.querySelector('#mlTabs .mlMore').getBoundingClientRect(),n=document.getElementById('nav').getBoundingClientRect();return m.bottom<=n.top}),n+': More stays on the first screen');if(SH)await p.screenshot({path:`${SH}/home-${lv}-${w}.png`});
 if(lv==='beg')for(const h of ['','#BTC','#NVDA','#MU']){await go(h);const l=await lines();ok(l===1,n+': the line stands once in Simple '+h+' '+JSON.stringify(l))}
 await go('#MU');let L=await nfa();ok(L.some(x=>/mlFrC|actcard/.test(x)),n+': at the answer of a symbol '+JSON.stringify(L));if(SH)await p.screenshot({path:`${SH}/mu-${lv}-${w}.png`,fullPage:true});
 await p.evaluate(()=>[...document.querySelectorAll('button')].filter(e=>e.textContent.trim()==='Signals').pop().click());await W(1200);L=await nfa();ok(L.includes('sgTodo')&&L.length>=2,n+': on Signals '+JSON.stringify(L));if(SH)await p.screenshot({path:`${SH}/sig-${lv}-${w}.png`,fullPage:true});
 ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+': page not wider than the screen');
 // Info alerts go on by themselves, a saved OFF stays off
 const np=async v=>{await p.evaluate(v=>v==null?localStorage.removeItem('wt_np'):localStorage.setItem('wt_np',v),v);await p.evaluate(()=>bellSheet());await W(100);const o=await p.evaluate(()=>/ON$/.test(document.querySelector('[data-np=turn]').innerText.trim()));await p.evaluate(()=>document.getElementById('sheet').remove());return o};
 ok(await np(null)&&await np('{"quiet":true}')&&!await np('{"turn":false}')&&await np('{"turn":true}'),n+': info alerts on unless switched off');
 ok(!errs.length,n+': no script errors '+errs.join(' | '));await p.close()}
await b.close();console.log(`alert results: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
