
"""Phase 3 router, using UNVOX's authenticated user, database and Geniffy helpers."""
import json
from backend import geniffy_dna as cloud
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

Module = Literal['vision','echo','voice','motion','clarity','read','lifeline','bridge']
Language = Literal['en-IN','bn-IN','hi-IN']
Barrier = Literal['vision','hearing','speech','motor','cognitive','reading','emergency','sharing']
INTENTS = {'see':'vision','hear':'echo','express':'voice','operate':'motion','focus':'clarity','read':'read','emergency':'lifeline','share':'bridge'}
BARRIER_MODULE = dict(zip(('vision','hearing','speech','motor','cognitive','reading','emergency','sharing'),INTENTS.values()))
class Profile(BaseModel):
    language: Language = 'en-IN'
    text_size: Literal['normal','large','extra-large'] = 'normal'
    contrast: bool = False
    simple_font: bool = False
    scan_ms: Literal[1200,2000,3000] = 2000
    preferred: Module = 'voice'
    auto_apply: bool = False
    memory: bool = False
class Confirmation(BaseModel):
    confirm: Literal[True]
class Plan(BaseModel):
    intent: Literal['see','hear','express','operate','focus','read','emergency','share','preferred']
class BarrierIn(BaseModel):
    category: Barrier


def make_router(current_user, db, remember, recall):
    router = APIRouter(prefix='/api/unvox/ace', tags=['UNVOX ACE'])
    def ensure(con):
        con.execute('CREATE TABLE IF NOT EXISTS unvox_access_dna (user_id INTEGER PRIMARY KEY, profile TEXT NOT NULL)')
        con.execute('CREATE TABLE IF NOT EXISTS unvox_ace_barriers (user_id INTEGER NOT NULL, category TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,category))')
    def load(uid):
        with db() as con:
            ensure(con)
            row = con.execute('SELECT profile FROM unvox_access_dna WHERE user_id=?',(uid,)).fetchone()
        return Profile(**json.loads(row[0])) if row else None
    def dump(p):
        return p.model_dump() if hasattr(p,'model_dump') else p.dict()
    def mem_status(uid,p):
        if not p or not p.memory:return {'status':'disabled','briefing':''}
        try:
            b=recall(uid,'Recall my confirmed UNVOX Access DNA preferences and communication accessibility preferences. Identify current preferences and uncertainty; do not interpret or execute commands.')
            return {'status':'recalled','briefing':str(b)[:6000]}
        except Exception:
            return {'status':'unavailable','briefing':''}
    @router.get('/profile')
    def get_profile(user=Depends(current_user)):
        p=load(user['id']);return {'exists':p is not None,'profile':dump(p or Profile())}
    def store(uid,p):
        with db() as con:
            ensure(con)
            con.execute('INSERT INTO unvox_access_dna(user_id,profile) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET profile=excluded.profile',(uid,json.dumps(dump(p))))

    @router.put('/profile')
    def save_profile(p:Profile,user=Depends(current_user)):
        uid=user['id']
        with cloud.lock(uid):
            store(uid, p)
            data=dump(p)
            sync={'status':'disabled'}
            if p.memory:
                try:
                    key=cloud.source_key(db, uid, create=True)
                    sid=cloud.write(uid,key,data)
                    sync={'status':'saved','source_id':sid}
                except cloud.ProviderError as exc:
                    sync={'status':'unavailable','reason':str(exc)}
            return {'profile':data,'memory':sync}

    def remote(uid):
        key=cloud.source_key(db,uid)
        if not key:
            raise HTTPException(404,'No linked Geniffy profile. Save once with Geniffy enabled to create one.')
        try:
            return cloud.read(uid,key,Profile)
        except cloud.ProviderError as exc:
            raise HTTPException(503,'Cannot verify the Geniffy profile ('+str(exc)+'). Local settings unchanged.') from None

    @router.post('/profile/check')
    def check_cloud(user=Depends(current_user)):
        uid=user['id']
        with cloud.lock(uid):
            p=remote(uid)
            local=load(uid)
            if p is None:
                return {'status':'absent'}
            if not local:
                return {'status':'available'}
            return {'status':'matched' if cloud.encode(dump(p))==cloud.encode(dump(local)) else 'different'}

    @router.post('/profile/restore')
    def restore_cloud(body:Confirmation,user=Depends(current_user)):
        uid=user['id']
        with cloud.lock(uid):
            p=remote(uid)
            if p is None:
                raise HTTPException(404,'No linked profile found on Geniffy. Local settings unchanged.')
            store(uid,p)
            return {'profile':dump(p),'memory':{'status':'restored'}}

    @router.delete('/profile/geniffy')
    def remove_cloud(body:Confirmation,user=Depends(current_user)):
        uid=user['id']
        with cloud.lock(uid):
            key=cloud.source_key(db,uid)
            if not key:
                raise HTTPException(404,'No linked profile. Older notes were not removed.')
            try:
                removed=cloud.remove(uid,key)
            except cloud.ProviderError as exc:
                raise HTTPException(503,'Deletion unconfirmed ('+str(exc)+'). Check Geniffy before retrying. Local settings unchanged.') from None
            p=load(uid)
            if p:
                p.memory=False
                store(uid,p)
            return {'status':'deleted' if removed else 'absent','profile':dump(p) if p else None}
    @router.post('/plan')
    def plan(body:Plan,user=Depends(current_user)):
        p=load(user['id']); pref=p or Profile()
        target=pref.preferred if body.intent=='preferred' else INTENTS[body.intent]
        # Never override a specific request using retrieved memory, nor run a module automatically.
        reason='Your confirmed preferred workspace.' if body.intent=='preferred' and p else ('Default communication workspace; save Access DNA to personalize.' if body.intent=='preferred' else 'Matches the task you selected.')
        return {'module':target,'reason':reason,'memory':mem_status(user['id'],p),'profile':dump(pref),'saved_profile':p is not None}
    @router.get('/barriers')
    def barriers(user=Depends(current_user)):
        with db() as con:
            ensure(con)
            rows=con.execute('SELECT category,count FROM unvox_ace_barriers WHERE user_id=? ORDER BY count DESC,category',(user['id'],)).fetchall()
        return {'patterns':[{'category':r[0],'count':r[1],'module':BARRIER_MODULE.get(r[0],'voice')} for r in rows]}
    @router.post('/barriers')
    def report(body:BarrierIn,user=Depends(current_user)):
        with db() as con:
            ensure(con)
            con.execute('INSERT INTO unvox_ace_barriers(user_id,category,count) VALUES (?,?,1) ON CONFLICT(user_id,category) DO UPDATE SET count=count+1',(user['id'],body.category))
        return barriers(user)
    @router.delete('/profile')
    def clear(user=Depends(current_user)):
        with cloud.lock(user['id']), db() as con:
            ensure(con)
            con.execute('DELETE FROM unvox_access_dna WHERE user_id=?',(user['id'],))
            con.execute('DELETE FROM unvox_ace_barriers WHERE user_id=?',(user['id'],))
        return {'cleared':True,'notice':'Local Access DNA and barrier history cleared. Geniffy is unchanged. The account keeps a recovery link for the synced profile.'}
    return router
