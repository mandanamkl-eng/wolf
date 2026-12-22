'use strict';
// 22 Dec 2026: a missing/broken module or a throwing route must fail that request only, never the whole server.
const cp=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
(async()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'wr-'));for(const f of fs.readdirSync(__dirname))if(/\.js$/.test(f)&&!/test\.js$/.test(f)&&f!=='rooms.js')fs.copyFileSync(path.join(__dirname,f),path.join(d,f));
 const port=18000+process.pid%1000,ch=cp.spawn('node',['relay.js'],{cwd:d,env:{...process.env,PORT:port,DATA_DIR:d+'/data',GATE_FILE:d+'/g.json',ACCT_FILE:d+'/a.json'}});let dead=false;ch.on('exit',()=>dead=true);
 await new Promise((r,j)=>{ch.stdout.on('data',x=>/relay on/.test(x)&&r());setTimeout(()=>j(new Error('no start')),20000)});
 const get=u=>fetch('http://127.0.0.1:'+port+u).then(async r=>[r.status,await r.text()],e=>[0,e.message]);
 let r=await get('/rooms/list');ok(r[0]===503&&/not switched on/.test(r[1]),'rooms without its file = 503, got '+r);
 for(let i=0;i<5;i++)await get('/rooms/feed?room=x');
 r=await get('/health');ok(r[0]===200&&!dead,'server still up after rooms requests');
 r=await get('/data/trade/elc.json');ok(r[0]===401,'data route still answers (401 without a key), got '+r[0]);
 r=await get('/tv/%E0%A4%A');ok(r[0]>=400&&!dead,'odd address does not stop the server '+r[0]);
 fs.copyFileSync(path.join(__dirname,'rooms.js'),path.join(d,'rooms.js'));r=await get('/rooms/list');ok(r[0]===401,'rooms work without a restart once the file is there, got '+r);
 ch.kill();fs.rmSync(d,{recursive:true,force:true});console.log(`relay: ${P} passed, ${F} failed`);process.exit(F?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
