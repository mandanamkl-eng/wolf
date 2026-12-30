// Every average of a past-price test names its cost, on every page, and a coin rule also shows what is left at eToro's 2% (30 Dec 2026: the Pro table of BTC said "Average trade +0.68%" with no cost beside it).
// WOLF_TEST_DATA=<data> node -r ./_offline.js avg_cost_test.js ../../index.html
const {chromium}=require('playwright'),fs=require('fs');const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');(async()=>{let P=0,F=0,seen=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}},b=await chromium.launch(),errs=[];
const T=Date.parse('2026-12-17T14:50:00Z');
const page=async(lv,cl)=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.clock.install({time:T});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));await p.route(/data\/elc\.json/,r=>{const d=wolfData('trade/data/elc.json');d.at=new Date(T-6e5).toISOString();r.fulfill({contentType:'application/json',body:JSON.stringify(d)}).catch(()=>0)});
 if(cl)await p.route(/data\/claims\.json/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(cl)}).catch(()=>0));
 await p.addInitScript(l=>{for(const [a,v] of [['wt_gd','0'],['wt_inst','1'],['wt_welcomed','1'],['wt_lvl',l]])localStorage.setItem(a,v)},lv);await p.goto('https://mandanamkl-eng.github.io/wolf/trade/');await p.waitForTimeout(2500);return [p,c]};
// the smallest block that says an average of a trade in % must also say after which cost. The reader's own trades and the live record are results, not tests
const bare=p=>p.evaluate(()=>{const re=/(?:[+\u2212-]\d[\d.]*%\s*(?:a|per) trade\b)|(?:\b(?:avg|average)(?: trade)?:?\s*[+\u2212-]?\d[\d.]*%)/i,cost=/after \d[\d.]*% costs?|0\.2% cost/i,out=[];let n=0;
 for(const e of document.querySelectorAll('#view *,#sheet *')){if(/^(SCRIPT|STYLE|B|I|U|SPAN|EM)$/.test(e.tagName))continue;const t=(e.textContent||'').replace(/\s+/g,' ');if(!re.test(t)||[...e.children].some(c=>re.test((c.textContent||'').replace(/\s+/g,' '))&&!/^(B|I|U|SPAN|EM)$/.test(c.tagName)))continue;n++;
  if(!cost.test(t)&&!e.closest('#mdRv,.mdRvW,#pmem,#ledger'))out.push(t.slice(0,200))}return {n,out:[...new Set(out)]}});
await Promise.all(["pro","beg"].map(async lv=>{const [p,c]=await page(lv);
 for(const h of ['BTC','ETH','QQQ','KO','MU']){await p.evaluate(h=>{location.hash=h},h);await p.waitForTimeout(1300);const r=await bare(p);seen+=r.n;ok(!r.out.length,`${lv} ${h}: average without its cost: ${r.out.join(' || ')}`)}
 for(const g of ['home','trade','sig','sys','more','rec','test']){const y=await p.evaluate(g=>{try{cur=null;go(g);return PAGE===g}catch(e){return false}},g);await p.waitForTimeout(900);if(!y)continue;const r=await bare(p);seen+=r.n;ok(!r.out.length,`${lv} page ${g}: average without its cost: ${r.out.join(' || ')}`)}
 if(lv==='pro'){const k=await p.evaluate(()=>({c:clA2('crypto',undefined,' a trade'),s:clA2('swing'),e:clA2('8h'),i:clA2('intense'),look:lookSay('crypto')}));
  ok(k.c==='+0.68% a trade after 0.2% costs, −1.12% after 2% (eToro)','coin rule '+k.c);ok(k.s==='+0.53% after 0.2% costs','stock rule '+k.s);ok(/after 2% costs$/.test(k.e),'8h rule '+k.e);ok(k.i==='—','too few: no average '+k.i);ok(/after 0\.2% costs, −1\.12% after 2% \(eToro\)/.test(k.look),'look '+k.look)}
 await c.close()}));
// an older claims file on the server without the cost fields: the built-in table fills them in, but the 2% figure of one test never stands beside the average of another
await Promise.all([[.68,/^\+0\.68% after 0\.2% costs, −1\.12% after 2% \(eToro\)$/],[3,/^\+3% after 0\.2% costs$/]].map(async([a,re])=>{const [p,c]=await page('pro',{at:new Date(T).toISOString(),models:{crypto:{name:'WOLF Crypto',tag:'tested',line:'x',test:{n:219,win:69,avg:a}}}});const v=await p.evaluate(()=>clA2('crypto'));ok(re.test(v),`older claims file with ${a}: ${v}`);await c.close()}));
process.env.WOLF_ML='1';
{const [p,c]=await page('pro');await p.evaluate(()=>{location.hash='BTC'});await p.waitForTimeout(1800);const t=await p.evaluate(()=>[...document.querySelectorAll('.det span+p')].map(e=>[e.previousElementSibling.textContent,e.textContent.replace(/\s+/g,' ')]));const g=k=>(t.find(x=>x[0]===k)||[])[1]||'';
 ok(/^\+0\.68% after 0\.2% costs$/.test(g('Average trade'))&&/^−1\.12% after 2% costs$/.test(g('Average at eToro')),'the table of BTC: '+JSON.stringify(t));
 const w=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(w<=0,'nothing runs out of the screen: '+w);await c.close()}
ok(seen>=8,'the check has seen averages: '+seen);ok(!errs.length,'no page errors '+errs.join('|'));console.log(`average and cost: ${P} passed, ${F} failed (${seen} averages read)`);await b.close();process.exit(F?1:0)})()
