/* WOLF Trade · account basics (next-release preview, 21 Dec 2026)
   Welcome / guest, account, privacy + data, help + FAQ, service status.
   Account and private backup use the approved-device account API; guest mode remains local.
   Uses sheet(), setLvl() and the explicit BK key list of index.html. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var esc=function(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var ls=function(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}};
var btn='width:100%;margin-top:8px;padding:13px;font-weight:700';
var bx='margin-top:10px;padding:13px;border-radius:14px;background:var(--card);border:1px solid var(--line);font-size:14px;line-height:1.55';
function open(html){return window.sheet(html)}
function close(m){return function(){m.remove()}}

/* ---------- first run: welcome + guest + level ---------- */
function welcome(force){
  if(!force&&ls('wt_welcomed'))return;
  if(!force&&navigator.webdriver&&ls('wt_wtest')!=='1')return;   /* automated browsers (older tests) skip the first-run sheet; account_test.js sets wt_wtest=1 */
  /* 29 Dec 2026: three short cards: what the moon is, Simple or Pro, what an alert looks like */
  if(!force&&window.WHOME&&WHOME.need()&&!welcome.late){   /* iPhone in the browser: the Home Screen app keeps its own settings, so the step comes before every other question (scorecard row 39) */
    var h=open('<div class="bgB wlC" data-nofold><b class="bgH">First, put WOLF on your Home Screen</b><p>Alerts reach your phone only from there.</p>'+WHOME.steps()+'<button type="button" class="rmN" id="wlLt">Later, without alerts</button></div>');
    h.onclick=null;h.querySelector('#wlLt').onclick=function(){welcome.late=1;h.remove();welcome()};return}
  var dots=function(n){return '<div class="wlD" role="img" aria-label="Card '+n+' of 3">'+[1,2,3].map(function(k){return '<i'+(k===n?' class="on"':'')+'></i>'}).join('')+'</div>'};
  var mo=function(k,t){return '<span><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#1d2338"/>'+['<path d="M24 2a22 22 0 0 1 0 44a30 30 0 0 0 0-44z" fill="#E9C46A"/>','<path d="M24 2a22 22 0 0 1 0 44z" fill="#E9C46A"/>','<circle cx="24" cy="24" r="22" fill="#E9C46A"/>'][k]+'<circle cx="24" cy="24" r="22" fill="none" stroke="#E9C46A" stroke-opacity=".45"/></svg>'+t+'</span>'};
  var m=open('<div class="bgB wlC" data-nofold><div data-w="1">'+dots(1)+'<b class="bgH">You have some money and don’t know what to do with it?</b>'
   +'<p>WOLF shows what to buy, what you can lose before you buy, and when to sell. On most days there is nothing to do.</p>'
   +'<div class="wlM">'+mo(0,'price low')+mo(1,'middle')+mo(2,'price high')+'</div><p><b>The moon is the price.</b> The fuller the moon, the higher the price.</p>'
   +'<p class="wlS">Nothing is certain: every price is an estimate. Not financial advice.</p>'
   +'<button type="button" class="mlDo" id="wlN">Next</button><button type="button" class="rmN" id="wlSk">Skip</button></div>'
   +'<div data-w="2" hidden>'+dots(2)+'<b class="bgH">How much do you want to see?</b><p>You can change it any time at the top of the page.</p>'
   +'<button type="button" class="wlL" id="wlBeg"><b>Simple</b><span>Only what to buy, at what price, and when to sell</span></button>'
   +'<button type="button" class="wlL" id="wlPro"><b>Pro</b><span>All charts, the rules and their results</span></button>'
   +'<p class="wlS">Your trades stay on this phone. An account is optional.</p></div></div>');
  var ex='<div class="wlE"><small>Example, not a real signal</small><div><b>WOLF · Take a look: North Lamp</b><span>Price 104. Sell if it falls to 95.</span><span>Not financial advice.</span></div></div>';
  var done=function(l){ls('wt_welcomed',String(Date.now()));ls('wt_guest','1');m.remove();if(l&&window.setLvl)window.setLvl(l);if(window.WREM)window.WREM.alarm(l?dots(3)+ex:'',!!l)};
  m.querySelector('#wlN').onclick=function(){m.querySelector('[data-w="1"]').hidden=true;m.querySelector('[data-w="2"]').hidden=false;m.querySelector('#wlBeg').focus({preventScroll:true})};
  m.querySelector('#wlBeg').onclick=function(){done('beg')};
  m.querySelector('#wlPro').onclick=function(){done('pro')};
  m.querySelector('#wlSk').onclick=function(){done()};
  m.onclick=null; /* the first-run sheet closes only through a button (Escape too is off while onclick is null) */
}

