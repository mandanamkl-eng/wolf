// Judge report 23 Dec 2026, items 3, 5, 6, 10, 11: one "do now" list, one price, one record count, no "Hold" for a reader who owns nothing, one condition per row.
// Needs the private snapshot of 17 Dec 2026 (WOLF_TEST_DATA). The clock is 20:45Z, the US market is open; newer file times are moved back like in the judge's own walk.
const {chromium}=require('playwright');const fs=require('fs');let P=0,F=0;const ok=(c,m)=>{c?P++:(F++,console.log('FAIL',m))};
const CL=Date.parse('2026-12-17T20:45:00Z'),TD=process.env.WOLF_TEST_DATA+'/trade/data/';
(async()=>{const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),b=await chromium.launch(),errs=[];
for(const lv of ['beg','pro']){const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,isMobile:true});await c.clock.install({time:CL});
 await c.addInitScript(l=>{try{if(!localStorage.getItem('j_i')){localStorage.setItem('j_i','1');localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_look','dark');localStorage.setItem('wt_inst','1')}}catch(e){}},lv);
 const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.route(/data\/(px|radar|movers|live)\.json/,r=>{const d=JSON.parse(fs.readFileSync(TD+/data\/(\w+)\.json/.exec(r.request().url())[1]+'.json','utf8'));if(Date.parse(d.at)>CL)d.at=new Date(CL-90e3).toISOString().slice(0,19)+'Z';r.fulfill({contentType:'application/json',body:JSON.stringify(d)})});
 const W=ms=>p.clock.runFor(ms).then(()=>p.waitForTimeout(250)),open=async h=>{await p.goto('about:blank');await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html'+(h||''));await p.waitForTimeout(600);await p.clock.runFor(3000);await p.waitForTimeout(600)};
 // ---- item 3: one list
 await open();await W(3000);
 const A=await p.evaluate(()=>{const T=__wt.todoNow();return {ready:T.ready.map(x=>x[3]).sort(),over:T.over.map(x=>x[3]),sell:T.sell.length,bc:[...new Set([...document.querySelectorAll('.bc[data-card]')].map(e=>e.dataset.card))].sort(),ib:window.__ibAct().filter(x=>x[0]==='buy').map(x=>(/BUY ([A-Z.]+)/.exec(x[2])||[])[1]).sort(),dec:T.over.map(x=>{const d=__wt.decide(x[3]);return d.k+'/'+d.why})}});
 ok(A.ready.length>0&&A.ready.length<=2,lv+': at most 2 new buys a day | '+A.ready);
 ok(JSON.stringify(A.bc)===JSON.stringify(A.ready),lv+': Home shows exactly the ready list | '+A.bc+' vs '+A.ready);
 ok(JSON.stringify(A.ib)===JSON.stringify(A.ready.map(x=>x.split('|')[0]).sort()),lv+': the inbox asks action for the same buys | '+A.ib);
 ok(A.over.length>0&&A.dec.every(d=>d==='WAIT/cap'),lv+': a valid buy over the daily cap is "not today" in the one decision | '+A.dec);
 await p.locator('#nav button',{hasText:'Signals'}).click();await W(1500);
 const sg=await p.evaluate(()=>{const e=document.getElementById('sgTodo');return e?e.innerText:''});
 ok(A.ready.every(x=>sg.includes(x.split('|')[0]))&&A.over.every(x=>!new RegExp('\\b'+x.split('|')[0]+'\\b').test(sg)),lv+': Signals opens with the same list | '+sg.replace(/\n+/g,' ').slice(0,160));
 ok(new RegExp(A.sell+' to sell · '+A.ready.length+' ready').test(sg),lv+': the same counts');
 const gb=await p.evaluate(()=>[...document.querySelectorAll('#view button')].filter(b=>/^(Buy now|BUY NOW)/.test(b.innerText.trim())&&b.offsetParent).map(b=>(b.closest('[data-card],[data-t],.row,.sum')||b).innerText.replace(/\n+/g,' ').slice(0,40)));
 ok(gb.every(t=>A.ready.some(x=>t.includes(x.split('|')[0]))),lv+': no buy button on Signals outside the list | '+gb.join(' ; '));
 // ---- item 6: one count of finished signals
 const all=await p.evaluate(()=>document.body.innerText),R=await p.evaluate(()=>{const r=__wt.recAll();return [r.length,r.filter(x=>x.r>0).length]});
 const seen=[...all.matchAll(/(\d{3}) (?:finished|closed) (?:signals|trades)/g)].map(m=>+m[1]);ok(seen.every(n=>n===R[0]),lv+': every count of finished signals is '+R[0]+' | '+seen);
 // ---- item 5: one price and one change
 await p.evaluate(()=>localStorage.removeItem('wt_page'));await open();await W(3000);
 for(const [t,nm] of [['SPY','S&P 500'],['BTC','Bitcoin']]){const q=await p.evaluate(([t,nm])=>{const g=s=>[...document.querySelectorAll(s)].map(e=>e.innerText.replace(/\n+/g,' '));const px=__wt.pxNow(t);return {px,tile:g('#mk .pt').find(x=>x.includes(nm))||'',moon:(g('.mn-n, .mmC, [class*=mm]').find(x=>x.includes(nm)&&/%/.test(x))||''),wx:g('#mk .wxy').join(' ')}},[t,nm]);
  const s=t==='BTC'?Math.round(q.px).toLocaleString('en-US'):q.px.toFixed(2),pc=(/[+\-−][\d.]+%/.exec(q.tile)||[''])[0];
  ok(q.tile.includes(s),lv+' '+t+': the tile shows the shared price '+s+' | '+q.tile);ok(pc&&q.moon.includes(pc),lv+' '+t+': moon and tile show the same change '+pc+' | '+q.moon.slice(0,60));
  if(t==='SPY')ok(!/%/.test(q.wx)||q.wx.includes(pc),lv+': the weather sentence uses the same change | '+q.wx.slice(0,120));
  await open('#'+t);await W(2500);const pg=await p.evaluate(()=>(document.querySelector('.det')||document.body).innerText.slice(0,400));ok(pg.replace(/,/g,'').includes(t==='BTC'?String(Math.round(q.px)):s),lv+' '+t+': its own page shows the same price | '+pg.replace(/\n+/g,' ').slice(0,90));await open();await W(2500)}
 // ---- item 10: the model's position is not the reader's
 await open('#NVDA');await W(2500);
 const N=await p.evaluate(()=>({a:(document.querySelector('.actcard')||{}).innerText||'',pp:(document.querySelector('.ppass summary')||{}).innerText||'',st:__wt.D.items.NVDA.sig['4hb'].state,own:Object.keys(__wt.POS).length}));
 ok(N.st==='hold'&&N.own===0,'NVDA: the model holds it and the reader owns nothing');ok(!/\bHold\b/i.test(N.a)&&/No buy now/.test(N.a),lv+': the answer does not tell a non-owner to hold | '+N.a.replace(/\n+/g,' ').slice(0,120));
 ok(/WAIT/.test(N.pp)&&!/HOLD/.test(N.pp),lv+': the passport says the same as the answer | '+N.pp.replace(/\n+/g,' '));ok(!/\b[1-9] trades,|too few trades to mean/.test(N.a),lv+': no win rate from a handful of trades');
 // ---- item 11: one condition per row, one RSI(2), one distance to EMA 200
 await open('#BTC');await W(2500);await p.evaluate(()=>document.querySelectorAll('#view details').forEach(d=>d.open=true));await W(800);
 const B=await p.evaluate(()=>({rows:[...document.querySelectorAll('.actcard .wwR')].map(e=>[e.classList.contains('ok'),e.innerText.replace(/\n+/g,' ')]),a:document.querySelector('.actcard').innerText,all:document.body.innerText}));
 const RS='(?:RSI\\(2\\)|2-day momentum score)',MC=/MACD|Momentum trend/,rs=B.rows.find(r=>new RegExp(RS+' is').test(r[1])),v=rs&&+new RegExp(RS+' is (\\d+)').exec(rs[1])[1];   // Simple says the same numbers in plain words
 ok(rs&&rs[0]===(v<10)&&!MC.test(rs[1]),lv+': the RSI(2) row is marked by its own number only | '+(rs||[]).join(' '));ok(B.rows.filter(r=>MC.test(r[1])).length===1,lv+': MACD has its own row');
 ok(/coin rule is off now/.test(B.a)&&!/must rise about/.test(B.a),lv+': says plainly that the coin rule is off');
 const r2=[...B.all.matchAll(new RegExp(RS+' (?:is|=) (\\d+)','g'))].map(m=>+m[1]),em=[...B.all.matchAll(/(\d+)% (?:under|below) (?:its )?(?:EMA 200|200-day EMA|200-day average)/g)].map(m=>+m[1]);
 ok(r2.length>=2&&new Set(r2).size===1,lv+': one RSI(2) on the page | '+r2);ok(em.length>=2&&new Set(em).size===1,lv+': one distance to EMA 200 on the page | '+em);
 await c.close()}
ok(!errs.length,'no page errors '+errs.slice(0,2).join('|'));console.log(`judge_one: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
