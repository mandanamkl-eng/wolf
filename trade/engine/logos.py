"""Round logos in trade/logos/ (23 Dec 2026, owner: the coin / company sign beside every name). Sources, both CC0: npm cryptocurrency-icons (coins) and simple-icons (companies). The signs remain
trademarks of their owners and only name the company. Only symbols checked by hand are listed: same-name traps are left out (Stryker, Lucid, Circle, Render, Monster are other firms there).
Run:  python3 logos.py <node_modules>     prints the list for LGS in trade/index.html"""
import json, os, re, sys
N = sys.argv[1]; O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'logos')
COIN = 'BTC ETH SOL XRP ADA DOGE BNB AVAX LINK LTC DOT TRX BCH XLM ICP FIL ETC AAVE UNI ATOM ALGO'.split()
CO = dict(SUI='sui', NEAR='near', HBAR='hedera', OP='optimism', POL='polygon', NVDA='nvidia', TSLA='tesla', AVGO='broadcom', META='meta', PLTR='palantir', INTC='intel', DELL='dell', SNOW='snowflake', NET='cloudflare', STX='seagate', V='visa', MA='mastercard', AAPL='apple',
 ABBV='abbvie', NFLX='netflix', PANW='paloaltonetworks', SHOP='shopify', UBER='uber', RBLX='roblox', DUOL='duolingo', RDDT='reddit', SPOT='spotify', NKE='nike', SBUX='starbucks', BA='boeing', GS='goldmansachs', PYPL='paypal', ABNB='airbnb', DDOG='datadog', MDB='mongodb', MRK='merck',
 INTU='intuit', OKTA='okta', TEAM='atlassian', HUBS='hubspot', PATH='uipath', GTLB='gitlab', KO='cocacola', MCD='mcdonalds', AXP='americanexpress', CSCO='cisco', ACN='accenture', CAT='caterpillar', GE='generalelectric', FDX='fedex', F='ford', TGT='target', BIDU='baidu', SONY='sony',
 TM='toyota', SAP='sap', SHEL='shell', UAL='unitedairlines', AAL='americanairlines', TTWO='taketwointeractivesoftware', EBAY='ebay', PINS='pinterest', LYFT='lyft', DASH='doordash', NOK='nokia', ADSK='autodesk', FTNT='fortinet', NTAP='netapp', STM='stmicroelectronics', RACE='ferrari',
 GOOGL='google', AMD='amd', QCOM='qualcomm', ARM='arm', COIN='coinbase', HOOD='robinhood', ROKU='roku', NU='nubank', ZM='zoom', U='unity', NXPI='nxp', T='atandt', VZ='verizon', DE='johndeere', UPS='ups', GM='generalmotors', BKNG='bookingdotcom', BABA='alibabadotcom', SNAP='snapchat',
 ERIC='ericsson', BAC='bankofamerica', WFC='wellsfargo', SMCI='supermicro', EA='ea', SPCX='spacex', MSTR='microstrategy', QBTS='dwavesystems')
D = json.load(open(N + '/simple-icons/data/simple-icons.json')); done = []
def slug(i):
    t = i['title'].lower()
    for a, b in (('+', 'plus'), ('.', 'dot'), ('&', 'and')): t = t.replace(a, b)
    return i.get('slug') or re.sub('[^a-z0-9]', '', t)
HEX = {slug(i): i['hex'] for i in D}; os.makedirs(O, exist_ok=True)
for t in COIN: open(f'{O}/{t}.svg', 'w').write(open(f'{N}/cryptocurrency-icons/svg/color/{t.lower()}.svg').read()); done.append(t)
for t, k in CO.items():
    p = re.search(r'<path d="([^"]+)"', open(f'{N}/simple-icons/icons/{k}.svg').read()).group(1); h = HEX[k]; r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4)); ink = '#111' if (.299 * r + .587 * g + .114 * b) > 165 else '#fff'
    open(f'{O}/{t}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#{h}"/><path transform="translate(7 7) scale(.75)" fill="{ink}" d="{p}"/></svg>'); done.append(t)
print(len(done), ' '.join(done))
