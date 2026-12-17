"""Local preflight; never print credential values. Run from project root."""
from pathlib import Path
import subprocess, sys, shutil, urllib.request, json, re
root=Path(__file__).resolve().parent.parent
failed=[]
def mark(ok,name):
    print(('PASS ' if ok else 'CHECK ')+name)
    if not ok:failed.append(name)
def git(*args):
    return subprocess.run(['git','-C',str(root),*args],capture_output=True,text=True)
if shutil.which('git') and git('rev-parse','--is-inside-work-tree').returncode==0:
    tracked=git('ls-files').stdout.splitlines()
    sensitive=[p for p in tracked if (Path(p).name=='.env' or Path(p).name.startswith('.env.')) and not Path(p).name.endswith(('.example','.sample','.template'))]
    mark(not sensitive,'No tracked .env secret files (filenames only check)')
    mark(git('check-ignore','-q','.env').returncode==0,'Root .env ignored by Git')
else:mark(False,'Git repository not available for credential file check')
for path in [root/'.env',root/'frontend/.env',root/'frontend/.env.local',root/'frontend/.env.production']:
    if path.is_file():
        names=re.findall(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=',path.read_text(encoding='utf-8-sig',errors='replace'),re.M)
        mark(not any(n.startswith('VITE_') and any(x in n for x in ('KEY','SECRET','PASSWORD','TOKEN')) for n in names),'No sensitive-looking VITE_ variables in '+str(path.relative_to(root)))
for rel in ['frontend/public/unvox-offline.html','frontend/public/unvox-phase4-sw.js','frontend/public/unvox-phase4.webmanifest','frontend/public/unvox-live/phase4.js']:
    mark((root/rel).is_file(),rel+' exists')
try:
    with urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=4) as r: data=json.load(r)
    mark(data.get('ok') is True,'Local backend health')
    print('INFO Geniffy configured:',bool(data.get('geniffy_configured')),'(not live verification)')
except Exception:mark(False,'Backend health at 127.0.0.1:8000 (start backend if needed)')
if '--build' in sys.argv:
    cmd=['cmd','/d','/c','npm.cmd','run','build'] if sys.platform=='win32' else ['npm','run','build']
    try:mark(subprocess.run(cmd,cwd=root/'frontend').returncode==0,'Frontend production build')
    except OSError:mark(False,'npm available')
print('Manual checks: actual camera/microphone, local speech voices, screen reader, live Geniffy recall, Gemini, PWA install, authorized emergency delivery, HTTPS and persistent database.')
print('Preflight is not a security audit. Do not push secrets or private test data.')
sys.exit(bool(failed))
