
/* UNVOX Phase 3 — isolated accessibility personalization layer */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), names={vision:'VISION',echo:'ECHO',voice:'SPEAK',motion:'MOTION',clarity:'CLARITY',read:'READ',lifeline:'LIFELINE',bridge:'BRIDGE'};
const token=()=>sessionStorage.getItem('sentra_token')||'';
const defaults={language:'en-IN',text_size:'normal',contrast:false,simple_font:false,scan_ms:2000,preferred:'voice',auto_apply:false,memory:false};
let profileVersion=0, working=false;
let owner='', profile=null, panel=null, plan=null, epoch=0, loadPending=false, loadAttempted=false, scheduled=false, lastOpener=null;
async function api(path,method='GET',data){const auth=token();if(!auth)throw Error('Sign in to use your private Access DNA.');const response=await fetch('/api/unvox/ace/'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(45000)});let result;try{result=await response.json();}catch{throw Error('ACE backend unavailable. Restart the backend and check its API proxy.');}if(token()!==auth)throw Error('Your session changed.');if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'ACE request failed ('+response.status+').');return result;}
function status(t){const el=panel?.querySelector('#uv3-status');if(el&&el.textContent!==t)el.textContent=t;}
function resetOwner(){if(owner===token())return;owner=token();epoch++;profileVersion++;working=false;profile=null;plan=null;loadPending=false;loadAttempted=false;clearDecorations();close(false);}
async function load(){if(loadPending||loadAttempted||!token())return;loadPending=true;loadAttempted=true;const generation=epoch, snapshot=profileVersion;try{const r=await api('profile');if(generation!==epoch||snapshot!==profileVersion)return;profile=r.exists?r.profile:null;if(panel&&panel.dataset.edited!=="true")fill();apply();}catch(e){if(generation===epoch&&panel)$('#uv3-cloud-status',panel).textContent=readableError(e);}finally{if(generation===epoch)loadPending=false;}}
// Workspace containers can survive a tab switch. Track individual controls instead.
let viewState=null;
const inputSelectors=['uv2-lang','uv2-size','uv2-contrast','uv2-font','uv2-speed'];
function clearDecorations(){
  const w=viewState?.root;
  if(w){
    delete w.dataset.uv3Size;
    w.classList.remove('uv3-contrast','uv3-simple');
  }
  viewState=null;
}
function workspaceTab(w){
  const tab=w.querySelector('button[aria-pressed="true"],[role="tab"][aria-selected="true"]');
  return w.dataset.module||w.dataset.tool||tab?.dataset.module||tab?.textContent.trim().toLowerCase()||'';
}
function setControl(el,wanted){
  const checkbox=el.type==='checkbox';
  const field=checkbox?'checked':'value';
  const target=checkbox?Boolean(wanted):String(wanted);
  if(el[field]===target)return true;
  // Never clear a valid selection if this particular module has no matching option.
  if(el.options && !Array.from(el.options).some(o=>o.value===target&&!o.disabled))return false;
  const before=el[field];
  el[field]=target;
  if(el[field]!==target){el[field]=before;return false;}
  el.dispatchEvent(new Event('input',{bubbles:true}));
  if(el.isConnected)el.dispatchEvent(new Event('change',{bubbles:true}));
  return true;
}
function apply(force=false){
  const w=$('#uv2-workspace');
  if(!profile?.auto_apply){clearDecorations();return;}
  if(!w||w.hidden||w.getAttribute('aria-hidden')==='true'){
    clearDecorations();return;
  }
  const tab=workspaceTab(w);
  if(force||!viewState||viewState.root!==w||viewState.tab!==tab){
    viewState={root:w,tab,seen:new WeakSet(),edits:new Set()};
  }
  const state=viewState;
  if(w.dataset.uv3Size!==profile.text_size)w.dataset.uv3Size=profile.text_size;
  w.classList.toggle('uv3-contrast',profile.contrast);
  w.classList.toggle('uv3-simple',profile.simple_font);
  const values=[profile.language,{normal:22,large:28,'extra-large':36}[profile.text_size],
    profile.contrast,profile.simple_font,profile.scan_ms];
  for(const [i,id] of inputSelectors.entries()){
    const el=w.querySelector('#'+id);
    if(!el||el.disabled||state.seen.has(el)||state.edits.has(id))continue;
    // Some app renderers rebuild the controls in response to a change event.
    // Do not allow a render/change cycle to run indefinitely.
    const now=Date.now();
    if(now-lastBurst>1000){lastBurst=now;changes=0;}
    if(changes>=24)break;
    state.seen.add(el);
    const before=el.type==='checkbox'?el.checked:el.value;
    if(!setControl(el,values[i]))state.seen.delete(el);
    else if(before!==(el.type==='checkbox'?el.checked:el.value))changes++;
    if(!w.isConnected||viewState!==state)break;
  }
}
let changes=0,lastBurst=0;
function rememberEdit(event){
  const el=event.target;
  if(!event.isTrusted||!viewState||!inputSelectors.includes(el.id))return;
  if(viewState.root.contains(el))viewState.edits.add(el.id);
}
document.addEventListener('input',rememberEdit,true);
document.addEventListener('change',rememberEdit,true);
function readableError(e){
  if(e.name==='TimeoutError'||e.name==='AbortError')return 'UNVOX took too long. Check your saved settings before retrying.';
  if(e instanceof TypeError)return 'Cannot reach UNVOX. Check your connection and try again.';
  return e.message||'Unable to finish. Please try again.';
}
function expanded(open){
  const trigger=$('#uv3-entry button');
  if(!trigger)return;
  trigger.setAttribute('aria-expanded',String(open));
  if(open)trigger.setAttribute('aria-controls','uv3-panel');
  else trigger.removeAttribute('aria-controls');
}
function setupView(view){
  expanded(true);
  const notes=$('#uv3-status',view);
  notes.setAttribute('aria-atomic','true');
  $('#uv3-plan',view).after(notes);
  const reportStatus=document.createElement('p');
  reportStatus.id='uv3-report-note';
  reportStatus.setAttribute('role','status');
  reportStatus.setAttribute('aria-atomic','true');
  $('#uv3-report',view).after(reportStatus);
  $('#uv3-form',view).addEventListener('input',e=>{
    if(e.target.name)view.dataset.edited='true';
  });
  const button=$('#uv3-form [type=submit]',view);
  button.after($('#uv3-cloud-status',view));
}
function installStyles(){
  if($('#uv3-focus-style'))return;
  const style=document.createElement('style');style.id='uv3-focus-style';
  style.textContent=`
    #uv3-entry button:focus-visible,#uv3-panel :is(button,summary,select,input,h2):focus-visible {
      outline:3px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 7px #102b2b!important
    }
    #uv3-panel :is(button,select,summary),#uv3-entry button{min-height:44px;scroll-margin-block:5rem}
    #uv3-panel :is(#uv3-status,#uv3-cloud-status,#uv3-report-note){overflow-wrap:anywhere;line-height:1.5}
    #uv3-panel :is(#uv3-status,#uv3-report-note):empty{margin:0;padding:0}
    #uv3-panel :is(.uv3-grid,.uv3-grid>*,select,button,fieldset){min-width:0;max-width:100%;box-sizing:border-box}
    #uv3-panel button,#uv3-entry button{white-space:normal;overflow-wrap:anywhere;height:auto}
    #uv3-panel button[aria-disabled=true]{cursor:progress}
    @media(max-width:720px){
      #uv3-panel .uv3-grid{grid-template-columns:minmax(0,1fr)!important;flex-direction:column}
      #uv3-panel .uv3-head{flex-wrap:wrap}
      #uv3-panel .uv3-check{white-space:normal;overflow-wrap:anywhere}
    }
    @media(forced-colors:active){
      #uv3-panel :focus-visible,#uv3-entry button:focus-visible{outline-color:Highlight!important}
    }
  `;
  document.head.append(style);
}
function reportMessage(t){const el=panel?.querySelector('#uv3-report-note');if(el)el.textContent=t;}

