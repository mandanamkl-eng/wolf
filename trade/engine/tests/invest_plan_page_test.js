// The long-term plan card on the Invest page. node -r ./_offline.js invest_plan_page_test.js   (SHOTS=<folder> saves pictures)
const {chromium}=require('playwright');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch(),errs=[];for(const w of [320,390,1200])for(const lang of ['en','fa']){const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:process.env.SHOTS?2:1,serviceWorkers:'block'}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(l=>{if(!localStorage.getItem('lang'))localStorage.setItem('lang',l)},lang);await p.goto('https://mandanamkl-eng.github.io/wolf/');await p.waitForSelector('#ip_o .ipr');const y=new Date().getFullYear(),id=lang+' '+w,
  rows=()=>p.$$eval('#ip_o .ipr',e=>e.map(x=>x.textContent)),txt=()=>p.textContent('#ip_o');
  ok((await rows()).length===4,id+': four answers');ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+': fits');
  ok(await p.$$eval('#ip_s .on',e=>e.length)===0&&/Press one|یکی از دو/.test(await txt()),id+': no size is chosen for the person');await p.click('[data-k=calm]');
  if(process.env.SHOTS)await (await p.$('#iplan')).screenshot({path:`${process.env.SHOTS}/plan-${lang}-${w}.png`});
  await p.fill('#ip_a','2000');await p.click('[data-k=calm]');const t=await txt();ok(lang==='en'?/1,200 kr in the fund, 800 kr in savings/.test(t):/۱٬۲۰۰ کرون در صندوق و ۸۰۰ کرون/.test(t),id+': calm split '+t);
  await p.fill('#ip_y',String(y+5));ok(!/fund|صندوق/.test(await txt()),id+': 5 years never names a fund');
  await p.fill('#ip_y',String(y-1));ok((await rows()).length===0,id+': past year gives no plan');await p.fill('#ip_a','');ok((await rows()).length===0,id+': empty amount gives no plan');
  await p.fill('#ip_a','500');await p.fill('#ip_y',String(y+12));await p.reload();await p.waitForSelector('#ip_o .ipr');ok(await p.inputValue('#ip_a')==='500'&&await p.$eval('[data-k=calm]',e=>e.classList.contains('on')),id+': remembered');
  await p.click('#modes [data-m=step]');ok(await p.$eval('#iplan',e=>e.hidden),id+': only in Invest');await p.click('#modes [data-m=invest]');ok(await p.isVisible('#iplan'),id+': back');
  await p.click('#lang');ok(/Not a promise|قول نیست/.test(await txt()),id+': language switch keeps the card and the warning');await c.close()}
ok(!errs.length,'no page errors '+errs.join('|'));console.log(`invest plan page: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
