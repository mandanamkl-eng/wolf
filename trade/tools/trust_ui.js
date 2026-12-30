/* ===================== WOLF trust layer UI (P0 / P1 / P2) =====================
   Today status card, eligibility of ideas, exits first, data health, evidence view, weekly review, dialogs.
   Pure rules live in trust.js (tested in node); this block only renders them. */
const TR=window.Trust,UIL='en',tt=(k,v)=>TR?TR.t(k,v,UIL):k;
const ORDER_SUBMIT=false;   // broker order submission (eToro demo or real): OFF in the pilot. Needs security, broker, regulatory and explicit confirmation review first.
let REGOK=false,NAMES={};
const regLoad=fetch('strategies.json',{cache:'no-cache'}).then(r=>r.json()).then(j=>{TR.setRegistry(j);REGOK=true}).catch(()=>{});
fetch('data/names.json',{cache:'no-cache'}).then(r=>r.json()).then(j=>{NAMES=j||{}}).catch(()=>{});
regLoad.then(()=>{try{if(!cur&&!$('sheet')&&D&&D.items&&Object.keys(D.items).length)render()}catch(e){}});
const nameOf=t=>NAMES[t]||'';
const PX=(v,t)=>v==null||!isFinite(v)?'—':(kind(t||'')==='crypto'?N(v):Number(v).toLocaleString('en-US',{minimumFractionDigits:v>=1?2:4,maximumFractionDigits:v>=1?2:4}));   // stock prices at tick precision (0.01 above $1)
const tLocal=ms=>ms==null?'—':new Date(ms).toLocaleString('en-GB',{timeZone:'Europe/Oslo',weekday:'short',hour:'2-digit',minute:'2-digit'})+' Oslo';
// publication time of an engine event. Intraday stock bar labels are New York wall-clock bar STARTS; daily events are dates (engine runs after the US close).
function pubMs(tf,at,crypto){if(!at)return null;const s=String(at);
  if(s.length<=10){if(crypto)return Date.parse(s+'T00:00:00Z')+864e5;const ss=TR.sessionOf(s);return ss?ss.close+15*6e4:null}
  const len={'30m':30,'30mb':30,'4h':240,'4hb':240,'8h':480}[tf]||240;
  if(crypto)return Date.parse(s.replace(' ','T')+'Z')+len*6e4;
  const [d,hm]=s.split(' '),[h,m]=(hm||'0:0').split(':').map(Number),st=TR.zoned(d,h,m,'America/New_York'),ss=TR.sessionOf(d);return ss?Math.min(st+len*6e4,ss.close):st+len*6e4}
// every fresh idea with its strategy, version, life and identity; 4h and 4h-without-filter on the same bar are ONE idea with two rule variants
function trustIdeas(now){now=now||Date.now();const out=new Map();
  const add=(t,tf,tag,at,pid,extra)=>{const crypto=kind(t)==='crypto'||(M4&&((M4.open||{})[t]||{}).kind==='coins');const st=TR.strategyFor(tag,crypto?'crypto':'stock');
    const pub=pubMs(tf,at,crypto),v=st?TR.versionAt(st,String(at).length<=10?at:new Date(pub).toISOString()):null,life=TR.signalLife({publishedMs:pub},st,now);
    const key=t+'|'+(String(at).length<=10?at:new Date(pub).toISOString());
    const row=Object.assign({t,tf,tag,at,pid,st,v,pub,id:TR.logicalId({symbol:t,strategy:st?st.id:tag,version:v?v.v:'?',tf,trigger:at})},life,extra||{});
    if(out.has(key)){const o=out.get(key);o.variants.push(row);return}row.variants=[row];out.set(key,row)};
  Object.entries(D.items||{}).forEach(([t,it])=>Object.entries(it.sig||{}).forEach(([tf,s])=>{if(!['4h','4hb','8h','tps'].includes(tf)||!(s.state==='buy'||s.state==='hold')||!s.last||s.last.ev!=='buy')return;
    const pid=tf==='tps'?t+'|tps':t+'|'+tf+'|'+s.last.at;add(t,tf,tf,s.last.at,pid,{px:s.last.px,stop:tf==='tps'?null:s.stop})}));
  if(M4){Object.entries(M4.open||{}).forEach(([t,p])=>{if(p.sell_d)return;add(t,'1d','m4',p.sig_d,m4pid(t,p),{px:p.px,stop:p.stop,half:!!p.half,filled:p.entry!=null})});
    const io=(M4.intense||{}).open;if(io&&!io.sell_d)add('QQQ','1d','m4x',io.sig_d,'QQQ|m4x|'+io.sig_d,{px:io.px})}
  return [...out.values()]}
