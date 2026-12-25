// Owner 25 Dec 2026: the Simple Trade page says a few plain sentences. plainOf(t) / plainToday() are the data behind them. This test recomputes each
// field from the raw snapshot files (px.json, data/c/<SYM>.json) with its own arithmetic and compares, on the 17 Dec 2026 snapshot (clock 20:45Z).
// Run: WOLF_TEST_DATA=<snapshot> node -r ./_offline.js plain_test.js ../../index.html   (needs the private snapshot)
const {chromium}=require('playwright');const fs=require('fs');const CL=Date.parse('2026-12-17T20:45:00Z'),TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};const H0=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),errs=[];
const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.clock.install({time:CL});await c.addInitScript(()=>{try{localStorage.setItem('wt_lvl','beg');localStorage.setItem('wt_inst','1')}catch(e){}});
const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H0,contentType:'text/html'}));
await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
const open=async h=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html'+h);await p.waitForTimeout(600);await p.clock.runFor(5000);await p.waitForTimeout(600)};
const PX=JSON.parse(fs.readFileSync(TD+'px.json','utf8')).px;
for(const t of ['NVDA','PFE','BTC']){await open('#'+t);const o=await p.evaluate(t=>plainOf(t),t),C=JSON.parse(fs.readFileSync(TD+'c/'+t+'.json','utf8'));
 // range: lowest low and highest high of the last 52 weekly candles, price from the page's one price
 const w=C['1w'].ind,lo=Math.min(...w.l.slice(-52).filter(x=>x>0),o.px),hi=Math.max(...w.h.slice(-52).filter(x=>x>0),o.px),pos=Math.round(100*(o.px-lo)/(hi-lo));
 ok(o.px>0&&(!PX[t]||Math.abs(o.px/PX[t]-1)<1e-9||t==='BTC'),t+': the price is the page\'s one price | '+o.px+' vs '+PX[t]);
 ok(o.range&&Math.abs(o.range.lo-lo)<1e-9&&Math.abs(o.range.hi-hi)<1e-9&&o.range.pos===pos&&o.range.word===(pos<=33?'low':pos>=67?'high':'middle'),t+': place in the 12-month range recomputed from the weekly candles | '+JSON.stringify(o.range)+' vs '+[lo,hi,pos]);
 // strength: last move of the momentum line (hist) on 4h, 1d and 1w, flat under 0.05
 const E=JSON.parse(fs.readFileSync(TD+'elc.json','utf8')).items[t].tf,d2=f=>{const x=E[f],a=x.hist||[],d=a.length>1?a[a.length-1]-a[a.length-2]:1;return Math.abs(d)<0.05?'flat':x.up?'up':'dn'},f=[d2('4h'),d2('1d'),E['1w']?d2('1w'):null],u=f.filter(x=>x==='up').length,dn=f.filter(x=>x==='dn').length,word=u&&!dn?'gaining':dn&&!u?'losing':u&&dn?'mixed':'flat';
 ok(o.strength&&(t==='BTC'||(o.strength.v4h===f[0]&&o.strength.v1d===f[1]&&o.strength.v1w===f[2]&&o.strength.word===word)),t+': gaining or losing strength from the 4-hour, daily and weekly line (the same three views as the page) | '+JSON.stringify(o.strength)+' vs '+f.join()+' '+word);
 // record: the tested chance card's own number
 const L=await p.evaluate(()=>window.LASTCH);ok(o.record&&o.record.days===10&&o.record.up===L.up&&L.t===t&&o.record.normal===(t==='BTC'?49:55),t+': past record is the chance card\'s number | '+JSON.stringify(o.record)+' card '+L.up);
 if(t==='NVDA')ok(o.record.up===58&&o.record.special===true&&o.answer.k==='none'&&o.money===null,'NVDA: 58 of 100 (a tested special case), no answer today, no money example without a signal | '+JSON.stringify(o.answer));
 if(t==='PFE'){ok(o.answer.k==='look'&&o.answer.rk==='4hb'&&/^It is tested on 2\.7 years only\. In the test it won 58 of 100/.test(o.answer.say),'PFE: one thing to look at, with the rule\'s reason and record | '+JSON.stringify(o.answer).slice(0,200));
  ok(o.answer.why==='Its strength was low on the 4-hour view and has just turned up.'&&o.answer.hold==='about 1 to 2 weeks'&&(await p.evaluate(()=>['swing','crypto','tps','4h','8h','intense'].every(k=>rulePlain(k).length>20&&!/will|should|buy now|momentum|RSI|EMA/i.test(rulePlain(k))))),'PFE: what the rule looked for, in one plain past-tense sentence, and how long such a trade lasted | '+o.answer.why+' | '+o.answer.hold);
  const n=await p.evaluate(pid=>window.tradeNums?tradeNums(pid):null,o.answer.pid).catch(()=>null);
  ok(o.money&&o.money.src==='example'&&o.money.amount===1000&&o.money.stop>0&&o.money.stop<o.px&&o.money.loss===Math.round(1000*(1-o.money.stop/o.px))&&o.money.stopPct===Math.round(1000*(1-o.money.stop/o.px))/10,'PFE: money example = $1,000, loss at the stop by plain arithmetic | '+JSON.stringify(o.money));
  await p.evaluate(()=>localStorage.setItem('wt_amt','2500'));const m2=(await p.evaluate(t=>plainOf(t),t)).money;await p.evaluate(()=>localStorage.removeItem('wt_amt'));
  ok(m2.src==='own'&&m2.amount===2500&&m2.loss===Math.round(2500*(1-m2.stop/o.px)),'PFE: with her own amount the example uses it | '+JSON.stringify(m2))}
 if(t==='BTC')ok(/^Coin: trades 24 hours/.test(o.risk)&&o.record.up===49&&o.record.special===false,'BTC: the coin risk sentence; 49 of 100, the re-run rate of 25 Dec 2026, and no special rule for coins | '+o.risk.slice(0,40));
 ok(!/will|going to|should buy|good time/i.test(JSON.stringify(o)),t+': no field speaks about the future')}
