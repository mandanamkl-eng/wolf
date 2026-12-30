// Scorecard row 12: a new signal reaches the open app within 10 seconds. The phone has access and the WOLF server plays its part (HEAD without a body, Last-Modified).
// One data file changes AFTER the page is open, right after the phone has asked (the worst moment); the real time until the Sell stands on the screen is measured.
// Without a phone key there is no WOLF server to ask, so a test page without wt_dev shows no HEAD at all: that is the old 2-minute reading, not this path.
process.env.WOLF_ML='1';   // the layout a phone shows
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');let P=0,X=0;const ok=(c,n,d)=>{if(c)P++;else{X++;console.log('FAIL',n,d===undefined?'':JSON.stringify(d).slice(0,500))}};
const DR=process.env.WOLF_TEST_DATA,co={'access-control-allow-origin':'*','access-control-allow-headers':'*'},LIM=10000,LAG=+(process.env.LAG||150),S=t=>new Promise(r=>setTimeout(r,t));
const T=Date.parse('2026-12-17T14:50:00Z'),DAY='2026-12-15 09:30',iso=t=>new Date(t).toISOString().slice(0,19)+'Z';
const sig=st=>({'4hb':{state:st,entry:60,since:DAY,stop:48,pnl:3,px:62,up:true,z:0,last:{ev:st==='sell'?'sell':'buy',at:st==='sell'?'2026-12-17 09:30':DAY,buy_at:DAY,px:62,r:3}}});
const dips=o=>({ok:true,why:'',check:{at:'2026-12-16T20:32:00Z',buy:[]},trades:[{id:'KO|dips|2026-12-15',sym:'KO',rule:'big_dip',signal_day:'2026-12-15',buy_day:'2026-12-15',state:'holding',buy:92.75,sell:97.61,stop:81.8,last_day:'2027-01-07',px:92.75,...o}],closed:[]});
(async()=>{const b=await chromium.launch(),W=[];
const run=async(lv,pg,file)=>{const nm=`${lv} ${pg}, ${file}: `,T0=Date.now(),now=()=>T+Date.now()-T0,D=file==='dips.json';
 const base=JSON.parse(fs.readFileSync(path.join(DR,'trade/data/elc.json'),'utf8')),I=base.items;for(const k in I)I[k].sig={};I.KO=I.KO||JSON.parse(JSON.stringify(I.SPY));if(!D)I.KO.sig=sig('hold');base.at=iso(T-6e5);
 const J=JSON.stringify,F={'elc.json':J(base),'live.json':J({at:iso(T-7e5),sig:{}}),'dips.json':J(dips()),'m4.json':J({open:{},closed:[],wk:{},intense:{open:null},start:'2026-12-08',mkt:{ok:true},view:{}})},mod={},heads=[],gets={};
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.clock.install({time:T});const p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));
 await p.addInitScript(([lv,k])=>{for(const [a,v] of [['wt_lvl',lv],['wt_gd','0'],['wt_inst','1'],['wt_welcomed','1'],['wt_gate_on','1'],['wt_dev',JSON.stringify({t:'test-key',ok:Date.now(),role:'user',name:'Test'})],['wt_pos',JSON.stringify({[k]:{px:92,amt:1000,cur:'$',ts:Date.parse('2026-12-15T14:40:00Z')}})]])localStorage.setItem(a,v)},[lv,D?'KO|dips|2026-12-15':'KO|4hb|'+DAY]);
 await p.route(/^https:\/\/vps-ac631ce1\.vps\.ovh\.net\/data\//,async r=>{const q=r.request(),m=/^\/data\/(trade|root|wide)\/(.+)$/.exec(new URL(q.url()).pathname),n=m&&m[2],hd=q.method()==='HEAD';if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:co});await S(LAG);
  if(n==='px.json')return r.fulfill({status:200,headers:{...co,'last-modified':new Date(now()-3e4).toUTCString()},contentType:'application/json',body:hd?'':J({at:iso(now()-3e4),ses:'reg',px:{KO:93}})});
  if(m[1]==='trade'&&F[n]){const h={...co,'last-modified':new Date(mod[n]||T-6e5).toUTCString()};if(hd){if(n===file)heads.push(Date.now())}else gets[n]=(gets[n]||0)+1;return r.fulfill({status:200,headers:h,contentType:'application/json',body:hd?'':F[n]})}
  const f=path.join(DR,m[1]==='trade'?'trade/data':m[1]==='root'?'data':'wide',n);if(!fs.existsSync(f))return r.fulfill({status:404,headers:co,body:''});return r.fulfill({status:200,headers:co,contentType:'application/json',body:hd?'':fs.readFileSync(f)})});
 await p.goto('https://mandanamkl-eng.github.io/wolf/trade/');await p.waitForTimeout(3000);if(pg==='signals')await p.evaluate(()=>[...document.querySelectorAll('#nav button,#nav a')].find(e=>/Signals/.test(e.innerText)).click());
 const look=async n=>{const e=Date.now()+25000;while(heads.length<n&&Date.now()<e)await S(50);return heads.length>=n};ok(await look(2),nm+'the open page asks again and again when the file changed',heads.length);
 const has=()=>p.evaluate(()=>/Sell KO|Sell now|says Sell|1 to sell/i.test(document.getElementById('view').innerText)),h0=heads.length;await S(1000);const g1=gets[file];ok(!await has(),nm+'nothing to sell before the change');
 await look(h0+1);ok(gets[file]===g1||D,nm+'the file itself is not read again while nothing is new',[g1,gets[file]]);await S(LAG+50);
 if(D)F[file]=J(dips({state:'sell',why:'target',px:97.7}));else if(file==='live.json')F[file]=J({at:iso(now()),sig:{KO:sig('sell')}});else{I.KO.sig=sig('sell');base.at=iso(now());F[file]=J(base)}
 mod[file]=now();const t0=Date.now();let t=null;while(Date.now()-t0<20000){if(await has()){t=Date.now()-t0;break}await S(100)}W.push(t);
 if(process.env.DBG&&t===null)console.log(await p.evaluate(()=>document.getElementById('view').innerText.slice(0,500)));
 ok(t!==null&&t<=LIM,nm+'the Sell is on the screen within 10 s',t);console.log(nm+(t===null?'never':(t/1000).toFixed(1)+' s'));ok(!er.length,nm+'no page error',er);await c.close()};
await Promise.all([['pro','signals','elc.json'],['pro','home','live.json'],['beg','home','elc.json'],['beg','home','dips.json']].map(a=>run(...a)));
await b.close();console.log(`signal watch: ${P} passed, ${X} failed`);process.exit(X?1:0)})();
