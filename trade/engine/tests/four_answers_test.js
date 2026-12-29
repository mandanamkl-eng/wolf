// owner 28 Dec 2026: in Simple a Buy answers four things at once (when, what price, how much, when to sell), a logged trade says Keep, a sell signal says Sell.
// Every number must be the app's own (decide, tradeNums, tradeMoney), the warning and the stop stay, and Pro is not touched. The two names are made-up samples.
process.env.WOLF_ML='1';
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8').replace('function sourceCheck(t){','function sourceCheck(t){if(/^(ZZT|ZZQ)$/.test(t))return {ok:true,fixture:true};');
const b=await chromium.launch(),T0=Date.parse('2026-12-17T14:50:00Z'),errs=[],SHOT=process.env.WOLF_SHOTS;
const DATA=require('path').resolve(process.env.WOLF_TEST_DATA||require('path').join(__dirname,'fixture')),SPY=JSON.parse(fs.readFileSync(DATA+'/trade/data/elc.json','utf8')).items.SPY;   // the market moon on Home needs it
const name=(px,stop,tg)=>({kind:'stocks',sig_d:'2026-12-16',px,stop,...(tg?{tg}:{})});
const run=async({lv='beg',w=390,look='dark',names=['ZZT'],sell=false,pos=null,hash=''},fn)=>{
  const open={};if(names.includes('ZZT')&&!sell)open.ZZT=name(100,85,104.5);if(names.includes('ZZQ')&&!sell)open.ZZQ=name(50,42.5);
  const M={open,closed:sell?[{t:'ZZT',...name(100,85,104.5),entry:100,entry_d:'2026-12-17',exit_d:'2026-12-17',exit:104.5,r:4.5,why:'signal'}]:[],wk:{},intense:{open:null},start:'2026-12-08',mkt:{ok:true},view:{}};
  const c=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block'});await c.clock.install({time:T0});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
  const js=o=>r=>r.fulfill({contentType:'application/json',body:JSON.stringify(o)});
  await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/px\.json/,js({at:'2026-12-17T14:48:00Z',ses:'reg',px:{ZZT:100,ZZQ:50}}));
  const it=t=>({n:t,px:t==='ZZT'?100:50,sig:{},tf:{}});await p.route(/data\/elc\.json/,js({at:new Date(T0-600e3).toISOString(),n:3,items:{SPY,ZZT:it('ZZT'),ZZQ:it('ZZQ')}}));await p.route(/data\/m4\.json/,js(M));
  await p.addInitScript(([l,k,o])=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();for(const [a,v] of [['wt_gd','0'],['wt_inst','1'],['wt_lvl',l],['wt_look',k]])localStorage.setItem(a,v);if(o)localStorage.setItem('wt_pos',o)},[lv,look,pos]);
  await p.goto('https://mandanamkl-eng.github.io/wolf/trade/'+hash,{waitUntil:'networkidle'});await p.waitForTimeout(2500);await fn(p);await c.close()};