/* ---------- a made-up practice example (22 Dec 2026): three questions, nothing to buy, can be skipped. Numbers and company are invented and say so. ---------- */
var LS=[
 {q:'What is the status?',t:'“NORTH LAMP” is a made-up company. Price 104, last updated 2 hours ago. The rule gave an entry signal yesterday.',o:['Ready to buy','Wait'],a:1,
  y:'Right. The price is 2 hours old, so nobody knows what it is now. WOLF says WAIT when the data is old.',n:'Not yet. The price is 2 hours old. A signal on an old price is not a signal you can use, so WOLF says WAIT.'},
 {q:'Why might you skip it, even with a fresh price?',t:'The price is now fresh: 104. The exit price is 95. The company reports its earnings tomorrow evening.',o:['Earnings can move the price past 95','There is no reason to skip'],a:0,
  y:'Right. After earnings the market can open far below 95, so the loss can be larger than planned.',n:'There is one. Earnings come tomorrow, and the market can open far below 95. The loss can then be larger than planned.'},
 {q:'What is still unknown?',t:'In past tests 6 of 10 similar cases ended in profit.',o:['Nothing, 6 of 10 is good','What happens this time'],a:1,
  y:'Right. A past count says nothing certain about this one trade. Your own costs and tax are not in it either.',n:'The past count cannot tell you what happens this time. 4 of 10 lost, and your own costs and tax are not in it.'}];
function lesson(){
  var i=0,m=open('<div id="lsB"></div>'),B=m.querySelector('#lsB'),tag='<div class="mut" style="font-size:13px;margin:4px 0 12px">Practice example. Company and numbers are made up. This is not a price or a signal of today.</div>';
  function end(){ls('wt_lesson',String(Date.now()));
    B.innerHTML='<b style="font-size:20px">That is the whole habit</b>'+'<div style="'+bx+'">1. Is the data fresh?<br>2. What speaks against it?<br>3. What is unknown?<br><br>Skipping is always a valid answer.</div><div class="mut" style="font-size:14px;margin-top:12px;line-height:1.5">A good first step without money: pick one company you know and follow it.</div><button class="chip" id="lsW" style="'+btn+'">Choose a symbol to follow</button><button class="chip" id="lsX" style="'+btn+'">Close</button>';
    B.querySelector('#lsX').onclick=close(m);B.querySelector('#lsW').onclick=function(){m.remove();if(window.WT_WATCH)window.WT_WATCH()};B.querySelector('#lsW').focus()}
  function step(){var L=LS[i];
    B.innerHTML='<b style="font-size:20px">'+L.q+'</b>'+tag+'<div style="'+bx+'">'+L.t+'</div>'+L.o.map(function(x,k){return '<button class="chip" data-a="'+k+'" style="'+btn+'">'+x+'</button>'}).join('')+'<div id="lsR" role="status"></div><div class="mut" style="font-size:13px;margin-top:12px">'+(i+1)+' of '+LS.length+'</div><button class="chip" id="lsS" style="'+btn+';font-weight:500">Skip the example</button>';
    B.querySelector('#lsS').onclick=function(){ls('wt_lesson','skip');m.remove()};
    m.firstElementChild.setAttribute('aria-label','Practice example');try{B.querySelector('[data-a]').focus({preventScroll:true})}catch(x){__quiet(x)}   // keyboard starts inside the example, and Escape closes it
    B.querySelectorAll('[data-a]').forEach(function(b){b.onclick=function(){var ok=+b.dataset.a===L.a;B.querySelectorAll('[data-a]').forEach(function(q){q.disabled=true});
      B.querySelector('#lsR').innerHTML='<div style="'+bx+'">'+(ok?L.y:L.n)+'</div><button class="chip" id="lsN" style="'+btn+'">'+(i<LS.length-1?'Next':'Finish')+'</button>';var n=B.querySelector('#lsN');n.onclick=function(){i++;i<LS.length?step():end()};n.focus()}})}
  step();
}

