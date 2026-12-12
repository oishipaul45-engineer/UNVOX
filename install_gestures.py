"""Add UNVOX Gesture Studio to the existing live frontend without touching the backend.
Run the script from the SENTRA project root using its Python virtual environment.
"""
from pathlib import Path
from datetime import datetime
import shutil
import subprocess
import sys

root = Path.cwd()
app = root / 'frontend' / 'src' / 'unvox-live.js'
css = root / 'frontend' / 'public' / 'unvox-live' / 'style.css'
module = root / 'frontend' / 'src' / 'unvox-gesture.js'
source_module = Path(__file__).resolve().parent / 'gesture-studio' / 'unvox-gesture.js'
required = [app, css, source_module]
missing = [str(p) for p in required if not p.exists()]
if missing:
    raise SystemExit('Not the expected UNVOX project or missing files. No changes made:\n' + '\n'.join(missing))

orig = app.read_text(encoding='utf-8')
style = css.read_text(encoding='utf-8')
if "from './unvox-gesture.js'" in orig:
    print('Gesture Studio already installed. No changes made.')
    sys.exit(0)

needle_a = "function voice(){"
needle_b = "$('#mode-help').textContent=help[state.mode];"
needle_c = 'function render(){destroyWebGL();stopMic();'
if any(orig.count(x) != 1 for x in [needle_a, needle_b, needle_c]):
    raise SystemExit('UNVOX UI differs from the expected version. No changes made; inspect it before patching.')

patch = orig
patch = "import {mountGestureStudio, stopGestureStudio} from './unvox-gesture.js';\n" + patch
patch = patch.replace(needle_a, 'function voice(){stopGestureStudio();', 1)
patch = patch.replace(needle_b, needle_b + "if(state.mode==='gestures'){const panel=document.createElement('div');panel.id='gesture-studio-host';$('#mode-help').after(panel);mountGestureStudio({container:panel,onApply:phrase=>{state.message=phrase;const input=$('#message');if(input){input.value=phrase;input.focus({preventScroll:true})}}});}", 1)
patch = patch.replace(needle_c, 'function render(){stopGestureStudio();destroyWebGL();stopMic();', 1)
# More accurate description after the camera feature is added.
patch = patch.replace("gestures:'Gesture recognition is a research feature, not yet trained. Use symbols or typing to communicate reliably.'", "gestures:'Camera recognition proposes phrases. Train personal gestures below, then confirm the message before saving it.'")

extra_css = """
/* UNVOX Gesture Studio — isolated from existing page styles */
.gesture-studio{margin:20px 0 27px;padding:clamp(16px,2vw,30px);border-radius:28px;background:linear-gradient(145deg,#092c2e,#0b1e22);border:1px solid #a6e3db60}
.gesture-heading{display:flex;justify-content:space-between;align-items:start;gap:16px;flex-wrap:wrap}
.gesture-heading h3{font-family:'Playfair Display',Georgia,serif;font-size:clamp(25px,3vw,40px);font-weight:400;margin:10px 0}
.gesture-tag{border:1px solid #acd8c466;color:#b2dfd7;padding:9px 12px;border-radius:30px;font-size:.78rem}
.gesture-grid{display:grid;grid-template-columns:minmax(250px,1.25fr) minmax(235px,1fr);gap:23px;margin-top:20px}
.gesture-visual{position:relative;aspect-ratio:4/3;border-radius:22px;overflow:hidden;background:radial-gradient(circle at 50% 40%,#154849,#061818);border:1px solid #9be3cf40}
.gesture-visual video,.gesture-visual canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.gesture-visual canvas{pointer-events:none}
.gesture-offline{position:absolute;inset:0;display:grid;place-items:center;color:#b8d0c7;letter-spacing:.05em;padding:20px;text-align:center;background:radial-gradient(circle at 40% 30%,#184342,#051b1c)}
.gesture-offline[hidden]{display:none}
.gesture-live{color:#b1d9d2;line-height:1.45;font-size:.86rem;min-height:24px;margin:10px 0}
.gesture-controls .row{gap:8px}.gesture-controls .pill{margin:3px 0}.gesture-controls .control{margin:9px 0}
.gesture-result{border-top:1px solid #b0d4c13d;margin-top:22px;padding-top:20px}
.gesture-result p{font-family:'Playfair Display',Georgia,serif;font-size:clamp(21px,2.4vw,32px);margin:10px 0;line-height:1.4}
.gesture-training{border-top:1px solid #b0d4c13d;margin-top:16px;padding-top:13px}.gesture-training summary{cursor:pointer;font-weight:600;padding:8px 0}.gesture-training .row{margin-top:12px}
@media(max-width:750px){.gesture-grid{grid-template-columns:1fr}.gesture-studio{border-radius:16px}}
"""

stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
backup = root / ('UNVOX-gesture-backup-' + stamp)
backup.mkdir()
shutil.copy2(app, backup / 'unvox-live.js')
shutil.copy2(css, backup / 'style.css')
if module.exists():
    shutil.copy2(module, backup / 'unvox-gesture.js')
try:
    module.write_bytes(source_module.read_bytes())
    app.write_text(patch, encoding='utf-8')
    css.write_text(style + '\n' + extra_css, encoding='utf-8')
    # node --check accepts modern module syntax and catches accidental syntax damage.
    for js in [app,module]:
        result = subprocess.run(['node', '--check', str(js)], text=True, capture_output=True)
        if result.returncode:
            raise RuntimeError(f'Syntax check failed for {js.name}:\n{result.stderr}')
except Exception as exc:
    shutil.copy2(backup / 'unvox-live.js', app)
    shutil.copy2(backup / 'style.css', css)
    if (backup / 'unvox-gesture.js').exists():
        shutil.copy2(backup / 'unvox-gesture.js', module)
    elif module.exists():
        module.unlink()
    raise SystemExit(f'Installation failed; files restored: {exc}')

print('PASS: Gesture Studio installed in the actual UNVOX Voice screen.')
print('PASS: JavaScript syntax verified.')
print('BACKUP:', backup)
print('NEXT: npm.cmd --prefix .\\frontend run build')