function ideaLabel(i){return `${E(nameOf(i.t)||i.t)} <span class="mut">(${E(i.t)})</span>`}
function ruleLabel(i){return i.variants.map(x=>x.st?`${E(x.st.name)} ${E(x.v?x.v.v:'')}${x.v&&x.v.ambiguous?' ('+x.v.ambiguous.join(' or ')+')':''}`:E(x.tag)).join(' + ')}
function exitsNow(){return Object.keys(POS).filter(k=>{const o=POS[k];if(!o||o.own)return false;const q=posState(k);return q&&!q.hold}).map(k=>({pid:k,symbol:k.split('|')[0],tag:k.split('|')[1]}))}
function healthNow(now){const m=TR.market(now,'stock'),at=Date.parse(D.pxat||D.at||'');const ok=D&&D.items&&Object.keys(D.items).length;
  return Object.assign(TR.dataHealth(isFinite(at)?at:null,now,{failed:!ok,marketOpen:m.st==='open',allowanceSec:20*60,staleSec:45*60}),{market:m})}
function nextDailyCheck(now){const today=TR.sessionOf(TR.ymdOf(now,'America/New_York'));if(today&&now<today.close+15*6e4)return today.close+15*6e4;const n=TR.nextSession(now);return n?n.close+15*6e4:null}
function trustModel(now){now=now||Date.now();const beg=LVL==='beg';
  const ideas=trustIdeas(now).filter(i=>!POS[i.pid]&&!SKIP[i.pid]).filter(i=>!beg||i.variants.some(x=>TR.beginnerEligible(x.st)));
  const ord=i=>(i.life==='valid'?0:i.life==='scheduled'?1:2)*10+(i.tag==='m4'?0:i.tag==='m4x'?1:i.tag==='tps'?2:3);ideas.sort((a,b)=>ord(a)-ord(b));
  const health=healthNow(now),m=TR.today({exits:exitsNow(),health,ideas,nextCheck:nextDailyCheck(now)});return Object.assign(m,{allIdeas:ideas,health,now})}
