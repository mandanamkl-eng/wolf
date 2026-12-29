// Magnifier (22 Dec 2026): a real finger (touch events of the browser) held still opens a large readout; taps, scrolls and chart drags stay as they were.
// Run: node -r ./_offline.js lens_test.js ../../index.html   (SHOT=<dir> saves screenshots)
const {chromium}=require('playwright');const fs=require('fs');(async()=>{let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}},errs=[],SHOT=process.env.SHOT;
const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8');const b=await chromium.launch();
await Promise.all([['beg','dark'],['adv','light'],['pro','dark']].map(async([lv,look])=>{const n=lv+' '+look,cx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:SHOT?2:1,serviceWorkers:'block'}),p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
 await wolfReady(p,{elc:false,clock:false});await p.route(/\/wolf\/trade\/(index\.html)?(\?.*)?$/,r=>r.fulfill({body:H,contentType:'text/html'}));
 await p.addInitScript(([l,k])=>{localStorage.setItem('wt_gd','0');localStorage.setItem('wt_inst','1');localStorage.setItem('wt_lvl',l);localStorage.setItem('wt_look',k)},[lv,look]);
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'networkidle'});await p.waitForSelector('#mnStrip .mnW');await p.waitForTimeout(600);
 const c=await cx.newCDPSession(p),T=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]}),L=()=>p.evaluate(()=>wtLens.text()),open=()=>p.evaluate(()=>wtLens.open());
 const mid=async s=>{const e=await p.$(s);await e.evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(150);const r=await e.boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
 // a number on Home
 let [x,y]=await mid('#mnStrip .mnW[data-ft="SPY"] b, #mnStrip .mnW[data-ft="SPY"]');await T('touchStart',x,y+18);await p.waitForTimeout(450);ok(!(await open()),n+': nothing before the hold time');await p.waitForTimeout(550);
 let t=await L();ok(/\d/.test(t)&&t.length<90,n+': a held number opens large: '+t.replace(/\n/g,' | '));ok(await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#lens .lzT')).fontSize)>=26),n+': large letters');
 {const g=await p.evaluate(()=>{const r=document.getElementById('lens').getBoundingClientRect();return [r.top,r.bottom,r.left,r.right]});ok(g[2]>=0&&g[3]<=390&&(y+18<g[0]||y+18>g[1]),n+': on the screen and not under the finger '+g.map(Math.round))}if(SHOT)await p.screenshot({path:SHOT+'/lens-home-'+lv+'.png'});
 const h0=await p.evaluate(()=>location.hash);await T('touchEnd');await p.waitForTimeout(300);ok(await open(),n+': stays after lifting the finger');ok(h0===await p.evaluate(()=>location.hash),n+': the hold did not open the stock');
 await p.waitForTimeout(4000);ok(!(await open()),n+': closes by itself');
 await T('touchStart',x,y);await p.waitForTimeout(200);await T('touchMove',x,y-30);await p.waitForTimeout(900);ok(!(await open()),n+': a scrolling finger opens nothing');await T('touchEnd');await p.waitForTimeout(500);
 // chart: support / resistance tag, then slide to the last price
 await p.evaluate(async()=>{await ensureCh('NVDA');wolfChart('NVDA')});await p.waitForSelector('#wcFS svg[data-wcsvg] text[data-lz]');await p.waitForTimeout(400);
 const pt=s=>p.evaluate(q=>{const e=[...document.querySelectorAll('#wcFS svg[data-wcsvg] text[data-lz]')].find(x=>x.dataset.lz.startsWith(q));const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,e.dataset.lz]},s);
 const [rx,ry,rl]=await pt('Resistance'),[lx,ly,ll]=await pt('Last price');const off0=await p.evaluate(()=>document.querySelector('#wcFS svg[data-wcsvg]').dataset.ts.length);
 await T('touchStart',rx,ry);await p.waitForTimeout(1000);t=await L();ok(t.includes(rl)&&/% above the last price/.test(t),n+': resistance read large with its distance: '+t.replace(/\n/g,' | '));ok(await p.evaluate(()=>!!document.querySelector('#lens svg.lzC')&&!document.querySelector('#lens [data-wcsvg]')),n+': the chart itself is magnified');if(SHOT)await p.screenshot({path:SHOT+'/lens-chart-'+lv+'.png'});
 const vb=()=>p.evaluate(()=>document.querySelector('#lens svg').getAttribute('viewBox'));const v1=await vb();for(let i=1;i<=6;i++){await T('touchMove',rx+(lx-rx)*i/6,ry+(ly+2-ry)*i/6);await p.waitForTimeout(30)}t=await L();ok(await vb()!==v1,n+': the glass follows the finger');ok(t.includes(ll),n+': slide to the last price: '+t.replace(/\n/g,' | '));
 await T('touchEnd');await p.waitForTimeout(200);ok(await p.evaluate(()=>!document.getElementById('wcIn')||!document.getElementById('wcIn').value),n+': the hold did not set a price alert');
 // reading and setting an alert are two different things
 await p.evaluate(()=>wtLens.shut());await p.waitForTimeout(500);await p.touchscreen.tap(rx-60,ry);await p.waitForTimeout(200);ok(await p.evaluate(()=>!document.getElementById('wcIn').value&&document.activeElement.id!=='wcIn'),n+': a tap on the chart sets no alert price and opens no keyboard');
 await p.evaluate(()=>document.querySelector('#wcFS [data-wcpick]').click());await p.waitForTimeout(200);const pk=await p.evaluate(()=>{const r=document.querySelector('#wcFS svg[data-wcsvg]').getBoundingClientRect();return [r.left+r.width*.4,r.top+r.height*.25]});
 await p.touchscreen.tap(...pk);await p.waitForTimeout(300);ok(await p.evaluate(()=>+document.getElementById('wcIn').value>0&&document.querySelector('[data-wcpick]').getAttribute('aria-pressed')==='false'&&document.activeElement.id!=='wcIn'),n+': Pick on chart takes one price, then switches itself off');
 await p.evaluate(()=>{document.getElementById('wcIn').value=''});
 // the next tap closes it and still works
 const [bx,by]=await mid('#wcFS [data-wcf="1d"]');await T('touchStart',bx,by);await T('touchEnd');await p.waitForTimeout(500);ok(!(await open()),n+': the next tap closes it');
 ok(await p.evaluate(()=>document.documentElement.className.indexOf('lnz')<0),n+': text can be selected again');
 // inputs keep the phone's own hold menu
 const [ix,iy]=await mid('#wcFS input');await T('touchStart',ix,iy);await p.waitForTimeout(1000);ok(!(await open()),n+': not on input boxes');await T('touchEnd');await cx.close()}));
ok(!errs.length,'no page errors: '+errs.slice(0,3).join(' | '));console.log(`lens: ${P} passed, ${F} failed`);await b.close();process.exit(F?1:0)})();
