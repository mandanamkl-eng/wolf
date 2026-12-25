const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:1500},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');
await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
await p.addInitScript(()=>{if(localStorage.getItem('seeded'))return;localStorage.setItem('seeded','1');localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');
  const now=Date.now(),d=864e5,x=new Date();x.setHours(12,0,0,0);const mon=x.getTime()-((x.getDay()+6)%7)*d;   // Monday noon of this week
  const T=(t,amt,r,ts)=>({t,sys:'m4',amt,r,pnl:+(amt*r/100).toFixed(2),ts});
  localStorage.setItem('wt_done',JSON.stringify([T('AAA',1000,2,mon-15*d),T('BBB',1000,-1,mon-9*d),T('CCC',2000,1.5,mon-8*d),T('DDD',500,4,mon-2*d),T('EEE',1000,3,mon),T('FFF',1000,-0.5,mon+1000),T('GGG',2000,1,mon+2000)]))});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(900);
await p.evaluate(()=>{const m=document.getElementById('homeMore');if(m)m.open=true});   // review 1358: results sit in the folded 'More' block on the Simple home
let t=await p.evaluate(()=>document.getElementById('rsc')?document.getElementById('rsc').innerText:'');
ok(t.includes('This week')&&t.includes('+$45'),'this week = 30 − 5 + 20 = +$45: '+t.slice(0,90).replace(/\n/g,' | '));
ok(t.includes('3 trades')&&t.includes('2 won'),'3 trades, 2 won this week');ok(t.includes('1.1% on the money used'),'+45 on 4000 = 1.1%');
ok(t.includes('+$105'),'all time = 20−10+30+20+45 = +$105');ok(t.includes('green week'),'motivating line');
ok(!/following the plan|Well done/.test(t),'no praise without a known sale');
// B6: an early sale is named, a sale at WOLF's signal is praised
for(const [sig,re,no] of [[false,/One trade was sold before WOLF's sell signal/,/Well done/],[true,/You sold when WOLF said so/,/before WOLF's sell signal/]]){const q=await p.evaluate(s=>{const D0=JSON.parse(localStorage.getItem('wt_done')),l=D0.filter(d=>d.ts>=D0[4].ts);localStorage.setItem('wt_cj',JSON.stringify(l.map((d,i)=>({k:'sell',pid:d.t+'|m4|x',t:d.t,ts:d.ts,r:d.r,onSig:s||i>0}))));const h=resultCard();localStorage.removeItem('wt_cj');return h.replace(/<[^>]+>/g,' ')},sig);ok(re.test(q)&&!no.test(q),'sale on signal '+sig+': '+(q.match(/green week[^]{0,90}/)||[''])[0])}
await p.click('#rsc summary');const d=await p.evaluate(()=>document.getElementById('rsc').innerText);
ok(d.includes('71% (5 / 7)'),'win rate 5 of 7');ok(d.includes('+$15')&&d.includes('Average per trade'),'average +$15');ok(d.includes('Wins in a row')&&/Wins in a row\s*1/.test(d),'streak 1');ok(/Best trade\s*(CCC|EEE) \+\$30/.test(d),'best trade +$30');ok(/Worst trade\s*BBB −\$10/.test(d),'worst −$10');
p.on('dialog',d=>d.accept());await p.evaluate(()=>{const c=document.createElement('button');c.dataset.cur='kr';document.body.appendChild(c);c.click();c.remove()});await p.waitForTimeout(200);await p.evaluate(()=>{const m=document.getElementById('homeMore');if(m)m.open=true});t=await p.evaluate(()=>document.getElementById('rsc').innerText);ok(t.includes('+$45')&&!/45 (kr|NOK)/.test(t),'review 1358 item 2: switching to kr with saved dollar trades is refused; the numbers stay $ (never relabelled)');
await p.reload({waitUntil:'networkidle'});await p.waitForTimeout(700);ok((await p.evaluate(()=>{const m=document.getElementById('homeMore');if(m)m.open=true;return document.getElementById('rsc').innerText})).includes('+$45'),'still dollars after a restart');
await p.screenshot({path:'res.png',fullPage:false});const el=await p.$('#rsc');await el.screenshot({path:'res.png'});
ok(errs.length===0,'no page errors '+errs.join(';'));console.log(`result card: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