const MKN={open:'US market open',pre:'Pre-market',post:'After hours',closed:'US market closed',unknown:'Market calendar unknown'};
function todayCard(){if(!TR||!REGOK)return `<section class="today" id="today"><p class="mut" style="margin:0">Loading the rules…</p></section>`;
  const M=trustModel(),h=M.health,mk=h.market;let head='',sub='',body='',act='';
  const asOf=h.asOf?tLocal(h.asOf):'—';
  const status=`<div class="tdm"><span class="dot ${mk.st}"></span>${MKN[mk.st]||mk.st}${mk.st==='open'?' · closes '+tLocal(mk.closesAt):mk.opensAt?' · opens '+tLocal(mk.opensAt):''}<span class="sp"></span>${h.st==='current'?'Prices as of '+asOf:h.st==='delayed'?tt('delayed',{t:asOf}):''}</div>`;
  if((M.headline||{}).key!=='h_data')M.warnings.forEach(w=>{body+=`<div class="tdw" role="alert">${tt(w.key.replace('w_data_','data_'),{t:asOf,p:w.coverage!=null?Math.round(100*w.coverage):''})}</div>`});
  const H=M.headline||{};
  if(H.key==='h_exitN'||H.key==='h_exit1'){head=H.key==='h_exitN'?tt('exits_n',{n:M.exits.length}):tt('exit_1',{t:E(nameOf(H.t)?nameOf(H.t)+' ('+H.t+')':H.t)});
    body+=`<div class="tdx">${M.exits.map(x=>`<button class="tdr" data-t="${E(x.symbol)}"><b>${E(nameOf(x.symbol)||x.symbol)}</b> <span class="mut">${E(x.symbol)} · ${E(sysName(x.tag,x.symbol))}</span><span class="sp"></span>Review</button>`).join('')}</div>`}
  else if(H.key==='h_data')head=tt(h.st==='unavailable'?'data_unavailable':h.st==='partial'?'data_partial':h.st==='stale'?'data_stale':'data_unknown',{t:asOf});
  else if(H.key==='h_wait_open'){const i=M.idea;head=`${tt('wait_open')}`;sub=`${ideaLabel(i)} · ${ruleLabel(i)}. Entry window opens ${tLocal(i.opensAt)} and closes ${tLocal(i.expiresAt)}.`}
  else if(H.key==='h_idea'){const i=M.idea;head=`Idea to review: ${E(nameOf(i.t)||i.t)}`;sub=`${ideaLabel(i)} · ${ruleLabel(i)}. Valid until ${tLocal(i.expiresAt)}${i.late?' (the tested entry was the open; a later fill is not what was tested)':''}.`}
  else if(H.key==='h_none_next')head=tt('none_next',{t:tLocal(H.at)});else head=tt('none');
  if(M.idea){const i=M.idea;act=`<button class="pri" data-t="${E(i.t)}" data-rv="${E(i.pid)}">${tt('review')}</button>`;
    const sf=TR.stopFacts(i.st,i.stop);body+=`<div class="tdf">${tt(sf.key,{p:i.stop!=null?PX(i.stop,i.t):''})}${i.half?' · '+E(S.en.mk_half):''}</div>`}
  const more=M.allIdeas.filter(i=>i!==M.idea&&(i.life==='valid'||i.life==='scheduled')).length,exp=M.allIdeas.filter(i=>i.life==='expired').length;
  if(more||exp)body+=`<div class="mut tdn">${more&&!M.warnings.length?more+' more idea'+(more>1?'s':'')+' in Needs review. ':''}${exp?exp+' earlier idea'+(exp>1?'s have':' has')+' expired; they stay in the record and are not shown as actions.':''}</div>`;
  if(!BUD&&!M.exits.length)body+=exampleCard();
  return `<section class="today" id="today" aria-labelledby="tdH">${status}<h2 id="tdH">${head}</h2>${sub?`<p class="tds">${sub}</p>`:''}${body}
   <div class="tda">${act}<button class="sec" data-ev="1">${tt('evidence')}</button><button class="sec" data-hist="1">${tt('all_alerts')}</button></div>
   <p class="tdo">${tt('no_order')}</p></section>`}
// one worked example before any question about money (fixed, labelled values; not a current signal)
function exampleCard(){const c=TR.costCheck({amount:'1000',accountCur:'NOK',quoteCur:'NOK',entry:'110.03',fractional:true,equity:'20000',fees:{min:'49',pct:'0.2'},exits:[{label:'stop level',px:'93.50'},{label:'reference',px:'114.20'}]}),a=c.scenarios[0],b=c.scenarios[1];
  return `<details class="tdex"><summary>Worked example with practice money (fixed values, not a current signal)</summary>
   <p>Practice plan 20,000 NOK · 10% per idea · weak market ×0.5 = <b>${tt('reduced_incl',{a:'1,000 NOK'})}</b>.</p>
   <p>Entry 110.03 → stop level 93.50: <b class="neg">${a.change.toFixed(2)} NOK</b> (${a.pct.toFixed(2)}% of the 1,000, ${a.eqPct.toFixed(2)}% of 20,000). ${tt('loss_at')}</p>
   <p>Entry 110.03 → reference 114.20: <b>+${b.change.toFixed(2)} NOK</b> before costs. With an example fee of max(49 NOK, 0.2%) per side (98 NOK round trip) it is <b class="neg">${b.net.toFixed(2)} NOK</b>.</p>
   <p class="mut">${tt('costs_exceed')} The example assumes fractional shares at constant FX; at 10 NOK/USD one whole share costs 1,100.30 NOK, so 1,000 NOK would buy none (${tt('below_one')}).</p>
   <div class="tda"><button class="pri" id="tdPr">${tt('practice')}</button><button class="sec" id="tdMy">Use my own amounts</button></div></details>`}
