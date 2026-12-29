// Speed measurement (not a pass/fail test): opens the app the way an approved phone does, over a slow line, and prints what it cost.
// A local TLS server plays GitHub Pages (app files, gzip, max-age) and the WOLF server (data with a key, ETag and 304, gzip).
// The real gate.js and the real service worker run. Delay and speed of the line are made in the server, so they also hold for the service worker.
//   WOLF_TEST_DATA=<snapshot> NODE_PATH=$(npm root -g) node speed_bench.js [label=folder that holds trade/] [label=another folder]
//   Two folders are measured in turn (A B A B), so that a busy machine is not mistaken for a slower app. The middle value of all runs is printed.
//   env: LVL=beg|pro  CPU=4  KBPS=9000  RTT=120  RUNS=3   (KBPS is kilobit per second for the whole line)
for(const k of ['HTTPS_PROXY','HTTP_PROXY','https_proxy','http_proxy','ALL_PROXY','all_proxy'])delete process.env[k];   // nothing here may leave the machine
const http2=require('http2'),fs=require('fs'),path=require('path'),os=require('os'),zlib=require('zlib'),cp=require('child_process'),crypto=require('crypto');const {chromium}=require('playwright');
const VAR=(process.argv.slice(2).length?process.argv.slice(2):['this='+path.join(__dirname,'../../..')]).map(a=>{const [l,...f]=a.split('=');return {l,f:path.resolve(f.join('='))}});let ROOT=VAR[0].f;const DR=path.resolve(process.env.WOLF_TEST_DATA||'.');
const LVL=process.env.LVL||'pro',CPU=+(process.env.CPU||4),KBPS=+(process.env.KBPS||9000),RTT=+(process.env.RTT||120),RUNS=+(process.env.RUNS||3),T0=Date.parse(process.env.CLOCK||'2026-12-17T20:45:00Z');
const S=ms=>new Promise(r=>setTimeout(r,ms)),TY={'.html':'text/html; charset=utf-8','.json':'application/json','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wspeed-'));cp.execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k -out ${dir}/c -days 9 -subj /CN=localhost`,{stdio:'ignore'});
// the browser trusts exactly this key (a general "ignore certificate errors" would also switch the browser's own cache off)
const SPKI=cp.execSync(`openssl x509 -in ${dir}/c -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl base64`).toString().trim();
let log=[],free=0,day=0;const gz=new Map(),Z=(f,b)=>{const k=f+b.length;if(!gz.has(k))gz.set(k,zlib.gzipSync(b));return gz.get(k)};
const send=async(res,code,h,body)=>{await S(RTT);const now=Date.now(),n=(body?body.length:0)+120;const st=Math.max(now,free);free=st+n*8/KBPS;await S(free-now);if(res.destroyed)return;res.writeHead(code,h);res.end(body)};
const srv=http2.createSecureServer({key:fs.readFileSync(dir+'/k'),cert:fs.readFileSync(dir+'/c'),allowHTTP1:true},async(q,r)=>{const host=(q.headers[':authority']||q.headers.host||'').split(':')[0],u=new URL('https://'+host+q.url),p=decodeURIComponent(u.pathname);
  const co={'access-control-allow-origin':'https://mandanamkl-eng.github.io','access-control-allow-headers':'Authorization, Content-Type','access-control-max-age':'600',vary:'Origin','access-control-expose-headers':'ETag'};
  const add=(c,n,raw)=>log.push({host:host.startsWith('vps')?'data':'app',p:p.replace(/^\/wolf\//,''),c,n,raw,m:q.method});
  if(host.startsWith('vps')){if(q.method==='OPTIONS'){add(204,0,0);return send(r,204,co)}
    if(p==='/gate/me'){add(200,60,60);return send(r,200,{...co,'content-type':'application/json'},Buffer.from('{"ok":true,"role":"user","name":"Test","id":"test"}'))}
    const m=/^\/data\/(trade|root|wide)\/(.+)$/.exec(p),f=m&&path.join(DR,m[1]==='trade'?'trade/data':m[1]==='root'?'data':'wide',m[2]);
    if(!f||!fs.existsSync(f)){add(404,0,0);return send(r,404,co)}
    const b=fs.readFileSync(f),et='W/"'+crypto.createHash('sha1').update(b).update(String(host.startsWith('vps')?day:0)).digest('hex').slice(0,20)+'"';if(q.headers['if-none-match']===et){add(304,0,0);return send(r,304,{...co,etag:et})}
    const g=Z(f,b);add(200,g.length,b.length);return send(r,200,{...co,etag:et,'cache-control':'private, no-cache','content-type':'application/json','content-encoding':'gzip'},g)}
  let f=path.join(ROOT,p.replace(/^\/wolf\//,''));if(p.endsWith('/'))f+='/index.html';if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){add(404,0,0);return send(r,404,{})}
  const b=fs.readFileSync(f),et='"'+crypto.createHash('sha1').update(b).update(String(host.startsWith('vps')?day:0)).digest('hex').slice(0,16)+'"',h={etag:et,'cache-control':'max-age=15'   /* 600 on GitHub Pages; 15 here, so that the second open meets files that must be checked again, as on the next day */,'content-type':TY[path.extname(f)]||'application/octet-stream'};if(q.headers['if-none-match']===et){add(304,0,0);return send(r,304,h)}
  if(/\.(html|js|css|json|svg)$/.test(f)){const g=Z(f,b);add(200,g.length,b.length);return send(r,200,{...h,'content-encoding':'gzip'},g)}add(200,b.length,b.length);return send(r,200,h,b)});
srv.on('error',()=>{});srv.on('sessionError',()=>{});
const med=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);return a.length?a[a.length>>1]:null};
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const P=srv.address().port;
  for(const v of VAR)v.res={first:[],again:[]};
  for(let i=0;i<RUNS;i++)for(const v of VAR){ROOT=v.f;const res=v.res;const ud=fs.mkdtempSync(path.join(dir,'u'));const c=await chromium.launchPersistentContext(ud,{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,args:['--ignore-certificate-errors-spki-list='+SPKI,'--no-proxy-server',`--host-resolver-rules=MAP mandanamkl-eng.github.io:443 127.0.0.1:${P}, MAP vps-ac631ce1.vps.ovh.net:443 127.0.0.1:${P}, MAP * ~NOTFOUND`]});
    await c.addInitScript(({T0,LVL})=>{const D0=Date,off=T0-D0.now();class D extends D0{constructor(...a){a.length?super(...a):super(D0.now()+off)}static now(){return D0.now()+off}}window.Date=D;
      if(!localStorage.getItem('wt_dev')){localStorage.setItem('wt_dev','{"t":"test","id":"test","name":"Test","role":"user"}');localStorage.setItem('wt_lvl',LVL);localStorage.setItem('wt_inst','1');localStorage.setItem('wt_welcomed','1')}
      const M=window.__m={cls:0,lt:0,ln:0,lmax:0,ls:[]};const on=(t,f)=>{try{new PerformanceObserver(l=>l.getEntries().forEach(f)).observe({type:t,buffered:true})}catch(e){}};
      on('layout-shift',e=>{if(!e.hadRecentInput){M.cls+=e.value;M.ls.push([Math.round(e.startTime),+e.value.toFixed(3),e.sources.slice(0,3).map(s=>{const n=s.node;return n?(n.id||n.className||n.nodeName)+'':''}).join('|').slice(0,90)])}});on('longtask',e=>{M.ln++;M.lt+=e.duration;M.lmax=Math.max(M.lmax,e.duration)});on('paint',e=>{M[e.name]=Math.round(e.startTime)});on('largest-contentful-paint',e=>{M.lcp=Math.round(e.startTime)});
      const t=setInterval(()=>{const x=Math.round(performance.now());const v=document.querySelector('#view');if(!M.shell&&v&&v.innerText&&v.innerText.length>150)M.shell=x;if(!M.data&&v&&/\d/.test(v.innerText)&&window.__wtData&&window.__wtData())M.data=x},50);setTimeout(()=>clearInterval(t),60000);
      // data = the moment the signal file has arrived and the page shows it: the symbol list for the search box is filled in the same step
      window.__wtData=()=>{const s=document.querySelector('#sug');return !!(s&&s.children.length>20)}},{T0,LVL});
    const pg=c.pages()[0]||await c.newPage();const cdp=await c.newCDPSession(pg);await cdp.send('Emulation.setCPUThrottlingRate',{rate:CPU});
    if(process.env.PROF){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:500})}
    for(const k of ['first','again']){if(process.env.PROF)await cdp.send('Profiler.start');log=[];day=k==='first'?0:i+1;   /* next day: every data file is new, the app files are the same */
      await pg.goto('https://mandanamkl-eng.github.io/wolf/trade/',{waitUntil:'commit'});await S(+(process.env.WAIT||20000));if(process.env.PROF){const {profile:pr}=await cdp.send('Profiler.stop');const cl={};const N=new Map(pr.nodes.map(n=>[n.id,n])),self=new Map();pr.samples.forEach((id,j)=>self.set(id,(self.get(id)||0)+pr.timeDeltas[j]));const par=new Map();pr.nodes.forEach(n=>(n.children||[]).forEach(c=>par.set(c,n.id)));const tot={},sf={};
        for(const [id,t] of self){const seen=new Set();let x=id;const nm=y=>{const f=N.get(y).callFrame;return f.functionName+' '+f.url.split('/').pop().slice(0,12)+':'+(f.lineNumber+1)};sf[nm(id)]=(sf[nm(id)]||0)+t;if(/ :0$/.test(nm(id))&&par.get(id)!=null){const q=nm(id)+' < '+nm(par.get(id));cl[q]=(cl[q]||0)+t}while(x!=null){const k2=nm(x);if(!seen.has(k2)){seen.add(k2);tot[k2]=(tot[k2]||0)+t}x=par.get(x)}}
        const top=(o,n)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([a,b])=>Math.round(b/1000)+' '+a).join('\n');console.log('== '+k+' own time ms\n'+top(sf,28)+'\n== '+k+' browser functions by caller\n'+top(cl,30)+'\n== '+k+' with everything called from it\n'+top(tot,60))}
      const m=await pg.evaluate(()=>Object.assign({dom:document.querySelectorAll('*').length,err:(window.__ERR||[]).slice(0,3)},window.__m));
      const q=log.filter(x=>x.m!=='OPTIONS');m.req=q.length;m.pre=log.length-q.length;m.kb=Math.round(q.reduce((a,x)=>a+x.n,0)/1024);m.raw=Math.round(q.reduce((a,x)=>a+(x.raw||0),0)/1024);m.app=Math.round(q.filter(x=>x.host==='app').reduce((a,x)=>a+x.n,0)/1024);m.list=q;res[k].push(m);
      if(process.env.LIST&&i===0){const g={};q.forEach(x=>{const o=g[x.p]=g[x.p]||{n:0,kb:0,c:[]};o.n++;o.kb+=x.n/1024;o.c.push(x.c)});console.log('--',k);Object.entries(g).sort((a,b)=>b[1].kb-a[1].kb).forEach(([p,o])=>console.log(`${o.n}x ${o.kb.toFixed(0)} KB  ${p} ${[...new Set(o.c)]}`));console.log('shifts',JSON.stringify(m.ls.filter(x=>x[1]>.01)))}
      await pg.goto('about:blank');await S(300)}
    await c.close()}
  for(const k of ['first','again'])for(const {l:LABEL,res} of VAR){const g=n=>med(res[k].map(x=>x[n]));console.log(`${LABEL} ${LVL} ${k==='first'?'first open':'next day  '}: paint ${g('first-contentful-paint')} ms, page ${g('shell')} ms, with data ${g('data')} ms | ${g('req')} requests (+${g('pre')} permission checks), ${g('kb')} KB on the line (${g('app')} app), ${g('raw')} KB unpacked | long tasks ${g('ln')}, ${Math.round(g('lt'))} ms, longest ${Math.round(g('lmax'))} | jump ${(+g('cls')).toFixed(3)} | ${g('dom')} nodes ${res[k][0].err.length?'ERR '+res[k][0].err:''}`)}
  srv.close();try{fs.rmSync(dir,{recursive:true,force:true})}catch(e){}process.exit()})().catch(e=>{console.error(e);process.exit(1)});
