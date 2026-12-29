/* Magnifier (owner, 22 Dec 2026): for weak eyes and dense screens. Hold a finger still for 0.6 s on any number, word or chart: it is shown large on the
   half of the screen the finger does not cover. Slide the finger to read what is next to it. It stays 4 s after the finger is lifted, or until the next tap.
   Reads what is already on the page and changes nothing. A normal tap, scroll, pinch or chart drag works as before.
   The button "Aa" in the header (29 Dec 2026) switches reading on: then every tap enlarges what it touches, in one large bar at the top, and opens nothing. */
(function(){
'use strict';
var HOLD=600,STAY=4000,Z=2.6,t0=0,x0=0,y0=0,x=0,y=0,id=null,on=false,box=null,src=null,copy=null,bye=0,mute=0,H=document.documentElement;
var READ=false,bar=null;var st=document.createElement('style');st.textContent='html.lnz,html.lnz *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}'
+'#lens{position:fixed;left:10px;right:10px;max-width:560px;margin:0 auto;z-index:2147480000;background:var(--card);color:var(--ink);border:2px solid var(--acc);border-radius:22px;box-shadow:0 18px 50px #000a;padding:14px 16px;pointer-events:none;overflow:hidden;max-height:46vh;box-sizing:border-box}'
+'#lens.t{top:calc(10px + env(safe-area-inset-top))}#lens.b{bottom:calc(14px + env(safe-area-inset-bottom))}#lens svg.lzC{display:block;width:100%;height:170px;border-radius:14px;background:var(--bg2);margin-bottom:10px}'
+'#lens .lzT{font-weight:700;line-height:1.25;font-variant-numeric:tabular-nums;white-space:pre-line;overflow-wrap:anywhere}#lens .lzS{font-size:19px;line-height:1.35;margin-top:4px;color:var(--ink)}'
+'@media (prefers-reduced-motion:no-preference){#lens{animation:lzI .14s ease-out}@keyframes lzI{from{opacity:0;transform:scale(.96)}}}';document.head.appendChild(st);
var skip=function(e){return !e||!e.closest||!!e.closest('input,textarea,select,[contenteditable],#lens,#wgL')};
function chartOf(e){var s=e&&e.closest&&e.closest('svg');if(!s)return null;for(var p=s.parentElement&&s.parentElement.closest('svg');p;p=p.parentElement&&p.parentElement.closest('svg'))s=p;var r=s.getBoundingClientRect();return s.viewBox&&s.viewBox.baseVal&&s.viewBox.baseVal.width&&r.width>150&&r.height>90&&s.querySelector('text')?s:null}
/* the smallest complete piece of text under the finger: one number with its own label, not half a card */
function words(e){if(!e)return '';
  /* the finger on an empty place of a card: the nearest line of text, never the whole card */
  if(e.children.length&&(e.innerText||'').length>70){var n=null,d0=1e9,w=document.createTreeWalker(e,4),k=0,q;while((q=w.nextNode())&&k++<600){if(!q.data.trim())continue;var a=document.createRange();a.selectNodeContents(q);var c=a.getBoundingClientRect();if(!c.width||c.bottom<0||c.top>innerHeight)continue;var d=Math.hypot(Math.max(c.left-x,0,x-c.right)*.3,Math.max(c.top-y,0,y-c.bottom));if(d<d0){d0=d;n=q.parentElement}}if(n&&d0<40)e=n;else return ''}
  var g=function(n){return (n.innerText||'').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim()},b=g(e);if(e.closest('svg'))e=e.closest('svg').parentElement||e,b=g(e);
  for(var p=e.parentElement;p&&p!==document.body&&b.length<24;p=p.parentElement){var q=g(p);if(q.length>70||p.querySelectorAll('button,a').length>1)break;b=q||b}
  return b.length>320?b.slice(0,319)+'…':b}
/* on a chart: the label nearest to the finger (support, resistance, last price, axis), otherwise the crosshair text */
/* the reading of the chart: its own row above it, once a finger has set the line */
function read(s){var r=s.previousElementSibling;if(!r||!s.querySelector('g.cx line,g.wcxg line')||!r.matches('.cxR,.wcR'))return '';var q=r.matches('.wcR')?r.firstElementChild:r;return [].map.call(q.children,function(e){return e.textContent.trim()}).filter(Boolean).join('\n')}
function near(s){var best=null,bd=27;s.querySelectorAll('text').forEach(function(t){if(t.closest('g.wcxg,g.cx'))return;var r=t.getBoundingClientRect();if(!r.width)return;var dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),d=Math.hypot(t.dataset.lz?dx*.05:dx,dy);if(t.dataset.lz&&d<13)d-=30;/* a named level wins over the axis number behind it */if(d<bd){bd=d;best=t}});
  if(best){var w=(best.dataset.lz||best.textContent).trim().replace(/^R (?=[\d.,]+$)/,'Resistance ').replace(/^S (?=[\d.,]+$)/,'Support ');return [w,[best.dataset.lz2,read(s)].filter(Boolean).join('\n')]}
  var c=read(s);return c?[c,'']:['','']}
function size(t){var n=Math.max.apply(null,t.split('\n').map(function(l){return l.length})),k=t.split('\n').length;return t.length>120?22:n<=8&&k<3?56:n<=16&&k<4?42:n<=26&&k<5?32:26}
function esc(s){return String(s).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
function draw(){var e=document.elementFromPoint(x,y);if(src&&!src.isConnected)src=copy=null;var s=src||(skip(e)?null:chartOf(e)),r=s?near(s):[skip(e)?'':words(e),''];
  if(!s&&!r[0])return !!box;
  if(!box){box=document.createElement('div');box.id='lens';box.setAttribute('role','status');box.setAttribute('aria-live','off');((e&&e.closest('#wcFS'))||document.body).appendChild(box)}
  box.className=(READ||y>innerHeight*.5?'t':'b')+(READ?' rd':'');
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
  if(READ&&e.target.closest&&e.target.closest('#lzBar,#lensB'))return;
  if((e.pointerType==='mouse'&&!READ)||skip(e.target))return;id=e.pointerId;x0=x=e.clientX;y0=y=e.clientY;on=false;H.classList.add('lnz');
  t0=setTimeout(function(){t0=0;if(draw()){on=true;try{navigator.vibrate&&navigator.vibrate(12)}catch(q){__quiet(q)}}},READ?180:HOLD)},{passive:true,capture:true});
document.addEventListener('pointermove',function(e){if(e.pointerId!==id)return;x=e.clientX;y=e.clientY;if(on){requestAnimationFrame(function(){requestAnimationFrame(function(){if(on)draw()})});return}if(Math.hypot(x-x0,y-y0)>10)stop()},{passive:true,capture:true});
function up(e){if(e.pointerId!==id)return;var q=t0&&READ&&e.type==='pointerup';stop();if(q&&draw()){on=true}if(on){on=false;mute=Date.now();clearTimeout(bye);if(!READ)bye=setTimeout(shut,STAY)}}
document.addEventListener('pointerup',up,{passive:true,capture:true});document.addEventListener('pointercancel',up,{passive:true,capture:true});
document.addEventListener('touchmove',function(e){if(on&&e.cancelable)e.preventDefault()},{passive:false});
document.addEventListener('scroll',function(e){if(!on&&t0&&e.target===document)stop()},{passive:true,capture:true});
/* the tap that ends a hold must not open or press what was read */
document.addEventListener('click',function(e){if(READ&&e.target.closest&&e.target.closest('#lzBar,#lensB'))return;if(READ||Date.now()-mute<450){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('contextmenu',function(e){if((id!==null||on)&&!skip(e.target))e.preventDefault()},true);
/* reading on and off: the button in the header, "Done" in the bar, or Escape */
function mode(v){READ=!!v;shut();stop();on=false;H.classList.toggle('lzRead',READ);var b=document.getElementById('lensB');if(b)b.setAttribute('aria-pressed',READ);
  if(READ&&!bar){bar=document.createElement('div');bar.id='lzBar';bar.setAttribute('role','status');bar.innerHTML='<span><b>Reading glass is on</b><small>Tap any word, number or chart to see it large.</small></span><button type="button">Done</button>';bar.querySelector('button').onclick=function(){mode(false)};document.body.appendChild(bar)}
  if(!READ&&bar){bar.remove();bar=null}}
document.addEventListener('keydown',function(e){if(READ&&e.key==='Escape')mode(false)});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#lensB'))mode(!READ)});
window.wtLens={mode:mode,on:function(){return READ},open:function(){return !!box},text:function(){return box?[].map.call(box.querySelectorAll('.lzT,.lzS'),function(e){return e.innerText}).filter(Boolean).join('\n'):''},shut:shut};
})();
