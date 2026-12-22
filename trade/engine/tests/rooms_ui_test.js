// Rooms screen (22 Dec 2026): list, room, handle, composer rules, passport attach, report/delete, escaping, no leaks; server is mocked.
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
const H=fs.readFileSync(process.argv[2],'utf8');const b=await chromium.launch();const errs=[];
const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept('spam'));
await wolfReady(p,{px:{},clock:true,elc:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
let handle='',posts=[],sent=[],auth=true;
await p.route(/vps-ac631ce1\.vps\.ovh\.net\/rooms\//,async r=>{const u=new URL(r.request().url()),op=u.pathname.slice(7),j=x=>r.fulfill({contentType:'application/json',body:JSON.stringify(x)});
 if(!auth)return r.fulfill({status:401,contentType:'application/json',body:'{"ok":false,"why":"please log in"}'});
 if(op==='list')return j({ok:true,handle,rooms:[{id:'ai',name:'AI & chips',desc:'desc',n:posts.length,last:0}],hot:['$NVDA']});
 if(op==='feed')return j({ok:true,handle,items:posts});
 const b=JSON.parse(r.request().postData()||'{}');sent.push([op,b]);
 if(op==='handle'){handle=b.name;return j({ok:true,handle})}
 if(op==='post'){if(/Bullish|bullish/.test(b.stance)&&b.text.length<40)return j({ok:false,why:'Say why: at least 40 characters'});posts.push({id:'p'+posts.length,room:b.room,at:Date.now(),by:handle,mine:true,text:b.text,hidden:false,stance:b.stance,sym:b.sym||'',px:null,ev:null,memberEvidence:b.ev||b.px?{source:'member_unverified',px:b.px||null,ev:b.ev||null}:null,parent:b.parent||'',u:0,e:0,my:[]});return j({ok:true})}
 return j({ok:true})});
await p.addInitScript(()=>{if(sessionStorage.getItem('s'))return;sessionStorage.setItem('s','1');localStorage.clear();localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1');localStorage.setItem('wt_sess','s1')});
await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForTimeout(2500);
await p.evaluate(()=>{window.WG={srv:'https://vps-ac631ce1.vps.ovh.net',key:()=>'k'}});
await p.evaluate(()=>wtRooms.open());await p.waitForSelector('#rmO [data-room]');
let t=await p.innerText('#rmO');ok(/AI & chips/.test(t)&&/evidence/i.test(t)&&/\$NVDA/.test(t),'list shows rooms, rules and active symbol rooms');
ok(await p.evaluate(()=>document.getElementById('rmO').getAttribute('role')==='dialog'&&document.querySelectorAll('#rmO button').length>2),'dialog with buttons');
await p.click('#rmO [data-room="ai"]');await p.waitForSelector('#rmH');ok(true,'room opens, asks for a public name first');
await p.fill('#rmH','Tester');await p.click('#rmHS');await p.waitForSelector('#rmT');ok(sent.some(s=>s[0]==='handle'&&s[1].name==='Tester'),'name sent');
await p.click('[data-st="bullish"]');await p.fill('#rmT','Buy.');await p.click('#rmSend');await p.waitForSelector('#rmN [role=alert]');ok(/Say why/.test(await p.innerText('#rmN')),'server reason shown for a side without reasons');
await p.fill('#rmT','<img src=x onerror=window.__xss=1> Demand outruns supply and the 200-day average holds, so I lean bullish.');await p.click('#rmSend');await p.waitForFunction(()=>document.querySelectorAll('#rmO [data-del]').length>=1);
ok(await p.evaluate(()=>!window.__xss&&!document.querySelector('#rmO img')),'post text is escaped (no script, no image)');
ok(/Tester/.test(await p.innerText('#rmO'))&&/bullish/.test(await p.innerText('#rmO')),'own post appears with stance');
await p.click('[data-reply]');await p.waitForSelector('[data-st="revise"]');ok(await p.evaluate(()=>document.querySelector('#rmC').innerText.includes('Answer the challenges')&&!document.querySelector('[data-st="challenge"]')),'own post: answer with a revised view, no challenge to yourself');
await p.fill('#rmT','Counter-evidence: two big buyers trimmed their capex plans last quarter.');await p.click('#rmSend');await p.waitForFunction(()=>document.querySelectorAll('#rmO [data-del]').length>=2);ok(sent.filter(s=>s[0]==='post').pop()[1].parent==='p0','reply sent with its parent');
// passport attach
await p.evaluate(()=>{window.LASTPP={t:'NVDA',verdict:'HOLD',px:138.1,at:Date.now(),for:['58% chance'],against:['below 200-day']};wtRooms.open('$NVDA')});await p.waitForSelector('#rmP');ok(!await p.locator('#rmP').isChecked(),'member evidence is opt-in by default');await p.check('#rmP');
await p.fill('#rmT','Holding for the weeks ahead because the tested chance is above normal while the trend is weak.');await p.click('#rmSend');await p.waitForFunction(()=>document.body.innerText.includes('Member evidence · unverified'));
const pe=sent.filter(s=>s[0]==='post').pop()[1];ok(pe.sym==='NVDA'&&pe.px===138.1&&pe.ev.verdict==='HOLD'&&pe.ev.against[0]==='below 200-day','passport evidence attached to the post');
ok(!/WOLF said|real price move/.test(await p.innerText('#rmO')),'member evidence not attributed to WOLF');
ok(!/example\.com|@/.test((await p.innerText('#rmO')).replace(/@.*?\s/g,'')),'no e-mail shown');
await p.keyboard.press('Escape');ok(await p.evaluate(()=>!document.getElementById('rmO')&&document.body.style.overflow===''),'closes and unlocks the page');
auth=false;await p.evaluate(()=>wtRooms.open());await p.waitForSelector('#rmA');ok(/Sign in/.test(await p.innerText('#rmO')),'not logged in: asks to sign in');
ok(errs.length===0,'no page errors '+errs.join('|'));console.log(`rooms ui: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})()
