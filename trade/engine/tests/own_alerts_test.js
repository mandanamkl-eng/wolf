// Own price alerts: set above and below from the page of a name, list, remove, all names in one list, what the push server gets, and what the app refuses. By taps, both levels, 390 and 320.
const {chromium}=require('playwright');const SH=process.env.SHOTS;let P=0,F=0;const ok=(c,m,x)=>{if(c)P++;else{F++;console.log('FAIL',m,x===undefined?'':JSON.stringify(x))}};
(async()=>{const b=await chromium.launch();
for(const [lv,w,look] of [['beg',390,'dark'],['pro',390,'light'],['beg',320,'light'],['pro',320,'dark']]){const N=`${lv} ${w} ${look}: `,c=await b.newContext({viewport:{width:w,height:780},serviceWorkers:'block',hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await c.clock.install({time:Date.parse('2026-12-17T20:45:00Z')});await c.addInitScript(([lv,look])=>{if(!localStorage.getItem('wt_lvl')){localStorage.setItem('wt_lvl',lv);localStorage.setItem('wt_look',look);localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')}},[lv,look]);
  const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));const go=async h=>{await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+h,{waitUntil:'networkidle'});await p.clock.runFor(3000);await p.waitForTimeout(500)};
  await go('#NVDA');const B='.symbar #alB';ok(await p.isVisible(B),N+'button on the page');const box=await p.locator(B).boundingBox(),fb=await p.locator('#fv').boundingBox(),kb=await p.locator('#bk').boundingBox();
  ok(box&&box.height>=44&&box.x>=kb.x+kb.width&&box.x+box.width<=fb.x&&fb.x+fb.width<=w,N+'button is 44 px and touches nothing',[kb,box,fb]);
  await p.tap(B);const px=await p.evaluate(()=>WTL.px('NVDA'));ok(px>0,N+'there is a price',px);if(SH)await p.screenshot({path:`${SH}/al-${lv}-${w}-1.png`});
  await p.tap('#alY');ok(/Type a price/.test(await p.textContent('#alT')),N+'empty = says what to do');
  await p.fill('#alI',String(px));await p.tap('#alY');ok(/price right now/.test(await p.textContent('#alT')),N+'the price of now is refused',await p.textContent('#alT'));
  const hi=+(px*1.1).toFixed(2),lo=+(px*.9).toFixed(2);await p.fill('#alI',String(hi).replace('.',','));ok(/rises to .*above now/.test(await p.textContent('#alT')),N+'sentence above, comma as decimal',await p.textContent('#alT'));await p.tap('#alY');
  await p.fill('#alI',String(lo));ok(/falls to .*below now/.test(await p.textContent('#alT')),N+'sentence below');await p.tap('#alY');await p.fill('#alI',String(lo));await p.tap('#alY');ok(/already/.test(await p.textContent('#alT')),N+'the same alert twice is refused');
  const rows=await p.$$eval('#alM .alR',a=>a.map(x=>x.innerText.replace(/\s+/g,' ')));ok(rows.length===2&&/^below/.test(rows[0])&&/^above/.test(rows[1])&&rows.every(r=>/% away/.test(r)),N+'both in the list',rows);if(SH)await p.screenshot({path:`${SH}/al-${lv}-${w}-2.png`});
  ok(await p.evaluate(()=>{const d=document.querySelector('#sheet>div');return d.scrollWidth<=d.clientWidth+1}),N+'nothing runs out of the sheet');ok(await p.$$eval('#sheet button',a=>a.filter(x=>x.offsetParent).every(x=>x.getBoundingClientRect().height>=43.5)),N+'every button 44 px');
  const own=await p.evaluate(()=>WT_LO());const back=own.map(o=>o.px*(1+(o.tp?o.tp:-o.sl)/100));ok(own.length===2&&Math.abs(back[0]/hi-1)<1e-5&&Math.abs(back[1]/lo-1)<1e-5&&own.every(o=>/^L\|NVDA\|/.test(o.id)),N+'the push server gets the same two prices',own);
  await p.tap('#alX');ok(/\(2\)/.test(await p.textContent(B)),N+'button counts');await p.waitForTimeout(100);
  await go('#BTC');await p.tap(B);await p.tap('[data-alq="-5"]');await p.tap('#alY');ok(await p.$$eval('#alM .alR',a=>a.length)===1,N+'a coin has its own list');await p.tap('#alX');
  await p.waitForTimeout(400);await go('');await p.evaluate(()=>WAL.all());const al=await p.$$eval('#alM .alR',a=>a.map(x=>x.innerText.replace(/\s+/g,' ')));ok(al.length===3&&al.some(x=>/^BTC below/.test(x))&&al.filter(x=>/^NVDA/.test(x)).length===2,N+'after a restart all three stand in one list',al);
  await p.tap('#alM .alR button');ok(await p.$$eval('#alM .alR',a=>a.length)===2&&(await p.evaluate(()=>JSON.parse(localStorage.wt_lines).length))===2,N+'Remove takes one away for good');
  // the price gets there while the app is open
  const h=await p.evaluate(()=>{const l=WTL.all().find(x=>x.t==='NVDA'&&x.lv>x.b);PXL.NVDA=l.lv*1.001;PXT.NVDA={ts:Date.now()+1000,src:'yh'};return l.id});await p.clock.runFor(3500);ok(await p.evaluate(i=>!!WTL.all().find(x=>x.id===i).hit,h),N+'reached is remembered');
  ok(await p.evaluate(()=>{WTL.add('NVDA',PXL.NVDA*1.2);return WTL.all().length===3}),N+'a new one after that');ok(!err.length,N+'no page error',err);await c.close()}
console.log(`own alerts: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
