// WOLF Dips, the live trades (owner, 28 Dec 2026). The private job decides once an evening and follows every open trade; this file only reads its result, data/dips.json:
//   {ok, why, check:{at, buy:[{sym, until}]}, trades:[…], closed:[…]}, trade = {id 'KO|dips|2027-02-10', sym, buy_day, state, buy, sell (null = the rule says when), stop, last_day, exit, result}
// No rule stands here. Whether a Buy may be shown is still decided in index.html (decideX); a file that is old or not ok is "could not check", never "nothing to buy"
(function(root){
const isDip=pid=>/^[^|]+\|dips\|\d{4}-\d\d-\d\d$/.test(String(pid));
const WHY={sold_target:'price',sold_stop:'stop',time_up:'time'};
const find=(J,pid)=>J&&((J.trades||[]).find(t=>t.id===pid)||(J.closed||[]).find(t=>t.id===pid))||null;
// the New York date never changes inside an hour of world time: asked once per hour of the calendar (29 Dec 2026, row 34)
const NYD=new Map(),nyDay=x=>{try{const d=new Date(x),h=Math.floor(+d/36e5);let v=NYD.get(h);if(v===undefined){v=d.toLocaleDateString('en-CA',{timeZone:'America/New_York'});if(NYD.size>999)NYD.clear();if(h===h)NYD.set(h,v)}return v}catch(e){return ''}};
// day = the newest New York day whose evening check must be there. 'off' = the job does not run (no file)
// a check without a readable time, from the future or without its list is no check
function status(J,day,now){if(!J)return 'off';const a=J.check&&Date.parse(J.check.at);if(J.lost||J.ok!==true||!(a>0)||!Array.isArray(J.check.buy)||now&&a>now+6e5)return 'unknown';return nyDay(a)>=day?'ok':'unknown'}
// what may still be bought: named in the last check, inside its time, and still open
function buys(J,now){if(!J||!J.check)return [];const d=nyDay(J.check.at);return (J.check.buy||[]).filter(b=>now<Date.parse(b.until)).map(b=>(J.trades||[]).find(t=>t.sym===b.sym&&t.buy_day===d&&t.state==='holding')).filter(Boolean)}
function until(J,pid){const t=find(J,pid),b=t&&((J.check||{}).buy||[]).find(x=>x.sym===t.sym);return b&&nyDay(J.check.at)===t.buy_day&&t.state==='holding'?Date.parse(b.until):NaN}
// one trade: hold, or sold and why. No trade in the file, or a file that is not good = unknown
function state(J,pid,day){const t=find(J,pid);if(!t)return {hold:true,unknown:true};if(t.state==='holding')return status(J,day)==='ok'?{hold:true}:{hold:true,unknown:true};
  return {hold:false,why:WHY[t.state]||null,px:t.exit>0?t.exit:null,r:t.result!=null&&isFinite(t.result)?100*t.result:null}}
// names already at the rule's Buy price before the evening check, looked up every 15 minutes (names above it became a Buy too seldom to name them); an old look, or one the job could not do, is no list
function near(J,now){const a=J&&J.ok===true&&!J.lost&&Date.parse(J.near_at);return a>0&&now-a<30*6e4&&a<=now+6e5&&Array.isArray(J.near)?J.near.filter(n=>n&&/^[A-Z][A-Z0-9.-]{0,9}$/.test(n.sym)&&n.px>0&&n.need>0&&n.px<=n.need).slice(0,3):[]}
const api={isDip,find,status,buys,until,state,near,nyDay};if(typeof module!=='undefined'&&module.exports){module.exports=api;return}

const X=root.WREMX;if(!X)return;const {nyHol,nyMs,nyClose,ensureItem}=X;let J=null,sig='',none=null,heard=false,failed=false,okAt=0;   // none: true = the server said there is no file (404), null = not asked yet
const own=()=>Object.keys(X.POS).filter(isDip);
const prevTd=d=>{const x=new Date(d+'T12:00:00Z');let s;do{x.setUTCDate(x.getUTCDate()-1);s=x.toISOString().slice(0,10)}while(x.getUTCDay()%6===0||nyHol(s));return s};
// the evening check runs until 8 minutes before the close
function day(){const now=Date.now(),d=nyDay(now),wd=new Date(d+'T12:00:00Z').getUTCDay();return wd>0&&wd<6&&!nyHol(d)&&now>=nyMs(nyClose(d))-8*6e4?d:prevTd(d)}
async function load(){let n=null;try{const lost=new Promise((_,x)=>setTimeout(()=>x(new Error('no answer')),12e3));lost.catch(()=>0);const r=await Promise.race([root.__dt&&root.__dt.dips?(p=>{root.__dt.dips=null;return p})(root.__dt.dips):fetch('data/dips.json?x='+Date.now(),{cache:'no-store'}),lost]);if(r.ok&&r.headers.get('x-wolf-saved'))n={lost:1};else if(r.ok){n=await Promise.race([r.json(),lost]);if(!n||!Array.isArray(n.trades))n={lost:1}}else if(r.status!==404)n={lost:1};none=r.status===404}catch(e){n={lost:1}}
  if(n&&n.lost)failed=true;else{heard=true;failed=false;okAt=Date.now()}   // heard: the server has answered once, with a file or with "no file"
  // no answer: "could not check" when the job was seen before or a trade of it is owned; otherwise nothing is known about such a job
  if(n&&n.lost)n=J?{...J,lost:1}:own().length?n:null;
  J=n;const L=[...new Set([...buys(J,Date.now()).map(t=>t.sym),...own().map(k=>k.split('|')[0])])];
  if(L.length)try{await Promise.all(L.filter(t=>!X.D.items[t]).map(ensureItem));if(window.ySub)window.ySub(L)}catch(e){}   // a name outside the app's list: its data and its live price
  const s=JSON.stringify([J&&[J.ok,J.lost,J.check,J.trades,(J.closed||[]).length],L.filter(t=>X.D.items[t])]);if(s===sig)return;sig=s;if(!document.getElementById('sheet'))try{window.bgRender?window.bgRender(()=>!document.getElementById('sheet')):X.render()}catch(e){}}
root.WDIPS={isDip,get:pid=>find(J,pid),status:()=>status(J,day(),Date.now()),none:()=>none,heard:()=>heard,okAt:()=>okAt,checked:()=>status(J,day(),Date.now())==='ok'?Date.parse(J.check.at):null,failed:()=>failed,near:()=>near(J,Date.now()),buys:()=>buys(J,Date.now()),until:pid=>until(J,pid),state:pid=>state(J,pid,day()),load};
load();setInterval(()=>{if(!document.hidden)load()},6e4);setInterval(()=>{if(failed&&!heard&&!document.hidden)load()},1e4);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
// "First check your broker's fee": one field, then the card says whether the trade is large enough
document.addEventListener('click',e=>{if(!e.target.closest||!e.target.closest('[data-fee]'))return;e.preventDefault();e.stopPropagation();const c=X.CUR==='kr'?'kr':X.CUR==='€'?'euro':'dollars';
  const M=X.tradeMoney(null),bud=M.src==='suggested';
  const m=X.sheet(`<div class="bgB" data-nofold><b class="bgH">Your broker\u2019s fee</b>${bud?'':`<label>Money for one trade, in ${c}<input id="dpA" type="number" inputmode="decimal" min="0" value="${M.amt}"></label>`}<label>Fee for one buy, in ${c}<input id="dpF" type="number" inputmode="decimal" min="0" value="${X.fee()===null?'':X.fee()}" placeholder="See your bank or broker"></label><p>Write 0 if it is free. A fixed fee can eat the profit of a small trade.</p>${root.WFEES?'<button type="button" class="rmL" data-wfee="stock">Use the fee of my broker</button>':''}<button type="button" class="mlDo" id="dpY">Save</button></div>`);
  m.querySelector('#dpY').onclick=()=>{const a=m.querySelector('#dpA');if(a&&+a.value>0&&+a.value!==M.amt)X.setAmt(+a.value);X.setFee(m.querySelector('#dpF').value);m.remove();const y=window.scrollY;X.render();window.scrollTo(0,y)}},true);
// N9: what a broker is and what to look for. No broker is named
document.addEventListener('click',e=>{if(!e.target.closest||!e.target.closest('[data-broker]'))return;e.preventDefault();e.stopPropagation();
  const m=X.sheet(`<div class="bgB" data-nofold><b class="bgH">What is a broker?</b><p>The app or bank where you buy and sell shares. Your own bank may be one. WOLF holds no money and buys nothing.</p><p><b>Look for four things</b></p><ul class="bgU"><li>Approved by the financial authority in your country. In Norway that is Finanstilsynet.</li><li>It sells US shares.</li><li>A low fee for one buy. A high fee eats a small profit.</li><li>You can set a stop. With little money: it sells parts of a share.</li></ul><p>Opening an account can take some days. There is no hurry: WOLF finds new ideas later too.</p><button type="button" class="mlDo" id="dbX">OK</button></div>`);m.querySelector('#dbX').onclick=()=>m.remove()},true);
})(typeof self!=='undefined'?self:this);
