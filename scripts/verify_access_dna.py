"""Run from SENTRA: .venv/Scripts/python.exe -m scripts.verify_access_dna --live
Sends synthetic settings to random test spaces only. No user database is opened.
"""
import asyncio
import json
import os
import secrets
import sqlite3
import sys
import tempfile

from contextlib import contextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from backend import geniffy_dna as cloud
from backend.unvox_ace import make_router

ROOT = Path(__file__).resolve().parents[1]


def expect(condition, label):
    if not condition:
        raise RuntimeError(label)


async def exercise(uid, other, db):
    # Fresh in-process API instances simulate new sessions, using a temporary DB.
    def session(identity):
        def auth():
            return {'id':identity}
        def unused(*args):
            raise RuntimeError('Unexpected service call')
        app = FastAPI()
        app.include_router(make_router(auth,db,unused,unused))

        async def send(method='GET', suffix='', data=None, expected=200):
            body = json.dumps(data).encode() if data is not None else b''
            path = '/api/unvox/ace/profile' + suffix
            messages=[]
            async def receive():
                return {'type':'http.request','body':body,'more_body':False}
            async def record(message):
                messages.append(message)
            await app({'type':'http','asgi':{'version':'3.0'},'http_version':'1.1',
                       'method':method,'scheme':'http','path':path,'raw_path':path.encode(),
                       'query_string':b'','headers':[(b'content-type',b'application/json')],
                       'server':('localhost',80),'client':('127.0.0.1',1),'root_path':''},
                      receive,record)
            result=json.loads(b''.join(m.get('body',b'') for m in messages))
            status=messages[0]['status']
            expect(status==expected,'UNVOX HTTP '+str(status)+' on '+method+' '+suffix)
            return result
        return send

    async def verify(api, expected):
        # Allow time for Geniffy to expose the newly written source text.
        for delay in (0,1,2,4,6):
            if delay:
                await asyncio.sleep(delay)
            result=await api('POST','/check')
            if result['status']==expected:
                return
        raise RuntimeError('Read-back did not match: '+result['status'])

    api=session(uid)
    profile=dict(language='bn-IN',text_size='large',contrast=True,simple_font=False,
                 preferred='vision',scan_ms=2000,auto_apply=True,memory=True)
    result=await api('PUT','',profile)
    sync=result['memory']
    expect(sync['status']=='saved','save: '+sync.get('reason','unconfirmed'))
    original=sync['source_id']
    await verify(api,'matched')
    print('PASS  Save and read back the Bengali profile from Geniffy.')
    key=cloud.source_key(db,uid)
    expect(cloud.lookup(other,key) is None,'Cross-space lookup returned a source')
    await session(other)('POST','/restore',{'confirm':True},expected=404)
    print('PASS  A second space cannot read the test profile.')
    await api('DELETE')
    api=session(uid)
    expect(not (await api())['exists'],'Local test profile was not cleared')
    restored=await api('POST','/restore',{'confirm':True})
    expect(restored['profile']==profile,'Cloud restore did not match')
    print('PASS  Restore in a fresh API instance after clearing local test data.')
    profile['language']='hi-IN'
    result=await api('PUT','',profile)
    expect(result['memory'].get('source_id')==original,'Update failed or source identity changed')
    await verify(api,'matched')
    await api('DELETE')
    api=session(uid)
    expect((await api('POST','/restore',{'confirm':True}))['profile']==profile,'Old version returned')
    print('PASS  Update the same source and restore Hindi.')
    result=await api('DELETE','/geniffy',{'confirm':True})
    expect(result['status']=='deleted','Delete not confirmed')
    await verify(api,'absent')
    await api('POST','/restore',{'confirm':True},expected=404)
    profile['memory']=False
    expect((await api())['profile']==profile,'Local profile should remain with sync off')
    print('PASS  Delete only the linked Geniffy source. Restore now fails as expected.')


def main():
    if sys.argv[1:]!=['--live']:
        print('No request made. Use --live for an isolated Geniffy test with synthetic settings.')
        return 2
    load_dotenv(ROOT/'.env')
    if not os.environ.get('GENIFFY_API_KEY','').strip():
        print('BLOCKED  No backend Geniffy key found. Keep keys private.')
        return 2
    with tempfile.TemporaryDirectory() as folder:
        @contextmanager
        def db():
            con=sqlite3.connect(Path(folder)/'temporary.sqlite3')
            try:
                with con:
                    yield con
            finally:
                con.close()
        uid=secrets.randbits(60)+(1<<61)
        other=uid+1
        print('Testing the ACE router with synthetic accounts and the real Geniffy API.')
        ok=False
        try:
            asyncio.run(exercise(uid,other,db))
            ok=True
        except Exception as exc:
            detail=str(exc) if type(exc) in (RuntimeError,cloud.ProviderError) else type(exc).__name__
            print('BLOCKED or FAILED ',detail)
        finally:
            if not ok:
                key=cloud.source_key(db,uid)
                if key:
                    try:
                        cloud.remove(uid,key)
                    except Exception:
                        print('Cleanup unconfirmed. Only synthetic data was sent. Test space: user_'+str(uid)+' / '+key)
        if ok:
            print('All five checks passed. Browser sign-in and real account isolation need a separate UI check.')
        return 0 if ok else 1


if __name__=='__main__':
    sys.exit(main())
