// Home on a day without a Buy (quiet.js, owner 29 Dec 2026): the time WOLF looks next, the reader's own day, and never a time at which nothing happens.
process.env.WOLF_ML='1';const Q=require('../../quiet.js');const {chromium}=require('playwright');let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}},J=JSON.stringify,ms=Date.parse;
process.env.TZ='Europe/Oslo';
const off=ms_=>{const s=new Date(ms_).toLocaleString('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).match(/GMT([+-]\d+)/);return +s[1]},HOL=['2026-12-25','2027-01-01','2027-11-25'],EARLY=['2026-12-24','2027-11-26'];
const C={nyDay:x=>new Date(x).toLocaleDateString('en-CA',{timeZone:'America/New_York'}),nyHol:d=>HOL.includes(d),nyMs:s=>{const b=ms(s.replace(' ','T')+'Z');return b-off(b)*36e5},nyClose:d=>d+(EARLY.includes(d)?' 13:00':' 16:00')};
// 1) the time in words, in Oslo. Norway changes the clock on 28 Mar 2027, New York on 14 Mar: for two weeks the check is at 20:30
for(const [n,now,last,h,s] of [
 ['a trading day, morning','2026-12-29T08:00:00Z','2026-12-28T20:52:00Z','WOLF looks for a Buy tonight at 21:30',/Once every US trading day/],
 ['while it looks','2026-12-29T20:40:00Z','2026-12-28T20:52:00Z','WOLF is looking for a Buy now',/before 22:00/],
 ['after the check','2026-12-29T21:10:00Z','2026-12-29T20:52:00Z','No Buy tonight',/looked at 21:52\. It looks again tomorrow at 21:30/],
 ['Friday night','2027-01-08T21:10:00Z','2027-01-08T20:52:00Z','No Buy tonight',/again on Monday at 21:30/],
 ['Saturday','2027-01-09T10:00:00Z','2027-01-08T20:52:00Z','WOLF looks for a Buy on Monday at 21:30',/./],
 ['Christmas Day is closed','2026-12-25T10:00:00Z','2026-12-24T17:52:00Z','WOLF looks for a Buy on Monday at 21:30',/./],
 ['early close','2026-12-24T08:00:00Z','2026-12-23T20:52:00Z','WOLF looks for a Buy tonight at 18:30',/./],
 ['two weeks in March','2027-03-16T08:00:00Z','2027-03-15T19:52:00Z','WOLF looks for a Buy tonight at 20:30',/./],
 ['after both clocks changed','2027-03-30T08:00:00Z','2027-03-29T19:52:00Z','WOLF looks for a Buy tonight at 21:30',/./]]){const r=Q.say(ms(now),ms(last),C);ok(r[0]===h&&s.test(r[1]),n+' | '+J(r))}
// 2) the money of one day
ok(Math.abs(Q.dayMoney({amt:1000,px:100},10,110,false)-100)<1e-9,'100 a share yesterday, 110 now: +100 on ten shares');ok(Math.abs(Q.dayMoney({amt:1000,px:105},10,110,true)-1000*(110/105-1))<1e-9,'bought today: since the buy');ok(Q.dayMoney({px:100},10,110,false)===null,'no amount, no money');
// 3) the page
(async()=>{const b=await chromium.launch(),SH=process.env.WOLF_SHOTS,errs=[];
const own={'own|NVDA|1':{own:1,t:'NVDA',px:120.55,q:10,amt:1205.5,cur:'$',tp:null,sl:null,wx:true,ts:1},'own|KO|2':{own:1,t:'KO',px:60,amt:5000,cur:'kr',tp:null,sl:null,wx:true,ts:1}},quietFile={ok:true,why:'',check:{at:'2026-12-16T20:52:00Z',buy:[]},trades:[],closed:[]};
// yesterday's official close is set here, so that the day of the two shares is the same on invented data (GitHub) and on a snapshot: NVDA +10%, KO +2%
const EL=wolfData('trade/data/elc.json').items,PX={...wolfData('trade/data/px.json')};PX.off={d:'2026-12-16',ts:'2026-12-16T21:05:00Z',c:{NVDA:EL.NVDA.px/1.1,KO:EL.KO.px/1.02},pc:{}};PX.px={...PX.px,NVDA:EL.NVDA.px,KO:EL.KO.px};
const run=async(n,{w=390,look='dark',lv='beg',dips=quietFile,pos,hash='',ls={},fx,at='2026-12-17T18:20:00Z'},fn)=>{const c=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block',deviceScaleFactor:SH?2:1,timezoneId:'Europe/Oslo'}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.clock.install({time:new Date(at)});
  await p.route(/data\/dips\.json/,r=>dips===404?r.fulfill({status:404,body:''}):dips===0?r.abort():r.fulfill({contentType:'application/json',body:J(dips)}));
  await p.route(/data\/px\.json/,r=>r.fulfill({contentType:'application/json',body:J(PX)}));
  if(fx)await p.route(/data\/movers\.json/,r=>r.fulfill({contentType:'application/json',body:J({at:'2026-12-17T18:10:00Z',fx:{NOK:{r:10.5,at:'2026-12-17T18:10:00Z'}},cards:[{t:'SPY'}]})}));
  await p.addInitScript(([l,k,o,x])=>{for(const [a,v] of [['wt_gd','0'],['wt_inst','1'],['wt_welcomed','1'],['wt_lvl',l],['wt_look',k],...Object.entries(x)])localStorage.setItem(a,v);if(o)localStorage.setItem('wt_pos',o)},[lv,look,pos&&J(pos),ls]);
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+hash,{waitUntil:'networkidle'});await p.waitForTimeout(1800);if(SH)await p.screenshot({path:`${SH}/qd-${n}.png`});await fn(p);await c.close()};
const t=(p,q)=>p.evaluate(q=>[...document.querySelectorAll(q)].filter(e=>e.offsetParent).map(e=>e.innerText).join(' ').replace(/\s+/g,' ').trim(),q),wide=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
for(const [w,look,fx] of [[390,'dark',1],[320,'light',1],[375,'dark',0]]){
  await run('none-'+w,{w,look},async p=>{const s=await t(p,'#mtc');ok(/WOLF looks for a Buy tonight at 21:30/.test(s)&&!/Nothing to buy/.test(s)&&/Not financial advice/.test(await p.evaluate(()=>getComputedStyle(document.querySelector('#mtc'),'::after').content+document.querySelector('#mtc').innerText)),w+' owns nothing: the next look, no large no | '+s.slice(0,200));ok(await wide(p)<=0,w+' no sideways scroll')});
  await run('own-'+w,{w,look,fx,pos:own,ls:{wt_cur:'kr'}},async p=>{const s=await t(p,'.qdy');ok((fx?/^Your day: [+−][\d,]+ kr WOLF looks for a Buy tonight at 21:30\./:/^WOLF looks/).test(s)&&/NVDA/.test(s)&&/KO/.test(s)&&/\$/.test(s)&&/ kr/.test(s),w+' own shares: the day in the money of each trade | '+s);ok(await p.$$eval('.qdO button',l=>l.every(e=>e.getBoundingClientRect().height>=44)),w+' rows 44 px');ok(await wide(p)<=0,w+' no sideways scroll');await p.click('[data-qd=NVDA]');await p.waitForTimeout(500);ok(/NVDA/.test(await p.evaluate(()=>location.hash)),w+' a row opens the share')})}
// a share without a price for today is still on Home: as a row beside the others, or in the line "You own" when it stands alone (29 Dec 2026)
const no={'own|ZZN|5':{own:1,t:'ZZN',px:50,amt:null,cur:'kr',ts:5}};
await run('noprice',{pos:{...own,...no},ls:{wt_cur:'kr'}},async p=>{const s=await t(p,'.qdy');ok(/ZZN no price today/.test(s)&&/NVDA/.test(s)&&!/Your day/.test(s),'a share without a price today stays in the list, and no total is shown | '+s);await p.click('.qdT');await p.waitForSelector('#sheet');ok(/ZZN/.test(await p.$eval('#sheet',e=>e.innerText)),'the head of the card opens the list of what you own')});
// close to a Buy: only in the last two hours before the look, only from a fresh list, never as a Buy (the look is at 20:30 world time)
const nr=[{sym:'KO',px:70.1,at:'2026-12-17T18:50:00Z',need:70.4},{sym:'PFE',px:25.1,at:'2026-12-17T18:50:00Z',need:25}],nf=(o={})=>({...quietFile,near:nr,near_at:'2026-12-17T18:50:00Z',...o});
const D=require('../../dips.js'),N=(o,t)=>D.near(nf(o),ms(t)).length;
ok(N({},'2026-12-17T18:55:00Z')===1&&N({},'2026-12-17T19:25:00Z')===0&&N({ok:false},'2026-12-17T18:55:00Z')===0&&N({near_at:undefined},'2026-12-17T18:55:00Z')===0&&N({near:[{sym:'KO',px:75,need:70}]},'2026-12-17T18:55:00Z')===0,'one name at the price; an old list, a failed look, no look and a price above it: no name');
for(const [w,look] of [[390,'dark'],[320,'light']])await run('near-'+w,{w,look,dips:nf(),at:'2026-12-17T18:52:00Z'},async p=>{const s=await t(p,'.qdN');ok(/^Close to a Buy not a Buy yet KO .*\$70\.10 WOLF decides at 21:30\. In past tests, more than half of such names did not become a Buy\.$/.test(s)&&!/PFE|enough/.test(s),w+' only names at the price, no row says that something is met | '+s);ok(await wide(p)<=0&&await p.$$eval('.qdN button',l=>l.every(e=>e.getBoundingClientRect().height>=44)),w+' fits, rows 44 px');await p.click('.qdN [data-qd=KO]');await p.waitForSelector('.mlFront .mlFrW');await p.waitForTimeout(700);const f=await t(p,'.mlFront>.mlFrC');if(SH)await p.screenshot({path:`${SH}/qd-near-open-${w}.png`});ok(/^Wait Not a Buy yet\. WOLF decides at 21:30\./.test(f)&&!await p.$('.mlFront [data-bought]')&&!/Buy KO|I bought/.test(await t(p,'#view')),w+' a tap opens Wait with the same reason and no Buy button | '+f)});
await run('near-early',{dips:nf({near_at:'2026-12-17T18:15:00Z'})},async p=>ok(!await p.$('.qdN'),'more than two hours before the look: no list, because nothing was measured there'));
await run('alone',{pos:no,ls:{wt_cur:'kr'}},async p=>{ok(!await p.$('.qdO')&&await p.evaluate(()=>{const e=document.querySelector('[data-tok=mine]');return !!e&&e.checkVisibility()&&/ZZN/.test(e.innerText)}),'alone without a price: Home says You own ZZN')});
await run('nojob',{dips:404},async p=>{const s=await t(p,'.qdy');ok(!/\d\d:\d\d/.test(s)&&/No new signal right now/.test(s),'the job does not run: no time is promised | '+s)});
await run('old',{dips:{...quietFile,check:{at:'2026-12-10T20:52:00Z',buy:[]}}},async p=>{const s=await t(p,'#mtc');ok(!/looks for a Buy/.test(s)&&/could not check/i.test(s),'an old check is never shown as working | '+s.slice(0,160))});
await run('lost',{dips:0},async p=>{ok(!await p.$('.qdy'),'the list is not read: this page waits')});
await run('pro',{lv:'pro'},async p=>{ok(!await p.$('.qdy'),'Pro keeps its own Home')});
for(const w of [390,320])await run('wait-'+w,{w,hash:'#BTC'},async p=>{const r=await p.evaluate(()=>{const b=document.querySelector('.mlFrW b');return [b.textContent,parseFloat(getComputedStyle(b).fontSize),document.querySelector('.mlFrC').getBoundingClientRect().height]});ok(r[0]==='Wait'&&r[1]<=20&&r[2]<150,w+' symbol page: Wait is a small line | '+J(r));ok(/Profit not proven/.test(await t(p,'.mlFrC')),w+' the warning stays')});
ok(!errs.length,'no page errors '+errs.join(';'));await b.close();console.log(`quiet: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
