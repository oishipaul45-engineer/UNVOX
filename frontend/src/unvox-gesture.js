/* UNVOX Gesture Studio: local camera inference + optional on-device kNN training.
 * Nothing is spoken, saved to Geniffy, or added to the message without confirmation.
 * Camera frames stay local. The optional Python model receives normalized landmarks only when enabled.
 */
const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const STORE = 'unvox_gesture_training_v1';
const PHRASE_MAP = {
  open_palm: 'Please wait',
  fist: 'Stop',
  need_assistance: 'I need assistance',
  step_free: 'I need step-free access',
  im_okay: 'I am okay',
  question: 'I have a question',
  thank_you: 'Thank you',
  guide_me: 'Please guide me'
};

const PRESETS = [
 ['Thumb_Up','I need assistance'],['Thumb_Down','No, thank you'],
 ['Open_Palm','Please wait'],['Closed_Fist','Stop'],
 ['Victory','I am okay'],['Pointing_Up','I have a question'],
 ['ILoveYou','Thank you']
];
const CHOICES = [
 'I need assistance', 'I need step-free access', 'Please wait',
 'Stop', 'I am okay', 'I have a question', 'Thank you',
 'Please guide me'
];
let running = null;
const esc = x => String(x).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
function safeLoad() {
 try {
  const data = JSON.parse(localStorage.getItem(STORE) || '{}');
  if (!data || !Array.isArray(data.samples)) return [];
  return data.samples.filter(x => CHOICES.includes(x.label) && Array.isArray(x.v) && x.v.length === 63 && x.v.every(Number.isFinite)).slice(0,300);
 } catch { return []; }
}
function features(points) {
 // Wrist-relative, palm-length normalized hand landmarks; dimension 63.
 // Camera pixels and camera frames are never stored.
 const wrist = points[0];
 const scale = Math.max(1e-5, Math.hypot(points[9].x - wrist.x, points[9].y - wrist.y));
 return points.flatMap(p => [(p.x-wrist.x)/scale,(p.y-wrist.y)/scale,(p.z-wrist.z)/scale]);
}
function distance(a,b) {
 let d=0; for(let i=0;i<a.length;i++){const diff=a[i]-b[i];d+=diff*diff;}
 return Math.sqrt(d/a.length);
}
function classify(v, samples) {
 if (samples.length < 8) return null;
 const sorted = samples.map(s=>({label:s.label,d:distance(v,s.v)})).sort((a,b)=>a.d-b.d);
 if (sorted[0].d > .26) return null; // unfamiliar hand shape
 const nearest = sorted.slice(0,Math.min(5,sorted.length));
 const totals = new Map();
 for (const item of nearest) totals.set(item.label,(totals.get(item.label)||0)+1/Math.max(.015,item.d));
 const ranking = [...totals.entries()].sort((a,b)=>b[1]-a[1]);
 const total = ranking.reduce((s,r)=>s+r[1],0);
 if (ranking[0][1]/total < .67) return null;
 return {phrase:ranking[0][0],confidence:ranking[0][1]/total,source:'Personalized kNN'};
}
let cameraRevision=0;
export function stopGestureStudio() {
 cameraRevision++;
 const session = running; if (!session) return;
 running = null;
 session.active = false;
 cancelAnimationFrame(session.frame);
 session.stream?.getTracks().forEach(t=>t.stop());
 try {session.recognizer?.close();} catch {}
 const video = session.root.querySelector('video');
 if(video) video.srcObject=null;
}
export function mountGestureStudio({container, onApply}) {
 stopGestureStudio();
 let samples=[]; // training data is session-only unless user explicitly saves on device
 let candidate=''; let consecutive=0; let suggestion=null;
 let lastResult=null, lastSeen=0;
 let backendSuggestion=null,backendPending=false,lastBackendCall=0;
 let alive=true;
 let session=null;
 container.innerHTML=`<section class="gesture-studio" aria-label="Hand gesture communication">
  <div class="gesture-heading"><div><span class="eyebrow">ON-DEVICE / GESTURE LAB</span><h3>Let your hands communicate.</h3></div><span class="gesture-tag">Camera stays on this device</span></div>
  <p class="hint">Recognize seven standard gestures, or train your own movements for phrases. The AI only suggests a phrase; <strong>you choose whether to use it</strong>.</p>
  <div class="gesture-grid">
   <div class="gesture-visual"><video id="unvox-hand-video" autoplay muted playsinline aria-label="Local camera preview"></video><canvas id="unvox-hand-overlay" aria-hidden="true"></canvas><div class="gesture-offline" id="unvox-camera-cover">Camera off · Nothing recorded</div></div>
   <div class="gesture-controls">
    <div class="gesture-live" id="unvox-gesture-status" role="status" aria-live="polite">Camera is off</div><label class="hint"><input type="checkbox" id="unvox-use-python-model"> Use my Python-trained gesture model (sends 63 hand coordinates to local backend)</label>
    <label for="unvox-gesture-phrase">Assign a phrase to a gesture</label>
    <select id="unvox-gesture-phrase" class="control">${CHOICES.map(v=>`<option>${esc(v)}</option>`).join('')}</select>
    <div class="row"><button class="pill primary" type="button" id="unvox-camera-start">Enable camera</button><button class="pill" type="button" id="unvox-camera-stop">Stop camera</button></div>
    <button class="pill" type="button" id="unvox-train">Train selected phrase (12 frames)</button>
    <div class="gesture-live" id="unvox-training-status">No personal examples recorded</div>
    <button class="pill" type="button" id="unvox-use" disabled>Use suggested message →</button>
   </div>
  </div>
  <div class="gesture-result"><span class="eyebrow">SUGGESTED MESSAGE · CONFIRM FIRST</span><p id="unvox-gesture-suggest">Show one hand clearly in the camera to begin.</p></div>
  <details class="gesture-training"><summary>Training & privacy controls</summary>
   <p class="hint">This prototype uses MediaPipe's pretrained hand model. Your custom 12-frame examples train a lightweight nearest-neighbor classifier on this device. They are not uploaded to Geniffy. Camera images are never stored.</p>
   <p class="hint">Training data exists only in this session unless you explicitly save it on this device. Saving stores numerical hand landmarks in browser storage, which could be sensitive.</p>
   <div class="row"><button class="pill" id="unvox-load-model">Load saved local training</button><button class="pill" id="unvox-save-model">Save training on this device</button><button class="pill coral" id="unvox-clear-model">Erase training and saved examples</button></div>
   <p class="hint" id="unvox-training-info">0 training examples loaded.</p>
  </details>
 </section>`;
 const get = sel => container.querySelector(sel);
 const status = (msg,error=false)=>{const el=get('#unvox-gesture-status');if(el){el.textContent=msg;el.style.color=error?'#ffb1a4':''}};
 const trainStatus = msg=>{get('#unvox-training-status').textContent=msg;get('#unvox-training-info').textContent=`${samples.length} training frames in this session.`};
 const video=get('#unvox-hand-video');const overlay=get('#unvox-hand-overlay');const ctx=overlay.getContext('2d');
 const use=get('#unvox-use');
 const setSuggestion = value=>{suggestion=value;get('#unvox-gesture-suggest').textContent=value?`${value.phrase} · ${Math.round(value.confidence*100)}% (${value.source})`:'No confident prediction. Try a clearer pose.';use.disabled=!value};
 use.onclick=()=>{if(!suggestion)return;onApply(suggestion.phrase);status('Suggested phrase placed in your editor. Review it before confirming or saving.');};
 get('#unvox-camera-stop').onclick=()=>{stopGestureStudio();get('#unvox-camera-cover').hidden=false;status('Camera stopped');setSuggestion(null)};
 get('#unvox-load-model').onclick=()=>{samples=safeLoad();trainStatus(`Loaded ${samples.length} local training examples`)};
 get('#unvox-save-model').onclick=()=>{if(!samples.length){trainStatus('Train at least one phrase first');return;}try{localStorage.setItem(STORE,JSON.stringify({samples}));trainStatus('Training examples saved in this browser only');}catch{trainStatus('Could not store training; browser storage unavailable')}};
 get('#unvox-clear-model').onclick=()=>{samples=[];localStorage.removeItem(STORE);trainStatus('Training examples erased');setSuggestion(null)};
 get('#unvox-train').onclick=async()=>{
  if(!session?.active || !lastResult?.landmarks?.[0] || performance.now()-lastSeen>500){trainStatus('Start the camera and show one hand before training');return;}
  const label=get('#unvox-gesture-phrase').value;
  const button=get('#unvox-train');button.disabled=true;
  let collected=0;
  const timer=setInterval(()=>{
   if(!session?.active){clearInterval(timer);button.disabled=false;return;}
   if(lastResult?.landmarks?.length===1 && performance.now()-lastSeen<400){
    samples.push({label,v:features(lastResult.landmarks[0])});collected++;
    trainStatus(`Collecting ${label}: ${collected}/12`);
   }
   if(collected===12){clearInterval(timer);button.disabled=false;trainStatus(`Trained ${label}: ${samples.filter(s=>s.label===label).length} frames. Try this gesture again.`);}
  },180);
 };
 const pythonToggle=get('#unvox-use-python-model');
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
 get('#unvox-camera-start').onclick=async()=>{
  if(session?.active)return;
  if(!navigator.mediaDevices?.getUserMedia){status('Camera access requires localhost or HTTPS in a supported browser.',true);return;}
  status('Requesting camera permission and loading MediaPipe model…');
  const button=get('#unvox-camera-start');button.disabled=true;
  const revision=++cameraRevision;
  let stream=null, recognizer=null;
  try{
   // Lazy-load heavy WASM only after explicit camera consent.
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
   if(revision!==cameraRevision||!container.isConnected){stream.getTracks().forEach(t=>t.stop());return;}
   running={active:true,stream,frame:0,root:container};
   video.srcObject=stream;await video.play();
   const {FilesetResolver,GestureRecognizer}=await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`);
   const vision=await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
   recognizer=await GestureRecognizer.createFromOptions(vision,{baseOptions:{modelAssetPath:MODEL,delegate:'CPU'},runningMode:'VIDEO',numHands:1});
   if(revision!==cameraRevision||!container.isConnected){stream.getTracks().forEach(t=>t.stop());recognizer.close();return;}
   session={active:true,stream,recognizer,frame:0,root:container};running=session;
   get('#unvox-camera-cover').hidden=true;status('Camera active · Show one hand');
   let previous=-1, previousAt=0;
   const loop=(time)=>{
    if(!session.active)return;
    session.frame=requestAnimationFrame(loop);
    if(time-previousAt<90||video.readyState<2||video.currentTime===previous)return;
    previous=video.currentTime;previousAt=time;
    try {
     const output=recognizer.recognizeForVideo(video,time);
     lastResult=output;lastSeen=time;
     overlay.width=video.videoWidth;overlay.height=video.videoHeight;
     ctx.clearRect(0,0,overlay.width,overlay.height);
     if(output.landmarks?.length){
      ctx.fillStyle='#d9f05b';
      for (const p of output.landmarks[0]){ctx.beginPath();ctx.arc(p.x*overlay.width,p.y*overlay.height,3,0,Math.PI*2);ctx.fill();}
     }
     if(pythonToggle.checked){
      if(output.landmarks?.[0] && time-lastBackendCall>350){lastBackendCall=time;void queryBackend(output.landmarks[0]);}
      else if(!output.landmarks?.length){backendSuggestion=null;setSuggestion(null);}
      return;
     }
     const personalized=output.landmarks?.[0] ? classify(features(output.landmarks[0]),samples) : null;
     const recognized=output.gestures?.[0]?.[0];
     const known=PRESETS.find(([k])=>k===recognized?.categoryName);
     const preset=known && recognized.score>=.65?{phrase:known[1],confidence:recognized.score,source:'MediaPipe'}:null;
     const guess=personalized||preset;
     if(guess && guess.phrase===candidate)consecutive++;else {candidate=guess?.phrase||'';consecutive=1;}
     if(guess && consecutive>=4){setSuggestion(guess);status(`Recognized: ${recognized?.categoryName||'custom gesture'} · Review suggestion`)}
     else if(!guess && consecutive>=4){setSuggestion(null);status('No confident gesture detected')}
    }catch(e){status(`Recognition error: ${e.message||e}`,true)}
   };
   session.frame=requestAnimationFrame(loop);
  }catch(e){stream?.getTracks().forEach(t=>t.stop());try{recognizer?.close()}catch{}status(`Gesture camera could not start: ${e.message||e}. Check camera permissions and internet connection.`,true)}
  finally{button.disabled=false;}
 };
 return () => {alive=false;if(running?.root===container)stopGestureStudio()};
}