/* ---------- account: real sign-up / login on the WOLF server (server/accounts.js) ---------- */
/* Needs an approved phone (device gate, gate.js): the phone key goes in Authorization, the account session in X-Wolf-Session. */
/* rewrites the sheet and keeps its dialog name pointing at the new heading */
function S(m){return {set innerHTML(h){var d=m.querySelector('.sum');d.innerHTML=h;var b=d.querySelector('b');if(b){b.id='shT'+Date.now();d.setAttribute('aria-labelledby',b.id)}}}}
function srv(){return window.WG&&WG.srv||''}
function sess(v){return ls('wt_sess',v)}
async function api(op,body,o){
  var k=window.WG&&WG.key&&WG.key();if(!srv()||!k)return {status:0,j:{ok:false,why:'This phone is not approved yet. Ask the owner for an access code (the phone lock), then open Account again.'}};
  var h={'Authorization':'Bearer '+k};var st=sess();if(st)h['X-Wolf-Session']=st;if(body)h['Content-Type']='application/json';
  try{var r=await fetch(srv()+'/acct/'+op,{method:body?'POST':'GET',headers:h,body:body?JSON.stringify(body):undefined,cache:'no-store'});var j={};try{j=await r.json()}catch(e){__quiet(e)}
    if(r.status===401&&j&&j.why==='please log in')sess(null);return {status:r.status,j:j}}
  catch(e){return {status:0,j:{ok:false,why:'Cannot reach the WOLF server. Check your connection and try again.'}}}
}
function note(el,t,bad){el.innerHTML=t?'<div role="'+(bad?'alert':'status')+'" style="margin-top:10px;padding:11px 13px;border-radius:12px;border:1px solid var(--line);font-size:13px;line-height:1.5'+(bad?';color:var(--dn,#ff7a66)':'')+'">'+(bad?'⚠️ ':'✓ ')+esc(t)+'</div>':''}
function field(id,label,type,ac,extra){return '<div style="display:block;width:100%"><label for="'+id+'" style="display:block;margin-top:10px;font-size:13px;font-weight:600">'+label+'</label><input id="'+id+'" type="'+type+'" autocomplete="'+ac+'" '+(extra||'')+' style="width:100%;box-sizing:border-box;margin-top:4px;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:inherit;font-size:16px;display:block;min-height:44px;flex:none"></div>'}
function mailNote(d){return d==='outbox'?' E-mail sending is not set up on the server yet, so no mail was sent. The owner must add a mail provider; until then the owner can pass the link on.':d==='failed'?' The mail provider refused the message. Try again later.':''}
function ago(t){var m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<2?'now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'}

