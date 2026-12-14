# -*- coding: utf-8 -*-
"""Plain company names for the app (Today card shows name + symbol).  python trade/engine/names.py
Source: engine/cik.json (SEC company tickers file, already in the repo). ETFs and coins get fixed plain names;
SPY / QQQ are labelled as ETFs, never as the index level they track."""
import json, os, re
R = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(R, '..', '..')
cik = json.load(open(os.path.join(ROOT, 'engine', 'cik.json')))
syms = set()
for f in ('symbols.txt', 'm4_symbols.txt', 'ai_symbols.txt'):
    p = os.path.join(R, f)
    if os.path.exists(p): syms |= {x.strip().replace('-USD', '').replace('^', '') for x in open(p) if x.strip() and not x.startswith('#')}
try: syms |= set(json.load(open(os.path.join(R, '..', 'data', 'm4.json'))).get('open', {}))
except Exception: pass
FIX = {'SPY': 'SPDR S&P 500 ETF', 'QQQ': 'Invesco QQQ (Nasdaq-100) ETF', 'IWM': 'iShares Russell 2000 ETF', 'DIA': 'SPDR Dow Jones ETF', 'GLD': 'SPDR Gold ETF',
       'SMH': 'VanEck Semiconductor ETF', 'ARKK': 'ARK Innovation ETF', 'SOXL': 'Direxion Semiconductor Bull 3x ETF', 'TQQQ': 'ProShares UltraPro QQQ 3x ETF', 'IBIT': 'iShares Bitcoin Trust ETF',
       'BTC': 'Bitcoin', 'ETH': 'Ether', 'SOL': 'Solana', 'XRP': 'XRP', 'ADA': 'Cardano', 'DOGE': 'Dogecoin', 'BNB': 'BNB', 'AVAX': 'Avalanche', 'LINK': 'Chainlink', 'LTC': 'Litecoin',
       'SUI': 'Sui', 'DOT': 'Polkadot', 'TRX': 'TRON', 'BCH': 'Bitcoin Cash', 'XLM': 'Stellar', 'NEAR': 'NEAR Protocol', 'AAVE': 'Aave', 'ALGO': 'Algorand', 'APT': 'Aptos', 'ARB': 'Arbitrum', 'ATOM': 'Cosmos'}
def nice(n):
    if n.upper() != n: return n
    w = [x.capitalize() if len(x) > 3 or x in ('INC', 'CORP', 'CO', 'LTD', 'PLC') else x for x in n.split()]
    s = ' '.join(w); return re.sub(r'\b(Inc|Corp|Co|Ltd|Plc)\b\.?', lambda m: m.group(1) + ('.' if m.group(1) in ('Inc', 'Co', 'Ltd') else ''), s)
out = {}
for s in sorted(syms):
    k = s.replace('.', '-')
    if s in FIX: out[s] = FIX[s]
    elif k in cik: out[s] = nice(cik[k][1])
json.dump(out, open(os.path.join(R, '..', 'data', 'names.json'), 'w'), separators=(',', ':'), ensure_ascii=False, sort_keys=True)
print('names', len(out), 'of', len(syms))
