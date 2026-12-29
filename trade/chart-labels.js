/* Labels inside the charts (29 Dec 2026). The charts are drawn in a box of 360 units, so on a phone their numbers came out at 8 to 9 px and lay on each other.
   This file only touches the words: it makes them large enough on the screen they are on, gives each a thin edge in the chart's own colour, and moves a word that would lie on
   another one to the nearest free place. No line, candle, colour or shape of a chart is changed. An axis number with no free place is left out; every other word stays. */
(function(){'use strict';
const SEL='svg[data-cx],svg[data-wcsvg]',PXMIN=w=>w<330?11:12;
const num=(e,k)=>parseFloat(e.getAttribute(k))||0;
function lines(sv){const P=[];for(const e of sv.querySelectorAll('polyline')){const a=(e.getAttribute('points')||'').trim().split(/\s+/);let q=null;for(const s of a){const [x,y]=s.split(',').map(Number);if(!isFinite(x)||!isFinite(y))continue;if(q){const n=Math.max(1,Math.ceil(Math.hypot(x-q[0],y-q[1])/6));for(let i=1;i<=n;i++)P.push([q[0]+(x-q[0])*i/n,q[1]+(y-q[1])*i/n])}else P.push([x,y]);q=[x,y]}}return P}
function tidy(sv){const V=sv.viewBox&&sv.viewBox.baseVal,r=sv.getBoundingClientRect();if(!V||!V.width||r.width<120)return;const k=r.width/V.width,W=V.width,H=V.height,key=Math.round(r.width)+'|'+sv.querySelectorAll('text').length;if(sv.__cl===key&&sv.__ct===sv.querySelector('text'))return;sv.__cl=key;sv.__ct=sv.querySelector('text');
  const min=PXMIN(r.width)/k,T=[...sv.querySelectorAll('text')].filter(t=>!t.closest('g.cx,g.wcxg')&&t.textContent.trim()),wc=!!sv.dataset.wcsvg,PX=+sv.dataset.px||0;
  // 1. size, from the size the chart gave it
  const L=T.map((t,i)=>{if(!t.__o)t.__o={x:num(t,'x'),y:num(t,'y'),f:num(t,'font-size')||9};const o=t.__o;t.style.display='';t.setAttribute('x',o.x);t.setAttribute('y',o.y);t.querySelectorAll('tspan').forEach(s=>{if(!s.__o)s.__o={f:num(s,'font-size')||o.f,dy:num(s,'dy')};s.setAttribute('x',o.x);const f=Math.max(s.__o.f,min);s.setAttribute('font-size',f.toFixed(2));if(s.__o.dy)s.setAttribute('dy',Math.max(s.__o.dy,f*1.12).toFixed(2))});
    t.setAttribute('font-size',Math.max(o.f,min).toFixed(2));
    let box=t.__b!==undefined?t.__b:t.previousElementSibling;if(t.__b===undefined){if(box&&box.tagName==='rect'){const b=t.getBBox(),x=num(box,'x'),y=num(box,'y'),cx=b.x+b.width/2,cy=b.y+b.height/2;if(!(num(box,'height')<24&&num(box,'height')>8&&num(box,'width')<150&&cx>=x&&cx<=x+num(box,'width')&&cy>=y&&cy<=y+num(box,'height')))box=null}else box=null;t.__b=box}
    if(!box&&!t.getAttribute('stroke')){t.setAttribute('stroke','var(--bg2)');t.setAttribute('stroke-width','3');t.setAttribute('stroke-linejoin','round');t.setAttribute('paint-order','stroke')}
    const s=t.textContent.trim(),ax=t.dataset.ax!=null||(wc&&!box&&t.getAttribute('text-anchor')==='middle')||(!box&&/^\d{2}$/.test(s)&&wc)||(!box&&t.getAttribute('fill')==='var(--mut)'&&/^[\d.,]+$/.test(s));
    return {t,box,ax,pr:t.dataset.now!=null||/^Last price/.test(t.dataset.lz||'')?0:t.dataset.lz?1:/^[+\u2212-]?\dσ$/.test(s)?2:t.dataset.turn?3:ax?9:5,i}}).sort((a,b)=>a.pr-b.pr||a.i-b.i);
  const pts=lines(sv),done=[],hit=(a,b)=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.5&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.5;
  for(const q of L){const b=q.t.getBBox(),pd=q.box?2.5:0,o=q.t.__o;let B={x:b.x-pd,y:b.y,w:b.width+2*pd,h:b.height},best=null,bs=1e9;
    let sx=0;if(B.x<1)sx=1-B.x;else if(B.x+B.w>W-1)sx=W-1-B.x-B.w;B.x+=sx;
    const step=B.h/2,free=q.pr>=3&&!q.ax,end=q.t.getAttribute('text-anchor')==='end',DX=q.t.dataset.turn!=null?[0,end?B.w+6:-(B.w+6)]/* a date stays at its own line, on the one side or the other */:free?[0,-(B.w+6),B.w+6,-(B.w/2),B.w/2]:[0],N=q.ax?1:free?24:14;
    for(let i=0;i<N;i++)for(const sg of i?[-1,1]:[1])for(const dx of DX){const c={x:B.x+dx,y:B.y+sg*i*step,w:B.w,h:B.h};if(c.x<0||c.x+c.w>W||c.y<-b.height*.12||c.y+c.h-b.height*.03>H)continue;if(wc&&PX&&!q.box&&c.x<PX&&o.x>=PX)continue;
      if(done.some(d=>hit(c,d)))continue;let z=i*step+Math.abs(dx)*.8;if(z>=bs)continue;if(free){let n=0;for(const p of pts)if(p[0]>c.x-1&&p[0]<c.x+c.w+1&&p[1]>c.y-1&&p[1]<c.y+c.h+1)n++;z+=Math.min(n,12)*7}if(z<bs){bs=z;best=[c,dx+sx,sg*i*step]}}
    if(!best&&!q.ax&&B.y+B.h-b.height*.03>H)B.y-=B.y+B.h-b.height*.03-H;
    if(!best){if(q.ax){q.t.style.display='none';continue}best=[B,sx,B.y-b.y]}
    const [c,dx,dy]=best;q.t.setAttribute('x',(o.x+dx).toFixed(2));q.t.setAttribute('y',(o.y+dy).toFixed(2));q.t.querySelectorAll('tspan').forEach(s=>s.setAttribute('x',(o.x+dx).toFixed(2)));
    if(q.box){q.box.setAttribute('x',c.x.toFixed(2));q.box.setAttribute('width',c.w.toFixed(2));q.box.setAttribute('y',(c.y-1).toFixed(2));q.box.setAttribute('height',(c.h+2).toFixed(2))}
    done.push(q.box?{x:c.x,y:c.y-1.5,w:c.w,h:c.h+3}:{x:c.x-2.5,y:c.y,w:c.w+5,h:c.h})}
  // the words stand over the lines
  const top=sv.querySelector('g.cx,g.wcxg');if(!wc)for(const q of L){const at=top&&top.parentNode===sv?top:null;if(q.t.parentNode===sv){if(q.box&&q.box.parentNode===sv)sv.insertBefore(q.box,at);sv.insertBefore(q.t,at)}}}
let raf=0;const RO=window.ResizeObserver?new ResizeObserver(()=>run()):null,seen=new WeakSet();
function run(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;for(const s of document.querySelectorAll(SEL)){if(RO&&!seen.has(s)){seen.add(s);RO.observe(s)}try{tidy(s)}catch(e){}}})}
new MutationObserver(m=>{for(const x of m)if(x.addedNodes.length&&!(x.target.closest&&x.target.closest('g.cx,g.wcxg'))){run();return}}).observe(document.body,{childList:true,subtree:true});run();
window.wtChartLabels={tidy,run}})();