async function account(mode){
  var m=open('<div style="font-size:28px" aria-hidden="true">👤</div><b style="font-size:20px">Account</b><div id="acB" class="mut" style="margin-top:10px">Checking…</div>');
  var me=sess()?await api('me'):null;
  if(me&&me.j&&me.j.ok)return loggedIn(m,me.j.user);
  loggedOut(m,mode||'login');
}
/* came from Rooms to sign in: go straight back to the same room */
function back(m){var q=window.WT_RMBACK;if(q===undefined||!window.wtRooms)return false;delete window.WT_RMBACK;m.remove();wtRooms.open(q);return true}
function loggedOut(m,mode){
  var tabs='<div role="tablist" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px"><button class="chip'+(mode==='login'?' on':'')+'" role="tab" aria-selected="'+(mode==='login')+'" data-t="login" style="padding:11px;font-weight:700">Log in</button><button class="chip'+(mode==='signup'?' on':'')+'" role="tab" aria-selected="'+(mode==='signup')+'" data-t="signup" style="padding:11px;font-weight:700">Sign up</button></div>';
  var body=mode==='signup'
   ?'<form id="acF" novalidate style="display:block">'+field('acE','E-mail','email','email')+field('acP','Password (at least 10 characters)','password','new-password','minlength="10"')+'<button class="chip" type="submit" style="'+btn+'">Create account</button></form><div class="mut" style="font-size:13px;margin-top:8px;line-height:1.5">Your e-mail is only for signing in; nobody in WOLF sees it except the owner. Your trades stay on this phone unless you choose “Back up to my account”.</div>'
   :mode==='forgot'
   ?'<form id="acF" novalidate style="display:block">'+field('acE','E-mail','email','email')+'<button class="chip" type="submit" style="'+btn+'">Send reset link</button></form>'
   :mode==='reset'
   ?'<form id="acF" novalidate style="display:block">'+field('acT','Code from the link','text','one-time-code','spellcheck="false"')+field('acP','New password (at least 10 characters)','password','new-password','minlength="10"')+'<button class="chip" type="submit" style="'+btn+'">Set new password</button></form>'
   :mode==='verify'
   ?'<form id="acF" novalidate style="display:block">'+field('acT','Code from the link in your e-mail','text','one-time-code','spellcheck="false"')+field('acP','Your password (the one you chose when you signed up)','password','current-password')+'<button class="chip" type="submit" style="'+btn+'">Confirm e-mail</button></form><div class="mut" style="font-size:13px;margin-top:8px;line-height:1.5">Typing your password proves the sign-up was yours. If someone else used your e-mail, this fails and nothing is confirmed.</div>'
   :'<form id="acF" novalidate style="display:block">'+field('acE','E-mail','email','email')+field('acP','Password','password','current-password')+'<button class="chip" type="submit" style="'+btn+'">Log in</button></form><div style="display:flex;gap:14px;margin-top:10px;font-size:13px"><button class="chip" data-t="forgot" type="button" style="padding:8px 12px">Forgot password</button><button class="chip" data-t="verify" type="button" style="padding:8px 12px">Confirm e-mail</button></div>';
  S(m).innerHTML='<div style="font-size:28px" aria-hidden="true">👤</div><b style="font-size:20px">'+(mode==='forgot'||mode==='reset'?'Reset password':mode==='verify'?'Confirm e-mail':'Account')+'</b>'
   +(mode==='login'||mode==='signup'?tabs:'')+body+'<div id="acN"></div><div class="mut" style="font-size:13px;margin-top:12px">Guest mode works without an account. A WOLF account only adds backup and sign-in on this approved phone.</div><button class="chip" id="acOk" type="button" style="'+btn+'">Close</button>';
  m.querySelector('#acOk').onclick=close(m);
  m.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){loggedOut(m,b.dataset.t)}});
  var f=m.querySelector('#acF'),n=m.querySelector('#acN'),first=m.querySelector('input');if(first)first.focus();
  f.onsubmit=async function(ev){ev.preventDefault();var g=function(id){var e=m.querySelector('#'+id);return e?e.value:''};var sb=f.querySelector('button[type=submit]');sb.disabled=true;note(n,'Please wait…');var r;
    try{
      if(mode==='signup'){r=await api('signup',{email:g('acE'),password:g('acP')});if(r.j.ok&&r.j.ready){r=await api('login',{email:g('acE'),password:g('acP')});if(r.j.ok){sess(r.j.session);if(back(m))return;loggedIn(m,r.j.user);return}}
        else if(r.j.ok&&r.j.delivery==='outbox'){note(n,'Your account is made. The WOLF server does not send e-mail yet, so the owner lets you in from their own phone (Rooms › Owner desk). After that, log in here.');sb.disabled=false;return}
        else if(r.j.ok){note(n,'Check your e-mail and open the link to confirm it, then log in.'+mailNote(r.j.delivery));sb.disabled=false;return}}
      else if(mode==='forgot'){r=await api('forgot',{email:g('acE')});if(r.j.ok){note(n,'If this e-mail has an account, a reset link is on its way.'+mailNote(r.j.delivery));sb.disabled=false;return}}
      else if(mode==='reset'){r=await api('reset',{token:g('acT').trim(),password:g('acP')});if(r.j.ok){loggedOut(m,'login');note(m.querySelector('#acN'),'Password changed. Every phone was logged out. Log in with the new password.');return}}
      else if(mode==='verify'){r=await api('verify',{token:g('acT').trim(),password:g('acP')});if(r.j.ok){loggedOut(m,'login');note(m.querySelector('#acN'),'E-mail confirmed. You can log in now.');return}}
      else{r=await api('login',{email:g('acE'),password:g('acP')});if(r.j.ok){sess(r.j.session);if(back(m))return;loggedIn(m,r.j.user);return}if(r.j.unverified){note(n,r.j.why,true);var v=document.createElement('button');v.className='chip';v.type='button';v.textContent='Enter the confirm code';v.style.marginTop='8px';v.onclick=function(){loggedOut(m,'verify')};n.appendChild(v);sb.disabled=false;return}}
      note(n,(r.j&&r.j.why)||'Something went wrong',true)}catch(e){note(n,'Something went wrong',true)}
    sb.disabled=false};
}
var BKK=['wt_pos','wt_done','wt_dlife','wt_skip','wt_budget','wt_fav','wt_np','wt_cur','wt_lvl','wt_dlog','wt_df','wt_rj','wt_cost','wt_less','wt_rem','wt_ho','wt_lines'];
// the same set as the backup file (index.html, WT_BK). f = 1: a copy made before 30 Dec 2026 knows only the list above, so what it does not know stays on the phone
function bks(f,o){return window.WT_BK?window.WT_BK(f,o):BKK}
function loggedIn(m,u){
  S(m).innerHTML='<div style="font-size:28px" aria-hidden="true">👤</div><b style="font-size:20px">Account</b>'
   +'<div style="'+bx+'"><b>'+esc(u.email)+'</b><br>'+(u.verified?'✓ E-mail confirmed':'⚠️ E-mail not confirmed')+'<br><span class="mut" style="font-size:13px">Logged in on this phone.</span></div>'
   +'<div style="'+bx+'" id="acBk" role="status"><b>Backup</b><br>Checking the server…</div>'
   +'<button class="chip" id="acUp" style="'+btn+'">☁️ Back up to my account</button><button class="chip" id="acDn" style="'+btn+'">⬇️ Restore from my account</button>'
   +'<button class="chip" id="acPw" style="'+btn+'">🔑 Change password</button><button class="chip" id="acSs" style="'+btn+'">📱 My sessions</button><button class="chip" id="acEx" style="'+btn+'">📤 Export my account data</button>'
   +'<button class="chip" id="acLo" style="'+btn+'">Log out</button><button class="chip" id="acDe" style="'+btn+';color:var(--dn,#ff7a66)">🗑 Delete my account</button><div id="acN"></div><button class="chip" id="acOk" style="'+btn+'">Close</button>';
  var n=m.querySelector('#acN');m.querySelector('#acOk').onclick=close(m);
  function bk(r){var e=m.querySelector('#acBk');if(!e)return;var ok=r&&r.j&&r.j.ok,at=ok&&r.j.data?r.j.at:0;if(ok)ls('wt_syncat',at?String(at):null);
    e.innerHTML='<b>Backup</b><br>'+(!ok?'The server did not answer, so the state of your backup is unknown.':at?'Last copy on the server: '+ago(at)+'.':'No copy on the server yet. Your data is only on this phone.')+'<br><span class="mut" style="font-size:13px">Copies are made by hand, never automatically. Anything you change after a copy is only on this phone until you make a new one.</span>'}
  api('data').then(bk,function(){bk(null)});
  m.querySelector('#acUp').onclick=async function(){var d={_f:'2'};bks(2).forEach(function(k){var v=ls(k);if(v!=null)d[k]=v});var cur=await api('data');var r=await api('data-put',{data:JSON.stringify(d),base:cur.j&&cur.j.at||0});
    if(!r.j.ok)return note(n,r.j.why,true);var c=await api('data');bk(c);if(c.j&&c.j.ok&&c.j.data===JSON.stringify(d))note(n,'Saved to your account and checked.');else note(n,'The server took the copy, but it could not be read back. Try again before you rely on it.',true)};
  m.querySelector('#acDn').onclick=async function(){var r=await api('data');if(!r.j.ok)return note(n,r.j.why,true);if(!r.j.data)return note(n,'Nothing saved in your account yet.',true);
    var o;try{o=JSON.parse(r.j.data)}catch(e){return note(n,'Saved data is damaged.',true)}
    var c=open('<b style="font-size:20px">Restore from account?</b><div style="'+bx+'">This replaces the trades, watchlist and settings on this phone with the copy saved '+ago(r.j.at)+' ('+Object.keys(o).filter(function(k){return k!=='_f'}).length+' items).</div><button class="chip" id="rsF" style="'+btn+'">First save what is on this phone (file)</button><button class="chip" id="rsY" style="'+btn+'">Yes, restore</button><button class="chip" id="rsN" style="'+btn+'">Cancel</button>');
    c.querySelector('#rsF').onclick=function(){if(window.wtBackup)window.wtBackup(true);c.querySelector('#rsF').textContent='File sent to your downloads. Check that it is there.'};c.querySelector('#rsN').onclick=function(){c.remove();account()};
    c.querySelector('#rsY').onclick=function(){bks(+o._f||1,o).forEach(function(k){if(typeof o[k]==='string')ls(k,o[k]);else if(k!=='wt_lvl')ls(k,null)});location.reload()}};
  m.querySelector('#acLo').onclick=async function(){await api('logout',{});sess(null);loggedOut(m,'login');note(m.querySelector('#acN'),'Logged out.')};
  m.querySelector('#acEx').onclick=async function(){var r=await api('export');if(!r.j.ok)return note(n,r.j.why,true);var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(r.j,null,1)],{type:'application/json'}));a.download='wolf-account-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);note(n,'Saved as a file.')};
  m.querySelector('#acSs').onclick=function(){sessions(m,u)};
  m.querySelector('#acPw').onclick=function(){S(m).innerHTML='<div style="font-size:28px" aria-hidden="true">🔑</div><b style="font-size:20px">Change password</b><form id="pwF" novalidate style="display:block">'+field('pwO','Current password','password','current-password')+field('pwN','New password (at least 10 characters)','password','new-password','minlength="10"')+'<button class="chip" type="submit" style="'+btn+'">Change password</button></form><div id="acN"></div><button class="chip" id="pwBk" type="button" style="'+btn+'">Back</button>';
    m.querySelector('#pwBk').onclick=function(){loggedIn(m,u)};m.querySelector('#pwO').focus();
    m.querySelector('#pwF').onsubmit=async function(ev){ev.preventDefault();var r=await api('password',{old:m.querySelector('#pwO').value,password:m.querySelector('#pwN').value});note(m.querySelector('#acN'),r.j.ok?'Password changed. Your other phones were logged out.':r.j.why,!r.j.ok)}};
  m.querySelector('#acDe').onclick=function(){
    var c=open('<b style="font-size:20px">Delete my account?</b><div style="'+bx+'">Your account, its backup and every login are removed from the WOLF server. Data on this phone stays. This cannot be undone.</div><form id="dlF" novalidate style="display:block">'+field('dlP','Type your password to confirm','password','current-password')+'<button class="chip" type="submit" style="'+btn+';background:var(--dn,#ff7a66);color:#fff">Delete account</button></form><div id="dlN"></div><button class="chip" id="dlNo" type="button" style="'+btn+'">Cancel</button>');
    c.querySelector('#dlNo').onclick=function(){c.remove();account()};
    c.querySelector('#dlF').onsubmit=async function(ev){ev.preventDefault();var r=await api('delete',{password:c.querySelector('#dlP').value});if(r.j.ok){sess(null);ls('wt_syncat',null);c.remove();account()}else note(c.querySelector('#dlN'),r.j.why,true)}};
}
async function sessions(m,u){
  var r=await api('sessions');if(!r.j.ok){note(m.querySelector('#acN'),r.j.why,true);return}
  S(m).innerHTML='<div style="font-size:28px" aria-hidden="true">📱</div><b style="font-size:20px">My sessions</b>'
   +r.j.sessions.map(function(s){return '<div style="'+bx+'"><b>'+esc(s.phone||'Phone')+(s.current?' · this one':'')+'</b><div class="mut" style="font-size:13px">'+esc((s.ua||'').slice(0,60))+'<br>Last used '+ago(s.seen)+'</div>'+(s.current?'':'<button class="chip" data-rv="'+esc(s.id)+'" style="'+btn+'">Log this session out</button>')+'</div>'}).join('')
   +(r.j.sessions.length>1?'<button class="chip" id="ssAll" style="'+btn+'">Log out all other sessions</button>':'')+'<div id="acN"></div><button class="chip" id="ssBk" style="'+btn+'">Back</button>';
  m.querySelector('#ssBk').onclick=function(){loggedIn(m,u)};
  m.querySelectorAll('[data-rv]').forEach(function(b){b.onclick=async function(){await api('revoke',{id:b.dataset.rv});sessions(m,u)}});
  var a=m.querySelector('#ssAll');if(a)a.onclick=async function(){await api('revoke-others',{});sessions(m,u)};
}
/* links from the e-mail: #verify=TOKEN / #reset=TOKEN open the right form with the code filled in. The hash is removed first. */
function fromLink(){
  var h=location.hash.match(/^#(verify|reset)=([A-Za-z0-9_-]{20,80})$/);if(!h)return false;
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){__quiet(e)}
  var kind=h[1],t=h[2];account(kind).then?0:0;
  setTimeout(function(){var el=document.querySelector('#acT');if(el){el.value=t;var p=document.querySelector('#acP');if(p)p.focus()}},400);
  return true;
}

