// Decision file (22 Dec 2026): evidence equals the Passport, versions are kept, review date works, nothing typed is lost on a refresh, bad storage never breaks a page.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch(),errs=[];
for(const lvl of ['beg','adv','pro']){const ctx=await b.newContext({viewport:{width:lvl==='adv'?320:390,height:844},serviceWorkers:'block',acceptDownloads:true});await ctx.clock.install({time:Date.parse('2026-12-17T15:00:00Z')});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(lvl+' '+e.message));
 await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(l=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();for(const [k,v] of [['wt_gd','0'],['wt_welcomed','1'],['wt_inst','1'],['wt_lvl',l]])localStorage.setItem(k,v)},lvl);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
 ok(await p.locator('#dfHome:visible').count()===0,lvl+' Home shows no empty card');
 for(const t of ['BTC','NKE']){await p.evaluate(([x,m])=>WT.show(x,'en',m),[t,lvl==='pro'?'pro':'simple']);await p.waitForSelector('#dfile');const q=await p.evaluate(()=>{const f=document.getElementById('dfile'),u=f.querySelectorAll('section');return {t:f.dataset.t,n:document.querySelectorAll('#dfile').length,prev:f.previousElementSibling.className,f:[...u[0].querySelectorAll('li')].map(x=>x.textContent),a:[...u[1].querySelectorAll('li')].map(x=>x.textContent),P:window.LASTPP,tx:f.innerText,over:document.documentElement.scrollWidth>innerWidth+1,small:[...f.querySelectorAll('button')].filter(x=>x.getBoundingClientRect().height<43.5).map(x=>x.textContent)}});
  ok(q.t===t&&q.n===1&&/actcard/.test(q.prev),lvl+' '+t+' one file, right under the answer '+q.prev);ok(q.f.join()===q.P.for.slice(0,4).join()&&q.a.join()===q.P.against.slice(0,4).join(),lvl+' '+t+' evidence equals the Passport');
  ok(!/undefined|NaN|null/.test(q.tx),lvl+' '+t+' clean text');ok(!q.over,lvl+' '+t+' no sideways scroll');ok(!q.small.length,lvl+' '+t+' small buttons '+q.small)}
 await p.click('[data-dfa=save]');ok(/Write a reason/.test(await p.innerText('#dfile .dfM')),lvl+' empty file is not saved');
 await p.fill('#dfWhy','<img src=x onerror=alert(1)> margins');await p.focus('#dfWhy');await p.evaluate(()=>render());await p.waitForTimeout(300);
 ok(/margins/.test(await p.inputValue('#dfWhy')),lvl+' typed text survives a refresh');ok(await p.evaluate(()=>document.activeElement.id)==='dfWhy',lvl+' the cursor stays');
 await p.click('[data-dfv=wait]');await p.click('[data-dfa=save]');let s=await p.evaluate(()=>JSON.parse(localStorage.wt_df).NKE);ok(s.v.length===1&&s.v[0].dec==='wait'&&s.rev==='2026-12-24'&&s.v[0].px>0,lvl+' saved '+JSON.stringify(s).slice(0,120));
 ok(await p.locator('#dfile img').count()===0,lvl+' text is shown as text');
 await p.click('[data-dfa=edit]');await p.fill('#dfWhy','second');await p.click('[data-dfa=save]');s=await p.evaluate(()=>JSON.parse(localStorage.wt_df).NKE);ok(s.v.length===2&&/margins/.test(s.v[0].why),lvl+' old version kept');
 await p.evaluate(()=>{const o=JSON.parse(localStorage.wt_df);o.NKE.rev='2026-12-16';localStorage.wt_df=JSON.stringify(o);render()});await p.waitForTimeout(200);
 await p.click('[data-dfa=review]');ok(/Choose one/.test(await p.innerText('#dfile .dfM')),lvl+' review needs an answer');await p.click('[data-dfv=no]');await p.click('[data-dfa=review]');s=await p.evaluate(()=>JSON.parse(localStorage.wt_df).NKE);ok(s.rw.length===1&&s.rw[0].held==='no'&&s.rev==='2027-01-16',lvl+' review saved '+s.rev);
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-dfa=export]')]);ok(dl.suggestedFilename()==='wolf-decision-NKE.json',lvl+' export');
 await p.click('#bk');await p.waitForTimeout(300);ok(/NKE/.test(await p.innerText('#dfHome')),lvl+' Home lists the file');await p.click('[data-dfo=NKE]');await p.waitForSelector('#dfile');
 await p.click('[data-dfa=del]');ok(await p.evaluate(()=>!!JSON.parse(localStorage.wt_df).NKE),lvl+' first tap does not delete');await p.click('[data-dfa=del]');ok(await p.evaluate(()=>!JSON.parse(localStorage.wt_df).NKE),lvl+' second tap deletes');
 for(const bad of ['{','null','5','[]','{"NKE":5}','{"NKE":{"v":[null,{"at":1}],"rev":"zz","rw":9}}']){await p.evaluate(v=>{localStorage.wt_df=v;render()},bad);await p.waitForTimeout(120);ok(await p.locator('#dfile').count()===1&&!/NaN|undefined|Invalid/.test(await p.innerText('#dfile')),lvl+' bad storage '+bad)}
 await ctx.close()}
ok(!errs.length,'page errors '+errs.slice(0,3));console.log(`decision file: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
