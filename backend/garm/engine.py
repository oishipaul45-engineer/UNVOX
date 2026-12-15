from __future__ import annotations
from functools import lru_cache
from pathlib import Path
import json, math, re, time, unicodedata, hashlib
from collections import Counter

DATA = json.loads(Path(__file__).with_name('data.json').read_text(encoding='utf-8'))
# Conservative routing cue, not a clinical diagnosis. False positives are possible.
SAFETY = re.compile(r'\b(ambulance|unconscious|choking|chest pain|cannot breathe|can.t breathe|struggling to breathe|bleeding heavily|collapsed|fire|stroke|immediate danger|immediate physical danger|serious injury|fallen and cannot get up|fell and cannot get up)\b', re.I)

def features(text):
    text = unicodedata.normalize("NFC", text.casefold())
    clean = "".join(c if unicodedata.category(c)[0] in "LMN" else " " for c in text)
    words = clean.split()
    word = Counter(('w', w) for w in words)
    word.update(('w', a+' '+b) for a,b in zip(words,words[1:]))
    char = Counter()
    for w in words:
        padded = ' '+w+' '
        for n in (3,4,5):
            if len(padded)<n:
                if n==3: char[('c',padded)]+=1
                break
            char.update(('c',padded[i:i+n]) for i in range(len(padded)-n+1))
    return word,char

class TextModel:
    """Sparse TF-IDF and regularized multinomial logistic regression, stdlib only."""
    def __init__(self, texts, labels):
        self.classes = sorted(set(labels))
        n = len(texts)
        raw = [features(t) for t in texts]
        df = Counter(f for groups in raw for group in groups for f in group)
        self.ids = {f:i for i,f in enumerate(sorted(df))}
        self.idf = {f:math.log((1+n)/(1+d))+1 for f,d in df.items()}
        x = [self.vectorize(r) for r in raw]
        targets = [self.classes.index(label) for label in labels]
        k,m = len(self.classes),len(self.ids)
        self.weights = [[0.0]*m for _ in range(k)]
        self.bias = [0.0]*k
        # Full-batch cross-entropy gradient, L2 penalty equivalent to C=4.
        rate, penalty = 2.0, 1/(4*n)
        for _ in range(160):
            grad = [[0.0]*m for _ in range(k)]
            gb = [0.0]*k
            for row, target in zip(x,targets):
                probs = self.prob(row)
                for j in range(k):
                    err = probs[j] - (j==target)
                    gb[j] += err
                    gj = grad[j]
                    for i,v in row: gj[i] += err*v
            for j in range(k):
                w,g = self.weights[j],grad[j]
                self.bias[j] -= rate*gb[j]/n
                for i in range(m): w[i] -= rate*(g[i]/n+penalty*w[i])

    def vectorize(self, groups):
        out=[]
        for group in groups:
            row = [(self.ids[f], (1+math.log(c))*self.idf[f]) for f,c in group.items() if f in self.ids]
            norm = math.sqrt(sum(v*v for _,v in row)) or 1
            out.extend((i,v/norm) for i,v in row)
        return out

    def prob(self, row):
        logits = [b+sum(w[i]*v for i,v in row) for w,b in zip(self.weights,self.bias)]
        peak=max(logits)
        exps=[math.exp(v-peak) for v in logits]
        total=sum(exps)
        return [v/total for v in exps]

    def predict_one(self, text):
        probs = self.prob(self.vectorize(features(text)))
        i=max(range(len(probs)),key=probs.__getitem__)
        return self.classes[i],probs[i]

def script_group(text):
    bn = sum('\u0980' <= c <= '\u09ff' for c in text)
    hi = sum('\u0900' <= c <= '\u097f' for c in text)
    return ('bn' if bn >= hi else 'hi') if bn or hi else 'latin'

GROUPS = {'bn': ('bn',), 'hi': ('hi',), 'latin': ('hinglish','banglish')}
MODEL_FILE = Path(__file__).with_name('weights.json')
DATA_HASH = hashlib.sha256(Path(__file__).with_name('data.json').read_bytes()).hexdigest()

@lru_cache(maxsize=6)
def train(task, group):
    x,y=[],[]
    for label,samples in DATA[task].items():
        rows = list(samples) if group=='latin' else []
        for lang in GROUPS[group]: rows.extend(DATA['multilingual'][lang][label])
        x.extend(rows); y.extend([label]*len(rows))
    return TextModel(x,y)

@lru_cache(maxsize=1)
def load_weights():
    data=json.loads(MODEL_FILE.read_text(encoding='utf-8'))
    if data['dataset_sha256'] != DATA_HASH: raise ValueError('GARM weights do not match dataset; retrain first')
    return data['models']

@lru_cache(maxsize=6)
def fit(task, group='latin'):
    if not MODEL_FILE.exists(): return train(task, group)
    row=load_weights()[group+'/'+task]
    model=TextModel.__new__(TextModel)
    model.classes=row['classes']; keys=[tuple(k) for k in row['features']]
    model.ids={k:i for i,k in enumerate(keys)}
    model.idf=dict(zip(keys,row['idf'])); model.weights=row['weights']; model.bias=row['bias']
    return model

