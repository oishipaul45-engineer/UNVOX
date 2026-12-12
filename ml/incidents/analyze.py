"""Explainable incident similarity baseline. Relatedness is NOT proven causation."""
import argparse
import json
from pathlib import Path
from itertools import combinations

ROOT=Path(__file__).resolve().parent

def analyze(incidents, threshold=.34, semantic=False):
    texts=[f"{r['category']}: {r['description']}" for r in incidents]
    if semantic:
        from sentence_transformers import SentenceTransformer
        from sklearn.metrics.pairwise import cosine_similarity
        model=SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')
        vectors=model.encode(texts,normalize_embeddings=True)
        similarities=cosine_similarity(vectors)
        method='sentence-transformer pretrained embeddings'
    else:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
        v=TfidfVectorizer(ngram_range=(1,2),analyzer='char_wb',min_df=1,sublinear_tf=True).fit_transform(texts)
        similarities=cosine_similarity(v)
        method='character ngram TF-IDF baseline'
    links=[]
    for i,j in combinations(range(len(incidents)),2):
        a,b=incidents[i],incidents[j]
        # We don't merge unrelated locations merely because their descriptions look similar.
        same_location=a['location'].strip().casefold()==b['location'].strip().casefold()
        same_category=a['category'].strip().casefold()==b['category'].strip().casefold()
        if same_location and same_category and float(similarities[i,j]) >= threshold:
            links.append({'source':a['id'],'target':b['id'],'similarity':round(float(similarities[i,j]),3),'evidence':['same recorded location','same report category','similar incident language'],'verified_cause':False})
    return {'method':method,'threshold':threshold,'incidents':len(incidents),'links':links,'notice':'Similarity identifies possible relationships; it does not establish cause.'}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--input',type=Path,default=ROOT/'sample_incidents.json')
    p.add_argument('--semantic',action='store_true',help='Use downloaded pretrained MiniLM model (optional)')
    p.add_argument('--threshold',type=float,default=.34)
    args=p.parse_args()
    if not 0 <= args.threshold <= 1:p.error('threshold must be 0..1')
    incidents=json.loads(args.input.read_text(encoding='utf-8'))
    if not isinstance(incidents,list) or not incidents:p.error('input must be a nonempty JSON list')
    for r in incidents:
        if not all(isinstance(r.get(k),str) and r[k].strip() for k in ('id','category','description','location')):
            p.error('each incident needs nonempty string id, category, description and location')
    print(json.dumps(analyze(incidents,args.threshold,args.semantic),indent=2,ensure_ascii=False))
if __name__=='__main__':main()
