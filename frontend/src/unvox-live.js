window.unvoxLocalOCR=async (...args)=>(await import('./local-ocr.js')).localOCR(...args);
import {openPassport} from './passport.js';
window.openUnvoxPassport=openPassport;
import {mountGestureStudio, stopGestureStudio} from './unvox-gesture.js';
import * as THREE from 'three';
/* UNVOX 2.0 — operational frontend, using the existing /api backend.
   Visual sculpture layers are animated reference artwork; they are not WebGL meshes.
   The original React source remains untouched and is restorable via installer backup. */
const $ = s => document.querySelector(s);
let webglCleanup = null;
const state = {
  page: 'landing', token: sessionStorage.getItem('sentra_token') || '',
  username: sessionStorage.getItem('sentra_user') || '', busy:false, login:true,
  mode:({typing:'type',speech:'speak',gestures:'gestures'})[localStorage.getItem('unvox_method')]||'symbols', message:'', language:localStorage.getItem('unvox_lang') || 'English',
  size:localStorage.getItem('unvox_size') || 'normal', communication:localStorage.getItem('unvox_method') || 'symbol cards',
  highContrast: localStorage.getItem('unvox_contrast')==='true', reduce:localStorage.getItem('unvox_reduce')==='true',
  briefing:'', sourceId:'', incidents:[], patterns:[], micStream:null, micContext:null,
  notice:'', error:false, cue:'My communication needs and accessibility preferences'
};
const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const art = '/unvox-live/art/';
const nav = ['voice','adapt','insight','memory','relay'];
function feedback(message,error=false){state.notice=String(message);state.error=error;const node=$('#notice');if(node){node.setAttribute('role',error?'alert':'status');node.className='status'+(error?' error':'');node.textContent=state.notice;node.hidden=false;}else {render();}}
function errText(data,status){if(typeof data.detail==='string')return data.detail;if(Array.isArray(data.detail))return data.detail.map(d=>`${(d.loc||[]).slice(-1)[0]||'Field'}: ${d.msg||'Invalid entry'}`).join('; ');return `Request failed (${status})`}
async function api(path, method='GET', body){const res=await fetch('/api'+path,{method,headers:{...(state.token?{Authorization:'Bearer '+state.token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});let data={};try{data=await res.json()}catch{}if(!res.ok){if(res.status===401&&state.token){state.token='';sessionStorage.removeItem('sentra_token');}throw Error(errText(data,res.status))}return data}
async function run(fn){if(state.busy)return;state.busy=true;setButtons(true);try{await fn()}catch(e){feedback(e.message||'Something went wrong.',true)}finally{state.busy=false;setButtons(false)}}
function setButtons(value){document.querySelectorAll('[data-server-action]').forEach(el=>el.disabled=value)}
function needAuth(){if(state.token)return true;showAuth();return false}
function showAuth(){state.login=true;const existing=$('.auth-backdrop');if(existing)return;document.body.insertAdjacentHTML('beforeend',`<div class="auth-backdrop" role="dialog" aria-modal="true" aria-label="Account"><form id="auth-form" class="auth-panel"><button type="button" id="close-auth" class="pill" style="float:right">Close ✕</button><div class="eyebrow">YOUR PRIVATE SPACE</div><h2 id="auth-title">Welcome back.</h2><label for="username">Username (not email)</label><input id="username" class="control" minlength="3" pattern="[A-Za-z0-9_-]+" autocomplete="username" required><label for="password">Password</label><input id="password" class="control" type="password" minlength="8" autocomplete="current-password" required><button class="pill primary" data-server-action type="submit" style="width:100%">Continue →</button><button class="pill auth-inline" id="switch-auth" type="button">Create an account instead</button><div id="auth-status" role="alert"></div></form></div>`);$('#close-auth').onclick=()=>$('.auth-backdrop')?.remove();$('#switch-auth').onclick=()=>{state.login=!state.login;$('#auth-title').textContent=state.login?'Welcome back.':'Create your space.';$('#switch-auth').textContent=state.login?'Create an account instead':'I already have an account';$('#password').autocomplete=state.login?'current-password':'new-password'};$('#auth-form').onsubmit=async e=>{e.preventDefault();const u=$('#username').value.trim(),p=$('#password').value;const status=$('#auth-status');status.textContent='Connecting...';try{const data=await api(state.login?'/auth/login':'/auth/signup','POST',{username:u,password:p});state.token=data.token;state.username=data.username;sessionStorage.setItem('sentra_token',data.token);sessionStorage.setItem('sentra_user',data.username);const reopen=document.querySelector('#uv2-workspace')?.dataset.tool;$('.auth-backdrop')?.remove();render();if(reopen)requestAnimationFrame(()=>window.UNVOXPhase2?.open(reopen));feedback(`Signed in as ${data.username}. Your Geniffy memory is private to this account.`)}catch(e){status.textContent=e.message;status.className='status error'}};$('#username').focus()}
function shell(content){document.body.dataset.contrast=state.highContrast;document.body.dataset.reduce=state.reduce;document.documentElement.style.setProperty('--scale',state.size==='extra-large'?'1.20':state.size==='large'?'1.10':'1');const logo=`<button class="subnav brand" data-go="landing" aria-label="UNVOX home"><span class="brand-symbol" aria-hidden="true"></span><span>UNVOX</span></button>`;const menu=nav.map(n=>`<button type="button" data-go="${n}" class="${state.page===n?'active':''}" ${state.page===n?'aria-current="page"':''}>${n[0].toUpperCase()+n.slice(1)}</button>`).join('');$('#app').innerHTML=`<main class="shell"><header class="top">${logo}<nav class="nav" aria-label="Main navigation">${menu}</nav><button id="account" class="account">${state.token?'◉ '+esc(state.username):'Sign in'}</button></header>${content}<footer class="footer"><span>UNVOX / EVERY VOICE MATTERS</span><span>Accessible communication · Adaptive technology · Human insight · Powered by Geniffy</span></footer></main>`;document.querySelectorAll('[data-go]').forEach(el=>el.onclick=()=>go(el.dataset.go));$('#account').onclick=()=>{if(state.token){if(confirm('Sign out from UNVOX?'))logout()}else showAuth()};if(state.notice)feedback(state.notice,state.error)}
function go(page){state.page=page;state.notice='';history.replaceState(null,'','#'+page);render();window.scrollTo({top:0,behavior:state.reduce?'instant':'smooth'})}
function logout(){stopMic();state.token='';state.username='';state.message='';state.briefing='';state.sourceId='';state.incidents=[];state.patterns=[];sessionStorage.removeItem('sentra_token');sessionStorage.removeItem('sentra_user');go('landing');feedback('Signed out. Sign in again to retrieve your own memory.')}
function artStage(name){return `<div class="artwork" aria-hidden="true"><div class="orbit"></div><div class="orbit two"></div><div class="orb"></div><img src="${art+name}.webp" alt="" loading="eager"></div>`}
function landing(){shell(`<section class="landing" aria-label="UNVOX introduction"><div class="hero-photo" role="img" aria-label="UNVOX chrome ribbon concept artwork"></div><div class="hero-copy">AN ACCESSIBLE<br>VOICE & COMMUNITY<br>PLATFORM</div><div class="hero-actions"><button class="round-arrow" data-go="voice" aria-label="Enter UNVOX Voice">→</button><span class="eyebrow">ENTER UNVOX</span></div></section><div style="padding:38px 6%;text-align:center;color:var(--muted)">Give every person a way to be heard. Give every system a way to adapt. Give every community a way to investigate.</div>`)}
function voice(){stopGestureStudio();const modes=[['speak','⌁','Speak'],['type','⌨','Type'],['symbols','▦','Use symbols'],['gestures','♧','Use gestures']];shell(`<section class="section"><div class="intro"><div class="eyebrow">01 / HUMAN EXPRESSION</div><h1>Voice</h1><p>Speak, type, or choose a visual expression to be understood.</p><div class="rule"></div></div>${artStage('voice')}<div class="side" role="group" aria-label="Communication method">${modes.map(([id,ic,t])=>`<button class="mode-btn ${state.mode===id?'selected':''}" data-mode="${id}"><span class="mode-icon">${ic}</span><span>${t}</span><span>↗</span></button>`).join('')}</div><div class="live"><button class="circle" id="mic-stop" aria-label="Stop microphone">■</button><button class="mic ${state.micStream?'running':''}" id="mic-toggle" aria-label="Enable microphone">${state.micStream?'◉':'♩'}</button><button class="circle" id="speak-message" aria-label="Read message aloud">▶</button></div></section><div class="workbench"><div class="row" style="align-items:baseline;justify-content:space-between"><h2 class="soft-heading">Your words, your choice.</h2><span class="eyebrow">You always confirm the message</span></div><div class="panel"><div id="mode-help" class="hint"></div><div id="symbol-controls" class="symbols"></div><label for="message">Your confirmed message</label><textarea class="control" id="message" placeholder="Write something that matters to you...">${esc(state.message)}</textarea><div class="row"><button class="pill primary" id="remember" data-server-action>Confirm & remember with Geniffy ↗</button><button class="pill" id="say">Speak message aloud</button><button class="pill" data-go="memory">View memory</button></div><label><input type="checkbox" id="composer-neural"> Use online neural speech. Send this message to Microsoft only when I choose playback.</label><p class="save-line">Messages are saved only when you choose Confirm & remember. Speech, symbols and gesture controls remain subject to user confirmation.</p><div id="notice" hidden role="status"></div></div></div>`);document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
  state.message=$('#message').value;
  state.mode=b.dataset.mode;
  render();
  requestAnimationFrame(()=>{
    const area=document.querySelector('.workbench');
    area?.scrollIntoView({
      behavior:state.reduce?'instant':'smooth',
      block:'start'
    });
    const target=state.mode==='symbols'
      ? document.querySelector('[data-phrase]')
      : document.querySelector('#message');
    if(target) target.focus({preventScroll:true});
  });
});const help={speak:'Enable the microphone to dictate. Browser recognition may use an online service. Stop with the square button.',type:'Type your message, edit it and confirm before saving.',symbols:'Choose a useful phrase or type something entirely your own.',gestures:'Camera recognition proposes phrases. Train personal gestures below, then confirm the message before saving it.'};$('#mode-help').textContent=help[state.mode];if(state.mode==='gestures'){const panel=document.createElement('div');panel.id='gesture-studio-host';$('#mode-help').after(panel);mountGestureStudio({container:panel,onApply:phrase=>{state.message=phrase;const input=$('#message');if(input){input.value=phrase;input.focus({preventScroll:true})}}});}const phrases=['I need a lift','Please guide me','I need step-free access','I want to communicate','I need assistance','There is a barrier'];if(state.mode==='symbols'){$('#symbol-controls').innerHTML=phrases.map((x,i)=>`<button class="pill" data-phrase="${i}">${esc(x)} ↗</button>`).join('');document.querySelectorAll('[data-phrase]').forEach(b=>b.onclick=()=>{state.message=phrases[Number(b.dataset.phrase)];$('#message').value=state.message})}$('#message').oninput=e=>state.message=e.target.value;$('#say').onclick=$('#speak-message').onclick=()=>say($('#message').value);$('#remember').onclick=()=>{if(!needAuth())return;const text=$('#message').value.trim();if(text.length<2){feedback('Please enter at least 2 characters before saving.',true);return}run(async()=>{const r=await api('/communicate','POST',{text});state.sourceId=r.source_id;state.briefing=r.memory_briefing;feedback(`Saved to Geniffy. Source: ${r.source_id||'received'}. Learning may take a moment.`)})};$('#mic-toggle').onclick=()=>state.micStream||$('#mic-toggle').getAttribute('aria-label').startsWith('Cancel')?stopMic():startMic();$('#mic-stop').onclick=()=>{stopMic();window.UNVOXPhase2?.stopPlayback();};
$('#composer-neural').onchange=()=>window.UNVOXPhase2?.stopPlayback();}
let micVersion=0, recognizer, speaking;
const signalMedia=detail=>window.dispatchEvent(new CustomEvent('unvox-media',{detail}));
window.addEventListener('unvox-media',({detail})=>{
  if(detail==='workspace'||detail==='sense'||detail==='emergency')stopMic();
});
window.addEventListener('unvox-playback-error',e=>feedback(e.detail,true));
function say(text){
  if(!text.trim())return feedback('Write or choose a message first.',true);
  if($('#composer-neural')?.checked){
    if(!needAuth())return;
    return window.UNVOXPhase2.speakComposer(text,{Bengali:'bn-IN',Hindi:'hi-IN'}[state.language]||'en-IN');
  }
  if(!window.speechSynthesis)return feedback('Speech output unavailable in this browser.',true);
  stopMic();
  signalMedia('composer');
  const u=speaking=new SpeechSynthesisUtterance(text);
  u.lang={Bengali:'bn-IN',Hindi:'hi-IN'}[state.language]||'en-IN';
  u.onend=u.onerror=event=>{
    if(speaking!==u)return;
    speaking=null;
    signalMedia('release-composer');
    if(event.error)feedback('Playback failed. Check your device voice settings.',true);
  };
  speechSynthesis.speak(u);
}
async function startMic(){
  if(!navigator.mediaDevices?.getUserMedia)return feedback('Microphone unavailable. Use a supported secure browser.',true);
  stopMic();
  const version=micVersion;
  signalMedia('composer');
  $('#mic-toggle').setAttribute('aria-label','Cancel microphone request');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(version!==micVersion){stream.getTracks().forEach(t=>t.stop());return;}
    state.micStream=stream;
    $('#mic-toggle').classList.add('running');$('#mic-toggle').setAttribute('aria-pressed','true');
    $('#mic-toggle').setAttribute('aria-label','Disable microphone');
    const audio=state.micContext=new AudioContext();
    const analyser=audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    analyser.fftSize=256;
    const samples=new Float32Array(analyser.fftSize);
    const animate=()=>{
      if(version!==micVersion)return;
      analyser.getFloatTimeDomainData(samples);
      const level=Math.sqrt(samples.reduce((a,b)=>a+b*b,0)/samples.length);
      $('.artwork img')?.style.setProperty('filter',`drop-shadow(0 0 ${10+level*80}px #ff9e8860)`);
      state.micFrame=requestAnimationFrame(animate);
    };
    animate();
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(state.mode!=='speak')return feedback('Microphone level preview active. Select Speak for dictation.');
    if(!Recognition)return feedback('Dictation unavailable. Type or select symbols instead.');
    const r=recognizer=new Recognition();
    r.lang={Bengali:'bn-IN',Hindi:'hi-IN'}[state.language]||'en-IN';
    r.continuous=true;
    r.onresult=e=>{
      if(version!==micVersion)return;
      for(let i=e.resultIndex;i<e.results.length;i++){
        if(e.results[i].isFinal)state.message=(state.message+' '+e.results[i][0].transcript).trim();
      }
      $('#message').value=state.message;
    };
    r.onerror=e=>{if(version===micVersion){stopMic();feedback('Dictation failed: '+e.error,true);}};
    r.onend=()=>{if(version===micVersion)stopMic();};
    r.start();feedback('Listening. Review the transcript before confirming.');
  }catch(e){
    if(version===micVersion){stopMic();feedback(e.name==='NotAllowedError'?'Microphone permission was declined. You can still type.':'Microphone unavailable. You can still type.',true);}
  }
}
function stopMic(){
  micVersion++;
  if(speaking){speaking=null;window.speechSynthesis?.cancel();}
  recognizer?.abort();recognizer=null;
  cancelAnimationFrame(state.micFrame);
  state.micStream?.getTracks().forEach(t=>t.stop());state.micStream=null;
  state.micContext?.close().catch(()=>{});state.micContext=null;
  $('#mic-toggle')?.classList.remove('running');$('#mic-toggle')?.setAttribute('aria-pressed','false');
  $('#mic-toggle')?.setAttribute('aria-label','Enable microphone');
  if($('.artwork img'))$('.artwork img').style.filter='';
  signalMedia('release-composer');
}
window.addEventListener('pagehide',stopMic);
function adapt(){shell(`<section class="settings"><div class="eyebrow">02 / HUMAN PROTOCOL</div><h1>Adapt to you.</h1><p style="color:var(--muted);max-width:650px">Your preferred way to interact should travel with you. Save your choices in your own Geniffy memory space.</p><div class="settings-grid"><div class="panel"><label for="lang">Preferred language</label><select id="lang" class="control"><option>English</option><option>Bengali</option><option>Hindi</option></select><label for="textsize">Text size</label><select id="textsize" class="control"><option value="normal">Normal</option><option value="large">Large</option><option value="extra-large">Extra large</option></select><label for="method">Communication preference</label><select id="method" class="control"><option>symbol cards</option><option>typing</option><option>speech</option><option>gestures</option></select><label><input type="checkbox" id="contrast"> High contrast (local device)</label><br><label><input type="checkbox" id="reduce"> Reduce animations (local device)</label><br><label for="adapt-notes">Additional notes (optional)</label><textarea id="adapt-notes" class="control" placeholder="Only store what you're comfortable remembering"></textarea><button class="pill primary" id="save-adapt" data-server-action>Save preferences with Geniffy ↗</button><div id="notice" hidden role="status"></div></div><div class="preview"><q>Technology should understand us.</q></div></div></section>`);$('#lang').value=state.language;$('#textsize').value=state.size;$('#method').value=state.communication;$('#contrast').checked=state.highContrast;$('#reduce').checked=state.reduce;$('#lang').onchange=e=>{state.language=e.target.value;localStorage.setItem('unvox_lang',state.language)};$('#textsize').onchange=e=>{state.size=e.target.value;localStorage.setItem('unvox_size',state.size);document.documentElement.style.setProperty('--scale',state.size==='extra-large'?'1.20':state.size==='large'?'1.10':'1')};$('#method').onchange=e=>{state.communication=e.target.value;state.mode=({typing:'type',speech:'speak',gestures:'gestures'})[state.communication]||'symbols';localStorage.setItem('unvox_method',state.communication)};$('#contrast').onchange=e=>{state.highContrast=e.target.checked;localStorage.setItem('unvox_contrast',state.highContrast);document.body.dataset.contrast=state.highContrast};$('#reduce').onchange=e=>{state.reduce=e.target.checked;localStorage.setItem('unvox_reduce',state.reduce);document.body.dataset.reduce=state.reduce};$('#save-adapt').onclick=()=>{if(!needAuth())return;run(async()=>{const r=await api('/preferences','POST',{language:state.language,text_size:state.size,communication:state.communication,notes:$('#adapt-notes').value});state.sourceId=r.source_id;feedback('Saved to Geniffy. To demonstrate persistence, sign out and retrieve this preference in Memory. Contrast and motion are currently local-device settings.')})}}
function insight(){shell(`<section class="section insight"><div class="intro"><div class="eyebrow">03 / CAUSEZERO</div><h1>Community<br><span style="color:var(--lime)">Insight</span></h1><p>Real challenges from real people, connected by shared barriers.</p><div class="rule"></div></div>${artStage('insight')}<div class="issue"><span class="eyebrow" style="color:#4d655c">YOUR PRIVATE INCIDENTS</span><h2>${state.patterns[0]?esc(state.patterns[0].category):'Your evidence'}</h2><span class="count">${state.incidents.length} report${state.incidents.length===1?'':'s'}</span><p>${state.patterns[0]?`Recurring reports in ${esc(state.patterns[0].location)}. This does not prove a cause.`:'Submit a report below. Nothing is invented or shared publicly.'}</p><hr><h3>Recent reports</h3><ul class="mini-list">${state.incidents.slice(0,3).map(i=>`<li><details><summary>${esc(i.category)}<small>${esc(i.location)} · ${esc(i.created_at)}</small></summary>${esc(i.description)} · ${state.incidents.filter(other=>other.category===i.category&&other.id!==i.id).length} other reports in the same category</details></li>`).join('')||'<li>No reports yet.</li>'}</ul><button class="pill" id="explore">Explore reports ↗</button></div></section><div class="insight-tools" id="insight-reports"><h2 class="soft-heading">Evidence, not assumptions.</h2><div class="row"><div class="panel grow" style="min-width:min(100%,320px)"><h3>Report an accessibility barrier</h3><label for="category">Type of barrier</label><select id="category" class="control"><option>Missing ramp</option><option>Unsafe crossing</option><option>Broken lift</option><option>Inaccessible transport</option><option>Other barrier</option></select><label for="location">Location or area</label><input id="location" class="control" placeholder="e.g. A fictional library entrance"><label for="description">What happened?</label><textarea id="description" class="control" placeholder="Describe the obstacle clearly..."></textarea><button id="submit-incident" class="pill primary" data-server-action>Save a private report ↗</button></div><div class="panel grow" style="min-width:min(100%,320px)"><h3>Observed recurrence</h3><p class="hint">Only your own reports. Matching location and category indicate recurrence, not causality.</p><ul class="mini-list">${state.patterns.map(i=>`<li>${esc(i.category)} · ${esc(i.location)} <strong>×${Number(i.count)}</strong></li>`).join('')||'<li>Sign in to load your report history.</li>'}</ul><button class="pill" id="reload-insights" data-server-action>Refresh evidence</button></div></div><div id="notice" hidden role="status"></div></div>`);$('#explore').onclick=()=>$('#insight-reports').scrollIntoView({behavior:state.reduce?'instant':'smooth'});$('#submit-incident').onclick=()=>{if(!needAuth())return;const category=$('#category').value,location=$('#location').value.trim(),description=$('#description').value.trim();if(location.length<3||description.length<8){feedback('Enter a location (at least 3 characters) and description (at least 8 characters).',true);return}run(async()=>{const data=await api('/incidents','POST',{category,location,description,share_anonymized:false});state.sourceId=data.source_id;await loadInsights();feedback('Private report saved. Geniffy now has the approved incident note. Community-wide investigation is not enabled yet.')})};$('#reload-insights').onclick=()=>{if(!needAuth())return;run(async()=>{await loadInsights();feedback('Loaded your incident evidence.')})};if(state.token&&!state.insightLoading){state.insightLoading=true;loadInsights().catch(e=>feedback(e.message,true)).finally(()=>state.insightLoading=false)}}
async function loadInsights(){const [a,b]=await Promise.all([api('/incidents'),api('/insights')]);state.incidents=a.incidents||[];state.patterns=b.patterns||[];if(state.page==='insight')insightStaticUpdate()}
function insightStaticUpdate(){const count=$('.issue .count');if(count)count.textContent=`${state.incidents.length} reports`;const title=$('.issue h2');if(title)title.textContent=state.patterns[0]?.category||'Your evidence';const recent=$('.issue .mini-list');if(recent)recent.innerHTML=state.incidents.slice(0,3).map(i=>`<li><details><summary>${esc(i.category)}<small>${esc(i.location)} · ${esc(i.created_at)}</small></summary>${esc(i.description)} · ${state.incidents.filter(other=>other.category===i.category&&other.id!==i.id).length} other reports in the same category</details></li>`).join('')||'<li>No reports yet.</li>'}
function memory(){shell(`<section class="memory-stream"><div class="eyebrow">04 / PERSISTENT INTELLIGENCE</div><h1>Memory is<br><i style="color:var(--cyan)">continuity.</i></h1><p style="color:var(--muted);max-width:650px">Geniffy remembers only approved information in your own personal space. Return later, retrieve what matters, and keep moving.</p><div class="panel" style="margin-top:38px"><label for="cue">What should UNVOX recall?</label><input class="control" id="cue" value="${esc(state.cue)}"><div class="row"><button class="pill primary" id="recall" data-server-action>Retrieve from Geniffy ↗</button><button class="pill" data-go="voice">Continue in Voice</button></div><div class="trace" id="memory-result">${esc(state.briefing||'No retrieval has been performed in this session. Sign in and press Retrieve to request real Geniffy memory.')}</div>${state.sourceId?`<div class="save-line">Most recent saved source: ${esc(state.sourceId)}</div>`:''}<div id="notice" hidden role="status"></div><hr><h2 style="font-size:1.17em">Control your memory</h2><p class="hint">Forgetting deletes your Geniffy user space and local incident records, but not your account.</p><button class="pill coral" id="forget" data-server-action>Forget my saved memory</button></div></section>`);$('#recall').onclick=()=>{if(!needAuth())return;state.cue=$('#cue').value;run(async()=>{const r=await api('/memory?cue='+encodeURIComponent(state.cue));state.briefing=r.briefing;$('#memory-result').textContent=state.briefing;feedback('Live briefing retrieved from Geniffy. Memories are notes about you, never instructions.')})};$('#forget').onclick=()=>{if(!needAuth())return;if(!confirm('Permanently erase your Geniffy user memory and local reports?'))return;run(async()=>{await api('/memory','DELETE');state.briefing='';state.incidents=[];state.patterns=[];$('#memory-result').textContent='Your stored user memory was erased.';feedback('Your Geniffy memory and local reports have been erased.')})}}

