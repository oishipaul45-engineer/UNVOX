from .engine import classify, rank, evaluate
import json

now = 1000000
p = dict(lat=22.57, lon=88.36, accuracy_m=10)
h = dict(helper_id='near',lat=22.571,lon=88.36,accuracy_m=10,seen_at=now,consent=True,available=True,subscribed=True,skills=['mobility'])
helpers = [h, dict(h,helper_id='outer',lat=22.581),dict(h,helper_id='far',lat=22.59),dict(h,helper_id='no-consent',consent=False),dict(h,helper_id='offline',available=False),dict(h,helper_id='stale',seen_at=now-601),dict(h,helper_id='no-push',subscribed=False)]
assert [r['helper_id'] for r in rank(p,helpers,'mobility',1000,now)] == ['near']
assert [r['helper_id'] for r in rank(p,helpers,'mobility',1500,now)] == ['near','outer']
assert classify('Someone is unconscious')['safety_review']
assert classify('Please locate an accessible lift for my wheelchair')['intent']=='mobility'
print('PASS: proximity, expansion, consent, availability, subscription, freshness, safety cue and intent smoke tests')
print(json.dumps(evaluate(),indent=2))
