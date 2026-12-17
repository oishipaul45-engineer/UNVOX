"""Opt-in coarse community reports, distinct-account aggregation, withdrawal."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import math
CATEGORIES={'Missing ramp','Broken lift','Inaccessible entrance','Unsafe crossing','Inaccessible transport'}
class Report(BaseModel):
    category:str=Field(max_length=60)
    lat:float=Field(ge=-90,lt=90,allow_inf_nan=False)
    lon:float=Field(ge=-180,lt=180,allow_inf_nan=False)
    consent:bool=False

def install(db,current_user):
    router=APIRouter(prefix='/api/causezero')
    with db() as con:
        con.execute('CREATE TABLE IF NOT EXISTS causezero_reports (user_id INTEGER NOT NULL, lat_cell INTEGER NOT NULL, lon_cell INTEGER NOT NULL, category TEXT NOT NULL, PRIMARY KEY(user_id,lat_cell,lon_cell,category))')
    @router.post('/report')
    def report(body:Report,user=Depends(current_user)):
        if not body.consent:raise HTTPException(400,'Explicit publication consent required.')
        if body.category not in CATEGORIES:raise HTTPException(400,'Choose a supported barrier.')
        lat,lon=math.floor(body.lat*100),math.floor(body.lon*100)
        with db() as con:
            con.execute('INSERT OR IGNORE INTO causezero_reports VALUES (?,?,?,?)',(user['id'],lat,lon,body.category))
        return {'saved':True,'note':'Only a coarse grid cell and category are retained. Public counts require at least three distinct accounts.'}
    @router.get('/map')
    def map_data():
        with db() as con:
            rows=con.execute('SELECT lat_cell,lon_cell,category,COUNT(*) AS n FROM causezero_reports GROUP BY lat_cell,lon_cell,category HAVING COUNT(*)>=3 ORDER BY n DESC,lat_cell,lon_cell,category LIMIT 500').fetchall()
        return {'cells':[{'lat':round((r[0]+.5)/100,3),'lon':round((r[1]+.5)/100,3),'category':r[2],'reports':'3–5' if r[3]<6 else '6–10' if r[3]<11 else '11+'} for r in rows], 'minimum_accounts':3,'note':'Approximate areas, unverified community observations, not exact barriers or accessible-route certification.'}
    @router.delete('/mine')
    def withdraw(user=Depends(current_user)):
        with db() as con:con.execute('DELETE FROM causezero_reports WHERE user_id=?',(user['id'],))
        return {'withdrawn':True}
    return router
