// Safety layer in the app: loss-if-stopped line in the buy sheet, tested plan, too-many-trades warning, market pause note
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8')
 /* made-up symbols have no candles, so the second price source is given here; the real check is tested in science_release_test.js */
 .replace('function sourceCheck(t){','function sourceCheck(t){if(/^(ZZT|ZHF)$/.test(t))return {ok:true,fixture:true};');const b=await chromium.launch();const errs=[];
const open=async(m4,init)=>{const p=await b.newPage({viewport:{width:390,height:1200},serviceWorkers:'block'});p.on('pageerror',e=>errs.push(e.message));
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
  await wolfReady(p,{m4,px:{ZZT:100,ZHF:10}});   // inside the entry window with a fresh price, so the BUY is still valid
  await p.addInitScript(i=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');if(i)localStorage.setItem('wt_pos',i)},init||null);return p};
const M={open:{ZZT:{kind:'stocks',sig_d:WOLF_SIG_D,px:100,stop:85}},closed:[],wk:{},intense:{open:null},start:'2026-12-08',mkt:{ok:true,spy:724,e200:650}};
let p=await open(M);await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('ZZT|m4|2026-12-16'),{waitUntil:'networkidle'});await p.waitForTimeout(2500);
await p.fill('#mtA','1000');await p.dispatchEvent('#mtA','input');let t=await p.textContent('#szL');
ok(/Distance to the stop/.test(t)&&/\$150/.test(t)&&/15%/.test(t)&&/Not a maximum loss/.test(t),'1000 at 15% stop -> $150: '+t);ok(/10% of your trading money/.test(t),'tested plan shown');ok(!/already have/.test(t),'no warning with 0 open');
await p.fill('#mtA','200');await p.dispatchEvent('#mtA','input');ok(/\$30/.test(await p.textContent('#szL')),'updates live: $30');
await p.click('#mtN');ok(await p.$('#mkp')===null,'no pause note when market ok');await p.close();
const five={};for(let i=0;i<5;i++)five['T'+i+'|m4|2026-12-0'+i]={px:10,amt:100,ts:1};
p=await open({...M,mkt:{ok:false,spy:600,e200:650}},JSON.stringify(five));await p.goto('https://mandanamkl-eng.github.io/wolf/trade/?buy='+encodeURIComponent('ZZT|m4|2026-12-16'),{waitUntil:'networkidle'});await p.waitForTimeout(2500);
ok(/already have 5 trades/.test(await p.textContent('#szL')),'warning at 5 open trades');await p.click('#mtN');await p.waitForTimeout(300);
ok(await p.$('#mkp')!==null&&/paused/.test(await p.textContent('#mkp')),'pause note when S&P below its line');
await p.close();p=await open({...M,mkt:{ok:false,half:true,spy:700,e200:730,d:'2026-12-14'},open:{...M.open,ZHF:{kind:'stocks',sig_d:WOLF_SIG_D,px:10,stop:8.5,half:true}}});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
ok(/half money/.test(await p.textContent('#mkp'))&&!/paused/.test(await p.textContent('#mkp')),'weak market: half-money note instead of a pause');ok(!!(await p.$('#hf_ZHF'))&&/½ MONEY/.test(await p.textContent('#hf_ZHF')),'BUY card of a weak-market pick shows ½ MONEY');
p=await open({...M,mkt:undefined});await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1200);ok(await p.$('#mkp')===null,'old data without mkt: no note');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`safety: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