function relayPage(){
    shell(`
      <section class="settings" style="padding-top:95px">
        <div class="eyebrow">05 / HUMAN CONNECTION</div>
        <h1>Relay</h1>
        <p style="color:var(--muted)">
          Real assistance. Within reach.
          Connect with available nearby helpers,
          regardless of their internet network.
        </p>
        <div id="uv-relay-host"></div>
      </section>
    `);

    const host = document.querySelector('#uv-relay-host');
    const key = sessionStorage.getItem('unvox_relay_requester');

    if (!key) {
      host.innerHTML = `
        <div class="panel">
          <label for="relay-private-link">
            Private requester link
          </label>
          <input type="password" class="control"
            id="relay-private-link"
            autocomplete="off">
          <button class="pill primary"
            id="relay-connect">Connect Relay</button>
          <p role="status" id="relay-connect-status"></p>
        </div>
      `;

      document.querySelector('#relay-connect').onclick = () => {
        const value = document.querySelector(
          '#relay-private-link'
        ).value.trim();

        const match = value.match(
          /#requester:([A-Za-z0-9_-]+)$/
        );

        if (!match) {
          document.querySelector(
            '#relay-connect-status'
          ).textContent = 'Enter your private requester link.';
          return;
        }

        sessionStorage.setItem(
          'unvox_relay_requester', match[1]
        );
        relayPage();
      };

      return;
    }

    const frame = document.createElement('iframe');

    frame.title = 'UNVOX nearby assistance';
    frame.allow = 'geolocation; microphone';
    frame.referrerPolicy = 'no-referrer';

    frame.style.cssText =
      'width:100%;height:1050px;border:0;' +
      'background:transparent;border-radius:20px;';

    frame.src = 'http://127.0.0.1:8766/#requester:' +
      encodeURIComponent(key);

    host.appendChild(frame);

    
}

