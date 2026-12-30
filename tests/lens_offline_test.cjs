// Isolated function-level regression with fake DOM and clock. No browser or network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const handlers={},timers=new Map();let now=10000,seq=0;
const textNode=()=>({style:{},innerHTML:'',innerText:''});
const box=()=>{const T=textNode(),S=textNode();let html='';return {style:{},setAttribute(){},remove(){},querySelector(q){return q==='.lzT'?T:q==='.lzS'?S:null},querySelectorAll(){return[T,S]},set innerHTML(v){html=v},get innerHTML(){return html}}};
const source={children:[],innerText:'Price 108.42',closest(){return null},parentElement:null};
const document={documentElement:{classList:{add(){},remove(){}}},head:{appendChild(){}},body:{appendChild(){}},createElement(n){return n==='div'?box():{style:{},textContent:''}},elementFromPoint(){return source},addEventListener(n,f){(handlers[n]??=[]).push(f)}};
const ctx={document,window:{},navigator:{},innerHeight:844,Date:{now:()=>now},setTimeout:(f,dt)=>{const i=++seq;timers.set(i,{f,at:now+dt});return i},clearTimeout:i=>timers.delete(i),requestAnimationFrame:f=>f()};vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),ctx);
function step(dt){const until=now+dt;while(true){const a=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!a||a[1].at>until)break;timers.delete(a[0]);now=a[1].at;a[1].f()}now=until}
const emit=(name,e)=>{for(const f of handlers[name]||[])f(e)};const ptr=()=>({target:source,pointerType:'touch',pointerId:1,clientX:100,clientY:120});function click(){let cancelled=false;emit('click',{target:source,preventDefault(){cancelled=true},stopImmediatePropagation(){}});return cancelled}
emit('pointerdown',ptr());step(900);assert(ctx.window.wtLens.open(),'lens opens after hold');emit('pointerup',ptr());assert(click(),'synthesized long-hold click suppressed');step(50);emit('pointerdown',ptr());step(50);emit('pointerup',ptr());assert.equal(click(),false,'next intentional tap must not be suppressed');assert.equal(ctx.window.wtLens.open(),false,'new tap closes lens');console.log('PASS: long hold click suppressed; distinct quick tap allowed; lens closes. VM simulation only.');
