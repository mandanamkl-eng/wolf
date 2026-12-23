// sw.js, Quiet (23 Dec 2026): what the phone shows for a call on one of the owner's two prices, and how a test call is noted.
// The service worker runs here with a made-up cache, registration and WOLF server. run: node sw_quiet_test.js
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(path.join(__dirname,'..','..','sw.js'),'utf8');
async function world({notes={},gate=200,windows=[]}={}){
  const store=new Map(Object.entries(notes).map(([k,v])=>[k,JSON.stringify(v)])),shown=[],opened=[],posted=[],on={};
  const cache={match:async k=>store.has(k)?{json:async()=>JSON.parse(store.get(k))}:undefined,put:async(k,r)=>{store.set(k,r.body)},delete:async k=>store.delete(k),keys:async()=>[]};
  const ctx={self:{addEventListener:(k,f)=>{on[k]=f},registration:{showNotification:async(t,o)=>{shown.push({t,...o})},pushManager:{getSubscription:async()=>null}},skipWaiting(){},clients:{claim:async()=>{}}},
    caches:{open:async()=>cache,keys:async()=>[],match:async()=>undefined},Response:class{constructor(b){this.body=b}},URL,Intl,Date,JSON,String,Array,setTimeout,clearTimeout,AbortController,
    fetch:async u=>({status:gate,ok:gate===200,json:async()=>({ok:true,id:'d1'})}),location:{origin:'https://x'},
    clients:{matchAll:async()=>windows.map(u=>({url:u,postMessage:m=>posted.push([u,m]),focus:async()=>{}})),openWindow:async u=>{opened.push(u)}}};
  vm.createContext(ctx);vm.runInContext(src,ctx);
  const fire=async(k,e)=>{let w;on[k]({...e,waitUntil:p=>{w=p}});await w};
  return {push:d=>fire('push',{data:{json:()=>d,text:()=>''}}),click:data=>fire('notificationclick',{notification:{close(){},data}}),shown,opened,posted,note:k=>store.has(k)?JSON.parse(store.get(k)):null}}
const dev={t:'key'},quiet={'L|NVDA|a':{id:'a',w:'I sell. <b>No hoping.</b>'},'L|NVDA|b':{id:'a'}};
const call={title:'🔔 NVDA reached your price line 127.10',body:'NVDA fell to 126.00 at 14:35 UTC (your line 127.10). Prices can move again within minutes. Open WOLF to see the chart.\nNot financial advice. Every trade has risk; figures are estimates.',url:'https://mandanamkl-eng.github.io/wolf/trade/#NVDA',sym:'NVDA',kind:'line',lid:'L|NVDA|a',up:false,p:'126.00'};
(async()=>{
  // 1 the lower price: the owner's own words, and the tap opens that one decision
  let w=await world({notes:{dev,quiet}});await w.push(call);
  assert.strictEqual(w.shown.length,1);assert.strictEqual(w.shown[0].t,'NVDA fell to 126.00');assert.strictEqual(w.shown[0].body,'You said: “I sell. <b>No hoping.</b>”');assert.strictEqual(w.shown[0].data,'companion.html#call=a');
  // 2 the upper price: no words were written for it
  w=await world({notes:{dev,quiet}});await w.push({...call,lid:'L|NVDA|b',up:true,p:'152.00'});assert.strictEqual(w.shown[0].t,'NVDA rose to 152.00');assert.strictEqual(w.shown[0].body,'It passed your upper price.');
  // 3 "hide on the lock screen" hides the name, the price and the words
  w=await world({notes:{dev,quiet,cfg:{priv:true}}});await w.push(call);assert(!/NVDA|126|sell/.test(w.shown[0].t+w.shown[0].body),'private: '+JSON.stringify(w.shown[0]));assert.strictEqual(w.shown[0].data,'companion.html#call=a');
  // 4 a price line drawn on the chart (not one of the two prices) is shown as before
  w=await world({notes:{dev,quiet}});await w.push({...call,lid:'L|NVDA|zz'});assert(/reached your price line/.test(w.shown[0].t)&&w.shown[0].data===call.url,'chart line unchanged: '+JSON.stringify(w.shown[0]));
  // 5 a phone whose access cannot be confirmed never shows the words; a phone without access is told so
  w=await world({notes:{dev,quiet},gate:500});await w.push(call);assert(/could not be checked/.test(w.shown[0].body)&&!/sell/.test(w.shown[0].body));
  w=await world({notes:{dev,quiet},gate:401});await w.push(call);assert(/not active on this phone/.test(w.shown[0].body));
  // 6 a test call: its arrival is noted with the time, whatever the access check says; never for a phone without access
  for(const gate of [200,500]){w=await world({notes:{dev},gate});const t=Date.now();await w.push({kind:'ring',rid:'R|RING|abc',sent:t-2000,title:'WOLF test call',body:'WOLF can reach this phone.'});
    const n=w.note('ring');assert(n&&n.id==='R|RING|abc'&&n.sent===t-2000&&n.got>=t,'ring noted: '+JSON.stringify(n));assert.strictEqual(w.shown[0].t,'WOLF test call')}
  w=await world({notes:{dev},gate:401});await w.push({kind:'ring',rid:'R|RING|abc',sent:1});assert(!w.note('ring'),'no access: no test call');
  // 7 tapping a call: handed to an open Quiet page, never to the main app window (which would not know the link); otherwise opened
  w=await world({windows:['https://x/wolf/trade/','https://x/wolf/trade/companion.html']});await w.click('companion.html#call=a');assert(w.posted.length===1&&/companion\.html$/.test(w.posted[0][0])&&w.posted[0][1].wolfOpen==='companion.html#call=a'&&!w.opened.length);
  w=await world({windows:['https://x/wolf/trade/']});await w.click('companion.html#call=a');assert.deepStrictEqual(w.opened,['companion.html#call=a']);assert(!w.posted.length);
  w=await world({windows:['https://x/wolf/trade/']});await w.click('https://x/wolf/trade/#NVDA');assert(w.posted.length===1&&!w.opened.length,'other alerts go to the app as before');
  console.log('sw quiet test passed')})().catch(e=>{console.error(e.stack);process.exit(1)});