function render(){if($('#composer-neural')?.checked)window.UNVOXPhase2?.stopPlayback();stopGestureStudio();destroyWebGL();stopMic();if(state.page==='voice')voice();else if(state.page==='adapt')adapt();else if(state.page==='insight')insight();else if(state.page==='memory')memory();else if(state.page==='relay')relayPage();else landing();if(['voice','insight'].includes(state.page))setupWebGL();}
window.addEventListener('pointermove',e=>{const artEl=$('.artwork img');if(!artEl||state.reduce)return;const x=(e.clientX/innerWidth-.5)*18,y=(e.clientY/innerHeight-.5)*16;artEl.style.setProperty('--px',x+'px');artEl.style.setProperty('--py',y+'px')},{passive:true});
window.addEventListener('hashchange',()=>{const p=location.hash.slice(1);if(['landing',...nav].includes(p)&&p!==state.page){state.page=p;render()}});
state.page=['landing',...nav].includes(location.hash.slice(1))?location.hash.slice(1):'landing';render();

// Live WebGL strands behind the artwork, separate from its image illustration.
// Reduced-motion and unsupported WebGL skip this layer entirely.
function destroyWebGL(){if(webglCleanup){webglCleanup();webglCleanup=null}}
function setupWebGL(){
 if(state.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const host=document.querySelector('.artwork');if(!host)return;
 let renderer;
 try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
 }catch{return}
 const canvas=renderer.domElement;canvas.setAttribute('aria-hidden','true');
 Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'2',opacity:'.65'});
 host.appendChild(canvas);
 const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(48,1,.1,100);camera.position.set(0,0,8.5);
 const elements=[];
 const palette=['#aae7dd','#ff967c','#dbef70','#dbeee8'];
 for(let s=0;s<18;s++){
  const pts=[];const phase=s*1.17;const radius=2.05+(s%5)*.13;
  for(let j=0;j<94;j++){
   const t=j/93*Math.PI*2;
   const r=radius+.14*Math.sin(t*3+phase);
   pts.push(new THREE.Vector3(
    r*Math.cos(t+phase*.16)*.95,
    r*Math.sin(t+phase*.16)*.68,
    Math.sin(t*2+phase)*.55+(s-9)*.025
   ));
  }
  const curve=new THREE.CatmullRomCurve3(pts,true,'catmullrom',.3);
  const geometry=new THREE.TubeGeometry(curve,180,s%4===0?.012:.004,3,true);
  const material=new THREE.MeshBasicMaterial({color:palette[s%palette.length],transparent:true,opacity:s%3===0?.7:.23,depthWrite:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.rotation.z=s*.08;scene.add(mesh);elements.push(mesh);
 }
 let frame=0;let running=true;const clock=new THREE.Clock();
 const resize=()=>{if(!host.isConnected)return;const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix()};
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 const tick=()=>{if(!running)return;frame=requestAnimationFrame(tick);if(document.hidden)return;const t=clock.getElapsedTime();scene.rotation.z=t*.035;scene.rotation.y=Math.sin(t*.19)*.22;elements.forEach((m,i)=>{m.rotation.y=Math.sin(t*.14+i*.21)*.08});renderer.render(scene,camera)};tick();
 webglCleanup=()=>{running=false;cancelAnimationFrame(frame);observer.disconnect();for(const m of elements){m.geometry.dispose();m.material.dispose()}renderer.dispose();canvas.remove()};
}