document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest.bind(e.target);if(!c)return;
  if(c('#tdMy')||c('#tdPr')){ASTEP=1;if(c('#tdPr'))try{localStorage.setItem('wt_practice','1')}catch(x){}const y=window.scrollY;render();window.scrollTo(0,y);const a=$('asst');if(a)a.scrollIntoView({block:'start'});return}
  if(c('[data-ev]')){evidenceSheet();return}if(c('[data-hist]')){go('sig');return}
  const r=c('#today [data-t]');if(r){open(r.dataset.t);return}});
// ---------- Evidence: populations kept apart, counts with their inclusion rules ----------
let JRN=null;const jLoad=()=>JRN?Promise.resolve(JRN):fetch('data/journal.json',{cache:'no-cache'}).then(r=>r.json()).then(j=>JRN=j).catch(()=>null);
function stats(rs){const r=rs.filter(x=>x!=null&&isFinite(x));if(!r.length)return null;const s=[...r].sort((a,b)=>a-b),w=r.filter(x=>x>0),l=r.filter(x=>x<=0),sum=a=>a.reduce((p,c)=>p+c,0);
  let st=0,mx=0;for(const x of r){st=x<=0?st+1:0;mx=Math.max(mx,st)}
  return {n:r.length,win:100*w.length/r.length,mean:sum(r)/r.length,median:s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2,mw:w.length?sum(w)/w.length:null,ml:l.length?sum(l)/l.length:null,worst:s[0],best:s[s.length-1],pf:l.length&&sum(l)<0?sum(w)/-sum(l):null,streak:mx}}
const pc=x=>x==null?'<span class="mut">'+tt('ev_unavail')+'</span>':(x>=0?'+':'')+x.toFixed(2)+'%';
function statRow(label,inc,s){if(!s)return `<tr><th>${label}<div class="mut">${inc}</div></th><td colspan="6" class="mut">${tt('ev_insufficient')} (0 rows)</td></tr>`;
  return `<tr><th>${label}<div class="mut">${inc}</div></th><td>${s.n}</td><td>${s.win.toFixed(0)}%</td><td>${pc(s.mean)}<div class="mut">median ${pc(s.median)}</div></td><td>${pc(s.mw)} / ${pc(s.ml)}</td><td class="neg">${pc(s.worst)}</td><td>${s.pf==null?'<span class="mut">n/a</span>':s.pf.toFixed(2)}<div class="mut">streak ${s.streak}</div></td></tr>`}
