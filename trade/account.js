/* WOLF Trade · account basics (next-release preview, 21 Dec 2026)
   Welcome / guest, account, privacy + data, help + FAQ, service status.
   HONEST SCOPE: there is no account server yet. Nothing here creates an identity, sends an email or stores a password.
   Everything that needs a server is labelled "needs backend/access". Uses sheet(), setLvl() and the BK key list of index.html.
   No keys, no network calls except read-only fetch of the app's own data files. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var esc=function(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var ls=function(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}};
var btn='width:100%;margin-top:8px;padding:13px;font-weight:700';
var NB='<span class="mut" style="font-size:11px;border:1px solid var(--line);border-radius:8px;padding:1px 6px;margin-inline-start:6px">needs backend/access</span>';
var bx='margin-top:10px;padding:13px;border-radius:14px;background:var(--card);border:1px solid var(--line);font-size:14px;line-height:1.55';
function open(html){return window.sheet(html)}
function close(m){return function(){m.remove()}}

/* ---------- first run: welcome + guest + level ---------- */
function welcome(force){
  if(!force&&ls('wt_welcomed'))return;
  if(!force&&navigator.webdriver&&ls('wt_wtest')!=='1')return;   /* automated browsers (older tests) skip the first-run sheet; account_test.js sets wt_wtest=1 */
  var m=open('<div style="font-size:28px">🐺</div><b style="font-size:22px">Welcome to WOLF</b>'
   +'<div style="'+bx+'">WOLF watches stocks and coins and tells you <b>when to wait</b> as clearly as when a tested chance appears. '
   +'It shows evidence, risk and the reason. <b>No result is promised; every price, target and stop is an estimate.</b> Past tests are not future results. Not financial advice.</div>'
   +'<div class="mut" style="font-size:12px;margin:14px 0 4px">Pick how much you want to see (change any time in ⚙️)</div>'
   +'<button class="chip" id="wlBeg" style="'+btn+'">🌱 Beginner · one clear answer</button>'
   +'<button class="chip" id="wlPro" style="'+btn+'">🎯 Professional · all charts and details</button>'
   +'<div style="'+bx+';font-size:12px"><b>Guest / demo mode.</b> You use WOLF as a guest. Your trades, watchlist and settings stay <b>on this device only</b>. There is no account yet'+NB+'</div>'
   +'<button class="chip" id="wlSk" style="'+btn+';font-weight:600">Continue as guest</button>');
  var done=function(l){ls('wt_welcomed',String(Date.now()));ls('wt_guest','1');m.remove();if(l&&window.setLvl)window.setLvl(l)};
  m.querySelector('#wlBeg').onclick=function(){done('beg')};
  m.querySelector('#wlPro').onclick=function(){done('pro')};
  m.querySelector('#wlSk').onclick=function(){done()};
  m.onclick=null; /* the first-run sheet closes only through a button */
}

/* ---------- account (honest: guest only) ---------- */
function account(){
  var m=open('<div style="font-size:28px">👤</div><b style="font-size:20px">Account</b>'
   +'<div style="'+bx+'"><b>Guest on this device.</b><br>Your data lives in this browser only. If you clear the browser or lose the phone it is gone, unless you saved a backup.</div>'
   +'<div style="margin-top:12px;font-weight:700;font-size:14px">Planned account features '+NB+'</div>'
   +'<div class="mut" style="font-size:13px;line-height:1.6;margin-top:6px">Sign up · Log in · email verification · forgot / reset password · session list and revoke · optional 2-step login · sync between devices. They need a secure server (hashed passwords, email service, sessions). A page without that would only look like an account, so WOLF does not fake one.</div>'
   +'<button class="chip" id="acBk" style="'+btn+'">💾 Back up my data (file)</button>'
   +'<button class="chip" id="acPv" style="'+btn+'">🔐 Privacy and my data</button>'
   +'<button class="chip" id="acOk" style="'+btn+'">Close</button>');
  m.querySelector('#acOk').onclick=close(m);
  m.querySelector('#acBk').onclick=function(){m.remove();window.wtBackup&&window.wtBackup()};
  m.querySelector('#acPv').onclick=function(){m.remove();privacy()};
}

