// RSI 14 (Wilder) and MACD 12-26-9 written from their textbook definitions, on purpose with other code than the app, to check the app's numbers against.
// EMA: starts with the simple average of the first n values, then weight 2/(n+1). RSI: first average = mean of the first 14 changes, then (13 x old + new) / 14.
const ema=(x,n)=>{const f=x.findIndex(v=>v!=null),out=x.map(()=>null);if(f<0||x.length<f+n)return out;out[f+n-1]=x.slice(f,f+n).reduce((a,b)=>a+b)/n;for(let i=f+n;i<x.length;i++)out[i]=x[i]*2/(n+1)+out[i-1]*(1-2/(n+1));return out};
exports.observedIndicators=c=>{const d=c.slice(1).map((v,i)=>v-c[i]),rsi=c.map(()=>null);let g,l;for(let i=14;i<c.length;i++){const w=d.slice(i-14,i);
  if(i===14){g=w.filter(v=>v>0).reduce((a,b)=>a+b,0)/14;l=-w.filter(v=>v<0).reduce((a,b)=>a+b,0)/14}else{const v=d[i-1];g=(13*g+Math.max(v,0))/14;l=(13*l+Math.max(-v,0))/14}
  rsi[i]=l===0?(g===0?50:100):100-100/(1+g/l)}
  const a=ema(c,12),b=ema(c,26),macd=a.map((v,i)=>v!=null&&b[i]!=null?v-b[i]:null);return {rsi,macd,signal:ema(macd,9)}};
