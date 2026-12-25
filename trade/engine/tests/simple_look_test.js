// Simple, Trade page in plain words (owner, 25 Dec 2026: "I showed it to someone, they understood nothing"; "give only what is right, precise and easy").
// Runs with the REAL gate (this file is not in the flow list of _offline.js), so it sees what every user sees today: names WOLF watches, none to buy.
// node -r ./_offline.js simple_look_test.js ../../index.html      (17 Dec snapshot: WOLF_TEST_DATA)
process.env.WOLF_ML='1';
const {chromium}=require('playwright');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();
for(const [w,vh,look] of [[390,844,'dark'],[320,568,'light']]){const n='beg '+w+' '+look,errs=[],p=await(await b.newContext({viewport:{width:w,height:vh},serviceWorkers:'block',hasTouch:true})).newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.clock.install({time:new Date('2026-12-17T20:45:00Z')});await p.addInitScript(([l,k])=>{try{for(const [a,v] of Object.entries({wt_gd:'0',wt_inst:'1',wt_lvl:l,wt_look:k}))localStorage.setItem(a,v)}catch(e){}},['beg',look]);
 const W=async ms=>{await p.clock.runFor(ms);await p.waitForTimeout(120)},open=async x=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html'+x);await p.waitForTimeout(600);await W(3000);await p.waitForTimeout(400)};
 await open('');const L=await p.evaluate(()=>{try{return plainToday()}catch(e){return null}}),lv=await p.evaluate(()=>document.body.dataset.lv);
 ok(lv==='beg',n+': the page is in Simple ('+lv+')');ok(L&&L.k==='look'&&L.names.length>0,n+': the snapshot has names WOLF watches '+JSON.stringify(L));if(!L||L.k!=='look'){await p.close();continue}
 const names=[...new Set(L.names)],h=await p.evaluate(()=>{const m=document.getElementById('mth'),q=document.getElementById('q'),r=q.getBoundingClientRect();return {b:m.querySelector('b').textContent,say:(m.querySelector('.mlSay')||{}).textContent,cta:(m.querySelector('.mlCta')||{}).textContent,old:[...m.querySelectorAll('.mut')].some(e=>e.getClientRects().length&&/Watching only/.test(e.textContent)),q:r.width>150&&r.top>0&&r.bottom<innerHeight,ph:q.scrollWidth<=q.clientWidth+1,cb:m.querySelector('.mlCta').getBoundingClientRect().bottom,nav:document.getElementById('nav').getBoundingClientRect().top}});
 ok((names.length===1?h.b==='One thing to look at: '+names[0]:h.b===names.length+' things to look at')&&/Not a buy/.test(h.say||'')&&h.cta==='Take a look'&&!h.old,n+': the answer says in plain words that there is something to look at, not to buy '+JSON.stringify(h));
 ok(h.q&&h.ph,n+': the search box is in sight and its hint is not cut');ok(h.cb<=h.nav,n+': the one gold button is on the first screen');
 await p.click('#mth');await W(500);
 const c=await p.evaluate(()=>[...document.querySelectorAll('#mtb .mlLk')].map(k=>{const r=k.getBoundingClientRect();return {t:k.dataset.mlk,x:k.innerText,vis:r.width>0,fit:r.left>=0&&r.right<=innerWidth+1,rk:(()=>{try{return todoNow().watch.find(w=>w[0]===k.dataset.mlk)[1]}catch(e){return null}})()}}));
 ok(c.length===names.length&&c.every(k=>names.includes(k.t)),n+': one card for each watched name, the same names as the list '+JSON.stringify(c.map(k=>k.t)));
 for(const k of c){const t=await p.evaluate(rk=>{try{return clm(rk).test}catch(e){return null}},k.rk)||{};
  ok(k.vis&&k.fit&&/not a buy/i.test(k.x),n+' '+k.t+': the card says it is not a buy');
  ok(t.win!=null&&k.x.includes(`won ${t.win} of 100 times and lost ${100-t.win}`),n+' '+k.t+': the record gives both sides, from the claims table ('+t.win+')');
  ok(t.worst==null||k.x.includes(`Worst loss in the test: ${Math.abs(t.worst)}%`),n+' '+k.t+': the worst loss of the test is said');
  ok(!/σ|RSI|EMA|MACD|momentum|4hb|Trend|⭐|sigma/i.test(k.x),n+' '+k.t+': no rule name and no trader word on the card: '+k.x.replace(/\n/g,' | ').slice(0,160))}
 ok(await p.evaluate(()=>![...document.querySelectorAll('#mtb .mut')].some(e=>e.getClientRects().length&&/something to buy or sell/.test(e.textContent))),n+': no promise of a buy alert under cards that are not buys');
 ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+': nothing wider than the screen');
 if(c.length){await p.click('#mtb .mlLk');await W(900);ok(await p.evaluate(t=>location.hash==='#'+t&&!!document.querySelector('#view .det'),c[0].t),n+': a card opens its stock')}
 // the page of one stock: plain lines from plainOf in the answer, one reading line under each of her charts, charts untouched
 await open('#NVDA');await W(1000);const sp=await p.evaluate(()=>{const o=plainOf('NVDA'),d=document.querySelector('#view .det .actcard .mlPlainS');return {o:o&&{w:o.range&&o.range.word,lo:o.range&&o.range.lo,hi:o.range&&o.range.hi},x:d?d.innerText:'',n:document.querySelectorAll('#view .mlPlainS').length,wide:document.documentElement.scrollWidth<=innerWidth}});
 ok(sp.n===1&&sp.o&&sp.o.w&&new RegExp('^Over 12 months: '+(sp.o.w==='middle'?'in the middle of':sp.o.w+' in')+' its range').test(sp.x.split('\n').filter(l=>/range/.test(l))[0]||'')&&/In its short 4-hour cycle: near the (top|bottom)\./.test(sp.x)&&sp.x.includes(Number(sp.o.lo).toLocaleString('en-US',{maximumFractionDigits:2}))&&sp.x.includes(Number(sp.o.hi).toLocaleString('en-US',{maximumFractionDigits:2})),n+': the stock page says where the price is in its range, as plainOf gives it '+JSON.stringify(sp));
 const ty=await p.evaluate(()=>{const bad=[],ws=new Set();document.querySelectorAll('#view .actcard *,#view .mlPlainS *').forEach(e=>{if(e.closest('svg')||!e.getClientRects().length)return;const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.data.trim()).join(' ');if(own.length<12)return;const c=getComputedStyle(e);ws.add(c.fontWeight);if(parseFloat(c.fontSize)<14&&!/uppercase/.test(c.textTransform))bad.push(own.slice(0,30)+' '+c.fontSize)});const b=document.querySelector('#view .actcard .mlCta');return {bad,ws:[...ws],cta:b?b.getBoundingClientRect().bottom<=document.getElementById('nav').getBoundingClientRect().top:null}});
 ok(!ty.bad.length&&ty.ws.every(x=>x==='400'||x==='600'),n+': no sentence under 14 px in the answer, weights 400 and 600 only '+JSON.stringify(ty));
 if(w>=390)ok(ty.cta!==false,n+': the gold button of the stock page is on the first screen');
 await open('#PFE');await W(1000);const cond=await p.evaluate(()=>document.querySelector('#view .actcard').innerText);ok(!/momentum|oversold|RSI|MACD/i.test(cond),n+': the condition rows of the answer use no trader word '+(cond.match(/[^|\n]*(momentum|oversold)[^|\n]*/i)||[''])[0]);await open('#NVDA');await W(1000);
 ok(!/σ|RSI|EMA|MACD|sigma|divergence/i.test(sp.x)&&sp.wide,n+': no trader word in the plain lines, nothing wider than the screen');
 await p.evaluate(()=>{const b=[...document.querySelectorAll('#mlTabs button,#mlTabs [data-mt]')].find(x=>/Chart/.test(x.textContent));b&&b.click()});await W(900);
 const rd=await p.evaluate(()=>[...document.querySelectorAll('#view svg[data-cx]')].map(g=>{const h=g.parentElement.id==='bc'?g.parentElement:g,nx=h.nextElementSibling;return {cx:g.dataset.cx,r:nx&&nx.classList.contains('mlRead')?nx.textContent:'',inside:!!g.querySelector('.mlRead'),all:document.querySelectorAll('#view .mlRead').length}}));
 ok(rd.length===2&&rd.every(x=>x.r.startsWith('How to read')&&/not a promise/.test(x.r)&&!x.inside&&x.all===2),n+': one reading line under each of her two charts, outside the chart '+JSON.stringify(rd).slice(0,200));
 const ch=await p.evaluate(()=>{const b=[...document.querySelectorAll('#view .fdo')].find(e=>/Chance: up or down/.test(e.textContent)),c=b&&b.closest('.sum');const vis=q=>c?[...c.querySelectorAll(q)].filter(x=>x.getClientRects().length).length:-1;return {i:vis('.nfoT'),a:vis('.f2a')+vis('.mlOpen')}});
 ok(ch.i<=1&&ch.a===1,n+': the row "Chance: up or down" has one info sign and one arrow '+JSON.stringify(ch));
 const idle=await p.evaluate(()=>new Promise(r=>{let c=0;const o=new MutationObserver(l=>{c+=l.length});o.observe(document.body,{childList:true,subtree:true});setTimeout(()=>{o.disconnect();r(c)},2000)}));ok(idle<20,n+': the page is at rest when nothing happens (no rewrite loop): '+idle+' changes in 2 s');
 await p.evaluate(()=>{const b=[...document.querySelectorAll('#view .tabs button')].find(x=>x.textContent.trim()==='1d');b&&b.click()});await W(900);
 ok(await p.evaluate(()=>document.querySelectorAll('#view .mlRead').length===2),n+': still one line each after changing the timeframe');
 // search: a name finds its symbol, rows carry the real moon
 await open('');await p.fill('#q','nv');await W(800);const s=await p.evaluate(()=>{const r=[...document.querySelectorAll('[data-qs]')];return {n:r.length,moons:r.filter(x=>x.querySelector('.qm svg')).every(x=>x.querySelector('.qm svg.mlMoon')),cap:(r[0]&&r[0].parentNode.querySelector(':scope>p')||{}).textContent||''}});
 ok(s.n>0&&s.moons&&s.cap.length<90&&!/σ|Cycle Line/.test(s.cap),n+': search rows show the moon and one short line about it '+JSON.stringify(s));
 ok(!errs.length,n+': no script error '+errs);await p.close()}
await b.close();console.log(`simple look: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
