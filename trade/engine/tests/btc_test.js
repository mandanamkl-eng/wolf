const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');
for(const [name,m4,want] of [['wait',{open:{},closed:[],intense:{}},'WAIT'],['stranger',{open:{BTC:{kind:'coins',sig_d:'2026-12-05',px:45000,entry:45100,entry_d:'2026-12-06',days:2,stop:33750}},closed:[],intense:{}},'Wait'],['hold',{open:{BTC:{kind:'coins',sig_d:'2026-12-05',px:45000,entry:45100,entry_d:'2026-12-06',days:2,stop:33750}},closed:[],intense:{}},'HOLD'],['buy',{open:{SOL:{kind:'coins',sig_d:'2026-12-07',px:60,stop:45}},closed:[],intense:{}},'Wait']]){
 const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/m4\.json/,r=>r.fulfill({body:JSON.stringify(m4),contentType:'application/json'}));
 if(name==='hold')await p.addInitScript(()=>localStorage.setItem('wt_pos',JSON.stringify({'BTC|m4|2026-12-05':{px:45100,n:0.01,at:'2026-12-06T12:00:00Z'}})));   // judge 23 Dec 2026: HOLD only for a reader who owns the trade; a stranger and an old signal say Wait
 await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','pro')});
 const sym=name==='buy'?'SOL':'BTC';await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+sym,{waitUntil:'networkidle'});await p.waitForTimeout(1800);
 const t=await p.evaluate(()=>document.getElementById('view').innerText);const hero=await p.evaluate(()=>(document.querySelector('.actcard')||{}).innerText||'');   // two levels since 26 Dec 2026: Pro also lists the experimental 8h rule further down, but never in the answer
 ok(t.includes('WOLF Crypto')&&hero.length>20&&!hero.includes('Crypto 8h'),name+': hero says WOLF Crypto, no 8h');ok(new RegExp('\\b'+want+'\\b').test(t),name+': shows '+want+' :: '+t.slice(0,160).replace(/\n/g,' | '));
 if(name==='stranger'||name==='buy')ok(!/\bHOLD\b|BUY NOW/.test(t),name+': no order');
 if(name==='hold')ok(t.includes('33,750')||t.includes('33750'),'hold shows the stop');
 if(name==='wait'){const c=await p.$$eval('button.chip.on[data-c]',x=>x.map(y=>y.textContent));ok(c.includes('4h'),'chart starts on 4h: '+c)}
 ok(errs.length===0,name+' errors '+errs.join(';'));await p.close()}
console.log(`btc: ${P} passed, ${F} failed`);await b.close()})();
