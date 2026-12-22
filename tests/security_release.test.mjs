// Independent regression suite for release safety. All credentials and network responses are synthetic.
// Run from repository root: node --test tests/security_release.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const req = createRequire(import.meta.url);
const read = file => fs.readFileSync(new URL('../'+file, import.meta.url),'utf8');
function storage(initial) {
  const m = new Map(Object.entries(initial));
  return {m,get length(){return m.size},key(i){return [...m.keys()][i]},getItem(k){return m.get(k)??null},setItem(k,v){m.set(k,String(v))},removeItem(k){m.delete(k)}};
}
test('device export permits only reviewed user data; excludes even future secret keys', async () => {
  const extras = {'wt_dev':'device-bearer','wt_sess':'session-bearer','wt_etoro':'broker-secret','wt_lock':'pin-hash','wt_etrid':'request','wt_future_key':'future-secret','wt_prev':'previous backup'};
  const ls = storage({...extras,wt_fav:'["MU"]',wt_budget:'{"amt":10}',wt_lvl:'beg'});
  let blob;
  const context = {window:{},localStorage:ls,Blob,URL:{createObjectURL:b=>{blob=b;return 'blob:fixture'},revokeObjectURL(){}},document:{createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}},setTimeout(){}};
  vm.runInNewContext(read('trade/account.js'),context);
  assert.equal(context.window.wtAcct.exportAll(),3);
  const data=JSON.parse(await blob.text()).data;
  assert.deepEqual(data,{wt_budget:'{"amt":10}',wt_fav:'["MU"]',wt_lvl:'beg'});
  for (const k of Object.keys(extras)) assert.ok(!(k in data));
});
test('reset and verify links are consumed exactly once under concurrent scrypt', async () => {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'wolf-security-test-'));
  const old={ACCT_FILE:process.env.ACCT_FILE,ACCT_OUTBOX:process.env.ACCT_OUTBOX,MAIL_URL:process.env.MAIL_URL};
  process.env.ACCT_FILE=path.join(folder,'accounts.json');
  process.env.ACCT_OUTBOX=path.join(folder,'outbox.log');
  delete process.env.MAIL_URL;
  const A=req('../server/accounts.js'); A._reset();
  const owner={id:'synthetic-owner',role:'owner'};
  const member={id:'synthetic-member',role:'guest'};
  const email='fixture-owner@example.invalid', other='fixture-member@example.invalid', password='fixture long password 1';
  const getToken=kind=>[...fs.readFileSync(process.env.ACCT_OUTBOX,'utf8').matchAll(new RegExp('#'+kind+'=([A-Za-z0-9_-]+)','g'))].at(-1)[1];
  try {
    assert.equal((await A.signup(owner,{email,password},'test-ip'))[0],200);
    const session=(await A.login(owner,{email,password},'test-ip'))[1].session;
    await A.forgot({email},'test-ip');
    const t=getToken('reset');
    const r=await Promise.all([A.reset({token:t,password:'fixture long password 2'},'test-ip'),A.reset({token:t,password:'fixture long password 3'},'test-ip')]);
    assert.deepEqual(r.map(x=>x[0]).sort(),[200,400]);
    assert.equal(A.sessionApi(owner,session,'me',{})[0],401);
    assert.equal((await A.reset({token:t,password:'fixture long password 4'},'test-ip'))[0],400);
    assert.equal((await A.login(owner,{email,password},'test-ip'))[0],401);
    await A.signup(member,{email:other,password},'test-ip');
    const v=getToken('verify');
    const verified=await Promise.all([A.verify({token:v,password},'test-ip'),A.verify({token:v,password},'test-ip')]);
    assert.deepEqual(verified.map(x=>x[0]).sort(),[200,400]);
  } finally {
    A._reset(); for(const [k,v] of Object.entries(old)) { if(v===undefined)delete process.env[k];else process.env[k]=v; } fs.rmSync(folder,{recursive:true,force:true});
  }
});
test('secure-store failure cannot create or keep plaintext broker credentials; practice only in client gate', async () => {
  const ls=storage({wt_etoro:JSON.stringify({api:'fixture-old-api',usr:'fixture-old-user',env:'demo'})});
  const c={window:{},localStorage:ls,TextEncoder,TextDecoder,document:{addEventListener(){},dispatchEvent(){}},setTimeout(){}};
  const source=read('trade/gate.js');
  const first=source.slice(0,source.indexOf('})();')+5);
  vm.runInNewContext(first,c);
  await c.window.WSEC.ready;
  assert.equal(ls.getItem('wt_etoro'),null);
  await assert.rejects(c.window.WSEC.keysSave({api:'fixture-new-api',usr:'fixture-new-user',env:'real'}),/Secure key storage/);
  assert.equal(ls.getItem('wt_etoro'),null);
  assert.equal(c.window.WSEC.capCheck({env:'real',usd:10}).ok,false);
  assert.equal(c.window.WSEC.capCheck({env:'demo',usd:10}).ok,true);
});
test('broker worker sends zero real BUYS regardless of concurrency or legacy flags; checks revocation/outage now', async () => {
  const src=read('trade/engine/push/worker.js');
  const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
  let status=200, id='fixture-device'; const records=new Map(), calls=[];
  globalThis.__gateFetch=async()=>Response.json({ok:status===200,id},{status});
  globalThis.__etoroFetch=async(u,r)=>{calls.push({u,r});return Response.json({fixture:true})};
  const env={GATE_ENFORCE:'0',ETORO_MAX_DAY_USD:'9999999',SUBS:{get:async k=>records.get(k),put:async(k,v)=>records.set(k,v),delete:async k=>records.delete(k)}};
  const dk='fixture-approved-phone-token';
  const request=(p,b)=>new Request('https://fixture.invalid'+p,{method:'POST',headers:{'Content-Type':'application/json','X-Etoro-Api':'fake-api','X-Etoro-User':'fake-user'},body:JSON.stringify(b)});
  const order=(env,op='buy')=>worker.fetch(request('/etoro',{dk,env,op,args:{instrumentId:1,positionId:1,amount:2000,confirmAmount:2000,stopLossRate:10}}),envDummy);
  const envDummy=env; // fixture worker bindings, distinct from order environment string
  const sub=()=>worker.fetch(request('/sub',{dk,sub:{endpoint:'https://fixture.invalid/push',keys:{p256dh:'fake',auth:'fake'}}}),env);
  try {
    const real=await Promise.all([order('real'),order('real'),order('real'),order('real')]);
    assert.deepEqual(real.map(r=>r.status),[403,403,403,403]);
    for (const r of real) assert.equal((await r.json()).error,'real_disabled');
    assert.equal(calls.length,0);
    assert.equal((await order('real','close')).status,200); assert.equal(calls.length,1); calls.length=0; // an exit is never blocked
    assert.equal((await order('demo')).status,200); assert.equal(calls.length,1);
    assert.equal((await order('real','portfolio')).status,200); assert.equal(calls.length,2);
    assert.equal((await sub()).status,200); assert.equal(records.size,1);
    id='other-device'; assert.equal((await sub()).status,403);
    id='fixture-device'; status=401;
    assert.equal((await order('demo','portfolio')).status,401); assert.equal(calls.length,2);
    status=503;
    assert.equal((await sub()).status,503);
    assert.equal((await order('demo')).status,503); assert.equal(calls.length,2);
    assert.equal((await order('real','close')).status,200); assert.equal(calls.length,3); // server down: buys stop, exits work
  } finally {delete globalThis.__gateFetch;delete globalThis.__etoroFetch}
});
test('service worker never displays sensitive alert on unknown access; revoked device unsubscribes', async () => {
  const listeners={}, notified=[];
  let status=503, unsub=0;
  const sub={endpoint:'https://fixture.invalid/push',unsubscribe:async()=>{unsub++}};
  const ctx={
    self:{addEventListener:(k,f)=>{listeners[k]=f},registration:{showNotification:async(t,o)=>{notified.push([t,o])},pushManager:{getSubscription:async()=>sub}}},
    caches:{open:async()=>({match:async k=>k==='dev'?Response.json({t:'fixture-token',srv:'https://fixture.invalid'}):undefined})},
    fetch:async url=>url.endsWith('/gate/me')?Response.json({ok:status===200,id:'fixture'},{status}):Response.json({ok:true}),
    Response,URL,AbortController,setTimeout,clearTimeout,console
  };
  vm.runInNewContext(read('trade/sw.js'),ctx);
  const message={title:'SECRET-TICKER',body:'SECRET-AMOUNT',kind:'buy'};
  const send=async()=>{let task;listeners.push({data:{json:()=>message},waitUntil:p=>{task=p}});await task};
  await send();
  assert.equal(notified.length,1); assert.equal(notified[0][0],'WOLF');
  assert.ok(!JSON.stringify(notified[0]).includes('SECRET'));assert.equal(notified[0][1].silent,true);
  status=401;await send();
  assert.equal(unsub,1);assert.ok(!JSON.stringify(notified[1]).includes('SECRET'));
});
