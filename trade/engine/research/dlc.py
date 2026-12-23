import yfinance as yf, pickle, sys, logging
logging.getLogger('yfinance').setLevel(logging.CRITICAL)
s=[x for x in open('/home/user/wolf/trade/engine/symbols.txt').read().split() if x.endswith('-USD')]
d=yf.download(s,start='2014-01-01',auto_adjust=True,progress=False,group_by='ticker',threads=8); out={}
for t in set(d.columns.get_level_values(0)):
    x=d[t].dropna(subset=['Close'])
    if len(x)>500: out[t]=x[['Open','High','Low','Close','Volume']].astype('float64')
print(len(out)); pickle.dump(out,open(sys.argv[1],'wb'))
