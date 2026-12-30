/* Magnifier (owner, 22 Dec 2026): for weak eyes and dense screens. Hold a finger still for 0.8 s on any number, word or chart: it is shown large on the
   half of the screen the finger does not cover. Slide the finger to read what is next to it. It stays 4 s after the finger is lifted, or until the next tap.
   Reads what is already on the page and changes nothing. A normal tap, scroll, pinch or chart drag works as before. */
(function(){
'use strict';
var HOLD=800,STAY=4000,Z=2.6,t0=0,x0=0,y0=0,x=0,y=0,id=null,on=false,box=null,src=null,copy=null,bye=0,mute=0,H=document.documentElement;
var st=document.createElement('style');st.textContent='html.lnz,html.lnz *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}'
+'#lens{position:fixed;left:10px;right:10px;max-width:560px;margin:0 auto;z-index:2147480000;background:var(--card);color:var(--ink);border:2px solid var(--acc);border-radius:22px;box-shadow:0 18px 50px #000a;padding:14px 16px;pointer-events:none;overflow:hidden;max-height:46vh;box-sizing:border-box}'
+'#lens.t{top:calc(10px + env(safe-area-inset-top))}#lens.b{bottom:calc(14px + env(safe-area-inset-bottom))}#lens svg.lzC{display:block;width:100%;height:170px;border-radius:14px;background:var(--bg2);margin-bottom:10px}'
+'#lens .lzT{font-weight:700;line-height:1.25;font-variant-numeric:tabular-nums;white-space:pre-line;overflow-wrap:anywhere}#lens .lzS{font-size:19px;line-height:1.35;margin-top:4px;color:var(--ink)}'
+'@media (prefers-reduced-motion:no-preference){#lens{animation:lzI .14s ease-out}@keyframes lzI{from{opacity:0;transform:scale(.96)}}}';document.head.appendChild(st);
var skip=function(e){return !e||!e.closest||!!e.closest('input,textarea,select,[contenteditable],#lens,#wgL')};
function chartOf(e){var s=e&&e.closest&&e.closest('svg');if(!s)return null;for(var p=s.parentElement&&s.parentElement.closest('svg');p;p=p.parentElement&&p.parentElement.closest('svg'))s=p;var r=s.getBoundingClientRect();return s.viewBox&&s.viewBox.baseVal&&s.viewBox.baseVal.width&&r.width>150&&r.height>90&&s.querySelector('text')?s:null}
/* the smallest complete piece of text under the finger: one number with its own label, not half a card */
function words(e){if(!e)return '';var g=function(n){return (n.innerText||'').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim()},b=g(e);if(e.closest('svg'))e=e.closest('svg').parentElement||e,b=g(e);
  for(var p=e.parentElement;p&&p!==document.body&&b.length<24;p=p.parentElement){var q=g(p);if(q.length>70||p.querySelectorAll('button,a').length>1)break;b=q||b}
  return b.length>320?b.slice(0,319)+'…':b}
/* on a chart: the label nearest to the finger (support, resistance, last price, axis), otherwise the crosshair text */
function near(s){var best=null,bd=27;s.querySelectorAll('text').forEach(function(t){if(t.closest('g.wcxg,g.cx'))return;var r=t.getBoundingClientRect();if(!r.width)return;var dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),d=Math.hypot(t.dataset.lz?dx*.05:dx,dy);if(t.dataset.lz&&d<13)d-=30;/* a named level wins over the axis number behind it */if(d<bd){bd=d;best=t}});
  if(best){var w=(best.dataset.lz||best.textContent).trim().replace(/^R (?=[\d.,]+$)/,'Resistance ').replace(/^S (?=[\d.,]+$)/,'Support ');return [w,best.dataset.lz2||'']}
  var c=[].map.call(s.querySelectorAll('g.wcxg text,g.cx text'),function(t){return t.textContent.trim()}).filter(Boolean);return c.length?[c.join('\n'),'']:['','']}
function size(t){var n=Math.max.apply(null,t.split('\n').map(function(l){return l.length})),k=t.split('\n').length;return t.length>120?22:n<=8&&k<3?56:n<=16&&k<4?42:n<=26&&k<5?32:26}
function esc(s){return String(s).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
function draw(){var e=document.elementFromPoint(x,y);if(src&&!src.isConnected)src=copy=null;var s=src||(skip(e)?null:chartOf(e)),r=s?near(s):[skip(e)?'':words(e),''];
  if(!s&&!r[0])return !!box;
  if(!box){box=document.createElement('div');box.id='lens';box.setAttribute('role','status');box.setAttribute('aria-live','off');((e&&e.closest('#wcFS'))||document.body).appendChild(box)}
  box.className=y>innerHeight*.5?'t':'b';
  if(s&&!copy){src=s;copy=s.cloneNode(true);[].slice.call(copy.attributes).forEach(function(a){if(!/^viewBox$/i.test(a.name))copy.removeAttribute(a.name)});copy.setAttribute('class','lzC');copy.setAttribute('aria-hidden','true');copy.setAttribute('preserveAspectRatio','xMidYMid slice');box.innerHTML='<div class="lzT"></div><div class="lzS"></div>';box.insertBefore(copy,box.firstChild)}
  if(!s&&!box.querySelector('.lzT'))box.innerHTML='<div class="lzT"></div><div class="lzS"></div>';
  if(copy){var b=src.getBoundingClientRect(),v=src.viewBox.baseVal,k=v.width/b.width,w=(box.clientWidth-32)/Z*k,h=170/Z*k,cx=v.x+(x-b.left)*k,cy=v.y+(y-b.top)*k;
    cx=Math.max(v.x+w/2,Math.min(v.x+v.width-w/2,cx));cy=Math.max(v.y+h/2,Math.min(v.y+v.height-h/2,cy));copy.setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].map(function(q){return q.toFixed(2)}).join(' '));
    ['g.wcxg','g.cx'].forEach(function(q){var a=src.querySelector(q),c=copy.querySelector(q);if(a&&c&&c.innerHTML!==a.innerHTML)c.innerHTML=a.innerHTML})}
  if(r[0]){var T=box.querySelector('.lzT');T.style.fontSize=size(r[0])+'px';T.innerHTML=esc(r[0]);box.querySelector('.lzS').innerHTML=esc(r[1])}else if(copy){box.querySelector('.lzT').innerHTML='';box.querySelector('.lzS').innerHTML=''}
  return true}
