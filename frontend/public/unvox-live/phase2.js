/* UNVOX PHASE 2 */
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={vision:'VISION',echo:'ECHO',voice:'SPEAK',motion:'MOTION',clarity:'CLARITY',read:'READ'};
let active='',root=null,stops=[],draft='',visionText='',captionText='',readText='',steps=['Identify what you need.','Choose one action.','Review your progress.'],step=0,scheduled=false,returnFocus=null;
const token=()=>sessionStorage.getItem('sentra_token')||'';
let owner=token();function resetIfChanged(){if(owner!==token()){stop();preferredLanguage=draft=visionText=captionText=readText='';steps=['Identify what you need.','Choose one action.','Review your progress.'];step=0;owner=token();active='';root?.remove();root=null;}}
let generation=0;function stop(){generation++;for(const fn of stops.splice(0)){try{fn()}catch(_){}}stopSpeech();media('release-workspace');}
function status(t){if(!root)return;const p=$('#uv2-status',root);if(p)p.textContent=t;}
const btn=(id,label)=>`<button type="button" id="uv2-${id}">${label}</button>`;
const field=(id,label,value='',rows=4)=>`<label for="uv2-${id}">${label}</label><textarea id="uv2-${id}" rows="${rows}">${esc(value)}</textarea>`;
const actions=(...a)=>`<div class="uv2-actions">${a.join('')}</div>`;
function language(){return $('#uv2-lang',root)?.value||'en-IN';}
let audioJob, captureVision, preferredLanguage='';
function media(owner) {
  window.dispatchEvent(new CustomEvent('unvox-media',{detail:owner}));
}
function stopSpeech() {
  if (!audioJob) return;
  const job=audioJob;
  audioJob=null;
  job.abort();
  window.speechSynthesis?.cancel();
}
function cancelInput() {
  if ((active==='echo'||active==='voice')&&stops.length) stop();
}
window.addEventListener('unvox-media',e=>{
  if(e.detail==='emergency'&&active==='vision')captureVision?.('stop');
  if(!e.detail.startsWith('release-')&&e.detail!=='workspace'){
    cancelInput();stopSpeech();media('release-workspace');
  }
});
async function speak(t,lang=language(),composer=false) {
  if (!t.trim()) return status('Enter text first.');
  cancelInput();
  stopSpeech();
  media('workspace');
  const job=audioJob=new AbortController();
  const {signal}=job;
  try {
    const online=composer?$('#composer-neural')?.checked:$('#uv2-neural',root)?.checked;
    if(online&&!token())throw Error('Sign in to use online neural speech.');
    const voice=window.speechSynthesis?.getVoices().find(v=>v.lang.toLowerCase().startsWith(lang.slice(0,2)));
    if(!online && !window.speechSynthesis) throw Error('Speech output unavailable.');
    if(!online && lang!=='en-IN' && !voice) throw Error('No matching device voice installed. Text remains available.');
    for(const chunk of t.match(/[\s\S]{1,220}(?:\s|$)|[\s\S]{1,220}/gu)||[]) {
      if(signal.aborted) break;
      if(online) {
        const bengali=lang==='bn-IN';
        const res=await fetch(bengali?'/api/sense/bengali-speech':'/api/unvox/speech',{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(26000)]),
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},
          body:JSON.stringify({text:chunk,consent:true,...(bengali?{}:{language:lang})})});
        if(!res.ok) throw Error('Online neural speech unavailable. Check sign-in and connection.');
        const blob=await res.blob();
        if(signal.aborted) return;
        const url=URL.createObjectURL(blob);
        const player=new Audio(url);
        try {
          await new Promise((resolve,reject)=>{
            player.onended=resolve;
            player.onerror=()=>reject(Error('Online playback failed.'));
            signal.addEventListener('abort',()=>{player.pause();resolve();},{once:true});
            player.play().catch(reject);
          });
        } finally {URL.revokeObjectURL(url);}
      } else {
        await new Promise((resolve,reject)=>{
          const u=new SpeechSynthesisUtterance(chunk);
          u.lang=lang;
          if(voice) u.voice=voice;
          u.onend=resolve;
          u.onerror=()=>reject(Error('Device speech failed. Check your voice settings or enable online speech and try again.'));
          signal.addEventListener('abort',resolve,{once:true});
          speechSynthesis.speak(u);
        });
      }
    }
  } catch(err) {
    if(!signal.aborted){
      if(composer)window.dispatchEvent(new CustomEvent('unvox-playback-error',{detail:err.message}));
      else status(err.message);
    }
  } finally {
    if(audioJob===job){audioJob=null;media('release-workspace');}
  }
}
const neuralConsent='<label class="uv2-check"><input type="checkbox" id="uv2-neural">Use online neural speech. Send spoken text to Microsoft for playback in this tool.</label>';
async function callAI(path,body,signal) {
  if(!token()) throw Error('Sign in to use Gemini, then select your photo or task again.');
  if(!navigator.onLine) throw Error('Offline. Connect to use Gemini.');
  const res=await fetch('/api/unvox/'+path,{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},
    body:JSON.stringify({...body,language:language(),consent:true})});
  const data=await res.json().catch(()=>null);
  if(!res.ok) throw Error(res.status===401?'Session expired. Sign in again.':typeof data?.detail==='string'?data.detail:'Service error HTTP '+res.status);
  if(!data) throw Error('Empty server response. Check the API proxy.');
  return data;
}
function langSelect(){return '<label for="uv2-lang">Speech language</label><select id="uv2-lang"><option value="en-IN">English</option><option value="bn-IN">বাংলা</option><option value="hi-IN">हिन्दी</option></select>';}
async function claimInput(){
  const gen=generation;
  // A stop or an emergency must invalidate even a still-pending permission prompt.
  stops.push(()=>{});
  media('workspace');
  // Standby and the ordinary command recognizer must finish yielding first.
  const waits=[];
  window.dispatchEvent(new CustomEvent('unvox-mic-handoff',{detail:{waitUntil:p=>waits.push(p)}}));
  const free=(await Promise.all(waits)).every(Boolean);
  if(gen!==generation||!root?.isConnected)return false;
  if(!free||document.hidden){
    media('release-workspace');
    status('Microphone is still busy. Try again when it is free.');
    return false;
  }
  return true;
}
async function listen(onText,continuous=false){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R)return status('Browser speech recognition is unavailable. Use typed input.');
  const gen=generation;
  if(!await claimInput()||generation!==gen)return;
  let live=true,failed=false,r;
  function finish(message){
    if(!live)return;
    live=false;
    if(gen===generation){
      media('release-workspace');
      if(message)status(message);
    }
  }
  try{
    r=new R();r.lang=language();r.continuous=continuous;r.interimResults=true;
    stops.push(()=>{if(live){live=false;try{r.abort();}catch{}}});
    r.onresult=e=>{
      if(!live||gen!==generation)return;
      for(let i=e.resultIndex;i<e.results.length;i++)onText(e.results[i][0].transcript,e.results[i].isFinal);
    };
    r.onerror=e=>{
      failed=true;
      if(live)status(['not-allowed','service-not-allowed'].includes(e.error)?
        'Microphone permission was denied. Allow it in browser settings or use typed input.':
        'Speech recognition stopped: '+e.error+'. You can type instead.');
    };
    r.onend=()=>finish(failed?'':'Listening ended. Start again if needed.');
    r.start();status('Listening. Browser speech recognition may use an online service.');
  }catch(e){finish('Unable to start speech recognition. Check microphone access and try again.');}
}