def export_weights():
    models={}
    for group in GROUPS:
        for task in ('intent','urgency'):
            m=train(task,group); keys=sorted(m.ids,key=m.ids.get)
            models[group+'/'+task]={'classes':m.classes,'features':keys,'idf':[m.idf[k] for k in keys],'weights':m.weights,'bias':m.bias}
    MODEL_FILE.write_text(json.dumps({'dataset_sha256':DATA_HASH,'models':models},ensure_ascii=False,separators=(',',':')),encoding='utf-8')

MULTI_SAFETY = re.compile(r'অ্যাম্বুলেন্স|অজ্ঞান|শ্বাস নিতে পারছি না|শ্বাসকষ্ট|বুকে (?:প্রচণ্ড|তীব্র) ব্যথা|রক্তপাত|আগুন লেগেছে|প্রাণের ঝুঁকি|एम्बुलेंस|एंबुलेंस|बेहोश|सांस नहीं|साँस नहीं|सांस लेने में तकलीफ|सीने में तेज दर्द|खून बह|आग लगी|जान का खतरा|saans (?:nahi|nahin)|saans lene mein dikkat|behosh|seene mein tez dard|khoon beh|aag lagi|jaan ka khatra|shash nite (?:parchi na|oshubidha)|ogyan|buke (?:khub|prochondo) betha|rokto ber|agun lege|praner jhuki',re.I)

def classify(text):
    text = text.strip()
    if not text:
        raise ValueError('Request must not be empty')
    out = {}
    group=script_group(text)
    out['script_group']=group
    for task in ('intent', 'urgency'):
        model = fit(task,group)
        label, score = model.predict_one(text)
        out[task] = label
        out[task + '_score'] = round(score, 4)
    safety = bool(SAFETY.search(text) or MULTI_SAFETY.search(text)) or out['urgency'] == 'emergency'
    out['safety_review'] = safety
    out['needs_confirmation'] = True  # experimental predictions are suggestions only
    out['suggested_channel'] = 'emergency_services_review' if safety else 'community_relay'
    if safety:
        out['guidance'] = 'If anyone is in immediate danger, contact emergency services (112 in India). Do not wait for a community responder.'
    return out

def distance_m(lat1, lon1, lat2, lon2):
    a, b = math.radians(lat1), math.radians(lat2)
    dlat, dlon = b-a, math.radians(lon2-lon1)
    h = math.sin(dlat/2)**2 + math.cos(a)*math.cos(b)*math.sin(dlon/2)**2
    return 6371000 * 2 * math.asin(math.sqrt(min(1, max(0, h))))

def rank(point, helpers, intent, radius=1000, now=None):
    """Pure function. Helpers must come from trusted server records, not client claims."""
    now = time.time() if now is None else now
    if radius not in (1000, 1500):
        raise ValueError('Radius must be 1000 or 1500 metres')
    results = []
    for h in helpers:
        if not (h['consent'] and h['available'] and h['subscribed']):
            continue
        age = now - h['seen_at']
        if not 0 <= age <= 600 or h['accuracy_m'] > 500:
            continue
        d = distance_m(point['lat'], point['lon'], h['lat'], h['lon'])
        if d + h['accuracy_m'] + point['accuracy_m'] > radius:
            continue
        skill = intent in h.get('skills', [])
        # Transparent heuristic, not a trained response probability.
        score = .7*(1-d/radius) + .2*int(skill) + .1*(1-age/600)
        results.append({'helper_id':h['helper_id'], 'distance_m':round(d), 'score':round(score,4), 'skill_match':skill})
    return sorted(results,key=lambda h:(-h['score'], h['helper_id']))

def evaluate():
    sets={'english': DATA['evaluation'], **DATA['multilingual_evaluation']}
    result={'dataset_type':'author-written synthetic held-out examples; not independent real-world validation', 'by_language':{}}
    for lang,rows in sets.items():
        group=lang if lang in ('bn','hi') else 'latin'
        summary={'evaluation_examples':len(rows)}
        for task,idx in [('intent',1),('urgency',2)]:
            model=fit(task,group); truth=[r[idx] for r in rows]; pred=[model.predict_one(r[0])[0] for r in rows]
            scores=[]
            for label in sorted(set(truth)|set(pred)):
                tp=sum(t==p==label for t,p in zip(truth,pred)); fp=sum(p==label and t!=label for t,p in zip(truth,pred)); fn=sum(t==label and p!=label for t,p in zip(truth,pred))
                scores.append(2*tp/(2*tp+fp+fn) if 2*tp+fp+fn else 0)
            summary[task]={'correct':sum(t==p for t,p in zip(truth,pred)), 'accuracy':round(sum(t==p for t,p in zip(truth,pred))/len(truth),4),'macro_f1':round(sum(scores)/len(scores),4)}
        result['by_language'][lang]=summary
    return result

if __name__ == '__main__':
    import sys
    if '--train' in sys.argv: export_weights()
    print(json.dumps(evaluate(),indent=2))
