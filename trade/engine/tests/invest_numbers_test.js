// Every test number the Invest page (root index.html) shows must be a number that was counted and stored (engine/retest_*.json).
// Run: node invest_numbers_test.js [../../../index.html]
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'../../..');
const page=fs.readFileSync(process.argv[2]&&!/trade\/index|^\.\.\/\.\.\/index/.test(process.argv[2])?process.argv[2]:path.join(R,'index.html'),'utf8');
const J=f=>JSON.parse(fs.readFileSync(path.join(R,'engine',f),'utf8'));
const V=J('retest_value.json'),D=J('retest_dip.json').rules,Q=J('retest_rare.json').rules,C=J('retest_coin_steps.json');
let ok=0,bad=0;const t=(n,c)=>{c?ok++:(bad++,console.log('FAIL',n))};
const src=page.split('\n').filter(l=>/const TESTS=|Object\.entries\(\{"bargain|const TESTS_QUICK=/.test(l)).map(l=>l.replace(/^.*?(?=const TESTS_)/,'')).join('\n');
const [T,TQ]=new Function(src+';return [TESTS,TESTS_QUICK]')();
const eq=(n,a,b)=>t(`${n}: page ${JSON.stringify(a)}, count ${JSON.stringify(b)}`,JSON.stringify(a)===JSON.stringify(b));
for(const k of Object.keys(V.invest))for(const [y,z] of[["r1","1y"],["r3","3y"]])for(const f of['n','median','win'])eq(`value ${k} ${y} ${f}`,T.invest[k][y][f],V.invest[k][z][f]);
for(const [k,c] of[['below_200w_and_-50pct','wk200'],['-60pct_and_365d_after_ATH','late60'],['any_month','all']])for(const [y,z] of[['r1','1y'],['r2','2y']])for(const f of['n','median','win'])eq(`coin ${k} ${y} ${f}`,T.crypto[k][y][f],V.crypto[c].every_month[z][f]);
eq('quick',[TQ.n,TQ.win,TQ.mean,TQ.pop_win],[D.all.cost_02.n,D.all.cost_02.win,D.all.cost_02.avg,D.popular.cost_02.win]);
for(const [k,q] of[['step','ladder'],['swing','swing'],['panic','panic']])eq(k,['n','median','mean','win','worst'].map(f=>T[k].all[f]),['n','median','avg02','win02','worst'].map(f=>Q[q][f]));
// the sentences, in both languages (Persian digits read as digits)
const lat=page.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٬/g,',').replace(/٪/g,'%').replace(/٫/g,'.');
const N=n=>n.toLocaleString('en-US'),B=V.invest['bargain<=0.75V'],A=V.invest.all_months,c2=k=>V.crypto[k].every_month['2y'];
const line=k=>lat.split('\n').filter(l=>l.startsWith(` ${k}:`)),has=(k,...w)=>{const L=line(k);t(`${k} in two languages`,L.length===2);L.forEach((l,i)=>{const s=l.split(k==='cv'?",early:":'\n')[0];w.forEach(x=>t(`${k} ${i?'fa':'en'}: ${x}`,s.includes(String(x))))})};
has('m_invest',V.stocks,`+${B["1y"].median}%`,`+${B["3y"].median}%`,`${Math.round(B["1y"].win)}%`,`${Math.round(B["3y"].win)}%`,`+${A["1y"].median}%`,`+${A["3y"].median}%`);
has('cv',`+${c2('wk200').median}%`,`${c2('wk200').win}%`);
has('m_step',N(D.all.cost_02.n),`${D.all.cost_02.win}%`,`+${D.all.cost_02.avg}%`,`${Q.ladder.win02}%`,'+5.5%',`${Math.round(Q.ladder_any.win02)}%`);t('ladder average rounds to 5.5',Q.ladder.avg02.toFixed(1)==='5.5');
has('m_swing',`${Q.swing.win02}%`,`+${Q.swing.avg02}%`);t('swing loses at 0.5% cost',Q.swing.avg05<0);
has('m_panic',`${Q.panic.win02}%`,`+${Q.panic.avg02}%`,Q.panic.days);
has('m_crypto',`+${c2('wk200').median}%`,`${c2('wk200').win}%`,`+${c2('all').median}%`,`${c2('all').win}%`,`+${c2('late60').median}%`,`${c2('late60').win}%`,`${C.steps.win}%`,C.steps.n);
const pop=lat.split('\n').find(l=>l.includes('The popular list was picked today'));
for(const x of[N(D.popular.cost_02.n),`${D.popular.cost_02.win}%`,`+${D.popular.cost_02.avg}%`,N(D.all.cost_02.n)])t(`popular line, twice: ${x}`,pop.split(x).length>=3);
t('both lose at 1% cost',D.popular.cost_10.avg<0&&D.all.cost_10.avg<0);
t('three coin steps',lat.includes(`After 2 years ${C.steps.win}% made money, middle result −${-C.steps.median}%. Buying on any day: ${C.any_day.win}% and +${C.any_day.median}%`));
t('one-year sentence of the plan, two languages',lat.split(`+${B["1y"].median}%`).length>=6&&lat.includes(`(+${B["1y"].median}% vs +${A["1y"].median}% in 1 year`));
const K=J('retest_coin_trade.json');for(const x of[`${K.coins} coins, ${K.all.n} trades: ${Math.round(K.all.cost_20.win)}% won, but −${-K.all.cost_20.avg}% average`,`${K.coins} کوین، ${K.all.n} معامله: ${Math.round(K.all.cost_20.win)}% برد، ولی میانگین −${-K.all.cost_20.avg}%`])t('coin trade card: '+x,lat.includes(x));
for(const x of['76% win','76% برد','88% win','18,937','3,127','+16.5%','+13.6%','73–79%','73 تا 79%','196%','73.6%','71.4%','660 ','503 S&P'])t(`old number gone: ${x}`,!lat.replace(/const TESTS=.*/,'').includes(x));
t('coin rule mark uses the stored average',lat.includes(`const COIN_TEST={avg:${K.all.cost_20.avg}};`));t('worst coin trade, two languages',lat.split(`−${-K.all.worst}%`).length===3);
t('old counts are labelled',(page.match(/old test, not repeated|Old test \(3 Dec 2026\), not repeated|Old test, not repeated/g)||[]).length===3&&(page.match(/آزمون قدیمی(، | \(۳ دسامبر ۲۰۲۶\)، )تکرار نشده/g)||[]).length===3);
console.log(`invest numbers: ${ok} passed, ${bad} failed`);process.exit(bad?1:0);