function bind(id,fn){const el=$('#uv2-'+id,root);if(el)el.addEventListener('click',fn);}
function textValue(id){return $('#uv2-'+id,root)?.value||'';}
function bridgeVoice(t,gesture=false){if(t!==null)draft=t;const before=token();if(location.hash==='#voice')close();else location.hash='#voice';let tries=0;const apply=()=>{if(token()!==before)return;const b=gesture?document.querySelector('[data-mode="gestures"]'):null;const input=document.querySelector('#message');if(gesture&&b){b.click();return;}if(!gesture&&input){if(input.value.trim()&&input.value!==draft){open('voice');status('Existing Voice composer draft preserved. Your workspace draft is still here.');return;}input.value=draft;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();return;}if(++tries<25)setTimeout(apply,100);};setTimeout(apply,100);}
function content(n){switch(n){
case 'vision':return `
  <p>Choose a photo or take one. Review the result before relying on it. This tool cannot guide navigation or identify hazards reliably.</p>
  <label for="uv2-image">Choose a photograph</label>
  <input id="uv2-image" type="file" accept="image/*" aria-describedby="uv2-file-info">
  <p id="uv2-file-info" role="status">No photo selected. Maximum 12 MB.</p>
  ${actions(btn('camera-start','Open camera'),btn('capture','Take photo'),btn('camera-stop','Close camera'))}
  <video id="uv2-viewfinder" aria-label="Live camera preview" muted playsinline hidden></video>
  <img id="uv2-preview" alt="Selected photograph" hidden>
  ${langSelect()}${neuralConsent}
  <label class="uv2-check"><input type="checkbox" id="uv2-consent" aria-describedby="uv2-privacy">Allow Gemini to analyze this photo and my questions.</label>
  <p id="uv2-privacy">Applies to this photo until you change it, uncheck consent or leave. Leave unchecked for on-device OCR. Select the language of the text first.</p>
  ${actions(btn('describe','Describe &amp; Speak'),btn('ocr','Extract text'))}
  <label for="uv2-question">Ask about this photo by typing or using SENSE</label>
  <input id="uv2-question" maxlength="600">
  ${actions(btn('ask','Ask about photo'),btn('stop','Stop'))}
  <p id="uv2-feedback" role="status" aria-live="polite"></p>
  ${field('visiontext','Result',visionText)}
  ${actions(btn('say','Repeat result'),btn('to-read','Open result in READ'))}`;
case 'echo':return '<p>Live captions and an optional loud-sound visual alert. Captions can be incorrect; loud-sound detection does not identify alarms or emergencies.</p>'+langSelect()+actions(btn('caption','Start live captions'),btn('stop','Stop listening'))+field('captions','Captions',captionText,6)+'<p id="uv2-interim" aria-hidden="true"></p><h3>Environmental sound level</h3><label for="uv2-threshold">Alert threshold (relative level)</label><input id="uv2-threshold" type="range" min="10" max="80" value="30"><meter id="uv2-meter" min="0" max="100" value="0" aria-label="Sound level"></meter><p id="uv2-alert" role="status" aria-live="polite">Sound monitoring off.</p>'+actions(btn('monitor','Start sound monitoring'),btn('silence','Stop monitoring'),btn('to-voice','Use captions in SPEAK'));
case 'voice':return '<p>Compose with text, common phrases or speech. Your current workspace draft stays available when you switch tools during this session.</p>'+langSelect()+field('draft','Your message',draft,5)+'<div class="uv2-phrases">'+['I need help','Please wait','Yes','No','I need water','Please repeat','I want to go home','I need a break'].map(t=>`<button type="button" data-phrase="${esc(t)}">${esc(t)}</button>`).join('')+'</div><div id="uv2-suggestions" class="uv2-actions" role="group" aria-label="Suggested phrases"></div>'+actions(btn('dictate','Dictate message'),btn('stop','Stop listening'),btn('say','Speak message'),btn('remember-phrase','Learn this phrase for this session'),btn('composer','Continue on the Voice page'),btn('gestures','Open personal gesture training'))+'<details><summary>Personal speech correction</summary><p>Optional exact phrase correction for this session; not a trained speech recognition model.</p><label for="uv2-heard">Recognized phrase</label><input id="uv2-heard"><label for="uv2-correct">Intended phrase</label><input id="uv2-correct">'+btn('correction','Add correction')+'</details>';
case 'motion':return langSelect()+'<p>Single-switch scanning and personal gesture access. Camera-based head-position control is experimental and only available where the browser supports face detection.</p>'+actions(btn('gestures','Open personal gesture training'),btn('scan','Start switch scanning'),btn('stop','Stop scanning'))+'<label for="uv2-speed">Scan interval</label><select id="uv2-speed"><option value="1200">1.2 seconds</option><option value="2000">2 seconds</option><option value="3000">3 seconds</option></select><p>Press Space to select the highlighted tile. Escape stops scanning. Keyboard Tab and Enter always work.</p><div class="uv2-phrases" id="uv2-targets">'+['I need help','Yes','No','Please wait'].map(t=>`<button type="button" data-phrase="${t}">${t}</button>`).join('')+'</div>'+field('draft','Selected message',draft,3)+actions(btn('say','Speak selected message'),btn('composer','Continue in Voice'))+'<h3>Experimental head control</h3><video id="uv2-camera" muted playsinline hidden></video><p id="uv2-head-status">Camera off.</p>'+actions(btn('head','Enable head-position preview'),btn('calibrate','Calibrate center'),btn('head-stop','Stop camera'));
case 'clarity':return langSelect()+'<label for="uv2-task">Task to break down</label><input id="uv2-task" maxlength="600"><label class="uv2-check"><input type="checkbox" id="uv2-task-consent">Allow sending this task to Gemini for suggested steps.</label>'+actions(btn('generate','Suggest steps with Gemini'))+'<p>Break a task into short, manageable steps. Edit the list to fit your own needs.</p>'+field('steps','One step per line',steps.join('\n'),5)+actions(btn('apply','Use these steps'))+'<div aria-live="polite" aria-atomic="true"><p id="uv2-progress"></p><h3 id="uv2-step"></h3></div>'+actions(btn('prev','Previous step'),btn('next','Next step'),btn('say','Read this step aloud'),btn('stop-voice','Stop speech'))+'<h3>Session reminder</h3><label for="uv2-min">Minutes</label><input id="uv2-min" type="number" min="1" max="120" value="5">'+actions(btn('reminder','Start reminder'),btn('cancel-reminder','Cancel reminder'))+'<p>Reminder works only while this page and workspace remain open.</p>';
case 'read':return '<p>Adjust text for comfortable reading. Paste text or bring extracted text from VISION.</p>'+field('reading','Text to read',readText,7)+'<label for="uv2-size">Text size</label><input id="uv2-size" type="range" min="16" max="38" value="22"><label for="uv2-spacing">Letter spacing</label><input id="uv2-spacing" type="range" min="0" max="4" value="1"><label class="uv2-check"><input id="uv2-contrast" type="checkbox"> High-contrast reading view</label><label class="uv2-check"><input id="uv2-font" type="checkbox"> Use simple sans-serif font</label><div id="uv2-reader" role="region" tabindex="0" aria-label="Reading preview"></div>'+langSelect()+actions(btn('say','Read aloud'),btn('stop','Stop reading'),btn('line','Highlight next paragraph'),btn('reset-line','Clear highlight'),btn('vision','Extract text from a photo'));
}}
const learned=new Map(),corrections=new Map();let lastOwner=token();
const themes = {
  vision: ['#65e5ff','#267aff','See the details. Read the scene.', 'Image analysis', 'M2 12Q12 -4 22 12Q12 28 2 12ZM16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0'],
  echo: ['#c4acff','#6655ff','Follow sound in words.', 'Live captions', 'M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4'],
  voice: ['#54eedb','#ff907d','Say it your way.', 'Phrase composer', 'M6 4h12q3 0 3 3v8q0 3-3 3H9l-6 4V7q0-3 3-3ZM8 11h8'],
  motion: ['#ffbf65','#ff6324','One switch, more control.', 'Switch access', 'M3 12a9 9 0 0 1 18 0M7 12a5 5 0 0 1 10 0M12 12v10'],
  clarity: ['#ffa8ce','#ef4287','One step at a time.', 'Guided tasks', 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M7 12l4 4 6-8'],
  read: ['#94ffd1','#0dc6b4','Find your reading rhythm.', 'Reading guide', 'M3 5h18M3 10h13M3 15h18M3 20h10']
};
const repeat = (count, draw) => Array.from({length:count}, (_,i)=>draw(i)).join('');
const line = (d, width=1, color='currentColor') =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
const dot = (x,y,r=5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--tone)" filter="url(#uv2-halo)"/>`;
const label = (x,y,t,size=14) => `<text x="${x}" y="${y}" font-size="${size}" fill="#f4f8ff">${t}</text>`;
const glass = (x,y,w,h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#081421" fill-opacity=".91" stroke="var(--tone)" stroke-opacity=".55"/>`;
function illustration(n) {
  switch(n) {
    case 'vision':
      return `<g transform="translate(220 215)">
        <circle r="155" stroke="currentColor" stroke-dasharray="1 7" stroke-width="6"/>
        <circle r="135" stroke="currentColor" stroke-dasharray="62 150" stroke-width="3"/>
        ${repeat(70,i=>`<ellipse rx="118" ry="68" transform="rotate(${i*2.57})" stroke="url(#uv2-light)" opacity=".52"/>`)}
        <circle r="62" fill="url(#uv2-orb)"/>${dot(-23,-26,9)}
        ${repeat(4,i=>`<g transform="rotate(${90*i})">${line('M-142 -99v-43h43',2,'currentColor')}</g>`)}
      </g>
      ${glass(25,104,96,38)}${dot(44,123,3)}${label(56,128,'Object')}
      ${glass(282,278,130,68)}${label(300,302,'Text · OCR')}
      ${line('M300 316h92M300 329h62',3)}
      <g filter="url(#uv2-halo)">${line('M20 234H420',2,'#adfaff')}</g>
      ${repeat(8,i=>line('M45 '+(237+i*3)+'h350',1,'#56e7ff35'))}`;
    case 'echo':
      return repeat(22,i=>`<circle cx="220" cy="196" r="${40+i*6}" stroke="url(#uv2-light)" opacity="${.8-i*.035}"/>`)+
        `<g filter="url(#uv2-halo)">${repeat(51,i=>{
          const h=4+Math.sin(i*Math.PI/50)**2*(21+64*Math.cos(i*.4)**2);
          return line(`M${20+i*8} ${196-h}v${2*h}`,4,i%5?'currentColor':'#f2eaff');
        })}</g>${glass(81,300,278,59)}${label(105,337,'CC')}${line('M145 316v27',1,'currentColor')}${label(164,337,'I can hear you.',19)}`;
    case 'voice':
      return repeat(46,i=>line(`M0 ${210+i} C140 ${-40+i*6} 280 ${510-i*7} 440 ${170+i}`,.85,'url(#uv2-light)'))+
        `<path d="M76 72h169q18 0 18 18v42q0 18-18 18H117l-31 23v-23H76q-18 0-18-18V90q0-18 18-18Z" stroke="currentColor" fill="#123638"/>
        ${label(82,119,'Please wait',21)}${repeat(5,i=>line(`M${209+i*7} ${104-4*Math.min(i,4-i)}v${14+8*Math.min(i,4-i)}`,3,'currentColor'))}
        <path d="M212 270h157q18 0 18 18v32q0 18-18 18h-10v22l-30-22H212q-18 0-18-18v-32q0-18 18-18" fill="#ffc0af"/>
        <text x="223" y="311" fill="#271416" font-size="19">Take your time.</text>
        ${glass(60,301,99,42)}${repeat(3,i=>dot(87+i*22,322,4))}`;
    case 'motion':
      return repeat(42,i=>line(`M${40+i} 274 C${160+i} -105 ${490-i*6} ${156+i*5} 239 214 S239 11 369 92`,.85,'url(#uv2-light)'))+
        `<circle cx="369" cy="92" r="32" stroke="currentColor"/>${dot(369,92,12)}
        ${repeat(4,i=>`<rect x="${49+i*88}" y="310" width="76" height="52" rx="13" stroke="currentColor" fill="${i===1?'currentColor':'#211c18'}"/>
        <text x="${76+i*88}" y="342" fill="${i===1?'#201000':'#ffdb9a'}">0${i+1}</text>`)}
        ${line('M153 297h44',4,'currentColor')}`;
    case 'clarity':
      return `<g transform="translate(220 188)">
        ${repeat(36,i=>`<ellipse rx="${153-i*2}" ry="${98-i}" transform="rotate(${i*5})" stroke="url(#uv2-light)" opacity=".58"/>`)}
        <circle r="59" fill="url(#uv2-orb)"/>${line('M-21 0l14 15 30-33',5,'white')}
      </g>${line('M75 361H365',2)}${repeat(3,i=>dot(75+i*145,361,i===1?10:5))}
      <circle cx="220" cy="361" r="20" stroke="currentColor"/>`;
    case 'read':
      return repeat(3,i=>`<g transform="rotate(${(i-2)*6} 220 350)" opacity="${.3+i*.35}">${glass(88,62,278,304)}</g>`)+
        repeat(7,i=>line(`M117 ${97+i*38}h${[154,211,181,195,218,160,203][i]}`,8,'#91b9b5'))+
        `<rect x="43" y="181" width="368" height="60" rx="8" fill="currentColor" filter="url(#uv2-halo)"/>
        <text x="111" y="220" font-family="Georgia,serif" font-size="26" fill="#042822">Line by line.</text>
        ${repeat(10,i=>line(`M${300+i*10} 182v${i%3?6:14}`,1,'#07584a'))}`;
  }
}
function artwork(n) {
  return `<div class="uv2-art" aria-hidden="true">
    <svg viewBox="0 0 440 420" fill="none" focusable="false">
      <defs>
        <linearGradient id="uv2-light" gradientUnits="userSpaceOnUse" x1="-100" x2="380" y2="180">
          <stop stop-color="var(--tone)"/><stop offset=".55" stop-color="var(--flare)"/><stop offset="1" stop-color="var(--tone)"/>
        </linearGradient>
        <radialGradient id="uv2-orb" cx=".35" cy=".27" r=".76">
          <stop stop-color="var(--tone)"/><stop offset=".45" stop-color="var(--flare)"/><stop offset=".89" stop-color="#100e23"/><stop offset="1" stop-color="var(--tone)"/>
        </radialGradient>
        <filter id="uv2-halo" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="7"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      ${illustration(n)}
    </svg>
    <span>Fig. 0${Object.keys(names).indexOf(n)+1} &nbsp; / &nbsp; ${themes[n][3]}</span>
  </div>`;
}
function open(n) {
  // Retain the original key for drafts, the existing theme and Access DNA.
  if(n==='speak')n='voice';
  resetIfChanged();
  if (!Object.prototype.hasOwnProperty.call(names,n)) return false;
  if(active===n && root?.isConnected){
    root.scrollIntoView({block:'start',behavior:'instant'});
    $('#uv2-title',root)?.focus({preventScroll:true});return true;
  }
  if(!root?.isConnected){
    const source=document.activeElement;
    returnFocus=(source&&source!==document.body&&source.isConnected&&!source.closest('[hidden],#uv-hf-panel,#uv3-panel'))?
      source:document.querySelector('[data-uv2-link="'+n+'"]')||$('#uv-hf-trigger');
  }
  if (lastOwner!==token()) { learned.clear(); corrections.clear(); lastOwner=token(); }
  stop();
  active=n;
  const main=$('main.shell')||$('main');
  if (!main) return false;
  root?.remove();
  root=document.createElement('section');
  root.id='uv2-workspace';
  (main.querySelector('#uv-ability-suite')||main).append(root);
  root.setAttribute('aria-labelledby','uv2-title');
  const [tone,flare,tagline]=themes[n];
  root.style.setProperty('--tone',tone);
  root.style.setProperty('--flare',flare);
  root.dataset.tool=n;
  root.innerHTML=`
    <div class="uv2-header">
      <small>UNVOX / Accessibility workspace</small>
      ${btn('close','Close workspace')}
    </div>
    <nav aria-label="Accessibility tools" class="uv2-actions">
      ${Object.keys(names).map(k=>`<button type="button" data-uv2-open="${k}" aria-pressed="${k===n}">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${themes[k][4]}"/></svg>
        ${names[k]}</button>`).join('')}
    </nav>
    <div class="uv2-layout">
      <div class="uv2-body">
        <h2 id="uv2-title" tabindex="-1">${names[n]}</h2>
        <div class="uv2-tagline">${tagline}</div>
        ${!token()&&['vision','clarity'].includes(n)?'<p>Gemini requires sign-in. Sign in before adding a photo or task.</p>'+actions(btn('login','Sign in for Gemini')):''}
        ${content(n)}${['voice','read','clarity','motion'].includes(n)?neuralConsent:''}
        <p id="uv2-status" role="status" aria-live="polite"></p>
      </div>
      ${artwork(n)}
    </div>`;
  const tabs=[...root.querySelectorAll('[data-uv2-open]')];
  for(const b of tabs){
    b.onclick=()=>open(b.dataset.uv2Open);
    b.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const i=tabs.indexOf(b);
      const dest={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
      if(typeof dest!=='number')return;
      e.preventDefault();tabs[dest].focus();
    });
  }
  bind('close',close);
  bind('login',()=>$('#account')?.click());
  setup(n);
  root.scrollIntoView({block:'start',behavior:'instant'});
  $('#uv2-title',root).focus({preventScroll:true});
  return true;
}
function close(){
 if(!root)return;
 const tool=active,opener=returnFocus;returnFocus=null;
 stop();active='';root.remove();root=null;
 if(opener?.isConnected&&!opener.closest('[hidden],[inert]'))opener.focus();
 if(!document.activeElement||document.activeElement===document.body){
   const fallback=document.querySelector('[data-uv2-link="'+tool+'"]')||$('#uv-hf-trigger');
   fallback?.focus();
 }
}
function setup(n){const currentRoot=root;const stay=()=>active===n&&root===currentRoot&&root?.isConnected;const listenStop=()=>{stop();if(n==='echo')$('#uv2-interim',root).textContent='';status('Stopped.');};if(n!=='vision')bind('stop',listenStop);
 const lang=$('#uv2-lang',root);
 if(lang){
   lang.value=preferredLanguage||({Bengali:'bn-IN',Hindi:'hi-IN'}[localStorage.getItem('unvox_lang')]||'en-IN');
   lang.onchange=()=>{preferredLanguage=lang.value;cancelInput();stopSpeech();media('release-workspace');};
   }
 const optIn=$('#uv2-neural',root);
 if(optIn)optIn.onchange=()=>{stopSpeech();media('release-workspace');};
 if(n==='vision'){
   const el=id=>$('#uv2-'+id,root);
   const input=el('image'), preview=el('preview'), video=el('viewfinder');
   const consent=el('consent'), result=el('visiontext');
   let file, url, job, stream, cameraVersion=0, lastDescription='';
   function tell(text) {
     el('feedback').textContent=text;
     status('');
     speak(text,'en-IN');
   }
   function cancel(){
     job?.abort();job=null;
     stopSpeech();
     media('release-workspace');
     result.removeAttribute('aria-busy');el('lang').disabled=false;
   }
   function closeCamera(){
     ++cameraVersion;
     stream?.getTracks().forEach(t=>t.stop());
     stream=null;video.srcObject=null;video.hidden=true;
     el('capture').disabled=el('camera-stop').disabled=true;
     el('camera-start').disabled=false;
   }
   closeCamera();
   stops.push(()=>{cancel();closeCamera();if(url)URL.revokeObjectURL(url);captureVision=null;});
   function choose(photo){
     cancel();closeCamera();
     if(url) URL.revokeObjectURL(url);
     consent.checked=false;
     file=null;preview.hidden=true;preview.removeAttribute('src');
     lastDescription=visionText=result.value='';
     el('question').value='';
     el('file-info').textContent='No photo selected.';
     if(!photo){el('feedback').textContent='';return;}
     if(photo.size>12*1024*1024) return tell('Choose an image smaller than 12 MB.');
     file=photo;
     preview.src=url=URL.createObjectURL(photo);
     preview.hidden=false;
     el('file-info').textContent=photo.name+' selected.';
     tell('Photo ready. Review consent before using Gemini.');
   }
   input.onchange=()=>choose(input.files[0]);
   consent.onchange=()=>{if(!consent.checked)cancel();};
   result.oninput=()=>visionText=result.value;
   bind('camera-stop',()=>{closeCamera();tell('Camera closed.');});
   bind('camera-start',async()=>{
     closeCamera();
     const version=cameraVersion;
     el('camera-start').disabled=true;
     el('camera-stop').disabled=false;
     try{
       const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
       if(!stay()||version!==cameraVersion){acquired.getTracks().forEach(t=>t.stop());return;}
       video.srcObject=stream=acquired;video.hidden=false;
       await video.play();
       if(!stay()||version!==cameraVersion)return;
       el('capture').disabled=false;
       el('capture').focus();
       tell('Camera ready. Activate Take photo to capture.');
     }catch{
       if(stay()&&version===cameraVersion){closeCamera();tell('Camera permission denied or unavailable. Choose a photograph instead.');}
     }
   });
   bind('capture',()=>{
     const version=cameraVersion;
     if(!video.videoWidth)return tell('Camera still starting.');
     const c=document.createElement('canvas');
     c.width=video.videoWidth;c.height=video.videoHeight;
     c.getContext('2d').drawImage(video,0,0);
     c.toBlob(blob=>{
       if(!stay()||version!==cameraVersion)return;
       if(!blob)return tell('Capture failed. Try again.');
       input.value='';
       choose(new File([blob],'Camera photo.jpg',{type:'image/jpeg'}));
       consent.focus();
     },'image/jpeg',.92);
   });
   async function analyze(mode,question=''){
     if(!file)return tell('Choose an image first.');
     if(mode==='question'&&!question.trim())return tell('Ask a question first.');
     if(job)return;
     const request=job=new AbortController();
     const valid=()=>stay()&&job===request&&owner===token();
     result.setAttribute('aria-busy','true');el('lang').disabled=true;
     if(mode==='describe')lastDescription='';
     result.value=visionText='';
     tell('Analyzing photograph.');
     try{
       const bitmap=await createImageBitmap(file).catch(()=>{throw Error('Could not read this photo. Try a JPEG or PNG.');});
       let answer='',source='Device OCR';
       try{
         if(!valid())return;
         if(mode==='ocr'&&!consent.checked&&window.TextDetector){
           try { answer=(await new TextDetector().detect(bitmap)).map(r=>r.rawValue).join('\n').trim(); }catch{}
         }
         if(!valid())return;
         if(!answer){
           if(mode!=='ocr'&&!consent.checked)throw Error('Online analysis requires your consent for this photo.');
           const c=document.createElement('canvas');
           const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
           c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
           const ctx=c.getContext('2d');
           ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
           ctx.drawImage(bitmap,0,0,c.width,c.height);
           if(mode==='ocr'&&(!consent.checked||!token())){
             el('feedback').textContent='Reading text on this device…';
             try{answer=await window.unvoxLocalOCR(c,language(),request.signal);}
             catch{throw Error('Device OCR unavailable. Connect to load language files or try Gemini with consent.');}
             if(!answer)throw Error('No text recognized on device. Try a clearer crop.');
           }else{
           source='Gemini';
           let image=c.toDataURL('image/jpeg',.9).split(',')[1];
           if(image.length>3000000) image=c.toDataURL('image/jpeg',.7).split(',')[1];
           if(!image||image.length>3000000)throw Error('Photo too large. Try cropping it.');
           answer=(await callAI('vision',{image,mode,question},request.signal)).text?.trim();
           }
         }
       }finally{bitmap.close();}
       if(!valid())return;
       if(!answer)throw Error('No usable result received.');
       result.value=visionText=answer;
       if(mode==='describe')lastDescription=answer;
       el('feedback').textContent=source+' result ready. Verify important details.';
       status('');
       speak(({ 'en-IN':'Result ready. ', 'bn-IN':'ফলাফল প্রস্তুত। ', 'hi-IN':'परिणाम तैयार है। ' })[language()]+answer);
     }catch(err){if(valid())tell(err.message);}
     finally{if(valid()){job=null;result.removeAttribute('aria-busy');el('lang').disabled=false;}}
   }
   bind('stop',()=>{cancel();closeCamera();el('feedback').textContent='Stopped.';status('');});
   bind('describe',()=>analyze('describe'));
   bind('ocr',()=>analyze('ocr'));
   bind('ask',()=>analyze('question',el('question').value));
   bind('say',()=>result.value.trim()?speak(result.value):tell('No result yet. Choose Describe and Speak or Extract text first.'));
   bind('to-read',()=>{readText=result.value;open('read');});
   captureVision=(mode,q)=>mode==='repeat'?(lastDescription?speak(lastDescription):tell('No description yet.')):mode==='stop'?el('stop').click():analyze(mode,q);
 }
 if(n==='clarity'){
   let controller;
   stops.push(()=>controller?.abort());
   const approval=$('#uv2-task-consent',root);
   const revoke=()=>{
     if(controller){controller.abort();status('Request cancelled.');}
     approval.checked=false;
   };
   approval.onchange=()=>{if(!approval.checked)revoke();};
   $('#uv2-task',root).oninput=revoke;
   bind('generate',async()=>{
     const task=textValue('task').trim();
     if(!task)return status('Enter a task first.');
     if(!$('#uv2-task-consent',root).checked)return status('Allow sending this task to Gemini first.');
     const button=$('#uv2-generate',root);
     const previous=textValue('steps');
     controller=new AbortController();
     button.disabled=true;
     status('Generating a suggested plan…');
     try {
       const data=await callAI('clarity',{task},controller.signal);
       if(!stay()||owner!==token()||!$('#uv2-task-consent',root).checked)return;
       if(previous!==textValue('steps'))return status('Kept your edits. Request a new plan if needed.');
       if(!Array.isArray(data.steps)||!data.steps.length)throw Error('No steps returned.');
       $('#uv2-steps',root).value=data.steps.join('\n');
       status('Suggestions ready. Review and edit them, then choose Use these steps.');
       $('#uv2-steps',root).focus();
     }catch(e){if(stay()&&!controller.signal.aborted)status(e.message);}
     finally{controller=null;button.disabled=false;}
   });
 }
 if(n==='echo'){const captions=$('#uv2-captions',root);captions.oninput=e=>captionText=e.target.value;bind('caption',()=>{stop();listen((s,final)=>{if(!stay())return;if(final){captionText=(captionText+' '+s).trim().slice(-15000);captions.value=captionText;$('#uv2-interim',root).textContent='';}else $('#uv2-interim',root).textContent=s;},true);});bind('monitor',async()=>{stop();const gen=generation;if(!await claimInput()||gen!==generation||!stay())return;let stream,ctx;try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!stay()||gen!==generation){stream.getTracks().forEach(t=>t.stop());return;}ctx=new AudioContext();await ctx.resume();if(!stay()||gen!==generation){stream.getTracks().forEach(t=>t.stop());await ctx.close();return;}const a=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(a);const values=new Uint8Array(a.fftSize);let loud=false;const timer=setInterval(()=>{if(!stay())return;a.getByteTimeDomainData(values);const rms=Math.sqrt(values.reduce((sum,v)=>sum+((v-128)/128)**2,0)/values.length);const level=Math.min(100,Math.round(rms*350));$('#uv2-meter',root).value=level;const next=level>=Number(textValue('threshold'));if(next!==loud){loud=next;$('#uv2-alert',root).textContent=loud?'Loud sound detected.':'Sound level below threshold.';root.classList.toggle('uv2-loud',loud);}},150);stops.push(()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());ctx.close().catch(()=>{});currentRoot.classList.remove('uv2-loud');$('#uv2-meter',currentRoot).value=0;$('#uv2-alert',currentRoot).textContent='Sound monitoring off.';});status('Sound-level monitor active; audio stays on this device.');}catch(e){stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});if(stay()&&gen===generation){media('release-workspace');status('Microphone unavailable: '+e.message);}}});bind('silence',()=>{listenStop();$('#uv2-alert',root).textContent='Sound monitoring off.';});bind('to-voice',()=>{draft=captionText;open('voice');});}
 if(n==='voice'||n==='motion'){const input=$('#uv2-draft',root);const refresh=()=>{const box=$('#uv2-suggestions',root);if(!box)return;box.replaceChildren();
 const typed=input.value.trim().toLowerCase();
 const choices=new Map(learned);
 if(typed)for(const b of root.querySelectorAll('[data-phrase]')){
   if(b.dataset.phrase.toLowerCase().startsWith(typed)&&!choices.has(b.dataset.phrase))choices.set(b.dataset.phrase,0);
 }
 [...choices].filter(([p])=>!typed||p.toLowerCase().startsWith(typed)).sort((a,b)=>b[1]-a[1]).slice(0,4).forEach(([p])=>{const b=document.createElement('button');b.type='button';b.textContent=p;b.onclick=()=>{draft=p;input.value=p;};box.append(b);});};input.oninput=()=>{draft=input.value;refresh();};root.querySelectorAll('[data-phrase]').forEach(b=>b.onclick=()=>{draft=(draft+' '+b.dataset.phrase).trim();input.value=draft;status('Phrase added.');});bind('say',()=>speak(input.value));bind('composer',()=>bridgeVoice(input.value));bind('gestures',()=>bridgeVoice(null,true));bind('dictate',()=>{stop();listen((s,final)=>{if(final&&stay()){const p=corrections.get(s.trim().toLowerCase())||s;draft=(draft+' '+p).trim();input.value=draft;}});});bind('remember-phrase',()=>{const p=input.value.trim().slice(0,180);if(!p)return status('Enter a phrase first.');learned.set(p,(learned.get(p)||0)+1);refresh();status('Phrase learned for this session.');});bind('correction',()=>{const a=textValue('heard').trim().toLowerCase(),b=textValue('correct').trim();if(a&&b){corrections.set(a,b);status('Exact phrase correction added for this session.');}else status('Enter both phrases.');});refresh();}
 if(n==='motion'){bind('scan',()=>{stop();const targets=[...root.querySelectorAll('#uv2-targets button')];const targetGroup=$('#uv2-targets',root);targetGroup.tabIndex=0;targetGroup.setAttribute('role','group');targetGroup.setAttribute('aria-label','Switch scanning. Press Space to select.');targetGroup.focus();let i=0;const show=()=>{targets.forEach((b,j)=>b.classList.toggle('uv2-scanned',i===j));status('Highlighted: '+targets[i].textContent);};show();const timer=setInterval(()=>{i=(i+1)%targets.length;show();},Number(textValue('speed')));const key=e=>{if(e.defaultPrevented||e.repeat||!stay()||!currentRoot.contains(e.target))return;if(e.code==='Escape'||e.key==='Escape'){e.preventDefault();listenStop();$('#uv2-scan',currentRoot)?.focus();return;}if(e.code==='Space'&&e.target===targetGroup){e.preventDefault();targets[i].click();}};document.addEventListener('keydown',key);stops.push(()=>{clearInterval(timer);document.removeEventListener('keydown',key);targets.forEach(b=>b.classList.remove('uv2-scanned'));});});let center=null,latest=null;bind('head',async()=>{if(!('FaceDetector'in window))return status('FaceDetector is unavailable in this browser. Use switch scanning or existing gesture training.');stop();const gen=generation;let stream;try{const detector=new FaceDetector({fastMode:true,maxDetectedFaces:1});stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}});if(!stay()||gen!==generation){stream.getTracks().forEach(t=>t.stop());return;}
 const video=$('#uv2-camera',root);video.hidden=false;video.srcObject=stream;
 stops.push(()=>{stream.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true;center=latest=null;$('#uv2-head-status',currentRoot).textContent='Camera off.';});
 await video.play();if(!stay()||gen!==generation){stream.getTracks().forEach(t=>t.stop());return;}let cancelled=false;const loop=async()=>{if(cancelled||!stay())return;try{const f=(await detector.detect(video))[0];if(cancelled||!stay())return;if(f){latest=(f.boundingBox.x+f.boundingBox.width/2)/video.videoWidth;if(center===null)center=latest;const delta=latest-center;$('#uv2-head-status',root).textContent=delta<-.12?'Face position: left':delta>.12?'Face position: right':'Face position: center';}else $('#uv2-head-status',root).textContent='No face detected.';}catch(e){status('Head-position preview failed.');return;}setTimeout(loop,250);};stops.push(()=>{cancelled=true;});loop();status('Head-position preview only; no automatic click or gaze control.');}catch(e){stream?.getTracks().forEach(t=>t.stop());if(stay()&&gen===generation){stop();status(e.message);}}});bind('calibrate',()=>{if(latest!==null){center=latest;status('Center calibrated.');}else status('Enable the camera and center your face first.');});bind('head-stop',listenStop);}
 if(n==='clarity'){bind('stop-voice',()=>{stopSpeech();media('release-workspace');status('Speech stopped.');});let timer=null;const draw=()=>{$('#uv2-progress',root).textContent=`Step ${step+1} of ${steps.length}`;$('#uv2-step',root).textContent=steps[step];$('#uv2-prev',root).disabled=step===0;$('#uv2-next',root).disabled=step>=steps.length-1;};draw();bind('apply',()=>{const next=textValue('steps').split('\n').map(s=>s.trim()).filter(Boolean).slice(0,50);if(next.length){steps=next;step=0;draw();}else status('Enter at least one step.');});bind('prev',()=>{step=Math.max(0,step-1);draw();});bind('next',()=>{step=Math.min(steps.length-1,step+1);draw();});bind('say',()=>speak(steps[step]));bind('reminder',()=>{const m=Number(textValue('min'));if(!Number.isFinite(m)||m<1||m>120)return status('Enter 1 to 120 minutes.');clearTimeout(timer);timer=setTimeout(()=>{if(stay()){status('Reminder: review your current step.');speak('Reminder. Review your current step.');}},m*60000);status('Reminder set for '+m+' minutes.');});bind('cancel-reminder',()=>{clearTimeout(timer);status('Reminder cancelled.');});stops.push(()=>clearTimeout(timer));}
 if(n==='read'){let selected=-1;const reader=$('#uv2-reader',root);const render=()=>{readText=textValue('reading');reader.replaceChildren();for(const [i,p] of readText.split(/\n+/).entries()){const el=document.createElement('p');el.textContent=p;if(i===selected)el.className='uv2-highlight';reader.append(el);}reader.style.fontSize=textValue('size')+'px';reader.style.letterSpacing=textValue('spacing')+'px';reader.classList.toggle('uv2-high',$('#uv2-contrast',root).checked);reader.style.fontFamily=$('#uv2-font',root).checked?'Arial, sans-serif':'';};['reading','size','spacing','contrast','font'].forEach(k=>$('#uv2-'+k,root).oninput=render);render();bind('say',()=>speak(readText));bind('line',()=>{selected=(selected+1)%Math.max(1,readText.split(/\n+/).length);render();reader.children[selected]?.scrollIntoView({block:'nearest'});status(readText.trim()?'Paragraph '+(selected+1)+' of '+reader.children.length+'.':'Enter text to highlight a paragraph.');});bind('reset-line',()=>{selected=-1;render();});bind('vision',()=>open('vision'));}
}
function mount(){resetIfChanged();const main=$('main.shell')||$('main');if(!main)return;if(root&&!root.isConnected){stop();root=null;active='';}const suite=$('#uv-ability-suite',main);if(suite){$('#uv2-launch',main)?.remove();suite.querySelectorAll('.uv-suite-card').forEach(card=>{const title=$('h3',card)?.textContent?.trim().toUpperCase();const name=Object.keys(names).find(key=>names[key]===title);if(!name||card.querySelector('[data-uv2-link]'))return;const b=document.createElement('button');b.type='button';b.dataset.uv2Link=name;b.textContent='Open '+names[name];b.onclick=()=>{returnFocus=b;open(name);};const old=card.querySelector('a');if(old)old.replaceWith(b);else card.append(b);const s=$('small',card);if(s)s.textContent=name==='vision'?'Image description and OCR · AI setup may be required':name==='motion'?'Switch scanning and personal gesture access':name==='voice'?'AAC, text and speech':name==='echo'?'Captions and loud-sound alerts':name==='clarity'?'Guided tasks and reminders':'Reading and speech assistance';});}else if(!$('#uv2-launch',main)){const bar=document.createElement('nav');bar.id='uv2-launch';bar.setAttribute('aria-label','Universal accessibility modules');bar.innerHTML=Object.keys(names).map(n=>`<button type="button" data-uv2-open="${n}">${names[n]}</button>`).join('');bar.querySelectorAll('button').forEach(b=>b.onclick=()=>{returnFocus=b;open(b.dataset.uv2Open);});main.prepend(bar);}}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount();});}new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});window.addEventListener('hashchange',()=>{close();schedule();});window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(active==='echo'||active==='voice'))cancelInput();
});async function imageCommand(raw){
 const s=raw.trim().toLowerCase().replace(/[.?!।]+$/,'');
 let mode;
 if(/^(repeat (the |last )?description|আবার বলো|दोहराओ)$/.test(s))mode='repeat';
 else if(/^(stop|stop (speaking|reading|talking))$/.test(s)&&active==='vision')mode='stop';
 else if(/^(read|extract|scan).*(photo|image|picture|text)|লেখা পড়|लिखा पढ़/.test(s) && (active==='vision'||/photo|picture|image/.test(s)))mode='ocr';
 else if(/^(describe|what is in|what's in).*(image|picture|photo)|ছবির বর্ণনা|चित्र का वर्णन/.test(s))mode='describe';
 else if(active==='vision'&&/^(tell me|what|which|where|how|is |are |can you see|do you see|কি|কী|কোথায়|क्या|कहाँ)/.test(s))mode='question';
 if(!mode)return false;
 if(active!=='vision')open('vision');
 await captureVision?.(mode,raw);
 return true;
}
window.UNVOXPhase2={open,close,imageCommand,
   speakComposer:(text,lang)=>speak(text,lang,true),
   stopPlayback:()=>{stopSpeech();media('release-workspace');}
 };schedule();
})();
