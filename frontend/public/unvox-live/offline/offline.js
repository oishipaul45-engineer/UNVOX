(()=>{const $=id=>document.getElementById(id),key='unvox_offline_preferences_v1';const cards={en:['Please help me find a step-free route.','Please show me the accessible lift.','Please give me time to communicate.','Please write it down.','Please guide me to a safe place.','Please call emergency services if I am in immediate danger.'],bn:['দয়া করে সিঁড়ি ছাড়া যাওয়ার পথটা দেখাবেন?','ব্যবহারযোগ্য লিফটটা কোথায় দেখিয়ে দেবেন?','আমাকে কথা বোঝানোর জন্য একটু সময় দিন।','দয়া করে লিখে দিন।','আমাকে নিরাপদ জায়গায় নিয়ে যেতে সাহায্য করুন।','আমি বিপদে থাকলে জরুরি পরিষেবায় ফোন করুন।'],hi:['कृपया बिना सीढ़ियों वाला रास्ता दिखाएँ।','कृपया सुलभ लिफ्ट दिखाएँ।','मुझे अपनी बात समझाने के लिए समय दें।','कृपया लिखकर बताएं।','मुझे सुरक्षित जगह तक जाने में मदद करें।','तत्काल खतरा होने पर आपातकालीन सेवा को फोन करें।']};const lang={en:'en-IN',bn:'bn-IN',hi:'hi-IN'};function draw(){const l=$('language').value;document.documentElement.lang=l;$('cards').replaceChildren(...cards[l].map(t=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{$('message').value=t;$('large').textContent=t};return b}));}function prefs(){try{const p=JSON.parse(localStorage.getItem(key)||'null');if(p&&cards[p.language]){$('language').value=p.language;document.documentElement.style.fontSize=p.size==='extra-large'?'125%':p.size==='large'?'112.5%':'';$('prefs').textContent='Saved: '+p.language+' · '+p.size+' · '+p.method;}else {$('prefs').textContent='No offline preferences saved.';document.documentElement.style.fontSize='';}}catch{$('prefs').textContent='Device storage unavailable.'}draw()}$('language').onchange=draw;$('show').onclick=()=>{$('large').textContent=$('message').value};// UNVOX OFFLINE CARD AUDIO V2
let cardAudio = null;
$('speak').onclick=()=>{
  const t=$('message').value.trim(), l=$('language').value, out=$('voice-status');
  if (!t) {out.textContent='Choose a card or enter a message.';return;}
  if(cardAudio){cardAudio.pause();cardAudio=null;}
  const synth=window.speechSynthesis;
  synth?.cancel();
  $('large').textContent=t;
  const i=cards[l].indexOf(t);
  if(i>=0){
    const a=new Audio('audio/'+l+'-'+(i+1)+'.mp3');cardAudio=a;
    const fail=()=>{if(cardAudio===a)out.textContent='Card audio unavailable. Reopen this page online to refresh its offline cache. You can still show the text.';};
    a.onended=()=>{if(cardAudio===a)out.textContent='Card played.';};a.onerror=fail;
    out.textContent='Playing saved card audio…';a.play().catch(fail);return;
  }
  const voice=synth?.getVoices().find(v=>v.localService&&v.lang.toLowerCase()===lang[l].toLowerCase());
  if(!voice){out.textContent='Custom messages need an installed local voice. Choose a saved card for offline audio, or show your text.';return;}
  const u=new SpeechSynthesisUtterance(t);u.voice=voice;u.lang=voice.lang;
  u.onerror=()=>{out.textContent='Local voice playback unavailable. Show the text instead.';};
  u.onend=()=>{out.textContent='Message played.';};out.textContent='Speaking using device voice…';synth.speak(u);
};
$('save').onclick=()=>{try{const size=localStorage.getItem('unvox_size'),method=localStorage.getItem('unvox_method');localStorage.setItem(key,JSON.stringify({language:$('language').value,size:['normal','large','extra-large'].includes(size)?size:'normal',method:['symbol cards','typing','speech','gestures'].includes(method)?method:'typing'}));prefs()}catch{$('prefs').textContent='Unable to save on this device.'}};$('clear').onclick=()=>{try{localStorage.removeItem(key)}catch{}prefs()};function network(){$('network').textContent=navigator.onLine?'Network available':'Offline'}window.addEventListener('online',network);window.addEventListener('offline',network);network();prefs();if('serviceWorker'in navigator){
 const status=$('cache-status');
 async function verify(){
   const c=await caches.open('unvox-offline-v5-lifeline-access');
   const files=['index.html','offline.css','offline.js','lifeline.js','lifeline.css',...Object.entries(cards).flatMap(([l,ts])=>ts.map((_,i)=>'audio/'+l+'-'+(i+1)+'.mp3'))];
   const all=await Promise.all(files.map(f=>c.match(new URL(f,location.href).href)));
   status.textContent=navigator.serviceWorker.controller&&all.every(Boolean)?'Offline cards, 18 audio clips and LIFELINE cached. Bookmark this page.':'Preparing offline audio cache. Stay connected and reopen this page when ready.';
 }
 navigator.serviceWorker.addEventListener('controllerchange',()=>verify().catch(()=>{}));
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async reg=>{
   try{await reg.update()}catch{};
   await navigator.serviceWorker.ready;await verify();
   if(reg.installing)reg.installing.addEventListener('statechange',()=>verify().catch(()=>{}));
 }).catch(()=>{status.textContent='Offline cache unavailable. Keep this page open and retry online.';});
}else $('cache-status').textContent='Offline caching requires a supported browser and HTTPS or localhost.';
})();