function close(focus=true){
  if(!panel)return;
  panel.remove();panel=null;plan=null;expanded(false);
  if(!focus)return;
  const target=lastOpener?.isConnected&&lastOpener!==document.body?lastOpener:null;
  target?.focus();
  if(!target||document.activeElement!==target)$('#uv3-entry button')?.focus();
}
function launch(n){if(!names[n])return;const card=[...document.querySelectorAll('#uv-ability-suite .uv-suite-card')].find(c=>c.querySelector('h3')?.textContent.trim().toUpperCase()===names[n]);const control=card?.querySelector('[data-uv2-link],button:not([disabled]),a[href]');if(control){close(false);control.click();return;}if(n==='lifeline'&&$('#unvox-sos-trigger')){close(false);$('#unvox-sos-trigger').click();return;}if(window.UNVOXPhase2?.open&&window.UNVOXPhase2.open(n)){close(false);return;}status('This workspace is not available in the installed version.');}
const options=Object.entries(names).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
function fill(){if(!panel)return;delete panel.dataset.edited;const p=profile||defaults;for(const [k,v] of Object.entries(p)){const f=panel.querySelector('[name="'+k+'"]');if(f){if(f.type==='checkbox')f.checked=v;else f.value=String(v);}}}
function renderPatterns(data){const list=panel?.querySelector('#uv3-patterns');if(!list)return;list.replaceChildren();for(const p of data.patterns||[]){const row=document.createElement('li');const label=document.createElement('span');label.textContent=p.category+' · '+p.count+' reported '+(p.count===1?'time':'times');const b=document.createElement('button');b.type='button';b.textContent='Open '+names[p.module];b.onclick=()=>launch(p.module);row.append(label,b);list.append(row);}if(!list.children.length){const li=document.createElement('li');li.textContent='No private barriers reported yet.';list.append(li);}}
async function refreshPatterns(){const p=panel;try{const r=await api('barriers');if(p&&panel===p)renderPatterns(r);}catch(e){if(panel===p)reportMessage(readableError(e));}}
function bindMemoryControls(view){
  const form = view.querySelector('#uv3-form');
  function status(message){
    if(!panel)return;
    const note=panel.querySelector('#uv3-cloud-status');
    const source=panel.querySelector('#uv3-form');
    const focused=document.activeElement;
    if(note && source.contains(focused)&&focused.tagName==='BUTTON'&&focused.nextElementSibling!==note)focused.after(note);
    if(note)note.textContent=message;
  }
  const messages = {
    matched:'Verified with Geniffy. The saved settings match the linked copy.',
    available:'Geniffy has a profile. Choose Restore from Geniffy to use it.',
    different:'Geniffy and your saved settings differ. Restore to use Geniffy or save with sync on to update it.',
    absent:'No linked copy found on Geniffy. Older notes are separate.'
  };
  const busy = value => {
    for(const el of form.elements){
      if(el.tagName==='BUTTON'){
        if(value)el.setAttribute('aria-disabled','true');
        else el.removeAttribute('aria-disabled');
      }else if(el.tagName!=='FIELDSET')el.disabled=value;
    }
    view.querySelector('#uv3-plan').disabled=value;
    form.setAttribute('aria-busy', String(value));
  };
  busy(working);
  function update(p){
    profile=p; loadAttempted=true; plan=null;
    if(panel){
      fill();
      panel.querySelector('#uv3-result').hidden=true;
      panel.querySelector('#uv3-memory').textContent='';
      panel.querySelector('#uv3-status').textContent='';
    }
    apply(true);
  }
  async function run(task, progress){
    if(working || panel!==view) return;
    if(!token()){status('Sign in to use your private Access DNA.');return;}
    const originalEpoch=epoch;
    const active=document.activeElement;
    working=true; profileVersion++; busy(true); status(progress);
    try { await task(); }
    catch(e){if(originalEpoch===epoch)status(readableError(e));}
    finally {
      if(originalEpoch===epoch){
        working=false;busy(false);
        if(panel===view&&form.contains(active)&&document.activeElement===document.body)active.focus();
        if(panel && panel!==view)bindMemoryControls(panel);
      }
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const data={...defaults};
    for(const k of Object.keys(data)){
      const input=form.elements.namedItem(k);
      data[k]=input.type==='checkbox'?input.checked:k==='scan_ms'?Number(input.value):input.value;
    }
    run(async()=>{
      const r=await api('profile','PUT',data);
      update(r.profile);
      status(r.memory.status==='saved'?'Saved locally. Geniffy accepted your profile. Choose Check Geniffy copy to verify it.':
        r.memory.status==='unavailable'?'Saved locally. Geniffy sync unconfirmed ('+(r.memory.reason||'unavailable')+'). Retry by saving again.':
        'Saved locally. Geniffy sync is off.');
    },'Saving Access DNA…');
  };
  view.querySelector('#uv3-verify').onclick=()=>run(async()=>{
    const r=await api('profile/check','POST');
    status(messages[r.status]||'Unable to confirm the Geniffy copy.');
  },'Checking the saved profile directly with Geniffy…');
  view.querySelector('#uv3-restore').onclick=()=>{
    if(working)return;
    if(!confirm('Replace current and unsaved Access DNA settings with the Geniffy copy and turn sync back on?'))return;
    run(async()=>{
      const r=await api('profile/restore','POST',{confirm:true});
      update(r.profile);status('Restored Access DNA from Geniffy. Sync is on.');
    },'Reading your profile from Geniffy…');
  };
  view.querySelector('#uv3-remove-cloud').onclick=()=>{
    if(working)return;
    if(!confirm('Permanently delete the linked Geniffy profile and turn sync off? Saved local settings and older notes will remain. Unsaved edits will be discarded.'))return;
    run(async()=>{
      const r=await api('profile/geniffy','DELETE',{confirm:true});
      update(r.profile);
      status((r.status==='deleted'?'Deleted the linked Geniffy copy.':'No linked Geniffy copy found.')+' Sync is off. Older notes are separate.');
    },'Checking and deleting the linked copy…');
  };
  view.querySelector('#uv3-clear').onclick=()=>{
    if(working)return;
    if(!confirm('Clear local Access DNA and private barrier counts? Geniffy is unchanged.'))return;
    run(async()=>{
      await api('profile','DELETE');
      update(null);
      if(panel)await refreshPatterns();
      status('Local settings and barrier history cleared. Geniffy is unchanged.');
    },'Clearing local settings…');
  };
}

function show(){resetOwner();const suite=$('#uv-ability-suite');if(panel?.isConnected){panel.scrollIntoView({block:'start'});panel.querySelector('h2').focus({preventScroll:true});return true;}if(!suite)return false;lastOpener=document.activeElement;panel=document.createElement('section');panel.id='uv3-panel';panel.setAttribute('aria-labelledby','uv3-title');panel.innerHTML=`<header class="uv3-head"><div><small>UNVOX / PERSONAL CONTINUITY</small><h2 id="uv3-title" tabindex="-1">Your access DNA.</h2><p>Choose how UNVOX works for you. You remain in control.</p></div><button type="button" id="uv3-close" aria-label="Close Access DNA">Close ×</button></header><div class="uv3-grid"><form id="uv3-form"><h3>Access DNA</h3><label>Speech and caption language<select name="language"><option value="en-IN">English</option><option value="bn-IN">বাংলা</option><option value="hi-IN">हिन्दी</option></select></label><label>Workspace text size<select name="text_size"><option value="normal">Normal</option><option value="large">Large</option><option value="extra-large">Extra large</option></select></label><label>Preferred workspace<select name="preferred">${options}</select></label><label>Switch scanning interval<select name="scan_ms"><option value="1200">1.2 seconds</option><option value="2000">2 seconds</option><option value="3000">3 seconds</option></select></label><label class="uv3-check"><input type="checkbox" name="contrast"> High contrast</label><label class="uv3-check"><input type="checkbox" name="simple_font"> Simple reading font</label><label class="uv3-check"><input type="checkbox" name="auto_apply"> Apply these preferences when I open a workspace</label><label class="uv3-check"><input type="checkbox" name="memory"> Remember these confirmed preferences with Geniffy</label><p class="uv3-note">Your settings are private to your account. Geniffy sync sends these preferences only when enabled. No image, audio, diagnosis or emergency contact is included.</p><button type="submit">Save Access DNA</button><button type="button" id="uv3-clear">Clear local profile and barrier history</button><p class="uv3-note">Local clear keeps the Geniffy copy and its private recovery link.</p>
<fieldset style="min-width:0;border:0;padding:0;margin:1rem 0;display:grid;gap:.6rem">
<legend>Geniffy profile</legend>
<p id="uv3-cloud-status" class="uv3-note" role="status" aria-live="polite" aria-atomic="true" style="margin:0;overflow-wrap:anywhere"></p>
<button type="button" id="uv3-verify">Check Geniffy copy</button>
<button type="button" id="uv3-restore">Restore from Geniffy</button>
<button type="button" id="uv3-remove-cloud">Delete Geniffy copy</button>
<p class="uv3-note">These actions use your linked Access DNA profile only. Older notes saved before this update are separate. Turning off sync keeps the existing copy.</p>
</fieldset>
</form><div class="uv3-ace"><span class="uv3-kicker">ACE / ADAPTIVE CONTINUITY ENGINE</span><h3>What do you need right now?</h3><label for="uv3-intent">Choose an action</label><select id="uv3-intent"><option value="preferred">Continue in my preferred workspace</option><option value="see">Understand a picture or scene</option><option value="hear">Understand speech or sound</option><option value="express">Express a message</option><option value="operate">Use alternative controls</option><option value="focus">Break down a task</option><option value="read">Read text comfortably</option><option value="emergency">Open emergency assistance</option><option value="share">Share my accessibility preferences</option></select><button type="button" id="uv3-plan">Find the right workspace</button><div id="uv3-result" hidden><h4 id="uv3-target"></h4><p id="uv3-reason"></p><button type="button" id="uv3-launch">Open workspace</button><details><summary>Geniffy memory context</summary><p id="uv3-memory"></p></details></div><h3>Private barrier insights</h3><label for="uv3-barrier">What was difficult?</label><select id="uv3-barrier"><option value="vision">Seeing information</option><option value="hearing">Hearing information</option><option value="speech">Expressing a message</option><option value="motor">Operating controls</option><option value="cognitive">Following instructions</option><option value="reading">Reading text</option><option value="emergency">Getting emergency assistance</option><option value="sharing">Sharing accessibility needs</option></select><button type="button" id="uv3-report">Record privately</button><ul id="uv3-patterns"></ul><p class="uv3-note">Counts reflect your reports, not medical conclusions or community statistics. Nothing is tracked automatically.</p></div></div><p id="uv3-status" role="status" aria-live="polite"></p>`;suite.append(panel);setupView(panel);fill();panel.querySelector('#uv3-close').onclick=()=>close();bindMemoryControls(panel);
const view=panel;
const find=$('#uv3-plan',view), report=$('#uv3-report',view);
const intent=$('#uv3-intent',view),result=$('#uv3-result',view);
let requestNumber=0;
function invalidate(){
  requestNumber++;plan=null;result.hidden=true;
  $('#uv3-memory',view).textContent='';
  status('');
}
intent.addEventListener('change',invalidate);
find.onclick=async()=>{
  if(working||find.getAttribute('aria-disabled')==='true')return;
  invalidate();
  const number=requestNumber,stamp=profileVersion;
  find.setAttribute('aria-disabled','true');
  status('Finding your workspace…');
  try{
    const r=await api('plan','POST',{intent:intent.value});
    if(panel!==view||stamp!==profileVersion||number!==requestNumber)return;
    if(!Object.prototype.hasOwnProperty.call(names,r.module))throw Error('Workspace unavailable. Try selecting another task.');
    plan=r;
    $('#uv3-target',view).textContent=names[r.module];
    $('#uv3-reason',view).textContent=r.reason;
    $('#uv3-memory',view).textContent=r.memory.status==='recalled'?r.memory.briefing:
      r.memory.status==='unavailable'?'Geniffy recall unavailable. Using your selected task and saved settings.':'Geniffy recall is off.';
    result.hidden=false;
    const launchButton=$('#uv3-launch',view);
    launchButton.setAttribute('aria-label','Open workspace: '+names[r.module]);
    status('Recommended workspace: '+names[r.module]+'. Choose Open workspace to continue.');
  }catch(e){if(panel===view&&number===requestNumber)status(readableError(e));}
  finally{find.removeAttribute('aria-disabled');}
};
$('#uv3-launch',view).onclick=()=>{if(plan&&!working)launch(plan.module);};
report.onclick=async()=>{
  if(report.getAttribute('aria-disabled')==='true'||working)return;
  report.setAttribute('aria-disabled','true');
  reportMessage('Saving private report…');
  try{
    const r=await api('barriers','POST',{category:$('#uv3-barrier',view).value});
    if(panel===view){renderPatterns(r);reportMessage('Private barrier recorded.');}
  }catch(e){if(panel===view)reportMessage(readableError(e));}
  finally{report.removeAttribute('aria-disabled');}
};

if(token()){if(!loadPending&&!profile){loadAttempted=false;void load();}void refreshPatterns();}else status('Sign in to save preferences and use personalized ACE.');panel.scrollIntoView({block:'start'});panel.querySelector('h2').focus({preventScroll:true});return true;}
function mount(){resetOwner();installStyles();const suite=$('#uv-ability-suite');if(panel&&!panel.isConnected){panel=null;plan=null;expanded(false);}if(suite&&!$('#uv3-entry',suite)){const entry=document.createElement('div');entry.id='uv3-entry';entry.innerHTML='<div><small>ACE / ACCESS DNA</small><strong>One platform. Your way.</strong><span>Personalized settings and adaptive workspace guidance.</span></div><button type="button">Open Access DNA & ACE</button>';entry.querySelector('button').onclick=e=>{show();lastOpener=e.currentTarget;};suite.append(entry);expanded(!!panel);}void load();apply();}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount();});}
window.UNVOXPhase3={open:show,close};new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed','aria-selected','hidden','aria-hidden','data-module','disabled']});window.addEventListener('hashchange',schedule);window.addEventListener('pagehide',()=>close(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&panel&&panel.contains(document.activeElement)&&!document.querySelector('#unvox-sos-overlay:not([hidden]),#uv-hf-panel:not([hidden]),#uv-dashboard-panel:not([hidden])')){e.preventDefault();close();}});schedule();
})();
