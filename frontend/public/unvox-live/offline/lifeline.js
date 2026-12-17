(()=>{
  'use strict';
  const offline=location.pathname.startsWith('/unvox-live/offline/');
  const cacheKey='unvox_lifeline_pending_v1', ttl=30*60*1000;
  let alarm=null;
  function stopAlarm(){if(!alarm)return;const a=alarm;alarm=null;clearInterval(a.interval);clearTimeout(a.timer);try{a.osc.stop();a.ctx.close()}catch{};a.status.textContent='Local alarm stopped.';a.stop.disabled=true;a.start.disabled=false;if(document.activeElement===a.stop&&!a.start.closest('[hidden]'))a.start.focus();}
  async function startAlarm(status,start,stop){if(alarm)return true;const C=window.AudioContext||window.webkitAudioContext;if(!C){status.textContent='Alarm audio unavailable. Show the emergency text.';return;}try{const ctx=new C();try{await Promise.race([ctx.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Audio permission timeout')),2000))]);}catch{try{await ctx.close()}catch{};status.textContent='Alarm audio blocked. Focus Play local alarm and press Enter.';return false;}if(alarm){await ctx.close();return true;}if(ctx.state!=='running'||document.hidden||!start.isConnected||start.closest('[hidden]')){await ctx.close();status.textContent='Alarm audio unavailable. Press Enter on Play local alarm when visible.';return false;}const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=660;gain.gain.value=.10;osc.connect(gain);gain.connect(ctx.destination);osc.start();let high=false;alarm={ctx,osc,status,start,stop,interval:setInterval(()=>{high=!high;osc.frequency.setTargetAtTime(high?880:660,ctx.currentTime,.04)},350),timer:setTimeout(stopAlarm,20000)};start.disabled=true;stop.disabled=false;status.textContent='Local alarm playing for up to 20 seconds. Use Stop alarm anytime.';stop.focus();return true;}catch{status.textContent='Audio could not play. Show the emergency text.';}}
  function readDraft(){try{const p=JSON.parse(localStorage.getItem(cacheKey)||'null');if(p&&typeof p.text==='string'&&p.until>Date.now())return p;localStorage.removeItem(cacheKey)}catch{}return null;}
  function mount(){const host=offline?document.querySelector('main'):document.getElementById('unvox-sos-panel');if(!host||host.querySelector('#uv-lifeline'))return;
    const el=document.createElement('section');el.id='uv-lifeline';el.setAttribute('aria-labelledby','uv-lifeline-title');el.innerHTML=`<div class="ll-tag">UNVOX / LIFELINE</div><h2 id="uv-lifeline-title">Emergency without internet</h2><p id="ll-network" role="status"></p><p class="ll-note">Call 112 for immediate danger if a phone network is reachable. SMS requires cellular service and manual sending. Neither works where no compatible network is reachable. Local alerts do not notify remote devices.</p><div class="ll-actions"><a class="ll-danger" href="tel:112">Call 112</a><button type="button" id="ll-show">Show emergency text</button><button type="button" id="ll-alarm">Play local alarm</button><button type="button" id="ll-stop" disabled>Stop alarm</button></div><p id="ll-alarm-help" class="ll-note">Alarm is audible only nearby. Use it when safe; it can draw attention. It stops after 20 seconds. To find this control from any UNVOX page, press Alt+Shift+E or use the first keyboard skip button.</p><button type="button" id="ll-guide">Read emergency guidance aloud</button><label for="ll-vibrate"><input id="ll-vibrate" type="checkbox"> Vibrate after alarm starts (if supported)</label><label for="ll-lang">Emergency message language</label><select id="ll-lang"><option value="en">English</option><option value="bn">বাংলা</option><option value="hi">हिन्दी</option></select><label for="ll-text">Emergency message (review before sharing)</label><textarea id="ll-text" rows="3" maxlength="300"></textarea><div id="ll-large" aria-live="polite" hidden></div><label for="ll-phone">Trusted contact number (not saved)</label><input id="ll-phone" type="tel" autocomplete="off" placeholder="+91…"><div class="ll-actions"><button type="button" id="ll-sms">Open SMS app</button><button type="button" id="ll-copy">Copy message</button><button type="button" id="ll-save">Keep pending draft for 30 min</button><button type="button" id="ll-clear">Clear pending draft</button></div><p class="ll-note">Saving stores this message on this browser only, not the phone number. Do not save private details on shared devices. No automatic sending. When connected again, review the draft and send manually.</p><p id="ll-status" role="status" aria-live="polite"></p><div class="ll-lan"><strong>Local-network SOS</strong><p>With a LIFELINE LAN host running, participating devices on the same Wi-Fi or hotspot can receive an alert without internet. The host address must be accessible; no automatic discovery or Bluetooth mesh.</p><button type="button" id="ll-lan-open" aria-expanded="false" aria-controls="ll-lan-frame">Open local SOS controls</button><p id="ll-lan-state" role="status">Requires the local LIFELINE host on this laptop.</p><iframe id="ll-lan-frame" title="Local SOS requester controls" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" hidden></iframe></div>${offline?'':'<a href="/unvox-live/offline/index.html">Open and cache the offline emergency page ↗</a>'}`;
    if(offline)host.insertBefore(el,host.querySelector('label')||null);else host.append(el);
    const $=id=>el.querySelector('#'+id),out=$('ll-status'),txt=$('ll-text'),phone=$('ll-phone');
    const phrases={en:'I need urgent help. Please come to me if it is safe, or call emergency services.',bn:'আমার এখনই সাহায্য দরকার। নিরাপদ হলে দয়া করে আমার কাছে আসুন, না হলে জরুরি পরিষেবায় ফোন করুন।',hi:'मुझे तुरंत मदद चाहिए। अगर सुरक्षित हो तो मेरे पास आएँ, नहीं तो आपातकालीन सेवा को फोन करें।'};
    function setStatus(s){out.textContent=s}
    function network(){ $('ll-network').textContent=navigator.onLine?'Network interface available — internet and cellular coverage are not verified.':'Browser reports offline. Local communication remains available.';}
    const pending=readDraft();let language='en';try{language=offline?document.querySelector('#language')?.value:({Bengali:'bn',Hindi:'hi',English:'en'}[localStorage.getItem('unvox_lang')]||'en')}catch{};$('ll-lang').value=phrases[language]?language:'en';txt.value=pending?pending.text:phrases[$('ll-lang').value];if(pending)setStatus('Pending draft restored. NOT SENT. Review it before sending.');
    $('ll-lang').onchange=()=>{txt.value=phrases[$('ll-lang').value];$('ll-large').hidden=true};$('ll-show').onclick=()=>{$('ll-large').textContent=txt.value;$('ll-large').hidden=false;};
    $('ll-alarm').onclick=()=>void startAlarm(out,$('ll-alarm'),$('ll-stop'));$('ll-stop').onclick=stopAlarm;
    $('ll-copy').onclick=async()=>{try{await navigator.clipboard.writeText(txt.value);setStatus('Copied. Paste into Phone Link or a messaging app and send manually.')}catch{txt.focus();txt.select();setStatus('Copy the selected message manually.')}};
    $('ll-sms').onclick=()=>{const n=phone.value.trim();if(!/^\+?[0-9]{7,15}$/.test(n)){setStatus('Enter a valid trusted contact number first.');phone.focus();return;}if(!txt.value.trim()){setStatus('Enter a message first.');return;}setStatus('Opening SMS composer. Review and send yourself. Delivery is NOT confirmed. If no SMS app opens, copy the message to Phone Link.');const sep=/iPad|iPhone|iPod/i.test(navigator.userAgent)?'&':'?';location.href='sms:'+n+sep+'body='+encodeURIComponent(txt.value.trim());};
    $('ll-save').onclick=()=>{if(!txt.value.trim())return setStatus('Enter a message first.');if(!confirm('Keep this message on this browser for up to 30 minutes? It will not be sent automatically.'))return;try{localStorage.setItem(cacheKey,JSON.stringify({text:txt.value.trim(),until:Date.now()+ttl}));setStatus('Pending draft saved locally. NOT SENT.')}catch{setStatus('Device storage unavailable. Draft not saved.')}};
    $('ll-clear').onclick=()=>{try{localStorage.removeItem(cacheKey);setStatus('Pending draft cleared. No message was sent.')}catch{setStatus('Could not clear device storage.')}};
    window.addEventListener('online',()=>{network();if(readDraft())setStatus('Network interface restored. Pending draft is NOT SENT; review and use an available channel.');});window.addEventListener('offline',network);window.addEventListener('pagehide',stopAlarm);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAlarm()});
    // Closing the original SOS panel also stops the audible alarm.
    if(!offline){const overlay=document.getElementById('unvox-sos-overlay');if(overlay)new MutationObserver(()=>{if(overlay.hidden)stopAlarm()}).observe(overlay,{attributes:true,attributeFilter:['hidden']});}
    // UNVOX_LIFELINE_EMBED_V1
    const frame=$('ll-lan-frame'), launcher=$('ll-lan-open');
    launcher.onclick=()=>{
      if (!frame.hidden) { frame.hidden=true; frame.removeAttribute('src'); launcher.setAttribute('aria-expanded','false'); launcher.textContent='Open local SOS controls'; return; }
      frame.src='http://127.0.0.1:8770/embed';frame.hidden=false;
      launcher.setAttribute('aria-expanded','true');launcher.textContent='Close local SOS controls';
      $('ll-lan-state').textContent='If the panel cannot connect, start the LAN host. Closing this panel does not cancel an active SOS.';
    };

    // UNVOX LIFELINE ACCESS V1
    const guideText={
      en:'Emergency controls. Call 112 if a compatible phone network is available. Play local alarm to attract nearby attention, only when safe. The alarm does not send an alert. Use the local SOS controls for joined helpers. No rescue is guaranteed.',
      bn:'জরুরি সাহায্যের ব্যবস্থা। ফোনের নেটওয়ার্ক থাকলে ১১২ নম্বরে ফোন করার চেষ্টা করুন। নিরাপদ হলে আশেপাশের মানুষের দৃষ্টি আকর্ষণ করতে অ্যালার্ম বাজান। শুধু অ্যালার্ম বাজালে কারও কাছে মেসেজ যায় না।',
      hi:'आपातकालीन सहायता के विकल्प। फोन नेटवर्क उपलब्ध हो तो 112 पर कॉल करें। सुरक्षित होने पर आसपास के लोगों का ध्यान खींचने के लिए अलार्म बजाएँ। अलार्म से कोई संदेश नहीं भेजा जाता।'};
    const guide=$('ll-guide'), heading=$('uv-lifeline-title'), statusNode=$('ll-status');
    heading.tabIndex=-1;
    $('ll-alarm').setAttribute('aria-describedby','ll-alarm-help');
    statusNode.setAttribute('aria-atomic','true');
    $('ll-network').setAttribute('aria-atomic','true');
    function guidance(){
      const lang=$('ll-lang').value, locale={en:'en',bn:'bn',hi:'hi'}[lang];
      const synth=window.speechSynthesis;
      const voice=synth?.getVoices().find(v=>v.localService && v.lang.toLowerCase().split('-')[0]===locale);
      if(!voice){setStatus('No installed local voice for this language. Your device screen reader can read these controls.');return;}
      const u=new SpeechSynthesisUtterance(guideText[lang]);u.lang=voice.lang;u.voice=voice;
      u.onerror=()=>setStatus('Local guidance audio could not play. Use your screen reader.');
      synth.speak(u);
    }
    guide.onclick=guidance;
    const trigger=document.getElementById('unvox-sos-trigger'),overlay=document.getElementById('unvox-sos-overlay');
    if(trigger){trigger.setAttribute('aria-label','SOS emergency assistance');trigger.setAttribute('aria-keyshortcuts','Alt+Shift+E');}
    let beforeSOS=null;
    function openEmergency(focusAlarm=false){
      if(overlay?.hidden){beforeSOS=document.activeElement;trigger?.click();}
      const target=focusAlarm?$('ll-alarm'):heading;
      target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',behavior:'instant'});
      return true;
    }
    if(overlay){
      let wasHidden=overlay.hidden;
      new MutationObserver(()=>{
        if(wasHidden&&!overlay.hidden){if(!overlay.contains(document.activeElement))heading.focus();}
        if(!wasHidden&&overlay.hidden&&beforeSOS?.isConnected){beforeSOS.focus({preventScroll:true});beforeSOS=null;}
        wasHidden=overlay.hidden;
      }).observe(overlay,{attributes:true,attributeFilter:['hidden']});
    }
    // First keyboard stop, visually hidden until focused; no landing artwork changes.
    if(!document.getElementById('ll-emergency-skip')){
      const skip=document.createElement('button');skip.type='button';skip.id='ll-emergency-skip';
      skip.textContent='Skip to emergency assistance (Alt+Shift+E)';
      skip.onclick=()=>openEmergency(true);document.body.prepend(skip);
    }
    document.addEventListener('keydown',e=>{
      if(e.repeat||e.isComposing||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||e.code!=='KeyE')return;
      e.preventDefault();openEmergency(true);
    });
    window.UNVOXLifelineAccess={open:openEmergency,isOpen:()=>offline||!!overlay&&!overlay.hidden,
      alarm:async()=>{openEmergency(true);return await startAlarm(out,$('ll-alarm'),$('ll-stop'));},
      stop:()=>stopAlarm()};
    // Tactile feedback only after the alarm has genuinely started, and only if enabled.
    let lastAlarmStatus='';new MutationObserver(()=>{
      const s=statusNode.textContent;if(s===lastAlarmStatus)return;lastAlarmStatus=s;
      if(s.startsWith('Local alarm playing')&&$('ll-vibrate').checked){try{navigator.vibrate?.([150,80,150]);}catch{}}
    }).observe(statusNode,{childList:true,characterData:true,subtree:true});

    network();setInterval(()=>readDraft(),60000);
  }
  function init(){mount();if(!offline){const ob=new MutationObserver(mount);ob.observe(document.body,{childList:true,subtree:true});}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