async function evidenceSheet(){const m=sheet(`<div id="evB"><h2 style="margin:0 0 4px">${tt('evidence')}</h2><p class="mut">Loading…</p></div>`,tt('evidence'));const J=await jLoad(),Mx=M4||{};
  const cl=(Mx.closed||[]),rep=cl.filter(c=>c.past),live=cl.filter(c=>!c.past);const jc=(J&&J.closed)||[],byTf=tf=>jc.filter(c=>c.tf===tf).map(c=>c.r);
  const econ=new Map();jc.forEach(c=>{const k=c.t+'|'+c.at;if(!econ.has(k))econ.set(k,c)});
  const tbl=`<div class="evt"><table><thead><tr><th>Population</th><th>Closed</th><th>Won</th><th>Mean</th><th>Avg win / loss</th><th>Worst</th><th>PF</th></tr></thead><tbody>
   ${statRow('WOLF Swing · live (engine record)','Closed after the live start '+E(Mx.start||'?')+', all versions v1–v5 (see below)',stats(live.filter(c=>c.kind==='stocks').map(c=>c.r)))}
   ${statRow('WOLF Swing · replay rows in m4.json','Historical simulation with the current code (rows marked past). Not live. Includes '+rep.filter(c=>c.kind==='stocks').length+' stock rows from '+E((rep[0]||{}).sig_d||'?'),stats(rep.filter(c=>c.kind==='stocks').map(c=>c.r)))}
   ${statRow('INTENSE BUY · replay rows','Historical simulation, QQQ',stats(rep.filter(c=>c.kind==='intense').map(c=>c.r)))}
   ${statRow('Quick 30m (with filter) · live journal','Signals since '+E((J&&J.start)||'?')+', fill = signal candle close',stats(byTf('30m')))}
   ${statRow('Quick 30m (no filter) · live journal','Same; app-only rule. '+jc.filter(c=>c.tf==='30m').filter(c=>jc.some(d=>d.tf==='30mb'&&d.t===c.t&&d.at===c.at)).length+' trades also counted under the filtered rule',stats(byTf('30mb')))}
   ${statRow('Swing 4h · live journal','4h with market filter',stats(byTf('4h')))}${statRow('Swing 4h (no filter) · live journal','fires on the same bars as Swing 4h when both trigger',stats(byTf('4hb')))}
   ${statRow('All live journal rows, one per economic trade','Symbol + entry bar counted once ('+econ.size+' of '+jc.length+' rows)',stats([...econ.values()].map(c=>c.r)))}
   </tbody></table></div>`;
  const vers=TR.strategies().map(s=>`<details class="evs"><summary><b>${E(s.name)}</b> <span class="mut">· ${E(s.status)}${s.researchOnly?' · research only':''} · stop: ${E(s.stopPolicy)}${s.stopPct?' '+s.stopPct+'%':''}</span></summary>
     <p>${E(s.plain||'')}</p>${s.entryRule?`<p><b>Entry</b> ${E(s.entryRule)}</p>`:''}${s.exitRule?`<p><b>Exit</b> ${E(s.exitRule)} <span class="mut">(${E(s.exitType)} exit${s.referenceNote?' · '+E(s.referenceNote):''})</span></p>`:''}
     <p class="mut">${tt(TR.stopFacts(s,null).key,{p:'—'})}</p>
     ${(s.versions||[]).map(v=>`<div class="evv"><b>${E(v.v)}</b> ${E((v.from||'?').slice(0,16).replace('T',' '))} → ${E(v.to?v.to.slice(0,16).replace('T',' '):'now')} <span class="mut">(${E(v.source)}, ${E(v.certainty)})</span>
       <div class="mut">${['caps','stop','regime'].filter(k=>v[k]).map(k=>k+': '+E(v[k])).join(' · ')}</div>
       ${v.evidence?`<div>${E(v.evidence.kind)}${v.evidence.period?' · '+E(v.evidence.period):''}${v.evidence.trades!=null?' · trades '+E(v.evidence.trades):''}${v.evidence.win?' · won '+E(v.evidence.win):''}${v.evidence.avg?' · '+E(v.evidence.avg):''} <span class="mut">[${E(v.evidence.certainty)}]</span></div>${v.evidence.conflict?`<div class="tdw">${E(v.evidence.conflict)}</div>`:''}`:`<div class="mut">${tt('ev_unavail')}</div>`}</div>`).join('')}</details>`).join('');
  m.querySelector('#evB').innerHTML=`<h2 style="margin:0 0 4px">${tt('evidence')}</h2>
   <p class="mut">Historical simulations, live logged signals and your own trades are different things and are never pooled. Live journal entries assume a fill at the signal candle close, which a person usually cannot get; no costs other than 0.2% are included; nothing here is a broker execution.</p>
   ${tbl}<p class="mut">Missing: portfolio drawdown with fixed sizing, exposure, holding-time distribution, benchmark comparison and independent-period counts are not computed yet (${tt('ev_unavail')}).</p>
   <h3>Rules and versions</h3>${vers}
   <div class="tda"><button class="sec" id="evDl">Download anonymised signal ledger (CSV)</button></div>
   <p class="mut">The ledger contains engine signals only, no personal data. Versions and corrections are listed above; earlier losses are never hidden by a new version.</p>`;
  m.querySelector('#evDl').onclick=()=>{const rows=[['source','rule','symbol','signal','entry','exit','return_pct','why','population']];
    cl.forEach(c=>rows.push(['m4.json',c.kind==='intense'?'intense-buy':c.kind==='coins'?'wolf-crypto':'wolf-swing',c.t,c.sig_d,c.entry_d,c.exit_d,c.r,c.why,c.past?'replay':'live']));
    jc.forEach(c=>rows.push(['journal.json',c.tf,c.t,c.at,c.at,c.out,c.r,c.why,'live']));
    const b=new Blob([rows.map(r=>r.map(x=>/[",\n]/.test(String(x??''))?'"'+String(x).replace(/"/g,'""')+'"':String(x??'')).join(',')).join('\n')],{type:'text/csv'});
    const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='wolf-signal-ledger.csv';document.body.appendChild(a);a.click();a.remove()}}
// ---------- Weekly review (P2): actual events only, quiet weeks included ----------
function weeklyCard(){const now=Date.now(),wk=now-7*864e5,ds=new Date(wk).toISOString().slice(0,10);
  const mine=DONE.filter(d=>(d.ts||d.t1||0)>=wk),Mx=M4||{},cl=(Mx.closed||[]).filter(c=>!c.past&&c.exit_d>=ds),sk=Object.keys(SKIP).filter(k=>SKIP[k]>=wk).length;
  const ideas=TR&&REGOK?trustIdeas(now):[],exp=ideas.filter(i=>i.life==='expired').length;
  const lost=mine.filter(d=>(d.pnl||0)<0||(d.r||0)<0).length;
  const quiet=!mine.length&&!cl.length&&!ideas.length;
  return `<details class="sum" id="wkrev"><summary><b>${tt('weekly_h')}</b> <span class="mut">last 7 days</span></summary>
   ${quiet?`<p>${tt('weekly_quiet')}</p>`:''}
   <ul class="wk"><li>${ideas.length} idea(s) published by the rules (${exp} expired without action)</li><li>${sk} idea(s) you dismissed</li><li>${mine.length} trade(s) you closed, ${lost} with a loss</li><li>${cl.length} WOLF Swing trade(s) closed in the engine record</li></ul>
   <p class="mut">Costs: only what you logged is known; WOLF cannot see broker fees. No avoided losses or hypothetical profits are counted.</p></details>`}
// pid -> idea (every rule variant of an idea points to the same idea)
function lifeMap(now){const m={};if(!TR||!REGOK)return m;trustIdeas(now).forEach(i=>i.variants.forEach(v=>{m[v.pid]=i}));return m}
let DOK={t:0,v:true};const dataOk=()=>{const n=Date.now();if(n-DOK.t>1000){DOK={t:n,v:!['stale','unavailable','unknown','partial'].includes(healthNow(n).st)}}return DOK.v};
const actionable=i=>!!i&&(i.life==='valid'||i.life==='scheduled')&&dataOk();   // a feed problem suppresses fresh actionable prompts
function pillFor(i){if(!i)return `<span class="pill" style="color:var(--mut);border:1px solid var(--line)">IDEA</span>`;
  if(i.life==='scheduled')return `<span class="pill wait" title="Entry window opens ${E(tLocal(i.opensAt))}">WAIT FOR OPEN</span>`;
  return `<span class="pill buy"><i></i>IDEA</span>`}
function ideaMeta(i){if(!i)return '';const exp=i.life==='scheduled'?`opens ${tLocal(i.opensAt)} · closes ${tLocal(i.expiresAt)}`:`valid until ${tLocal(i.expiresAt)}`;
  return `<div class="mut" style="font-size:12px;margin-top:3px">${ruleLabel(i)} · ${exp}${i.variants.length>1?' · same trigger from '+i.variants.length+' rule variants, one idea':''}</div>`}
// facts under "Did you buy?": stop policy of the rule, order status, expiry
function askFacts(pid){if(!TR||!REGOK)return '';const i=lifeMap()[pid],k=pid.split('|')[1],t=pid.split('|')[0];
  const st=i?i.st:TR.strategyFor(k,kind(t)==='crypto'?'crypto':'stock'),n=tradeNums(pid),sf=TR.stopFacts(st,n.stop);
  return `<div style="margin-top:6px">${tt(sf.key,{p:n.stop!=null?PX(n.stop,t):''})}</div>${i&&i.life==='expired'?`<div class="tdw" style="margin-top:6px">${tt('expired')} Your purchase is saved in your journal; the idea stays expired.</div>`:''}<div style="margin-top:6px">${tt('no_order')}</div>`}
// dismiss with undo
function undoToast(pid){const o=$('undoT');if(o)o.remove();const d=document.createElement('div');d.id='undoT';d.setAttribute('role','status');
  d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:70;display:flex;gap:12px;align-items:center;padding:10px 14px;border-radius:14px;background:#162640;border:1px solid #33507a;color:#F6F9FF;font-size:14px';
  d.innerHTML=`Idea dismissed <button type="button" style="min-height:44px;padding:8px 14px;border-radius:10px;border:0;background:#FFC663;color:#0B172B;font-weight:800">${tt('undo')}</button>`;
  d.querySelector('button').onclick=()=>{delete SKIP[pid];try{localStorage.setItem('wt_skip',JSON.stringify(SKIP))}catch(e){}d.remove();const y=window.scrollY;render();window.scrollTo(0,y)};
  document.body.appendChild(d);setTimeout(()=>{if(d.isConnected)d.remove()},8000)}
const evidenceStrip=()=>`<div class="sum"><b>${tt('evidence')}</b><p class="mut" style="margin:4px 0 8px">Every rule, its versions, its historical test and its live record, including losses. Historical tests are simulations, not a promise.</p><div class="tda"><button class="sec" data-ev="1">${tt('evidence')}</button><button class="sec" data-hist="1">${tt('all_alerts')}</button></div></div>`;
const PROXY={SPY:'SPY · S&P 500 ETF',QQQ:'QQQ · Nasdaq-100 ETF',DIA:'DIA · Dow 30 ETF',IWM:'IWM · Russell 2000 ETF',GLD:'GLD · Gold ETF',OIL:'Oil (WTI futures)',DXY:'US dollar index',VIX:'VIX · fear index'};
// news relevance: a headline is linked to a symbol only when it names the symbol or the company
function newsRel(t,title){if(!title)return false;const s=String(title);if(new RegExp('(^|[^A-Za-z])'+t.replace(/[^A-Za-z0-9]/g,'')+'([^A-Za-z]|$)').test(s))return true;
  const w=(nameOf(t)||'').replace(/[,.]/g,'').split(' ').filter(x=>x.length>=3&&!/^(The|Inc|Corp|Co|Ltd|Plc|Group|Holdings|Companies)$/i.test(x));return !!w[0]&&new RegExp('\\b'+w[0].replace(/[^A-Za-z0-9&]/g,'')+'\\b','i').test(s)}
function newsSplit(t,arr){const a=(arr||[]).filter(x=>newsRel(t,x.t)),b=(arr||[]).filter(x=>!newsRel(t,x.t));
  return a.map(nrow).join('')+(b.length?`<details style="margin-top:6px"><summary class="mut" style="font-size:12.5px">${b.length} other headline${b.length>1?'s':''} from the news feed, not about ${E(t)}</summary>${b.map(nrow).join('')}</details>`:'')}
