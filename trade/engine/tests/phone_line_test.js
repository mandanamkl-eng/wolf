// What a locked phone shows (owner, 29 Dec 2026): one short line, then "Not financial advice", on every kind of alert, with the right stop price.   node phone_line_test.js
const fs=require('fs'),vm=require('vm'),path=require('path');let P=0,F=0;const ok=(c,m)=>{if(c)P++;else{F++;console.log('FAIL',m)}};
async function show(m,cfg={},st=200,ok2=true){const H={},out=[],store={cfg:JSON.stringify(cfg),dev:'{"t":"x"}'};class R{constructor(b){this.b=b}async json(){return JSON.parse(this.b)}clone(){return this}}
 const c={match:async k=>store[k]?new R(store[k]):null,put:async()=>0},self={addEventListener:(k,f)=>H[k]=f,registration:{showNotification:async(t,o)=>out.push([t,o.body])}};
 const x=vm.createContext({self,caches:{open:async()=>c},Response:R,URL,AbortController,setTimeout,clearTimeout,Intl,Date,JSON,fetch:async()=>{if(!st)throw Error('no answer');return {status:st,ok:st===200,json:async()=>({ok:ok2,id:1})}},location:{origin:'x'}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../sw.js'),'utf8'),x);let p;H.push({data:{json:()=>m},waitUntil:q=>p=q});await p;return out[0]}
(async()=>{const D='\nNot financial advice. Every trade has risk; figures are estimates.',N='\nNot financial advice';
 const T=[
  ['Hermes',{kind:'buy',title:'x',body:"KO reached this rule's buy point, ~70.2. A look, not a buy call. You decide · target 71.5 · stop 66"+D},"KO reached this rule's buy point, ~70.2 · target 71.5 · stop 66"],
  ['Swing',{kind:'buy',title:'x',body:"KO reached this rule's buy point, ~70.00. A look, not a buy call. You decide.\nThis rule is not proven.\n🛑 Stop-loss: 56.00 (-20%). Sell if"+D},"KO reached this rule's buy point, ~70.00 · stop 56.00"],
  ['no stop',{kind:'buy',title:'x',body:"SPY reached WOLF 90's buy point, ~610.2 (part 2 of 4). A look, not a buy call. You decide.\n🛑 Safety stop: none. In the test it was down 12% to 24%"+D},"SPY reached WOLF 90's buy point, ~610.2 (part 2 of 4)"],
  ['sell',{kind:'sell',title:'x',body:'Sell KO now ~71\nWhy: x\nWOLF counted from 69. Result about +2.1% after costs'+D},'Sell now · result +2.1%'],
  ['Swing sale',{kind:'sell',title:'x',body:'Sell KO when the US market opens next (~71.00)\nWhy: the bounce is over\nWOLF counted from 69. Result about +2.1% after costs'+D},'Sell when New York opens · result +2.1%'],
  ['evening sale',{kind:'sell',title:'Sell KO when New York opens',body:'The time to sell has come. Sell at the next open, 15:30 Oslo time on most days.'+D},'Sell when New York opens'],
  ['stop after the close',{kind:'sell',title:'x',body:'KO fell to the stop-loss (56.00). If you set a stop order at your broker, look there if it has sold. If not, sell when the US market opens next.\nWOLF counted from 70. Result about -20.2% after costs'+D},'Sell when New York opens · result -20.2%'],
  ['turn',{kind:'look',title:'x',body:'Momentum just turned up on 4-hour, daily was already rising.\nYellow line now: 4h −0.9σ.'},'Momentum just turned up on 4-hour, daily was already rising.'],
  ['reminder',{kind:'rem',title:'x',body:'If yes, WOLF reminds you when to sell. Tap to answer.'},'If yes, WOLF reminds you when to sell.']];
 for(const [n,m,w] of T){const [,b]=await show(m);ok(b===w+N,n+': '+JSON.stringify(b))}
 const [,l]=await show({kind:'look',title:'x',body:'word '.repeat(60)});ok(l.endsWith('…'+N)&&l.length<=90+N.length,'a long line is cut, the last line never: '+l.length);
 ok((await show(T[0][1],{priv:true})).join('|')==='🐺 WOLF Trade|New alert. Open WOLF to see it.'+N,'private lock screen');ok((await show({title:'x'}))[1]==='Not financial advice','no text');
 for(const st of [0,503,401,403]){const r=await show(T[0][1],{},st,false);ok(r&&r[1].endsWith(N)&&r[1].split(N).length===2,'gate answers '+st+': '+JSON.stringify(r))}
 console.log(`phone line: ${P} passed, ${F} failed`);process.exit(F?1:0)})();