function shut(){clearTimeout(bye);if(box)box.remove();box=src=copy=null}
function stop(){clearTimeout(t0);t0=0;id=null;H.classList.remove('lnz')}
document.addEventListener('pointerdown',function(e){if(box)shut();if(id!==null){stop();on=false;return}
  /* A fresh deliberate tap is not the synthesized click of the previous hold. */
  mute=0;
  if(e.pointerType==='mouse'||skip(e.target))return;id=e.pointerId;x0=x=e.clientX;y0=y=e.clientY;on=false;H.classList.add('lnz');
  t0=setTimeout(function(){t0=0;if(draw()){on=true;try{navigator.vibrate&&navigator.vibrate(12)}catch(q){}}},HOLD)},{passive:true,capture:true});
document.addEventListener('pointermove',function(e){if(e.pointerId!==id)return;x=e.clientX;y=e.clientY;if(on){requestAnimationFrame(function(){if(on)draw()});return}if(Math.hypot(x-x0,y-y0)>10)stop()},{passive:true,capture:true});
function up(e){if(e.pointerId!==id)return;stop();if(on){on=false;mute=Date.now();clearTimeout(bye);bye=setTimeout(shut,STAY)}}
document.addEventListener('pointerup',up,{passive:true,capture:true});document.addEventListener('pointercancel',up,{passive:true,capture:true});
document.addEventListener('touchmove',function(e){if(on&&e.cancelable)e.preventDefault()},{passive:false});
document.addEventListener('scroll',function(e){if(!on&&t0&&e.target===document)stop()},{passive:true,capture:true});
/* the tap that ends a hold must not open or press what was read */
document.addEventListener('click',function(e){if(Date.now()-mute<450){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('contextmenu',function(e){if((id!==null||on)&&!skip(e.target))e.preventDefault()},true);
window.wtLens={open:function(){return !!box},text:function(){return box?[].map.call(box.querySelectorAll('.lzT,.lzS'),function(e){return e.innerText}).filter(Boolean).join('\n'):''},shut:shut};
})();
