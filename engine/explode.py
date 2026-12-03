# keep yesterday's reports: data/sNN.json -> engine/out/<T>.json
import json, os, glob
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out'); os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(H, '..', 'data', 's*.json')):
    for t, d in json.load(open(f, encoding='utf-8')).items():
        json.dump(d, open(os.path.join(OUT, t + '.json'), 'w'), ensure_ascii=False)
print(len(os.listdir(OUT)), 'kept')