/* ---------- privacy + export / delete ---------- */
function keys(){var o=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^wt_/.test(k))o.push(k)}}catch(e){}return o}
function exportAll(){
  var d={app:'WOLF Trade',kind:'full device export',at:new Date().toISOString(),data:{}};
  keys().forEach(function(k){if(/^wt_(etk|pin|lock|ek)/.test(k))return;d.data[k]=ls(k)});   /* encrypted key material and PIN hashes are never exported */
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,1)],{type:'application/json'}));
  a.download='wolf-my-data-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);return Object.keys(d.data).length;
}
function wipe(){
  keys().forEach(function(k){ls(k,null)});
  try{sessionStorage.clear()}catch(e){}
  try{if(window.caches)caches.delete('wt-pend')}catch(e){}
}
function privacy(){
  var n=keys().length;
  var m=open('<div style="font-size:28px">🔐</div><b style="font-size:20px">Privacy and my data</b>'
   +'<div style="'+bx+'"><b>What WOLF keeps.</b> Trades, watchlist, budget, alert choices and level, in this browser (<b>'+n+'</b> items). No account, no email and no password are stored, because there is no account.</div>'
   +'<div style="'+bx+'"><b>What leaves this device.</b> Only what you turn on: phone alerts (a push address, so the alert service can reach this phone). Prices and signals are read from WOLF\'s own files. Nothing is sold.</div>'
   +'<button class="chip" id="pvEx" style="'+btn+'">📤 Export my data (file)</button>'
   +'<button class="chip" id="pvDel" style="'+btn+';color:var(--down,#ff7a66)">🗑 Delete my data on this device</button>'
   +'<div class="mut" style="font-size:12px;margin-top:8px;line-height:1.5">Deleting on this device does not remove an alert registration on the server; use ⚙️ › Alerts › turn off first. Deleting a server-side account '+NB+'</div>'
   +'<button class="chip" id="pvOk" style="'+btn+'">Close</button>');
  m.querySelector('#pvOk').onclick=close(m);
  m.querySelector('#pvEx').onclick=function(){var c=exportAll();m.querySelector('#pvEx').textContent='✓ Saved '+c+' items'};
  m.querySelector('#pvDel').onclick=function(){
    var c=open('<b style="font-size:20px">Delete my data?</b><div style="'+bx+'">This removes your trades, watchlist, settings and level from <b>this device</b>. It cannot be undone. Export first if you may want them.</div>'
     +'<button class="chip" id="dlYes" style="'+btn+';background:var(--down,#ff7a66);color:#fff">Yes, delete everything</button><button class="chip" id="dlNo" style="'+btn+'">Cancel</button>');
    c.querySelector('#dlNo').onclick=function(){c.remove();privacy()};
    c.querySelector('#dlYes').onclick=function(){wipe();c.remove();location.reload()};
  };
}

