#!/usr/bin/env node
// The page allows only its own scripts (scorecard row 16): files of this folder, TradingView, and the few scripts written inside index.html, each named by its
// fingerprint (sha256). After EVERY change inside index.html, the BUILD line too:   node trade/tools/csp.js          writes the new fingerprints into the first line
// Is the page right?                                                              node trade/tools/csp.js --check  ends with 1 when they are old (then the app would stay empty)
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const bodies=h=>{const o=[],re=/<script\b([^>]*)>/g;let m;while(m=re.exec(h)){const e=h.indexOf('</script>',re.lastIndex);if(e<0)break;if(!/\bsrc\s*=/.test(m[1]))o.push(h.slice(re.lastIndex,e));re.lastIndex=e+9}return o};
const stamp=h=>{const q=[...new Set(bodies(h.replace(/\r\n?/g,'\n')).map(b=>"'sha256-"+crypto.createHash('sha256').update(b).digest('base64')+"'"))].join(' ');return h.replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src 'self')[^;"]*;/,(m,a)=>a+' '+q+' https://*.tradingview.com;')};
module.exports={stamp,bodies};
if(require.main===module){const f=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'../index.html')),h=fs.readFileSync(f,'utf8'),n=stamp(h);
  if(process.argv.includes('--check')){if(n!==h){console.error('index.html was changed: run  node trade/tools/csp.js  and commit again');process.exit(1)}console.log('fingerprints: right')}
  else if(n!==h){fs.writeFileSync(f,n);console.log('fingerprints: written')}else console.log('fingerprints: already right')}
