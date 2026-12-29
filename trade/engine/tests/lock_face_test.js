// Owner 23 Dec 2026: "Face ID once and in". When the app's own lock appears it asks for Face ID by itself; the button and the PIN stay as fallback.
// The phone's part (WebAuthn) is replaced here by a stand-in, so this checks OUR steps only: no tap needed when the phone answers, no error and no
// opening when it refuses, and the lock is not weaker. A real iPhone is still needed to see what iOS itself shows.
// Run: WOLF_TEST_DATA=<data> node -r ./_offline.js lock_face_test.js ../../index.html
const {chromium}=require('playwright');
(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};const b=await chromium.launch();
const open=async mode=>{const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.addInitScript(m=>{try{localStorage.setItem('wt_inst','1');localStorage.setItem('wt_gd','0');localStorage.setItem('wt_lock',JSON.stringify({id:btoa('abcdefgh'),pk:{v:2,i:1,s:btoa('0123456789abcdef'),h:'x'}}))}catch(e){}
  window.__calls=[];const C={get:o=>{window.__calls.push({uv:o.publicKey.userVerification,n:(o.publicKey.allowCredentials||[]).length,ch:o.publicKey.challenge.length});
    return m==='yes'?Promise.resolve({id:'x'}):m==='no'?Promise.reject(new DOMException('no gesture','NotAllowedError')):m==='tap'?(window.__calls.length>1?Promise.resolve({id:'x'}):Promise.reject(new DOMException('no gesture','NotAllowedError'))):new Promise(()=>{})}};
  try{Object.defineProperty(navigator,'credentials',{value:C,configurable:true})}catch(e){}},mode);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/index.html');await p.waitForTimeout(2500);return p};
let p=await open('yes');
ok(await p.$('#wtLock')===null,'the phone says yes: the app opens with no tap on our button');
let c=await p.evaluate(()=>window.__calls);ok(c.length===1&&c[0].uv==='required'&&c[0].n===1&&c[0].ch===32,'one request, for this device\'s own key, with the device check required | '+JSON.stringify(c));
ok(!!(await p.evaluate(()=>sessionStorage.getItem('wt_unl'))),'the unlock is remembered for this visit');ok(!p.errs.length,'no page errors '+p.errs.join('|'));
p=await open('no');
ok(await p.$('#wtLock')!==null&&await p.$('#lkF')!==null&&await p.$('#lkP')!==null&&await p.$('#lkG')!==null,'the phone refuses a request without a tap: the lock stays, with the button and the PIN');
ok((await p.textContent('#lkM'))==='','and no error is shown for the try nobody asked for');
ok(!(await p.evaluate(()=>sessionStorage.getItem('wt_unl'))),'a refused request does not unlock');
p=await open('tap');
ok(await p.$('#wtLock')!==null,'refused by itself first');await p.click('#lkF');await p.waitForTimeout(400);ok(await p.$('#wtLock')===null,'then one tap on the button opens, as before');
p=await open('wait');
ok(await p.$('#wtLock')!==null&&(await p.evaluate(()=>window.__calls.length))===1,'while the phone has not answered the lock stays closed');
console.log(`lock face: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
