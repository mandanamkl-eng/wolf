// proof that cross_check_test.js can turn red: one planted fault per limit, each must be found under the name of its limit.   node -r ./_offline.js cross_check_plants.js [index.html] [number of one plant]
const fs=require('fs'),os=require('os'),path=require('path'),{spawnSync}=require('child_process');const H=fs.readFileSync(process.argv[2]||WOLF_INDEX,'utf8'),one=+process.argv[3]||0;
const PL=[
 ['1 direction','the estimate turns round for daily charts',"up:Math.abs(r)<5e-4?null:r>0,d:q.d","up:Math.abs(r)<5e-4?null:f==='1d'?r<0:r>0,d:q.d"],
 ['2 dates','the Wave forecast stands two candles later',"k:v.kind,d:Q[i].d})","k:v.kind,d:new Date(+Q[i].d+2*TFM[f]*6e4)})"],
 ['3 one date, one price','the 4h card adds 0.1%',"const g=rows[i].grow,px=P[i],","const g=rows[i].grow,px=P[i]*(f==='4h'?1.001:1),"],
 ['4 usual move','the six timeframes are counted six times again',"const Y=[...new Set(N.values())].sort(","for(const n of new Set(N.values()))n.u*=6;const Y=[...new Set(N.values())].sort("],
 ['5 R1 / S1','the prices no longer look at the lines',"n.hi=Math.min(n.hi,srStep(u,R.up,O.px));n.lo=Math.min(n.lo,srStep(-u,R.dn,O.px))",""],
 ['6 order','a row says growth start / decline start although its price stands on the wrong side',"kind=real?(g?'g':'d')","kind=real||f==='1h'?(g?'g':'d')"],
 ['7 a 1% move','every turn steps back from its line again (the multiplied move of 159a05e)',"n.hi=Math.min(n.hi,srStep(u,R.up,O.px))","n.hi=Math.min(n.hi,srStep(u,R.up,O.px),3*Math.abs(Math.log((R.r||O.px*2)/O.px)))"],
 ['8 start price','each phone starts from its own tick',"&&!far(s.px))return s}","&&!far(s.px)&&0)return s}"],
 ['9 empty or impossible','a price is missing on 1h charts',"return {...v,own:v.px,px,","return {...v,own:v.px,px:f==='1h'&&i===2?NaN:px,"],
 ['10 range','the range is three times too narrow',"{lo:g.lo,hi:g.hi,say:","{lo:O.px*Math.exp(Math.log(g.lo/O.px)/3),hi:O.px*Math.exp(Math.log(g.hi/O.px)/3),say:"]];
let bad=0;PL.forEach(([lim,what,a,b],i)=>{if(one&&one!==i+1)return;if(H.split(a).length!==2){bad++;console.log(`NOT PLANTED ${i+1} ${lim}: the code is not there once`);return}
 const f=path.join(os.tmpdir(),`wolf_plant_${process.pid}_${i+1}.html`);fs.writeFileSync(f,H.split(a).join(b));const r=spawnSync(process.execPath,['-r','./_offline.js','cross_check_test.js',f],{cwd:__dirname,encoding:'utf8',maxBuffer:1e8}),red=(r.stdout||'').split('\n').filter(l=>/^FAIL/.test(l));fs.unlinkSync(f);
 const hit=red.some(l=>l.startsWith('FAIL '+lim+':'))&&r.status!==0;if(!hit)bad++;console.log(`${hit?'found    ':'NOT FOUND'} ${i+1}. ${what}\n   red: ${red.map(l=>l.slice(5,70)).join(' ; ')||'nothing'}`)});
console.log(bad?`${bad} planted faults were not found`:'every planted fault was found under its own limit');process.exit(bad?1:0);
