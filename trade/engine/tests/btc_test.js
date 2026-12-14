const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const b=await chromium.launch();const H=fs.readFileSync('/home/claude/w2/index.html','utf8');
for(const [name,m4,want] of [['wait',{open:{},closed:[],intense:{}},'WAIT'],['hold',{open:{BTC:{kind:'coins',sig_d:'2026-12-05',px:45000,entry:45100,entry_d:'2026-12-06',days:2,stop:33750}},closed:[],intense:{}},'HOLD'],['buy',{open:{SOL:{kind:'coins',sig_d:'2026-12-07',px:60,stop:45}},closed:[],intense:{}},'BUY']]){
 const p=await b.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/m4\.json/,r=>r.fulfill({body:JSON.stringify(m4),contentType:'application/json'}));
 await p.addInitScript(()=>{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_todo','1');localStorage.setItem('wt_rad','1');localStorage.setItem('wt_lvl','adv')});
 const sym=name==='buy'?'SOL':'BTC';await p.goto('https://mandanamkl-eng.github.io/wolf/trade/#'+sym,{waitUntil:'networkidle'});await p.waitForTimeout(1800);
 const t=await p.evaluate(()=>document.getElementById('view').innerText);
 ok(t.includes('WOLF Crypto')&&!t.includes('Crypto 8h'),name+': hero says WOLF Crypto, no 8h');ok(new RegExp('\\b'+want+'\\b').test(t),name+': shows '+want+' :: '+t.slice(0,160).replace(/\n/g,' | '));
 if(name==='hold')ok(t.includes('33,750')||t.includes('33750'),'hold shows the stop');
 if(name==='wait'){const c=await p.$$eval('button.chip.on[data-c]',x=>x.map(y=>y.textContent));ok(c.includes('4h'),'chart starts on 4h: '+c);await p.screenshot({path:'btc_wait.png'})}
 ok(errs.length===0,name+' errors '+errs.join(';'));await p.close()}
console.log(`btc: ${P} passed, ${F} failed`);await b.close()})();
