"""Safely add the trained gesture model endpoint to an existing UNVOX project."""
from pathlib import Path
from datetime import datetime
import shutil, subprocess, sys

ROOT = Path.cwd()
PACKAGE = Path(__file__).resolve().parent
MAIN = ROOT / 'backend/main.py'
API = ROOT / 'backend/unvox_gesture_api.py'
STUDIO = ROOT / 'frontend/src/unvox-gesture.js'
MODEL = ROOT / 'ml/gesture/models/gesture_knn.npz'
APP = ROOT / 'frontend/src/unvox-live.js'
CSS = ROOT / 'frontend/public/unvox-live/style.css'

required = [MAIN, STUDIO, MODEL, APP, CSS, PACKAGE/'backend/unvox_gesture_api.py']
missing = [str(p) for p in required if not p.exists()]
if missing:
    raise SystemExit('STOP: Missing expected UNVOX files; no changes made:\n'+'\n'.join(missing))

main = MAIN.read_text(encoding='utf-8')
studio = STUDIO.read_text(encoding='utf-8')
if "from backend.unvox_gesture_api import make_router" in main:
    print('Already installed in backend. Nothing changed.')
    sys.exit(0)

# Refuse code edits against unfamiliar or changed source.
anchors = [
    'function features(points) {',
    "const STORE = 'unvox_gesture_training_v1';",
    "const personalized=output.landmarks?.[0] ? classify(features(output.landmarks[0]),samples) : null;",
    "const guess=personalized||preset;",
    "get('#unvox-camera-start').onclick=async()=>{",
    'const loop=(time)=>{',
    'if(guess && consecutive>=4){setSuggestion(guess);',
    "const get = sel => container.querySelector(sel);",
    "const use=get('#unvox-use');",
]
if any(studio.count(a)!=1 for a in anchors):
    raise SystemExit('STOP: Existing gesture JavaScript differs from expected version. No changes made.\nCheck the file or upload it for a targeted patch.')
if "from './unvox-gesture.js'" not in APP.read_text(encoding='utf-8'):
    raise SystemExit('STOP: Gesture Studio is not connected to the current Voice app. No changes made.')
if 'def current_user(' not in main or 'app = FastAPI(' not in main:
    raise SystemExit('STOP: Backend main.py differs from expected structure. No changes made.')

# Original browser features used a slightly different minimum scaling. Normalize identically to Python.
studio_new = studio.replace('Math.max(.025, Math.hypot(points[9].x - wrist.x, points[9].y - wrist.y, points[9].z - wrist.z))',
    'Math.max(1e-5, Math.hypot(points[9].x - wrist.x, points[9].y - wrist.y))')
studio_new = studio_new.replace(
    "const STORE = 'unvox_gesture_training_v1';",
    "const STORE = 'unvox_gesture_training_v1';\nconst PHRASE_MAP = {open_palm:'Please wait', fist:'Stop'};\n")
studio_new = studio_new.replace(
    '<div class="gesture-live" id="unvox-gesture-status" role="status" aria-live="polite">Camera is off</div>',
    '<div class="gesture-live" id="unvox-gesture-status" role="status" aria-live="polite">Camera is off</div><label class="hint"><input type="checkbox" id="unvox-use-python-model"> Use my Python-trained gesture model (sends 63 hand coordinates to local backend)</label>')
studio_new = studio_new.replace(
    'let lastResult=null, lastSeen=0;',
    "let lastResult=null, lastSeen=0;\n let backendSuggestion=null,backendPending=false,lastBackendCall=0;\n let alive=true;")
studio_new = studio_new.replace(
    "get('#unvox-camera-start').onclick=async()=>{",
    """const pythonToggle=get('#unvox-use-python-model');
 pythonToggle.onchange=()=>{backendSuggestion=null;candidate='';consecutive=0;setSuggestion(null);status(pythonToggle.checked?'Python model selected. Camera must be on and you must be signed in.':'Local MediaPipe model selected.');};
 async function queryBackend(landmarks) {
  if (backendPending || !alive || !session?.active) return;
  const token=sessionStorage.getItem('sentra_token');
  if(!token){status('Sign in to use the trained backend model',true);return;}
  backendPending=true;
  try{
   const response=await fetch('/api/gesture/predict',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({features:features(landmarks)})
   });
   const data=await response.json();
   if(!response.ok) throw new Error(typeof data.detail==='string'?data.detail:'Prediction failed ('+response.status+')');
   if(!alive || !session?.active || !pythonToggle.checked)return;
   const phrase=PHRASE_MAP[data.label];
   backendSuggestion=data.accepted && phrase ? {phrase,confidence:data.vote,source:'Trained Python kNN'} : null;
   if(backendSuggestion){setSuggestion(backendSuggestion);status('Model predicted '+data.label+'. Review the phrase before using it.');}
   else {setSuggestion(null);status('Uncertain or unsupported gesture; no message suggested.');}
  }catch(error){if(alive)status('Backend gesture model unavailable: '+(error.message||error),true);}
  finally{backendPending=false;}
 }
 get('#unvox-camera-start').onclick=async()=>{""")
studio_new = studio_new.replace(
    "const personalized=output.landmarks?.[0] ? classify(features(output.landmarks[0]),samples) : null;",
    """if(pythonToggle.checked){
      if(output.landmarks?.[0] && time-lastBackendCall>350){lastBackendCall=time;void queryBackend(output.landmarks[0]);}
      else if(!output.landmarks?.length){backendSuggestion=null;setSuggestion(null);}
      return;
     }
     const personalized=output.landmarks?.[0] ? classify(features(output.landmarks[0]),samples) : null;""")
studio_new = studio_new.replace(
    'return () => {if(running?.root===container)stopGestureStudio()};',
    'return () => {alive=false;if(running?.root===container)stopGestureStudio()};')

main_new = main + "\n\n# Trained UNVOX gesture model. Authentication uses the existing user session.\nfrom backend.unvox_gesture_api import make_router\napp.include_router(make_router(current_user))\n"
backup = ROOT / ('UNVOX-model-bridge-backup-'+datetime.now().strftime('%Y%m%d-%H%M%S'))
backup.mkdir(parents=True)
shutil.copy2(MAIN, backup/'main.py')
shutil.copy2(STUDIO, backup/'unvox-gesture.js')
if API.exists():shutil.copy2(API, backup/'unvox_gesture_api.py')
try:
    MAIN.write_text(main_new,encoding='utf-8')
    STUDIO.write_text(studio_new,encoding='utf-8')
    source_api = PACKAGE/'backend/unvox_gesture_api.py'
    if source_api.resolve() != API.resolve():
        shutil.copy2(source_api, API)
    files=[MAIN,API]
    for f in files:
        subprocess.run([sys.executable,'-m','py_compile',str(f)],check=True,capture_output=True,text=True)
    result=subprocess.run(['node','--check',str(STUDIO)],capture_output=True,text=True)
    if result.returncode:raise RuntimeError(result.stderr)
except Exception as exc:
    shutil.copy2(backup/'main.py',MAIN)
    shutil.copy2(backup/'unvox-gesture.js',STUDIO)
    if (backup/'unvox_gesture_api.py').exists():shutil.copy2(backup/'unvox_gesture_api.py',API)
    elif API.exists():API.unlink()
    raise SystemExit(f'Installation checks failed; files restored: {exc}')
print('PASS: Authenticated trained gesture inference endpoint installed')
print('PASS: Browser Gesture Studio connected to local model')
print('PASS: Python and JavaScript syntax validated')
print('BACKUP:',backup)
print('NEXT: Restart FastAPI; test in UNVOX Voice')