/* ---------- help + FAQ ---------- */
var FAQ=[
 ['Why does WOLF often say WAIT?','Because most of the time there is no tested chance with enough evidence after costs. WAIT is an answer, not an error. If the data is old or unknown, WOLF also waits: it never shows a new entry on stale prices.'],
 ['Is the price live?','The label says. “Live” only with a fresh timestamp. Otherwise it says last price, delayed, or unknown, with the time. Archive data is never called live.'],
 ['What does “probability” or “N in 100” mean?','How often a similar situation went up in past data, with the number of cases. It is not a promise and not a forecast of this trade.'],
 ['Predict Price and Predict Momentum?','Model estimates drawn on the chart. They can be wrong and have their own timestamp. A candle size (5m, 1h…) is not the same as how far ahead a forecast looks.'],
 ['Can WOLF place orders?','No. WOLF does not trade for you. Any broker link only opens your broker with the details filled in.'],
 ['Where is my data?','On this device only (guest). See 🔐 Privacy and my data. Back up before changing phone.'],
 ['I found a mistake.','Use ⚙️ › Report a problem. No personal data is sent.']
];
function help(){
  var m=open('<div style="font-size:28px">❓</div><b style="font-size:20px">Help</b>'
   +FAQ.map(function(f){return '<details style="margin-top:8px;padding:11px 13px;border-radius:14px;background:var(--card);border:1px solid var(--line)"><summary style="cursor:pointer;font-weight:700;font-size:14px">'+esc(f[0])+'</summary><div class="mut" style="font-size:13px;line-height:1.6;margin-top:6px">'+esc(f[1])+'</div></details>'}).join('')
   +'<button class="chip" id="hpSt" style="'+btn+'">📡 Service status</button>'
   +'<button class="chip" id="hpBug" style="'+btn+'">🐞 Report a problem</button>'
   +'<button class="chip" id="hpW" style="'+btn+'">👋 Show the welcome again</button>'
   +'<div class="mut" style="font-size:12px;margin-top:8px">Live chat / tickets with a person '+NB+'</div>'
   +'<button class="chip" id="hpOk" style="'+btn+'">Close</button>');
  m.querySelector('#hpOk').onclick=close(m);
  m.querySelector('#hpSt').onclick=function(){m.remove();status()};
  m.querySelector('#hpBug').onclick=function(){m.remove();window.wtBug&&window.wtBug()};
  m.querySelector('#hpW').onclick=function(){m.remove();welcome(true)};
}

/* ---------- service status: one fresh / old / unknown label per data file ---------- */
function ageState(iso,now,okMin){
  var t=Date.parse(iso||'');if(!isFinite(t))return {s:'unknown',min:null};
  if(t>now+5*60e3)return {s:'unknown',min:null};          /* a time in the future is not trusted */
  var min=Math.max(0,Math.round((now-t)/6e4));return {s:min<=okMin?'fresh':'old',min:min};
}
function fmtAge(a){if(a.min==null)return 'time unknown';if(a.min<60)return a.min+' min ago';if(a.min<1440)return Math.round(a.min/60)+' h ago';return Math.round(a.min/1440)+' days ago'}
function badge(s){return s==='fresh'?'✅ fresh':s==='old'?'🟡 old':'⚫ unknown'}
async function status(){
  var m=open('<div style="font-size:28px">📡</div><b style="font-size:20px">Service status</b><div id="svB" class="mut" style="margin-top:10px">Checking…</div><button class="chip" id="svOk" style="'+btn+'">Close</button>');
  m.querySelector('#svOk').onclick=close(m);
  var now=Date.now(),rows=[];
  var files=[['Analysis (signals)','data/elc.json',a=>a&&a.at,200],['Prices','data/px.json',a=>a&&a.at,30]];
  for(var i=0;i<files.length;i++){var f=files[i],st={s:'unknown',min:null};
    try{var r=await fetch(f[1]+'?x='+now,{cache:'no-store'});if(r.ok){st=ageState(f[2](await r.json()),now,f[3])}}catch(e){}
    rows.push([f[0],st])}
  var bad=rows.some(function(r){return r[1].s!=='fresh'});
  var el=m.querySelector('#svB');if(!el)return;
  el.className='';el.innerHTML=rows.map(function(r){return '<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px"><span>'+esc(r[0])+'</span><span><b>'+badge(r[1].s)+'</b> · '+esc(fmtAge(r[1]))+'</span></div>'}).join('')
   +'<div style="'+bx+'">'+(bad?'<b>Not everything is fresh.</b> Outside market hours this is normal. During market hours WOLF shows <b>WAIT</b> instead of a new entry until fresh data arrives.':'<b>All data is fresh.</b>')+'</div>';
  window.__wtStatus=rows.map(function(r){return [r[0],r[1].s]});
}

window.wtAcct={welcome:welcome,account:account,privacy:privacy,help:help,status:status,exportAll:exportAll,wipe:wipe,ageState:ageState};
setTimeout(function(){try{welcome(false)}catch(e){}},900);
})();