await open('');const td=await p.evaluate(()=>[plainToday(),__wt.todoNow().watch.map(x=>x[0]).sort()]);
ok(td[0].k==='look'&&td[0].names.slice().sort().join()==='GD,PFE,ZTS'&&td[1].join()==='GD,PFE,ZTS','the list\'s one answer today: three names to look at, the same as the one decision | '+JSON.stringify(td[0]));
// moves: the price against the daily close 7 and 91 days earlier, recomputed from the candle files; never a word about what comes next
for(const t of ['NVDA','BTC','PFE']){const m=await p.evaluate(async t=>{await ensureCh(t);return plainOf(t)},t),I=wolfData('trade/data/c/'+t+'.json')['1d'].ind,n=I.t.length-1,at=d=>{const day=new Date((I.t[n]-d*86400)*1e3).toISOString().slice(0,10);let k=n;while(new Date(I.t[k]*1e3).toISOString().slice(0,10)>day)k--;return 100*(m.px/I.c[k]-1)};
 ok(m.moves&&Math.abs(m.moves.w-at(7))<.01&&Math.abs(m.moves.q-at(91))<.01&&/^Last week: (up|down|about the same).*\. Last 3 months: (up|down|about the same).*\.$/.test(m.moves.say),t+': price moves of a week and three months | '+JSON.stringify(m.moves)+' vs '+[at(7),at(91)]);if(m.moves)console.log(t,m.moves.say)}
const none=await p.evaluate(()=>plainOf('ZZZNOPE'));ok(none.answer.k==='none'&&none.range===null&&none.strength===null&&none.record===null&&none.money===null,'an unknown name gives empty fields, never a guess | '+JSON.stringify(none));
ok(!errs.length,'no page errors '+errs.slice(0,2).join('|'));// judge 25 Dec 2026: one record per name. The stock page prints the record of the rule that put the name on today's list (PFE, ZTS, GD: two stars, 58%), not another rule's (three stars, 62%).
for(const t of ['PFE','ZTS','GD']){await p.evaluate(t=>{document.getElementById('q').value=t;document.getElementById('f').requestSubmit()},t);await p.waitForTimeout(2500);
 const r=await p.evaluate(t=>{const a=plainOf(t).answer,C=JSON.parse(JSON.stringify(window.__wt.clT(a.rk)));return {rk:a.rk,win:C.win,avg:C.avg,line:(document.getElementById('view').textContent.match(/Past test: \d+% won, [^ ]+% a trade/g)||[])}},t);
 ok(r.rk==='4hb'&&r.line.length>=1&&r.line.every(l=>l.includes(r.win+'% won')&&l.includes('+'+r.avg+'%')),t+': the page shows the record of the rule that listed it | '+r.rk+' '+r.win+'% '+r.avg+' | '+r.line.join(' / '))}
// judge 25 Dec 2026: one "now" price on a page. The tag on the right of each price chart is the page's live price (before: the close of the last finished candle, unnamed).
for(const t of ['NVDA','BTC']){await p.evaluate(t=>{document.getElementById('q').value=t;document.getElementById('f').requestSubmit()},t);await p.waitForTimeout(3000);
 const r=await p.evaluate(t=>{document.querySelectorAll('#view details').forEach(d=>d.open=true);const v=window.__wt.pxNow(t);return {v,tags:[...document.querySelectorAll('#view svg text[data-now]')].map(e=>+e.textContent.replace(/,/g,''))}},t);
 ok(r.v>0&&r.tags.length>=1&&r.tags.every(x=>Math.abs(x/r.v-1)<0.0006),t+': every price-chart tag shows the live price '+r.v+' | '+r.tags.join(' '))}
console.log(`plain: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
