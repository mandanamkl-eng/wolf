// Worker tests with an in-memory KV (no network)
import W from '../push/worker.js';
globalThis.__gateFetch = async () => new Response(JSON.stringify({ ok: true, id: 'test-phone' }), { status: 200 });   // this phone has access; the lock itself: worker_gate_test.mjs
const kv=new Map();const env={READ_KEY:'k',SUBS:{get:async k=>kv.get(k)??null,put:async(k,v)=>kv.set(k,v),delete:async k=>kv.delete(k),list:async({prefix})=>({keys:[...kv.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})}};
const call=async(path,body,hdr={})=>{const r=await W.fetch(new Request('https://w'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...hdr},body:body===undefined?undefined:JSON.stringify(path==='/sub'?{dk:'k'.repeat(30),...body}:body)}),env);return [r.status,await r.json()]};
let pass=0,fail=0;const ok=(c,m)=>{if(c)pass++;else{fail++;console.log('FAIL',m)}};
const sub=e=>({endpoint:'https://push.example/'+e,keys:{p256dh:'p',auth:'a'}});
// 1 valid own trades kept, bad ones dropped
let [s,j]=await call('/sub',{sub:sub(1),lang:'en',fav:[],pos:['NVDA|4hb|x'],own:[{id:'own|BTC|1',t:'BTC',px:44000,tp:5,sl:null,wx:true},{id:'own|BAD|2',t:'bad sym!',px:1},{id:'own|X|3',t:'NVDA',px:-5},{id:'own|NVDA|4',t:'NVDA',px:180,tp:0,sl:8,wx:false}]});
ok(s===200&&j.ok,'sub ok');
let [,L]=await call('/subs',undefined,{'X-Key':'k'});let r=L.subs[0];
ok(r.own.length===2,'2 valid own kept '+r.own.length);ok(r.own[1].tp===null&&r.own[1].sl===8,'tp 0 -> null, sl 8');ok(r.pos[0]==='NVDA|4hb|x','pos kept');
// 2 /subs needs key
ok((await call('/subs',undefined,{'X-Key':'bad'}))[0]===403,'subs key');ok((await call('/fired',{id:r.id,keys:['a']},{'X-Key':'bad'}))[0]===403,'fired key');
// 3 fired stored, kept on re-sub, dropped when trade removed
await call('/fired',{id:r.id,keys:['own|BTC|1|tp','own|NVDA|4|sl']},{'X-Key':'k'});
[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(L.subs[0].fired.length===2,'fired stored');
await call('/sub',{sub:sub(1),own:[{id:'own|BTC|1',t:'BTC',px:44000,tp:5,wx:true}]});
[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(JSON.stringify(L.subs[0].fired)==='["own|BTC|1|tp"]','fired kept for BTC, dropped for removed NVDA: '+JSON.stringify(L.subs[0].fired));
// 4 old app (no own/pos) -> pos null, own []
await call('/sub',{sub:sub(2),lang:'en',fav:[]});[,L]=await call('/subs',undefined,{'X-Key':'k'});const o2=L.subs.find(x=>x.sub.endpoint.endsWith('/2'));ok(o2.pos===null&&o2.own.length===0,'old app');
// 5 separate phones independent
ok(L.subs.length===2,'two phones');
// 6 limits: 60 trades -> 50 kept; bad endpoint rejected
await call('/sub',{sub:sub(3),own:Array.from({length:60},(_,i)=>({id:'own|ETH|'+i,t:'ETH',px:1000+i,tp:3,wx:true}))});[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(L.subs.find(x=>x.sub.endpoint.endsWith('/3')).own.length===50,'cap 50');
ok((await call('/sub',{sub:{endpoint:'http://x',keys:{p256dh:'p',auth:'a'}}}))[0]===400,'reject non-https');
// 7 unsub
await call('/unsub',{endpoint:sub(3).endpoint});[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(L.subs.length===2,'unsub');
// 8 alert settings (np) are cleaned and stored; missing = null (old apps)
await call('/sub',{sub:sub(9),np:{lv:['P','S','X','<script>'],allsell:1,quiet:'yes',junk:'x'}});[,L]=await call('/subs',undefined,{'X-Key':'k'});const o9=L.subs.find(x=>x.sub.endpoint.endsWith('/9'));
ok(JSON.stringify(o9.np)==='{"lv":["S","P"],"allsell":true,"quiet":true,"turn":false}','np cleaned '+JSON.stringify(o9.np));
await call('/sub',{sub:sub(9),np:{lv:[]}});[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(JSON.stringify(L.subs.find(x=>x.sub.endpoint.endsWith('/9')).np)==='{"lv":[],"allsell":false,"quiet":false,"turn":false}','all levels off kept');
await call('/sub',{sub:sub(9),np:'bad'});[,L]=await call('/subs',undefined,{'X-Key':'k'});ok(L.subs.find(x=>x.sub.endpoint.endsWith('/9')).np===null,'bad np -> null');
ok(L.subs.find(x=>x.sub.endpoint.endsWith('/2')).np==null,'old app: no np');
console.log(`worker: ${pass} passed, ${fail} failed`);process.exit(fail?1:0);
