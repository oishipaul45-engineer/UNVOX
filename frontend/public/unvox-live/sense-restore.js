/* UNVOX SENSE RESTORE V1 */
(()=>{'use strict';
const $=s=>document.querySelector(s);
let pending=false;
function visible(e){if(!e||!e.getClientRects().length)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none'||Number(s.opacity)===0||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return false;const x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2));const hit=document.elementFromPoint(x,y);return !!hit&&(e===hit||e.contains(hit));}
function launch(){const t=$('#uv-hf-trigger'),p=$('#uv-hf-panel');if(!t||!p){const s=$('#uv-sense-restore-status');if(s)s.textContent='SENSE controller has not loaded. Refresh the page or check the browser console.';return;}if(p.hidden)t.click();if(!p.hidden){p.classList.add('uv-sense-restored-panel');const field=p.querySelector('#uv-hf-conversation-input')||p.querySelector('button,input,select');field?.focus({preventScroll:true});}schedule();}
function sync(){const suite=$('#uv-ability-suite'),t=$('#uv-hf-trigger'),p=$('#uv-hf-panel');
if(suite&&!$('#uv-sense-restore-row')){const row=document.createElement('div');row.id='uv-sense-restore-row';row.innerHTML='<div><span class="uv-sense-kicker">THE INTELLIGENCE BEHIND UNVOX</span><strong>SENSE</strong><p>Ask in your own words. Navigate, communicate and access assistance.</p><small id="uv-sense-restore-status" role="status"></small></div><button type="button" id="uv-sense-restore-open" aria-controls="uv-hf-panel"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4"/></svg> Open SENSE <span aria-hidden="true">↗</span></button>';row.querySelector('button').onclick=launch;const grid=suite.querySelector('.uv-suite-grid');if(grid)grid.before(row);else suite.append(row);}
let b=$('#uv-sense-recovery');if(!b){b=document.createElement('button');b.id='uv-sense-recovery';b.type='button';b.textContent='SENSE';b.hidden=true;b.setAttribute('aria-label','Open SENSE assistant');b.setAttribute('aria-controls','uv-hf-panel');b.onclick=launch;document.body.append(b);}
const opened=!!p&&!p.hidden;for(const e of [b,$('#uv-sense-restore-open')]){if(e){e.setAttribute('aria-expanded',String(opened));e.disabled=!t||!p;}}
if(p&&p.hidden)p.classList.remove('uv-sense-restored-panel');
// Use a fallback only when the real control cannot be reached. Do not create another assistant.
const modal=$('#unvox-sos-overlay');const need=!!t&&!!p&&!opened&&(!modal||modal.hidden)&&!visible(t);if(b.hidden===need)b.hidden=!need;
}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});}
new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});for(const ev of ['resize','scroll','hashchange','load'])window.addEventListener(ev,schedule,{passive:true});schedule();
})();