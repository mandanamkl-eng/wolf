// Dates and numbers in words, made once and used again (29 Dec 2026, scorecard row 34). The browser builds a whole new formatter for every
// date.toLocaleString(…) call; the first screen makes thousands of them, about a fifth of all its work on a slow phone. The same language and
// options now share one formatter. The text is letter for letter the same: whatever is not plainly the same goes to the browser's own way.
(()=>{'use strict';
const D=new Map(),Nf=new Map(),DF=Intl.DateTimeFormat,NF=Intl.NumberFormat,MAX=300;
const key=(l,o)=>{if(l!==undefined&&typeof l!=='string')return null;if(o===undefined)return l+'|';if(!o||typeof o!=='object')return null;let k=l+'|';for(const x in o){const v=o[x];if(v!==null&&typeof v==='object'||typeof v==='function')return null;k+=x+':'+typeof v+v+','}return k};
const get=(M,C,l,o)=>{const k=key(l,o);if(k===null)return new C(l,o);let f=M.get(k);if(!f){if(M.size>=MAX)M.clear();M.set(k,f=new C(l,o))}return f};
const DAY=['weekday','year','month','day'],TIME=['dayPeriod','hour','minute','second','fractionalSecondDigits'],has=(o,a)=>a.some(x=>o[x]!==undefined);
const put=(P,n,C,M,can)=>{const was=P[n];Object.defineProperty(P,n,{configurable:true,writable:true,enumerable:false,value:function(l,o){try{if(can(this,o)){const f=get(M,C,l,o);return f.format(this)}}catch(e){}return was.call(this,l,o)}})};
// options without a date (or time) part, or with dateStyle/timeStyle, get extra defaults from the browser: those stay with it
const date=need=>(d,o)=>d instanceof Date&&!isNaN(d)&&!!o&&typeof o==='object'&&!('dateStyle' in o)&&!('timeStyle' in o)&&has(o,need);
put(Date.prototype,'toLocaleString',DF,D,date([...DAY,...TIME]));put(Date.prototype,'toLocaleDateString',DF,D,date(DAY));put(Date.prototype,'toLocaleTimeString',DF,D,date(TIME));
put(Number.prototype,'toLocaleString',NF,Nf,n=>typeof n==='number'||n instanceof Number);
// new Intl.DateTimeFormat(…) written out in the code: the same shared one (a formatter cannot be changed, so sharing is safe)
// it is made at its first use, not when the app starts: seven of them at the start held a slow phone for 60 ms
const TZ=new Set(['Europe/Oslo','America/New_York','UTC']),lazy=(l,o)=>{const c={...o};let f=null;const g=()=>f||(f=get(D,DF,l,c)),x=Object.create(DF.prototype);for(const n of ['formatToParts','resolvedOptions','formatRange','formatRangeToParts'])Object.defineProperty(x,n,{value:(...a)=>g()[n](...a)});Object.defineProperty(x,'format',{value:d=>g().format(d)});return x};
Intl.DateTimeFormat=new Proxy(DF,{construct:(T,a,N)=>a.length&&a.length<3&&(N===Intl.DateTimeFormat||N===T)&&a[1]?typeof a[0]==='string'&&/^en-(US|GB|CA)$/.test(a[0])&&TZ.has(a[1].timeZone)?lazy(a[0],a[1]):get(D,DF,a[0],a[1]):Reflect.construct(T,a,N===Intl.DateTimeFormat?T:N)});
})();