/* ---------- privacy + export / delete ---------- */
function keys(){var o=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^wt_/.test(k))o.push(k)}}catch(e){__quiet(e)}return o}
function exportAll(){
  var d={app:'WOLF Trade',kind:'user data export',at:new Date().toISOString(),data:{}};
  // Deny by default: neither current nor future authentication, broker, PIN, push or device credentials belong in a portable data file.
  // Use the same reviewed, explicit user-data set as the backup. Do NOT enumerate the wt_ namespace.
  bks(2).forEach(function(k){var v=ls(k);if(v!=null)d.data[k]=v});
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,1)],{type:'application/json'}));
  a.download='wolf-my-data-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);return Object.keys(d.data).length;
}
function wipe(){
  keys().forEach(function(k){ls(k,null)});
  try{sessionStorage.clear()}catch(e){__quiet(e)}
  try{if(window.caches)caches.delete('wt-pend')}catch(e){__quiet(e)}
}
function privacy(){
  var n=bks(2).filter(function(k){return ls(k)!=null}).length;
  var m=open('<div style="font-size:28px">🔐</div><b style="font-size:20px">Privacy and my data</b>'
   +'<div style="'+bx+'"><b>What WOLF keeps.</b> Trades, decision files, watchlist, budget, alert choices and level, in this browser (<b>'+n+'</b> items). The export contains these user-data items only, not sign-in, phone access or broker credentials.</div>'
   +'<div style="'+bx+'"><b>Your state now: '+(!sess()?'no account in use':ls('wt_syncat')?'signed in, with a copy on the server':'signed in, no copy on the server')+'.</b> '
     +(!sess()?'What you write in WOLF is only on this phone. If the phone is lost, it is lost.':ls('wt_syncat')?'The copy was made '+ago(+ls('wt_syncat'))+'. Later changes are only on this phone.':'Being signed in does not copy anything. Use Account › Back up to my account.')+'</div>'
   +'<div style="'+bx+'"><b>What leaves this phone, and why.</b>'+[
     ['Access code','a key for this phone, so only approved phones get in. Kept until the owner removes the phone.'],
     ['Account','your e-mail and a protected form of your password, to sign you in. Kept until you delete the account. A sign-in ends after 30 days, or 14 days without use.'],
     ['Backup','only when you tap it. One copy, encrypted on the server, replaced by the next one, deleted with the account. The server holds the key, so this is not end-to-end encryption: whoever runs the server could open it.'],
     ['Alerts','an address of this phone for push messages and your alert choices. Kept until you turn alerts off.'],
     ['Rooms','your public name and what you post. Others can read it. Deleted when you delete the post or the account.'],
     ['Live prices','stock prices come from Alpaca and Yahoo, coin prices from Binance. This phone asks Yahoo and Binance itself, so they see your internet address and which names WOLF shows you. The WOLF server gives the rest.'],
     ['Faults in the app','one short line about what went wrong, the page and the version. Never names of stocks, amounts, trades or your e-mail. You can read the list in Settings.'],
     ['Broker link','only if you use it: your broker keys go through a bridge to your broker.']].map(function(x){return '<div style="margin-top:8px"><b style="font-weight:600">'+x[0]+':</b> '+x[1]+'</div>'}).join('')+'</div>'
   +'<div style="'+bx+'"><b>Who can see it.</b> The owner of WOLF runs the server and can see accounts, e-mail addresses and Rooms posts there. Decision files, trades and costs stay on this phone unless you back them up. WOLF contains no advertising and no tracking code. News links, TradingView and price sources are other companies: when they load, they see your internet address.</div>'
   +'<button class="chip" id="pvEx" style="'+btn+'">📤 Export my data (file)</button>'
   +'<button class="chip" id="pvDel" style="'+btn+';color:var(--dn,#ff7a66)">🗑 Delete my data on this device</button>'
   +'<div class="mut" style="font-size:13px;margin-top:8px;line-height:1.5">Deleting on this device does not remove an alert registration on the server; use ⚙️ › Alerts › turn off first. Use Account › Delete my account to request deletion of your server account and its backup. Device deletion is separate.</div>'
   +'<button class="chip" id="pvOk" style="'+btn+'">Close</button>');
  m.querySelector('#pvOk').onclick=close(m);
  m.querySelector('#pvEx').onclick=function(){var c=exportAll();m.querySelector('#pvEx').textContent='✓ Saved '+c+' items'};
  m.querySelector('#pvDel').onclick=function(){
    var c=open('<b style="font-size:20px">Delete my data?</b><div style="'+bx+'">This removes your trades, watchlist, settings and level from <b>this device</b>. It cannot be undone. Export first if you may want them.</div>'
     +'<button class="chip" id="dlYes" style="'+btn+';background:var(--dn,#ff7a66);color:#fff">Yes, delete everything</button><button class="chip" id="dlNo" style="'+btn+'">Cancel</button>');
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
 ['Where is my data?','On this device only, unless you made a copy yourself. See 🔐 Privacy and my data. Make a copy before changing phone.'],
 ['Does WOLF tell me when my reason changes?','Yes, if you ask for it. Open a symbol, write your reason in the Decision file and open “Tell me when my thesis changes”. WOLF checks while the app is open and shows before, after, source and time. It is not a push alert.'],
 ['I found a mistake.','Use ⚙️ › Report a problem. No personal data is sent.']
];
function help(){
  var m=open('<div style="font-size:28px">❓</div><b style="font-size:20px">Help</b>'
   +FAQ.map(function(f){return '<details style="margin-top:8px;padding:11px 13px;border-radius:14px;background:var(--card);border:1px solid var(--line)"><summary style="cursor:pointer;font-weight:700;font-size:14px">'+esc(f[0])+'</summary><div class="mut" style="font-size:13px;line-height:1.6;margin-top:6px">'+esc(f[1])+'</div></details>'}).join('')
   +'<button class="chip" id="hpSt" style="'+btn+'">📡 Service status</button>'
   +'<button class="chip" id="hpBug" style="'+btn+'">🐞 Report a problem</button>'
   +'<button class="chip" id="hpL" style="'+btn+'">📘 Practice example (made up)</button>'
   +'<button class="chip" id="hpW" style="'+btn+'">👋 Show the three cards again</button>'
   +'<button class="chip" id="hpOk" style="'+btn+'">Close</button>');
  m.querySelector('#hpOk').onclick=close(m);
  m.querySelector('#hpSt').onclick=function(){m.remove();status()};
  m.querySelector('#hpBug').onclick=function(){m.remove();window.wtBug&&window.wtBug()};
  m.querySelector('#hpL').onclick=function(){m.remove();lesson()};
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
    try{var r=await fetch(f[1]+'?x='+now,{cache:'no-store'});if(r.ok){st=ageState(f[2](await r.json()),now,f[3])}}catch(e){__quiet(e)}
    rows.push([f[0],st])}
  var bad=rows.some(function(r){return r[1].s!=='fresh'});
  var el=m.querySelector('#svB');if(!el)return;
  el.className='';el.innerHTML=rows.map(function(r){return '<div style="display:flex;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px"><span>'+esc(r[0])+'</span><span><b>'+badge(r[1].s)+'</b> · '+esc(fmtAge(r[1]))+'</span></div>'}).join('')
   +'<div style="'+bx+'">'+(bad?'<b>Not everything is fresh.</b> Outside market hours this is normal. During market hours WOLF shows <b>WAIT</b> instead of a new entry until fresh data arrives.':'<b>All data is fresh.</b>')+'</div>';
  window.__wtStatus=rows.map(function(r){return [r[0],r[1].s]});
}

window.wtAcct={lesson:lesson,fromLink:fromLink,welcome:welcome,account:account,privacy:privacy,help:help,status:status,exportAll:exportAll,wipe:wipe,ageState:ageState};
setTimeout(function(){try{if(!fromLink())welcome(false)}catch(e){__quiet(e)}},900);
})();
