# -*- coding: utf-8 -*-
"""Stage 2: behaviour. Inserts trust.js + the trust UI block and rewires Today, ideas, sizing, currency, dialogs, broker gating,
research views. Exact counted replacements; nothing is written if any anchor is missing.
Usage: python3 tools/apply_trust_patch2.py trade/index.html trade/tools/trust_ui.js"""
import sys, io
p = sys.argv[1]; s = io.open(p, encoding='utf8').read(); ui = io.open(sys.argv[2], encoding='utf8').read()
def rep(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: raise SystemExit(f'expected {n} match(es), found {c}: {old[:140]!r}')
    s = s.replace(old, new)

CSS = r'''
/* ===================== trust layer (P0/P1): Today status, evidence, dialogs ===================== */
.wrap{display:flex;flex-direction:column}.wrap>#view{order:4}.wrap>#mk{order:5}.wrap>#foot{order:6}
body.beg .tape{display:none}
.today{border-radius:18px;padding:14px 14px 12px;background:#162640;border:1px solid #24375a;margin:0 0 12px;color:#F6F9FF;font-size:16px}
.today h2{font-size:24px;line-height:1.2;margin:8px 0 4px;font-weight:800;letter-spacing:-.01em}
.today .tdm{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:14px;color:#B6C4D7;font-variant-numeric:tabular-nums}
.today .sp,.today .tdr .sp{flex:1}.today .dot{width:9px;height:9px;border-radius:50%;background:#B6C4D7}.today .dot.open{background:#4ade80}
.today .tds{font-size:16px;margin:2px 0 6px;color:#F6F9FF}.today .tdf{font-size:14px;color:#B6C4D7;margin:6px 0}
.tdw{margin:8px 0;padding:10px 12px;border-radius:12px;background:#3a2a0a;border:1px solid #FFC66377;color:#ffe2a8;font-size:14px}
.today .tdr{display:flex;width:100%;align-items:center;gap:8px;min-height:44px;padding:8px 10px;margin-top:6px;border-radius:12px;border:1px solid #24375a;background:#0B172B;color:#F6F9FF;font:inherit;font-size:15px;text-align:start;cursor:pointer}
.tda{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.today .pri,.tdex .pri{min-height:44px;padding:10px 16px;border-radius:12px;border:0;background:#FFC663;color:#0B172B;font:inherit;font-weight:800;font-size:16px;cursor:pointer}
.tda .sec{min-height:44px;padding:10px 14px;border-radius:12px;border:1px solid #33507a;background:transparent;color:var(--ink,#F6F9FF);font:inherit;font-size:14px;cursor:pointer}
.today .tdo{font-size:14px;color:#B6C4D7;margin:10px 0 0}.today .tdn{font-size:13px;margin-top:6px}
.tdex{margin-top:10px;padding:10px 12px;border-radius:12px;background:#0B172B;border:1px solid #24375a;font-size:14px}.tdex summary{cursor:pointer;font-weight:700;min-height:28px}.tdex p{margin:6px 0}
.neg{color:#ff8a9a}
.evt{overflow-x:auto}.evt table{border-collapse:collapse;font-size:12.5px;width:100%;font-variant-numeric:tabular-nums}.evt th,.evt td{border-bottom:1px solid var(--line);padding:6px 5px;text-align:end;vertical-align:top}.evt th:first-child{text-align:start;min-width:150px}.evt th .mut{font-weight:400;font-size:11px}
.evs{margin-top:8px;padding:8px 10px;border:1px solid var(--line);border-radius:12px}.evs p{margin:6px 0;font-size:13.5px}.evv{margin:6px 0;padding:6px 0;border-top:1px solid var(--line);font-size:12.5px}
.sheet-x{position:sticky;top:-18px;margin:-18px -18px 8px;padding:8px 10px;display:flex;justify-content:flex-end;background:var(--card);z-index:2;border-radius:14px 14px 0 0}
.sheet-x button{min-height:44px;min-width:44px;padding:8px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card2,var(--card));color:var(--ink);font:inherit;font-weight:700;cursor:pointer}
:focus-visible{outline:3px solid #FFC663;outline-offset:2px}
.wk{margin:8px 0;padding-inline-start:18px;font-size:14px}
.pill.wait{background:#FFC6631f;color:#FFC663;border:1px solid #FFC66377;white-space:nowrap}
.inst{order:7;margin:12px 0;padding:12px 14px;border-radius:14px;background:#162640;border:1px solid #24375a;display:flex;gap:10px;align-items:center;font-size:14px}
'''
rep('</style></head>', CSS + '</style></head>')
rep("<script>\nconst BUILD=", "<script src=\"trust.js\"></script>\n<script>\nconst BUILD=")
# trust UI block at the end of the main block (same scope as D, POS, M4 ...)
rep("\n}\n</script><nav id=\"nav\"", "\n" + ui + "\n}\n</script><nav id=\"nav\"")

# ---------- Today first, then the rest (01, C, P1) ----------
rep("if(beg){$('view').innerHTML=`${lvlBar()}${asstCard()}${myTrades()}${radarCard()}${resultCard()}${trustStrip()}${guideCard()}",
    "if(beg){$('view').innerHTML=`${todayCard()}${asstCard()}${myTrades()}${lvlBar()}${resultCard()}${weeklyCard()}${evidenceStrip()}${guideCard()}${radarCard()}")
rep("${lvlBar()}${asstCard()}${guideCard()}${myTrades()}", "${todayCard()}${lvlBar()}${asstCard()}${myTrades()}${weeklyCard()}${guideCard()}")
rep("const top=lvlBar()+asstCard()+myTrades()", "const top=todayCard()+lvlBar()+asstCard()+myTrades()")
# capital is asked only after the worked example, when the person chooses to
rep("  if(!BUD||ASTEP){const st=BUD?ASTEP:(ASTEP||1);", "  if(!BUD&&!ASTEP)return '';\n  if(!BUD||ASTEP){const st=BUD?ASTEP:(ASTEP||1);")

# ---------- currency: ISO codes; legacy "kr" is never assumed to be NOK (10) ----------
rep("let CUR='$';try{CUR=localStorage.getItem('wt_cur')||'$'}catch(e){}",
    "let CUR='USD';try{CUR=localStorage.getItem('wt_cur')||'USD'}catch(e){}if(CUR==='$')CUR='USD';if(CUR==='€')CUR='EUR';   // legacy 'kr' stays unresolved until the person picks NOK, SEK or DKK")
rep("return (a<0?'−':'')+(CUR==='kr'?n.replace(/,/g,' ')+' kr':CUR+n)};",
    "return (a<0?'−':'')+(CUR==='USD'?'$'+n:CUR==='kr'?n.replace(/,/g,' ')+' kr (NOK, SEK or DKK?)':n.replace(/,/g,' ')+' '+CUR)};")
rep("${['$','kr','€'].map(c=>`<button type=\"button\" data-acur=\"${c}\" class=\"${CUR===c?'pri':''}\">${c}</button>`).join('')}",
    "${['USD','NOK','SEK','DKK','EUR'].map(c=>`<button type=\"button\" data-acur=\"${c}\" class=\"${CUR===c?'pri':''}\">${c}</button>`).join('')}${CUR==='kr'?`<div class=\"tdw\">${tt('currency_unclear')}</div>`:''}", 1)
rep("placeholder=\"${CUR==='kr'?'20000':'2000'}\"", "placeholder=\"${['NOK','SEK','DKK','kr'].includes(CUR)?'20000':'2000'}\"")

# ---------- size: exactly one reduction, no rounding up (10, E) ----------
rep("  let a=BUD.amt*BUD.pct*(half?0.5:1);const st=a>=5000?500:a>=1000?100:a>=200?50:a>=50?10:5;a=Math.max(st,Math.round(a/st)*st);return a}",
    "  try{return TR.sizing(String(BUD.amt),String(BUD.pct),half?'0.5':'1').amount.toNumber()}catch(e){return null}}   // exactly once, decimal, never rounded up")
rep("const sugChip=pid=>{const a=sugAmt(pid);return a?`<span class=\"sug\" data-sug=\"${E(pid)}\">💰 ${E(S.en.as_put)} ${$$(a)}${weakMkt()?' · ½':''}</span>`:''};",
    "const sugChip=pid=>{const a=sugAmt(pid);return a?`<span class=\"sug\" data-sug=\"${E(pid)}\">Example amount ${$$(a)}${weakMkt()?' · reduction already included':''}</span>`:''};")
rep("as_buy:\"Today: buy {t} with {a}.\"", "as_buy:\"Idea to review: {t}. Example amount {a}.\"")
rep("as_wait:\"Nothing to do today.\"", "as_wait:\"No new idea to review.\"")
rep("as_put:\"Put\"", "as_put:\"Example amount\"")

# ---------- ideas: only valid or scheduled ones are actions; expired stay in the record (02) ----------
rep("  const pr=x=>x[1]==='M4'?0:x[1]==='tps'?1:2;return nb.sort((a,b)=>pr(a)-pr(b))}",
    "  const LM=lifeMap();const pr=x=>x[1]==='M4'?0:x[1]==='tps'?1:2;return nb.filter(x=>!TR||!REGOK||actionable(LM[x[3]])).sort((a,b)=>pr(a)-pr(b))}")
rep("if(M4){Object.entries(M4.open||{}).forEach(([t,p])=>{const pid=m4pid(t,p);if(POS[pid]||p.sell_d)return;const ag=(Date.now()-Date.parse(p.sig_d+'T21:00:00Z'))/864e5;if(ag<4)nb.push([t,'M4',{last:{px:p.entry||p.px},px:p.px},pid])});",
    "if(M4){Object.entries(M4.open||{}).forEach(([t,p])=>{const pid=m4pid(t,p);if(POS[pid]||p.sell_d)return;nb.push([t,'M4',{last:{px:p.entry||p.px},px:p.px},pid])});")
rep("  for(let i=nb.length-1;i>=0;i--)if(SKIP[nb[i][3]])nb.splice(i,1);",
    "  const LM=lifeMap();for(let i=nb.length-1;i>=0;i--)if(SKIP[nb[i][3]]||(TR&&REGOK&&!actionable(LM[nb[i][3]])))nb.splice(i,1);")
rep("<div style=\"flex:1;min-width:0\"><span class=\"pill buy\"><i></i>BUY</span> <b data-t=\"${E(t)}\"",
    "<div style=\"flex:1;min-width:0\">${pillFor(lifeMap()[pid])} <b data-t=\"${E(t)}\"")
rep("${tf==='M4'&&M4&&(M4.open[t]||{}).half?` <span id=\"hf_${E(t)}\" style=\"font-size:10.5px;font-weight:900;padding:2px 7px;border-radius:999px;background:#ffb02022;color:#ffb020;border:1px solid #ffb02077;white-space:nowrap\">½ MONEY</span>`:''}",
    "${tf==='M4'&&M4&&(M4.open[t]||{}).half?` <span id=\"hf_${E(t)}\" style=\"font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:#ffb02022;color:#ffb020;border:1px solid #ffb02077;white-space:nowrap\">Reduced size, already included</span>`:''}${ideaMeta(lifeMap()[pid])}")
rep("<button data-skip=\"${E(pid)}\" title=\"${E2.mt_no}\" style=\"flex:0 0 auto;background:none;border:0;color:var(--mut);font-size:17px;padding:4px 5px;cursor:pointer\">✕</button>",
    "<button data-skip=\"${E(pid)}\" aria-label=\"${tt('dismiss')}\" style=\"flex:0 0 auto;min-height:44px;background:none;border:1px solid var(--line);border-radius:10px;color:var(--mut);font-size:13px;padding:6px 9px;cursor:pointer\">${tt('dismiss')}</button>")
rep("e.preventDefault();e.stopPropagation();skipBuy(b.dataset.skip);const y=window.scrollY;render();window.scrollTo(0,y)},true);",
    "e.preventDefault();e.stopPropagation();skipBuy(b.dataset.skip);const y=window.scrollY;render();window.scrollTo(0,y);undoToast(b.dataset.skip)},true);")
# assistant bubble: an idea, not an order; waits for the open when scheduled
rep("else if(buys.length){const b=buys[0],t=b[0],n=tradeNums(b[3]);say=`<b class=\"big\">${E2.as_buy.replace('{t}',E(t)).replace('{a}',$$(sugAmt(b[3])))}</b>",
    "else if(buys.length){const b=buys[0],t=b[0],n=tradeNums(b[3]),li=lifeMap()[b[3]];say=`<b class=\"big\">${li&&li.life==='scheduled'?tt('wait_open')+' '+E(t)+' · '+$$(sugAmt(b[3])):E2.as_buy.replace('{t}',E(t)).replace('{a}',$$(sugAmt(b[3])))}</b>")
# numbers: the "target" of a dynamic exit is a moving reference (08)
rep('tn_tg:"Target"', 'tn_tg:"Reference (EMA 20, moves)"')
rep('tn_tgnote:"Stop = set it as a stop-loss at your broker right after you buy. Target = where WOLF usually sells (the EMA 20 line); the exact SELL comes as an alert."',
    'tn_tgnote:"Stop level: WOLF does not place it. If you want a stop order, set it yourself at your broker. Reference = today\'s EMA 20 line; the rule sells after the first close above the moving line, so the exit price is not fixed."')
# "Did you buy?": stop facts of the rule, expiry, no order placed
rep("+S.en.sz_plan};up();m.querySelector('#mtA').addEventListener('input',up)}catch(e){}",
    "+S.en.sz_plan+askFacts(pid)};up();m.querySelector('#mtA').addEventListener('input',up)}catch(e){}")

# ---------- Advanced: no synthetic target, no R:R for dynamic exits, stars are not probabilities (08) ----------
old_a = s[s.index("    ${(()=>{const stp=o.s&&o.s.stop,e=o.s&&(o.s.entry||o.s.px)||o.px;const tgtPct="):s.index("    ${amt(o.k.startsWith('30')?0.10:o.k==='8h'?0.25:0.20)}")]
new_a = ("    ${(()=>{const st=TR&&REGOK?TR.strategyFor(o.k,kind(o.t)==='crypto'?'crypto':'stock'):null,v=st?TR.versionAt(st):null,stp=o.s&&o.s.stop,e=o.s&&(o.s.entry||o.s.px)||o.px,sf=TR&&REGOK?TR.stopFacts(st,stp):{key:'stop_unknown'};\n"
         "      return `<div class=\"ogrid\" style=\"grid-template-columns:repeat(3,1fr)\"><div><span class=\"mut\">${T('entry')} (signal close)</span><br><b>${N(e)}</b></div><div><span class=\"mut\">${T('stop')} level</span><br><b style=\"color:#f87171\">${stp?N(stp):'—'}</b></div><div><span class=\"mut\">Exit</span><br><b>${st?E(st.exitType):'?'}</b></div></div>\n"
         "      <div class=\"mut\" style=\"font-size:12.5px;margin-top:6px\">${tt(sf.key,{p:stp?N(stp):''})} ${tt('no_order')}</div>\n"
         "      <div class=\"ogrid\"><div style=\"grid-column:1/-1\"><span class=\"mut\">${tt('hist_avg')}</span><br><b>${tr.avg}</b> · won ${tr.win}% in the test${v&&v.evidence&&v.evidence.trades!=null?' · '+E(v.evidence.trades)+' trades':''}${v&&v.evidence&&v.evidence.period?' · '+E(v.evidence.period):''} <span class=\"mut\">[${v&&v.evidence?E(v.evidence.certainty):'unverified'}]</span></div></div>\n"
         "      <div class=\"mut\" style=\"font-size:12px;margin-top:4px\">${'⭐'.repeat(tr.st)} ${tt('stars_note')}</div>`})()}\n")
s = s.replace(old_a, new_a, 1)
rep("<span class=\"badge buy\" style=\"background:#16a34a\">${T('A_buy')} ~${N(o.px)}</span>", "<span class=\"badge buy\" style=\"background:#16a34a\">IDEA ~${N(o.px)}</span>")

# ---------- Pro signals: correct rule names, one row per trigger (05) ----------
rep("const sigRow=([t,tf,s])=>`<button class=\"row sg\" data-t=\"${E(t)}\"><span><b>${E(t)}</b><br><span class=\"px\">${tf==='30m'?T('short'):tf==='8h'?T('cexp'):tf==='tps'?'🏆 WOLF 90':T('swing')}</span></span>",
    "const grp=a=>{const m=new Map();a.forEach(x=>{const k=x[0]+'|'+x[2].state+'|'+((x[2].last||{}).at||x[2].since||'')+'|'+x[2].px;if(m.has(k))m.get(k)[3].push(x[1]);else m.set(k,[x[0],x[1],x[2],[x[1]]])});return [...m.values()]};\n  const sigRow=([t,tf,s,tfs])=>`<button class=\"row sg\" data-t=\"${E(t)}\"><span><b>${E(t)}</b><br><span class=\"px\">${(tfs||[tf]).map(f=>T(RN[f])||f).join(' + ')}${(tfs||[]).length>1?' · same trigger':''}</span></span>")
rep("${ev.length?`<div class=\"list\" style=\"margin-top:6px\">${ev.map(sigRow)", "${ev.length?`<div class=\"list\" style=\"margin-top:6px\">${grp(ev).map(sigRow)")
rep("${ho.sort((a,b)=>(b[2].pnl||0)-(a[2].pnl||0)).map(sigRow)", "${grp(ho.sort((a,b)=>(b[2].pnl||0)-(a[2].pnl||0))).map(sigRow)")

# ---------- dialogs: close at the top, Escape, focus returns to the trigger (09, P1) ----------
rep("function sheet(html){const m=document.createElement('div');m.id='sheet';",
    "function sheet(html,label){const trig=document.activeElement;const m=document.createElement('div');m.id='sheet';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');if(label)m.setAttribute('aria-label',label);")
rep("m.innerHTML=`<div class=\"sum\" style=\"width:100%;max-width:460px;padding:18px;max-height:92vh;overflow:auto\">${html}</div>`;m.onclick=e=>{if(e.target===m)m.remove()};const o=$('sheet');if(o)o.remove();document.body.appendChild(m);return m}",
    "m.innerHTML=`<div class=\"sum\" style=\"width:100%;max-width:460px;padding:18px;max-height:92vh;overflow:auto\"><div class=\"sheet-x\"><button type=\"button\" class=\"sheet-close\" aria-label=\"${tt('close')}\">${tt('close')} ✕</button></div>${html}</div>`;\n"
    "  const rm=m.remove.bind(m),esc=e=>{if(e.key==='Escape'&&document.getElementById('sheet')===m){e.preventDefault();m.remove()}};m.remove=()=>{rm();document.removeEventListener('keydown',esc,true);try{if(trig&&trig.focus&&document.contains(trig))trig.focus()}catch(e){}};\n"
    "  document.addEventListener('keydown',esc,true);m.querySelector('.sheet-close').onclick=()=>m.remove();m.onclick=e=>{if(e.target===m)m.remove()};const o=$('sheet');if(o)o.remove();document.body.appendChild(m);setTimeout(()=>{try{m.querySelector('.sheet-close').focus({preventScroll:true})}catch(e){}},0);return m}")
# broker shortcut sheet: no order-sending entry while gated
rep("${true?`<button class=\"chip\" id=\"brKeys\" style=\"width:100%;margin-top:10px;padding:11px;font-size:13px\">🎯 ${E2.br_keys}</button>`:''}",
    "${ORDER_SUBMIT?`<button class=\"chip\" id=\"brKeys\" style=\"width:100%;margin-top:10px;padding:11px;font-size:13px\">🎯 ${E2.br_keys}</button>`:`<div class=\"mut\" style=\"font-size:12px;margin-top:8px\">${tt('real_off')}</div>`}")
rep("const m=sheet(`<div style=\"font-size:28px\">🔗</div><b style=\"font-size:19px\">${E2.br_q}</b>", "const m=sheet(`<div style=\"font-size:28px\">🔗</div><b style=\"font-size:19px\">${tt('broker_h')}</b><p class=\"mut\" style=\"font-size:13px;margin:4px 0 0\">${tt('broker_sub')}</p><b style=\"font-size:15px;display:block;margin-top:10px\">${E2.br_q}</b>")
# order submission gate (D): every path that could send an order to a broker
rep("function etSetup(){const k=ETK()||{env:'demo'},E2=S.en,", "function etSetup(){if(!ORDER_SUBMIT){sheet(`<b style=\"font-size:18px\">eToro</b><p>${tt('real_off')}</p><p class=\"mut\">${S.en.br_safe}</p>`,'eToro');return}const k=ETK()||{env:'demo'},E2=S.en,")
rep("function etBuyUI(m,pid,px){const k=ETK();if(!k)return;", "function etBuyUI(m,pid,px){const k=ETK();if(!k)return;if(!ORDER_SUBMIT){const n=document.createElement('div');n.className='mut';n.style.cssText='font-size:12.5px;margin-top:8px';n.textContent=tt('real_off');const at=m.querySelector('label');if(at)at.after(n);return}")
rep("function etSellUI(m,pid,finish){const o=POS[pid],k=ETK();if(!k||!o||!o.et)return;", "function etSellUI(m,pid,finish){const o=POS[pid],k=ETK();if(!k||!o||!o.et)return;if(!ORDER_SUBMIT)return;")
rep("function etBuy(pid,usd,say){const t=pid.split('|')[0],k=ETK();", "function etBuy(pid,usd,say){if(!ORDER_SUBMIT)return {ok:false,msg:tt('real_off')};const t=pid.split('|')[0],k=ETK();")
rep("function etSell(pid,say){const o=POS[pid],k=ETK();", "function etSell(pid,say){if(!ORDER_SUBMIT)return {ok:false,msg:tt('real_off')};const o=POS[pid],k=ETK();")
rep("function etCard(){const k=ETK(),E2=S.en,me=BRK_ME();", "function etCard(){const k=ETK(),E2=S.en,me=BRK_ME();if(!ORDER_SUBMIT&&k)return `<div id=\"etc\" class=\"mut\" style=\"margin-top:12px;font-size:12.5px\">eToro keys are stored on this phone. ${tt('real_off')}</div>`;")

# ---------- install prompt: never on the first visit, never over controls (01) ----------
rep("if(!standalone&&!localStorage.getItem('wt_inst')){", "let vis=0;try{vis=+localStorage.getItem('wt_vis')||0;localStorage.setItem('wt_vis',vis+1)}catch(e){}\n  if(!standalone&&!localStorage.getItem('wt_inst')&&vis>=3){")
rep("b.style.cssText='position:fixed;left:10px;right:10px;bottom:76px;z-index:60;background:linear-gradient(135deg,#1a2440,#0f1830);border:1px solid #f5b30155;border-radius:16px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 10px 30px #000a';",
    "b.className='inst';b.setAttribute('role','region');b.setAttribute('aria-label',tt('install_menu'));")
rep("<button id=\"instX\" class=\"chip\" style=\"font-size:16px\">✕</button>", "<button id=\"instX\" class=\"chip\" style=\"min-height:44px\" aria-label=\"Dismiss install tip\">Not now</button>")
rep("document.body.appendChild(b);b.querySelector('#instX')", "document.querySelector('.wrap').appendChild(b);b.querySelector('#instX')")

# ---------- research views (07) ----------
rep("${day&&R?`<div class=\"mut\" style=\"margin-top:8px\">${T(h4?'lv_side4':'lv_side').replace('{u}',R.up[0][1]).replace('{d}',R.dn[0][1])}</div>`+firstBar(R,px):''}",
    "${day&&R?`<div class=\"mut\" style=\"margin-top:8px\">${T(h4?'lv_side4':'lv_side').replace('{u}',R.up[0][1]).replace('{d}',R.dn[0][1])}</div>`+(cr?firstBar(R,px):`<div class=\"mut\" style=\"font-size:12px;margin-top:6px\">Which level is touched first was tested on 6 coins only, so it is not shown for stocks.</div>`):''}")
rep("<b style=\"font-size:16px;font-variant-numeric:tabular-nums\">≈ ${N(q.px)}</b>`:''", "`:''")
rep("return `<div class=\"sum\"><div style=\"display:flex;justify-content:space-between;align-items:center\"><b>🔮 ${T('ph_h')}</b><span class=\"mut\">Oslo</span></div>",
    "return `<details class=\"sum\"><summary style=\"cursor:pointer\"><b>🔮 ${T('ph_h')}</b> <span class=\"mut\">· research view, not validated · Oslo</span></summary><div class=\"tdw\">Descriptive only. In walk-forward tests, prices in these growth windows were not better than in decline windows. Not a buy or sell timing.</div>")
rep("<div class=\"mut\" style=\"margin-top:8px\">${T('ph_note2')}</div></div>`}", "<div class=\"mut\" style=\"margin-top:8px\">${T('ph_note2')}</div></details>`}")
rep("These dates are the bottoms and tops of the same cycle line as the chart above — built exactly the way the Elcaro card is built (we verified the dates match theirs to the hour).",
    "These dates are the bottoms and tops of the same cycle line as the chart above.")
rep("(Mandana · Goertzel, the one that matched the Elcaro line exactly in our check)", "(Mandana · Goertzel)")
# market tiles: ETF prices are labelled as ETFs, not as index levels (F)
rep("<small>${E(c.n||c.t)}</small>", "<small>${E(PROXY[c.t]||c.n||c.t)}</small>")
io.open(p, 'w', encoding='utf8').write(s); print('stage 2 ok', len(s))
