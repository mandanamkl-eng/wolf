/* The WOLF character (owner, 22 Dec 2026): one living wolf in the whole app. It is drawn here as vector facets, no pictures.
   Its mood is never decoration: every look stands for a real state of the app (WMOOD in index.html). Eyes follow the finger; it blinks and breathes.
   People who switched motion off get the same wolf, standing still. */
(function(){
'use strict';
/* left half, 0..200; the right half is the mirror with the light side's colours. [points, shade of the dark side, shade of the moonlit side] */
var F=[
['200,326 176,318 156,300 128,286 84,304 60,352 40,400 200,400','#111A2E','#1C2942'],
['200,340 172,330 150,338 138,372 150,400 200,400','#1A2540','#2C3D60'],
['74,150 96,14 156,104','#1B2742','#33466E'],
['92,122 101,46 136,106','#0B1120','#141D33'],
['200,84 156,104 160,150 200,172','#2A3A5E','#5A70A2'],
['156,104 74,150 108,176 160,150','#22304F','#465A88'],
['74,150 44,212 100,226 108,176','#1B2742','#374A74'],
['44,212 12,236 58,248 34,282 82,276 76,312 128,288 100,226','#16203A','#2C3C62'],
['108,176 160,150 186,198 148,216 100,226','#141D33','#263556'],
['200,172 160,150 186,198 200,206','#3A4C78','#7E94C6'],
['200,206 186,198 148,216 170,262 200,248','#5B6E9C','#AEBDDF'],
['100,226 148,216 170,262 154,300 128,288','#2B3A5E','#6479AB'],
['170,262 200,248 200,322 178,314 154,300','#7384B0','#D2DBF0'],
['200,250 176,256 184,276 200,286','#05080F','#0B101C']];
var N=0;
function half(k,id){return F.map(function(f){return '<polygon points="'+f[0]+'" fill="'+f[k]+'" stroke="'+f[k]+'" stroke-width=".8"/>'}).join('')
 +'<g class="wxE"><clipPath id="'+id+k+'"><path d="M106 176Q140 170 170 202Q134 208 106 176Z"/></clipPath><path d="M100 172Q140 162 176 205Q132 216 100 172Z" fill="#05080F"/><g clip-path="url(#'+id+k+')"><rect x="100" y="164" width="76" height="48" class="wxI"/><g class="wxP"><circle cx="141" cy="189" r="13" class="wxR"/><ellipse cx="141" cy="189" rx="5" ry="10" fill="#05080F"/><circle cx="'+(k===1?137:145)+'" cy="184" r="2.6" fill="#fff"/></g><rect x="96" y="124" width="84" height="46" class="wxL" fill="'+f0(k)+'"/></g></g>'}
function f0(k){return k===1?'#1B2742':'#33466E'}
function face(m,cls){var id='wx'+(++N)+'_';return '<svg class="wx m-'+m+' '+(cls||'')+'" viewBox="0 0 400 400" aria-hidden="true"><g class="wxB"><g class="wxA">'+half(1,id)+'</g><g transform="matrix(-1 0 0 1 400 0)"><g class="wxA b">'+half(2,id)+'</g></g><path d="M176 302L200 312L224 302" fill="none" stroke="#0B101C" stroke-width="3" stroke-linecap="round"/></g></svg>'}
var css='.wx{display:block;overflow:visible}.wx .wxI{fill:#C98A1E}.wx .wxR{fill:#FFD873}.wx .wxE{transition:filter .5s}.wx .wxL{transition:transform .35s}.wx .wxP{transition:transform .18s ease-out}'
+'.wx.m-rest .wxL{transform:translateY(21px)}.wx.m-sleep .wxL{transform:translateY(43px)}.wx.m-watch .wxL{transform:translateY(8px)}.wx.m-hold .wxL{transform:translateY(12px)}'
+'.wx.m-call .wxI{fill:#FFB52B}.wx.m-call .wxR{fill:#FFF0B8}.wx.m-call .wxE{filter:drop-shadow(0 0 9px #FFB52B)}.wx.m-sell .wxI{fill:#FF7A66}.wx.m-sell .wxR{fill:#FFD3CB}.wx.m-sell .wxE{filter:drop-shadow(0 0 9px #FF7A66)}'
+'.wx.m-blind .wxI{fill:#56617E}.wx.m-blind .wxR{fill:#8B96B2}.wx.m-blind .wxL{transform:translateY(16px)}'
+'.wx.blink .wxL{transform:translateY(43px)!important;transition-duration:.09s}'
+'@media (prefers-reduced-motion:no-preference){.wx .wxB{transform-origin:200px 400px;animation:wxBr 5s ease-in-out infinite}.wx.m-sleep .wxB{animation-duration:7s}@keyframes wxBr{50%{transform:scale(1.012,1.026)}}.wx.twitch .wxA.b{transform-origin:120px 150px;animation:wxT .4s}@keyframes wxT{40%{transform:rotate(-2.2deg)}}}'
/* the big scene under the moons */
+'.wxS{position:relative;z-index:1;display:block;width:100%;height:252px;margin:-26px 0 0;padding:0;border:0;background:none;cursor:pointer;color:inherit;font:inherit;overflow:visible;-webkit-tap-highlight-color:transparent}'
+'.wxS .disc{position:absolute;left:50%;top:14px;width:212px;height:212px;margin-left:-106px;border-radius:50%;background:radial-gradient(circle at 38% 34%,#FFE9B4,#F4B740 58%,#C98A1E);box-shadow:0 0 70px 14px #F4B74055,0 0 160px 50px #F4B74022;transition:filter .6s,opacity .6s}'
+'.wxS.s-rest .disc,.wxS.s-sleep .disc{filter:saturate(.75) brightness(.72)}.wxS.s-blind .disc{filter:grayscale(1) brightness(.45)}.wxS.s-sell .disc{background:radial-gradient(circle at 38% 34%,#FFD3CB,#FF7A66 58%,#A33A2A);box-shadow:0 0 70px 14px #FF7A6655}'
+'.wxS .wx{position:absolute;left:50%;bottom:-6px;width:252px;height:252px;margin-left:-126px;filter:drop-shadow(0 0 1px #A8B8DF)}'
+'.wxS .ring{position:absolute;left:50%;top:128px;width:220px;height:220px;margin:-110px;border-radius:50%;border:2px solid #F4B740;opacity:0}.wxS.s-sell .ring{border-color:#FF7A66}'
+'@media (prefers-reduced-motion:no-preference){.wxS.s-call .ring,.wxS.s-sell .ring{animation:wxR 2.8s ease-out infinite}.wxS .ring.b{animation-delay:1.4s!important}@keyframes wxR{0%{transform:scale(.7);opacity:.8}100%{transform:scale(1.9);opacity:0}}}'
+'.wxV{position:relative;z-index:3;margin:-22px 4px 0;padding:14px 16px;border-radius:18px;background:#0B101CF2;border:1px solid #2A3448;text-align:start}.wxV:before{content:"";position:absolute;top:-8px;left:50%;margin-left:-8px;width:14px;height:14px;background:#0B101C;border:1px solid #2A3448;border-width:1px 0 0 1px;transform:rotate(45deg)}'
+'.wxV .t{font:600 19px/1.32 var(--disp);color:var(--ink);text-wrap:balance}.wxV .w{margin-top:8px;display:grid;gap:8px;font-size:14px;line-height:1.45}.wxV .w[hidden]{display:none}.wxV .h{font-size:13px;color:var(--mut);margin-top:4px}'
/* the companion on a stock page */
+'.actcard>.wxC{margin:0 -4px 2px 14px!important}.actcard .ws-top .nfoT{margin-inline-end:0}.wxC{float:inline-end;width:104px;height:92px;margin:-4px -6px 2px 8px;position:relative;overflow:hidden;border-radius:18px;background:radial-gradient(circle at 50% 46%,#F4B740 0 33px,#F4B74033 34px,transparent 62px)}.wxC.s-rest,.wxC.s-sleep{background:radial-gradient(circle at 50% 46%,#A97E2C 0 33px,#F4B7401f 34px,transparent 60px)}.wxC.s-blind{background:radial-gradient(circle at 50% 46%,#4A5268 0 33px,transparent 34px)}.wxC.s-sell{background:radial-gradient(circle at 50% 46%,#FF7A66 0 33px,#FF7A6633 34px,transparent 62px)}.wxC .wx{position:absolute;left:4px;bottom:-12px;width:96px;height:96px}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function look(x,y){document.querySelectorAll('.wx').forEach(function(s){var r=s.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;var dx=Math.max(-1,Math.min(1,(x-r.left-r.width/2)/(innerWidth*.45))),dy=Math.max(-1,Math.min(1,(y-r.top-r.height*.47)/(innerHeight*.4)));
  var p=s.querySelectorAll('.wxP');if(p[0])p[0].style.transform='translate('+(dx*11).toFixed(1)+'px,'+(dy*6).toFixed(1)+'px)';if(p[1])p[1].style.transform='translate('+(-dx*11).toFixed(1)+'px,'+(dy*6).toFixed(1)+'px)'})}
if(!calm){var tk=0;['pointermove','pointerdown'].forEach(function(n){document.addEventListener(n,function(e){if(tk)return;tk=requestAnimationFrame(function(){tk=0;look(e.clientX,e.clientY)})},{passive:true})});
 setInterval(function(){if(document.hidden)return;var a=document.querySelectorAll('.wx');a.forEach(function(s){s.classList.add('blink');setTimeout(function(){s.classList.remove('blink')},150)});if(Math.random()<.45)a.forEach(function(s){s.classList.add('twitch');setTimeout(function(){s.classList.remove('twitch')},420)})},4300)}
/* tap = the wolf explains itself; a second tap closes it */
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-wolf]');if(!b)return;var c=b.closest('#mnStrip'),w=c&&c.querySelector('.wxV .w'),h=c&&c.querySelector('.wxV .h');if(!w)return;var o=w.hidden;w.hidden=!o;window.WXOPEN=o;c.querySelectorAll('[data-wolf]').forEach(function(q){q.setAttribute('aria-expanded',o)});if(h)h.textContent=o?'Tap to close':'Tap me: why?'});
window.wtWolf={face:face,look:look};
})();
