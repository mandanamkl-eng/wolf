# -*- coding: utf-8 -*-
"""Stage 3: research lists stay out of the beginner Today view, idea wording in the folder preview."""
import sys, io
p = sys.argv[1]; s = io.open(p, encoding='utf8').read()
def rep(old, new, n=1):
    global s
    c = s.count(old)
    if c != n: raise SystemExit(f'expected {n} match(es), found {c}: {old[:140]!r}')
    s = s.replace(old, new)
rep("const h=radarCard();if(c)c.outerHTML=h;else{const m=$('mtc');if(m)m.insertAdjacentHTML('afterend',h)}};",
    "const h=radarCard();if(c)c.outerHTML=h;else if(LVL!=='beg'){const m=$('mtc');if(m)m.insertAdjacentHTML('afterend',h)}};   // research list: not on the beginner Today view")
rep("${guideCard()}${radarCard()}<span id=\"inscard\" hidden></span>", "${guideCard()}<span id=\"inscard\" hidden></span>")
rep("nb.slice(0,4).map(x=>`<span>BUY ${E(x[0])}</span>`)", "nb.slice(0,4).map(x=>`<span>${(lifeMap()[x[3]]||{}).life==='scheduled'?'WAIT':'IDEA'} ${E(x[0])}</span>`)")
rep('mt_thing:"thing to do"', 'mt_thing:"idea to review"'); rep('mt_things:"things to do"', 'mt_things:"ideas to review"')
rep("(todo?'':'Tap to see your trades and the next check')", "(todo?'':'Tap to see your trades')")
io.open(p, 'w', encoding='utf8').write(s); print('stage 3 ok')
s = io.open(p, encoding='utf8').read()
rep("${x.news?`<div style=\"font-size:12.5px;margin-top:6px;opacity:.9\">📰 ${E(x.news)}</div>`:''}",
    "${x.news?(newsRel(x.t,x.news)?`<div style=\"font-size:12.5px;margin-top:6px;opacity:.9\">📰 ${E(x.news)}</div>`:`<div class=\"mut\" style=\"font-size:12px;margin-top:6px\">No headline about ${E(x.t)} found; the feed returned one about something else.</div>`):''}")
rep("<b style=\"font-size:17px\">Gap Radar</b><div class=\"mut\" style=\"font-size:12px\">", "<b style=\"font-size:17px\">Gap Radar</b> <span class=\"mut\" style=\"font-size:12px\">· research list, not a tested signal</span><div class=\"mut\" style=\"font-size:12px\">")
rep("${(n.sym[t]||[]).length?`<div class=\"sum\"><b>📰 ${T('pg_news')}</b>${n.sym[t].map(nrow).join('')}</div>`:''}", "${(n.sym[t]||[]).length?`<div class=\"sum\"><b>📰 ${T('pg_news')}</b>${newsSplit(t,n.sym[t])}</div>`:''}")
rep("$('snews').innerHTML=`<div class=\"sum\">${(n.sym[t]||[]).map(nrow).join('')||T('nonews')}</div>`", "$('snews').innerHTML=`<div class=\"sum\">${newsSplit(t,n.sym[t])||T('nonews')}</div>`")
io.open(p, 'w', encoding='utf8').write(s); print('stage 3b ok')
s = io.open(p, encoding='utf8').read()
rep("<div style=\"font-size:13.5px;margin-top:2px\">⏳ ${E2.mt_hold}</div>", "<div style=\"font-size:13.5px;margin-top:2px\">⏳ ${E2.mt_hold} <span class=\"mut\" style=\"font-size:12px\">· ${tt('recorded')}</span></div>")
rep('mt_hold:"Keep it. WOLF tells you when to sell."', 'mt_hold:"The rule\'s exit condition is not met yet."')
io.open(p, 'w', encoding='utf8').write(s); print('stage 3c ok')
s = io.open(p, encoding='utf8').read()
# the trust layer re-renders once after the rules registry loads; keep the first-show glow on the re-rendered card
rep("if(!LV.seen.has(k)){LV.seen.add(k);c.classList.add('nw');if(first)c.style.animationDelay=(60*i++)+'ms'}",
    "LV.at=LV.at||{};if(!LV.seen.has(k)){LV.seen.add(k);LV.at[k]=Date.now();c.classList.add('nw');if(first)c.style.animationDelay=(60*i++)+'ms'}else if(Date.now()-(LV.at[k]||0)<4000)c.classList.add('nw')")
io.open(p, 'w', encoding='utf8').write(s); print('stage 3d ok')
s = io.open(p, encoding='utf8').read()
# compact idea card: rule version + entry window go on their own full-width line under the buttons
rep("Reduced size, already included</span>`:''}${ideaMeta(lifeMap()[pid])}${pxNow(t)?", "Reduced size, already included</span>`:''}${pxNow(t)?")
rep("${tt('dismiss')}</button></div>\n      ${numsRow(pid)}", "${tt('dismiss')}</button></div>\n      ${ideaMeta(lifeMap()[pid])}${numsRow(pid)}")
io.open(p, 'w', encoding='utf8').write(s); print('stage 3e ok')
s = io.open(p, encoding='utf8').read()
rep("color:var(--mut);font-size:13px;padding:6px 9px;cursor:pointer\">${tt('dismiss')}</button></div>\n      ${ideaMeta",
    "color:var(--mut);font-size:13px;padding:6px 9px;cursor:pointer\">Dismiss</button></div>\n      ${ideaMeta")
io.open(p, 'w', encoding='utf8').write(s); print('stage 3f ok')
