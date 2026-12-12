/* UNVOX SENSE v2: expandable, voice-first, accessible navigation.
   Voice transcripts are used for local commands; no audio recordings are saved here. */
(() => {
  'use strict';
  if (window.__unvoxSenseV2) return;
  window.__unvoxSenseV2 = true;

  const KEY = 'unvox_voice_companion_opt_in_v1';
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const names = { landing: 'Home', voice: 'Voice', adapt: 'Adapt', insight: 'Insight', memory: 'Memory' };
  let enabled = localStorage.getItem(KEY) === 'yes';
  let active = false, speaking = false, listening = false, recognition = null;
  let pending = null, utterances = [], segment = 0, lastSpoken = '';
  let opened = false, lastRoute = '', watchScheduled = false;

  const host = document.createElement('div');
  host.id = 'uv-companion';
  host.className = 'uvc-compact';
  host.innerHTML = `
    <button type="button" id="uvc-toggle" aria-expanded="false" aria-controls="uvc-panel" aria-label="Open UNVOX SENSE assistant">SENSE <span aria-hidden="true">⌄</span></button>
    <section id="uvc-panel" aria-label="UNVOX SENSE voice companion" hidden>
      <div class="uvc-title"><strong>UNVOX SENSE</strong><button type="button" id="uvc-close" aria-label="Close assistant controls">×</button></div>
      <div id="uvc-setup" hidden>
        <p>Would you like voice-guided navigation? Screen reader and keyboard access remain available either way.</p>
        <button type="button" id="uvc-enable">I use voice guidance</button>
        <button type="button" id="uvc-skip">Not now</button>
      </div>
      <div id="uvc-controls" hidden>
        <p class="uvc-hint">Ask: “Tell me about Insight”, “Read this page”, “Export reports”, or “Open SOS”.</p>
        <div class="uvc-buttons">
          <button type="button" id="uvc-start">Start voice companion</button>
          <button type="button" id="uvc-listen">Listen again</button>
          <button type="button" id="uvc-read">Read this page</button>
          <button type="button" id="uvc-stop">Stop listening</button>
          <button type="button" id="uvc-off">Turn off voice guidance</button>
        </div>
      </div>
      <p id="uvc-status" role="status" aria-live="polite">Voice companion ready.</p>
    </section>`;

  const el = id => host.querySelector('#' + id);
  const announce = text => { el('uvc-status').textContent = text; };
  const page = () => {
    const value = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    return names[value] ? value : 'landing';
  };

  function display() {
    el('uvc-setup').hidden = enabled;
    el('uvc-controls').hidden = !enabled;
    el('uvc-toggle').setAttribute('aria-expanded', String(opened));
    el('uvc-panel').hidden = !opened;
  }
  function expand(yes, focus = false) {
    opened = yes;
    display();
    if (focus) (yes ? (enabled ? el('uvc-start') : el('uvc-enable')) : el('uvc-toggle')).focus();
  }
  function attach() {
    const header = document.querySelector('#app .top');
    if (!header) return;
    if (host.parentNode !== header) {
      const account = header.querySelector('#account');
      header.insertBefore(host, account || null);
    }
    const current = page();
    if (current !== lastRoute) {
      lastRoute = current;
      if (active && opened) announce(`Now on ${names[current]}. Say read this page to hear the controls and content.`);
    }
  }
  function stopRecognition() {
    const r = recognition;
    recognition = null;
    listening = false;
    if (r) try { r.abort(); } catch (_) {}
  }
  function cancelSpeech() {
    utterances = [];
    segment = 0;
    speaking = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }
  function stopAll() {
    active = false;
    pending = null;
    stopRecognition();
    cancelSpeech();
    announce('Assistant stopped. Select Start voice companion whenever you are ready.');
  }
  function chunks(text, limit = 170) {
    const words = text.match(/\S+\s*/g) || [];
    const result = []; let part = '';
    for (const word of words) {
      if (part.length + word.length > limit && part) { result.push(part.trim()); part = ''; }
      part += word;
    }
    if (part.trim()) result.push(part.trim());
    return result;
  }
  function speak(text, thenListen = true) {
    lastSpoken = text;
    stopRecognition();
    cancelSpeech();
    announce('UNVOX speaking: ' + text.slice(0, 600));
    if (!('speechSynthesis' in window)) {
      announce('Speech output unavailable. ' + text);
      return;
    }
    const pieces = chunks(text);
    if (!pieces.length) return;
    const token = utterances = pieces;
    segment = 0; speaking = true;
    const next = () => {
      if (utterances !== token || !speaking) return;
      if (segment >= pieces.length) {
        speaking = false;
        announce('Reading complete. ' + (active ? 'Listening for another command.' : ''));
        if (thenListen && active) listen();
        return;
      }
      const u = new SpeechSynthesisUtterance(pieces[segment++]);
      u.lang = 'en-IN'; u.rate = 0.92;
      u.onend = next;
      u.onerror = () => {
        if (utterances !== token) return;
        speaking = false;
        announce('Speech playback was interrupted. Select Listen again, or use your screen reader.');
      };
      window.speechSynthesis.speak(u);
    };
    next();
  }
  function pageOverview(name = page()) {
    const summaries = {
      landing: 'Home introduces UNVOX, an accessible communication and accessibility platform. The main navigation has Voice, Adapt, Insight, and Memory. SOS is available in the navigation.',
      voice: 'Voice lets you communicate through typing, symbol cards, speech output and optional hand gestures. Choose a method, review the suggested text, use Speak message aloud if you want it read to someone, and select Confirm and remember with Geniffy only when you want to save the message. Gesture predictions must be confirmed.',
      adapt: 'Adapt stores your preferred language, text size, communication method, and any notes that you choose to submit. Use Save preferences with Geniffy for cross-session memory. High contrast and reduced animations are currently device-local settings.',
      insight: 'Insight is for private accessibility barrier reports. The evidence panel shows your report count and recent reports. Explore reports leads to a form with barrier type, location, description and Save a private report. Another panel shows recurring reports based on your own data, not verified causes. Refresh evidence reloads your reports. There is no built-in Export reports button on the page, but I can download a JSON copy of your private reports after you explicitly confirm.',
      memory: 'Memory can retrieve your approved communication messages, preferences and saved incident notes from your own Geniffy space. Edit the question in What should UNVOX recall, then select Retrieve from Geniffy. Continue in Voice returns to communication. Forget my saved memory is destructive and should only be used intentionally. Geniffy does not save camera images through gesture recognition.'
    };
    return summaries[name] || summaries.landing;
  }
  function pageDetails() {
    const root = document.querySelector('#app .shell');
    const title = names[page()];
    if (!root) return pageOverview();
    const parts = [`You are on ${title}.`, pageOverview()];
    // Read actual rendered controls and visible content; never read password fields or secrets.
    const body = [...root.querySelectorAll('h1,h2,h3,label,p,button,select,textarea,input,.count,.mini-list li,.trace')]
      .filter(node => !node.closest('header,footer,nav,.artwork,[hidden],#uv-companion,.auth-backdrop'))
      .filter(node => node.getClientRects().length > 0)
      .slice(0, 90)
      .map(node => {
        if (node.matches('input[type=password],input[type=hidden]')) return '';
        if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
          const label = node.labels?.[0]?.textContent?.trim() || node.getAttribute('aria-label') || node.placeholder || 'Text field';
          return 'Field: ' + label;
        }
        if (node.tagName === 'SELECT') {
          const label = node.labels?.[0]?.textContent?.trim() || 'Selection';
          return label + '. Options: ' + [...node.options].map(x => x.textContent.trim()).join(', ');
        }
        const label = node.textContent.replace(/\s+/g, ' ').trim();
        return label && (node.matches('button') ? 'Button: ' : '') + label;
      }).filter(Boolean);
    const unique = [...new Set(body)];
    parts.push('Here is the current content and available controls: ' + unique.join('. '));
    return parts.join(' ');
  }
  function navigate(where) {
    if (where === 'sos') {
      const button = document.getElementById('unvox-sos-trigger');
      if (!button) return speak('The SOS control is unavailable here. In India you can call 112 directly.');
      button.click();
      active = false; // The dialog must have control of focus and its own keyboard interactions.
      return speak('SOS opened. No emergency message has been sent. You can select Call 112, or prepare a message for a trusted contact. Use your screen reader to select an option.', false);
    }
    const button = document.querySelector('[data-go="' + where + '"]');
    if (button) button.click(); else location.hash = where;
    attach();
    speak(names[where] + ' opened. ' + pageOverview(where));
  }
  async function doExport() {
    pending = null;
    const token = sessionStorage.getItem('sentra_token');
    if (!token) return speak('Sign in to your UNVOX account before exporting private reports. No file was created.');
    announce('Retrieving reports for your download.');
    try {
      const response = await fetch('/api/incidents', {headers:{Authorization:'Bearer ' + token},cache:'no-store'});
      if (!response.ok) throw new Error('The server returned ' + response.status);
      const data = await response.json();
      const list = Array.isArray(data.incidents) ? data.incidents : [];
      const file = new Blob([JSON.stringify({exported_at:new Date().toISOString(),incidents:list},null,2)], {type:'application/json'});
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href=url;
      link.download='unvox-private-reports-' + new Date().toISOString().slice(0,10) + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      speak(`I prepared a JSON download containing ${list.length} of your private reports. Your browser may ask where to save it. Keep the downloaded file private.`, true);
    } catch (error) { speak('I could not export reports. ' + error.message + '. No export was confirmed.'); }
  }
  function commands(text) {
    const s = String(text).toLowerCase().replace(/[^\w\s]/g,' ').replace(/\s+/g,' ').trim();
    announce('Heard: ' + text);
    if (/\b(stop listening|turn off assistant|be quiet|stop assistant)\b/.test(s)) return stopAll();
    if (pending === 'export') {
      if (/\b(confirm export|yes export|download reports|yes download)\b/.test(s)) return void doExport();
      if (/\b(cancel|no|never mind)\b/.test(s)) { pending=null; return speak('Export cancelled.'); }
      pending=null;
    }
    if (/\b(sos|emergency|unsafe|need help|help me|call for help)\b/.test(s)) return navigate('sos');
    if (/\b(repeat|say that again)\b/.test(s)) return speak(lastSpoken || pageOverview());
    if (/\b(read (this|the|entire|whole) page|read everything|what is on (this|the) page)\b/.test(s)) return speak(pageDetails());
    if (/\b(what (does|is) memory (save|store|remember)|what is saved in memory|tell me about memory)\b/.test(s)) return speak(pageOverview('memory'));
    if (/\b(how (do|can) i export|explain export|how to export)\b/.test(s)) return speak('On Insight, you can submit and view private reports. There is no export button on the current page. I can download your private reports as a JSON file to this device if you explicitly say Export reports, followed by Confirm export.');
    if (/\b(export reports|download reports)\b/.test(s)) { pending='export'; return speak('To download a private JSON copy of your own reports, say Confirm export. Say Cancel to stop.'); }
    const specific = s.match(/\b(tell me about|explain|what is|what does|describe) (?:the )?(voice|adapt|insight|community|memory)(?: page)?\b/);
    if (specific) return speak(pageOverview(specific[2] === 'community' ? 'insight' : specific[2]));
    if (/\b(retrieve (my )?memory|recall (my )?memory)\b/.test(s)) {
      if (page() !== 'memory') return navigate('memory');
      const btn=document.getElementById('recall');
      if (!btn) return speak('The memory retrieval button is not available.');
      btn.click();
      return speak('I requested memory retrieval. Wait for the result, then say Read this page to hear what was retrieved.');
    }
    if (/\b(how (do|can) i (save|store) memory|save (my )?memory|store (my )?memory)\b/.test(s)) return speak('In Voice, type or accept your intended message, then activate Confirm and remember with Geniffy. In Adapt, choose preferences and activate Save preferences with Geniffy. In Insight, provide a barrier, location and description, then activate Save a private report. No information is saved merely because you ask this question.');
    const goMatch=s.match(/\b(open|go to|take me to|navigate to|show me) (?:the )?(voice|adapt|insight|community|memory|home)(?: page)?\b/);
    if (goMatch) return navigate(goMatch[2] === 'community' ? 'insight' : goMatch[2] === 'home' ? 'landing' : goMatch[2]);
    if (/\b(where am i|what can i do|help with this page)\b/.test(s)) return speak(pageOverview());
    if (/\b(stop reading|stop speaking|cancel speech)\b/.test(s)) return stopAll();
    speak('I did not understand. You can say: Read this page, Tell me about Insight, Open Memory, How to export reports, Export reports, or Open SOS.');
  }
  function listen() {
    if (!enabled || !active || speaking || listening) return;
    if (!SpeechRecognition) {
      active=false;
      announce('Speech recognition is unavailable in this browser. Use a screen reader or keyboard.');
      return;
    }
    const r=new SpeechRecognition(); recognition=r;
    r.lang='en-IN'; r.continuous=false; r.interimResults=false; r.maxAlternatives=1;
    r.onstart=()=>{ if(recognition!==r)return; listening=true; announce('Listening for a command. Microphone active.'); };
    r.onresult=e=>{
      if(recognition!==r)return;
      const transcript=e.results?.[0]?.[0]?.transcript || '';
      stopRecognition();
      if (transcript) commands(transcript);
    };
    r.onerror=e=>{
      if(recognition!==r)return;
      stopRecognition(); active=false;
      announce('Microphone stopped: ' + (e.error || 'unknown error') + '. Select Listen again to retry.');
    };
    r.onend=()=>{
      if(recognition!==r)return;
      recognition=null; listening=false; active=false;
      announce('Listening ended. Select Listen again to continue.');
    };
    try {r.start();} catch (_) {recognition=null; active=false; announce('Cannot start the microphone. Use the Start or Listen again button.');}
  }
  function begin() {
    enabled=true; active=true; pending=null;
    expand(true);
    speak('Welcome to UNVOX SENSE. ' + pageOverview() + ' You can say Read this page for every control, Tell me about Insight, Export reports, Open Memory, or Open SOS. What would you like to do?');
  }
  function initialize() {
    display(); attach();
    el('uvc-toggle').addEventListener('click',()=>expand(!opened,true));
    el('uvc-close').addEventListener('click',()=>expand(false,true));
    el('uvc-enable').addEventListener('click',()=>{
      localStorage.setItem(KEY,'yes'); enabled=true; display(); begin();
    });
    el('uvc-skip').addEventListener('click',()=>{localStorage.setItem(KEY,'no');expand(false,true);});
    el('uvc-start').addEventListener('click',begin);
    el('uvc-listen').addEventListener('click',()=>{active=true; listen();});
    el('uvc-read').addEventListener('click',()=>{active=true;speak(pageDetails());});
    el('uvc-stop').addEventListener('click',stopAll);
    el('uvc-off').addEventListener('click',()=>{
      stopAll(); enabled=false; localStorage.setItem(KEY,'no'); display();
      announce('Voice guidance disabled on this device.');
    });
    const target=document.getElementById('app') || document.body;
    new MutationObserver(()=>{
      if (watchScheduled)return;
      watchScheduled=true;
      queueMicrotask(()=>{watchScheduled=false;attach();});
    }).observe(target,{childList:true,subtree:false});
    window.addEventListener('hashchange',attach);
    announce(enabled ? 'Voice guidance remembered. Open SENSE and select Start voice companion.' : 'Open SENSE to set up voice guidance.');
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
})();
