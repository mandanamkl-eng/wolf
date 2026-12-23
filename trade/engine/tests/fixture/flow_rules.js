// Buy-flow fixture (23 Dec 2026). The owner decided that only rules which clearly beat "buying on any day" may say BUY NOW; WOLF Swing and WOLF Crypto became
// "take a look". Most browser tests check the mechanics of a buy (card, stop, order ticket, alert tap, update) and use a Swing or coin signal as their example.
// For those tests the harness marks Swing and Crypto as passing INSIDE THE TEST COPY of the page and of claims.json. The app file itself has no switch for this.
// Only the tests named in fixture/flow_gate_tests.txt get this copy; every other test runs on the untouched page (judge, 23 Dec 2026).
const KEYS=['swing','crypto','4h'];
exports.html=h=>{const m=h.match(/const CLM0=(\{.*?\})(?=;|,RISKC)/s);if(!m)throw new Error('flow_rules: CLM0 not found');const C=JSON.parse(m[1]);
  KEYS.forEach(k=>{if(!C[k])throw new Error('flow_rules: no '+k);C[k].buy=true;C[k].why=null});return h.replace(m[1],()=>JSON.stringify(C))};
exports.claims=s=>{try{const c=JSON.parse(s);KEYS.forEach(k=>{if(c.models&&c.models[k]){c.models[k].buy=true;c.models[k].why=null}});return JSON.stringify(c)}catch(e){return s}};