const rows=(p,q)=>p.$$eval(q+' .mlPl>div',l=>Object.fromEntries(l.map(e=>[e.querySelector('dt').textContent,[e.querySelector('dd').firstChild.textContent,(e.querySelector('small')||{}).textContent||'']]))),J=JSON.stringify;
const real=(p,t)=>p.evaluate(t=>{const o=__wt.plainOf(t),M=__wt.tradeMoney(o.answer.pid);return {px:o.px,amt:M.m(M.amt),src:M.src}},t);
const wide=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
for(const [w,look] of [[390,'dark'],[320,'light']])await run({w,look,names:['ZZT','ZZQ']},async p=>{const n=w+' '+look+': ';
  const S=await p.$$eval('.mlHp>section',l=>l.map(e=>[e.getAttribute('aria-label'),e.innerText]));ok(S.length===2&&/^Buy /.test(S[0][0]),n+'Home shows each ready name with its plan | '+J(S.map(x=>x[0])));
  ok(S.every(x=>/Profit not proven/.test(x[1])),n+'every Buy keeps the warning');ok(!S.some(x=>/EMA|RSI|MACD|\b(4h|8h|1d)\b|%/.test(x[1])),n+'no timeframe, indicator or percentage');
  const z=S.findIndex(x=>/ZZT/.test(x[0]))+1,R=await rows(p,`.mlHp>section:nth-child(${z})`),A=await real(p,'ZZT');
  ok(R.When&&R.When[0]==='Now'&&/^Before \d\d:\d\d$/.test(R.When[1]),n+'when | '+J(R.When));ok(+R.Price[0].replace('$','')===A.px&&/^Not above \$102\.25$/.test(R.Price[1]),n+'price and the limit of the rule | '+J(R.Price));
  ok(R['How much'][0]===A.amt&&(A.src!=='example'||/example/.test(R['How much'][1])),n+'amount is the app\'s own, an example says so | '+J(R['How much']));
  ok(R.Sell[0]==='At about $104.50'&&/^At the latest /.test(R.Sell[1]),n+'when to sell | '+J(R.Sell));ok(/falls to \$85\.00$/.test(R.Stop[0])&&/lose about .*or more/.test(R.Stop[1]),n+'the stop and the money it costs | '+J(R.Stop));
  const R2=await rows(p,`.mlHp>section:nth-child(${3-z})`);ok(R2.Sell[0]==='When this turns to Sell',n+'a rule without a price goal says so | '+J(R2.Sell));ok(await wide(p)<=0,n+'no sideways scroll');
  if(SHOT)await p.screenshot({path:SHOT+'/fa-home-'+w+'.png',fullPage:true});
  await p.click('.mlHp>section:nth-child('+z+') .mlSee');await p.waitForTimeout(900);const f=await p.$eval('.mlFront>.mlFrC',e=>e.innerText);ok(/^\s*Buy/.test(f)&&/Profit not proven/.test(f),n+'the stock page says Buy with the warning');
  ok(J(await rows(p,'.mlFront'))===J(R),n+'the stock page and Home show the same rows');ok(await wide(p)<=0,n+'stock page: no sideways scroll');if(SHOT)await p.screenshot({path:SHOT+'/fa-sym-'+w+'.png'});
  await p.click('.mlFront .mlDo');await p.waitForSelector('#mtY');await p.click('#mtY');await p.waitForTimeout(1500);if(await p.$('#sheet'))await p.evaluate(()=>document.querySelector('#sheet').remove());
  const pos=await p.evaluate(()=>Object.keys(__wt.POS));ok(pos.length===1&&/^ZZT\|m4\|/.test(pos[0]),n+'"I bought it" logs the trade | '+J(pos));
  await p.waitForTimeout(900);const k=await p.$eval('.mlFront>.mlFrC',e=>e.innerText),K=await rows(p,'.mlFront');ok(/^\s*Keep/.test(k)&&K.Sell&&K.Sell[0]==='At about $104.50'&&/\$85\.00$/.test(K.Stop[0]),n+'then the page says Keep and when to sell | '+k.replace(/\s+/g,' '));ok(!await p.$('.mlFront .mlDo'),n+'no buy button on a trade you own')});
const own=J({'ZZT|m4|2026-12-16':{px:100,amt:200,ts:T0-6e5}});
await run({sell:true,pos:own},async p=>{const R=await rows(p,'.mlHp');ok(R.When&&R.When[0]==='Now'&&R['How much'][0]==='All of it','a sell signal on Home: now, all of it | '+J(R));await p.click('.mlHp .mlDo');await p.waitForTimeout(500);ok(!!await p.$('#sheet'),'"I sold it" opens the sale form')});
await run({names:[]},async p=>{ok(!await p.$('.mlHp'),'nothing ready: no plan is invented')});
await run({lv:'pro'},async p=>{ok(!await p.$('.mlHp'),'Pro keeps its own Home')});
ok(!errs.length,'no script errors | '+errs.join(' ; '));await b.close();console.log(`four_answers_test: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
