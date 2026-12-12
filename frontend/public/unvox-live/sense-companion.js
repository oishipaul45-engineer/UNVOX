(() => {
  'use strict';
  if (window.__unvoxVoiceCompanion) return;
  window.__unvoxVoiceCompanion = true;

  const KEY = 'unvox_voice_companion_opt_in_v1';
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const routes = {voice:'Voice',adapt:'Adapt',insight:'Insight',memory:'Memory'};
  let enabled = localStorage.getItem(KEY) === 'yes';
  let active = false, listening = false, speaking = false, recognizer = null, errors = 0;
  let lastGuide = '';
  let userStopped = false;

  const style = document.createElement('style');
  style.textContent = `
    #uv-companion { box-sizing:border-box; position:relative; z-index:40; background:#082628; color:#f4f5ed;
      padding:12px clamp(16px,4vw,56px); border-block:1px solid #8bd8c444;
      font:15px/1.5 system-ui,sans-serif }
    #uv-companion * {box-sizing:border-box}
    #uv-companion .uvc-row{display:flex; flex-wrap:wrap; align-items:center; gap:10px}
    #uv-companion button{min-height:44px; padding:9px 15px; border:1px solid #a2dfc6;
      border-radius:9px; background:#194b48; color:#fff; font:700 14px system-ui; cursor:pointer}
    #uv-companion button:hover{background:#26625d}
    #uv-companion button:focus-visible{outline:3px solid #eaff82;outline-offset:3px}
    #uvc-status{font-size:13px; color:#dbefdf; margin:8px 0 0}
    #uvc-setup[hidden],#uvc-controls[hidden]{display:none!important}
    #uvc-setup{max-width:800px}
    #uvc-setup p{margin:8px 0}
    #uvc-setup strong{font-size:17px}
    .uvc-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
      clip:rect(0,0,0,0);white-space:nowrap;border:0}
    @media(prefers-reduced-motion:reduce){#uv-companion *{animation:none!important}}
  `;
  document.head.appendChild(style);

  const host = document.createElement('section');
  host.id = 'uv-companion';
  host.setAttribute('aria-label','UNVOX voice companion');
  host.innerHTML = `
    <div id="uvc-setup" hidden>
      <strong>Would you like voice-guided navigation?</strong>
      <p>If seeing the screen is difficult, UNVOX can read guidance and listen for navigation commands.
      Your choice will be remembered on this device. You can turn it off anytime.</p>
      <div class="uvc-row">
        <button id="uvc-enable" type="button">I use voice guidance</button>
        <button id="uvc-skip" type="button">Not now</button>
      </div>
    </div>
    <div id="uvc-controls" hidden>
      <div class="uvc-row">
        <strong>UNVOX SENSE</strong>
        <button id="uvc-start" type="button">Start voice companion</button>
        <button id="uvc-listen" type="button">Listen again</button>
        <button id="uvc-read" type="button">Read this page</button>
        <button id="uvc-stop" type="button">Stop listening</button>
        <button id="uvc-off" type="button">Turn off voice guidance</button>
      </div>
      <p id="uvc-status" role="status" aria-live="polite">Voice guidance ready.</p>
    </div>
  `;

  function status(message) {
    const el = document.getElementById('uvc-status');
    if (el) el.textContent = message;
  }
  function pageName() {
    const page = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    return routes[page] || 'UNVOX home';
  }
  function guidance() {
    return `You are on ${pageName()}. Say open Voice, open Adapt, open Memory, open Insight, or SOS. Say repeat or stop listening at any time.`;
  }
  function stopRecognition() {
    if (recognizer) {
      const r = recognizer;
      recognizer = null;
      try { r.abort(); } catch (_) {}
    }
    listening = false;
  }
  function stopAll() {
    active = false;
    userStopped = true;
    stopRecognition();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    speaking = false;
    status('Voice companion stopped. Select Start voice companion to continue.');
  }
  function speak(message, thenListen = true) {
    lastGuide = message;
    stopRecognition();
    if (!('speechSynthesis' in window)) {
      status(message + ' Use a screen reader for spoken guidance.');
      return;
    }
    speechSynthesis.cancel();
    speaking = true;
    status('UNVOX speaking: ' + message);
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.9;
    utterance.onend = () => {
      speaking = false;
      if (active && thenListen) listen();
      else status('Guidance complete.');
    };
    utterance.onerror = () => {
      speaking = false;
      status('Spoken guidance blocked. You can use your screen reader or Listen again.');
    };
    speechSynthesis.speak(utterance);
  }
  function openPage(name) {
    if (name === 'sos') {
      const sos = document.getElementById('unvox-sos-trigger');
      if (!sos) {
        speak('SOS is unavailable on this page. For an emergency in India, call 112 directly.');
        return;
      }
      sos.click();
      active = false;
      status('SOS opened. No alert has been sent. Use your screen reader to choose an emergency option.');
      speak('SOS opened. No alert has been sent. You can use the Call 112 link or share a message with a trusted contact.', false);
      return;
    }
    const button = document.querySelector('[data-go="' + name + '"]');
    if (button) button.click();
    else location.hash = name;
    speak(`${routes[name]} opened. ${guidance()}`);
  }
  function command(text) {
    const s = text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
    status('Heard: ' + text);
    if (/\b(stop listening|turn off|go quiet|be quiet)\b/.test(s)) {
      stopAll();
    } else if (/\b(sos|emergency|unsafe|need help|help me|call for help)\b/.test(s)) {
      openPage('sos');
    } else if (/\b(memory|remember|history)\b/.test(s)) {
      openPage('memory');
    } else if (/\b(adapt|settings|preferences)\b/.test(s)) {
      openPage('adapt');
    } else if (/\b(insight|community|reports|report)\b/.test(s)) {
      openPage('insight');
    } else if (/\b(voice|communicate|gesture)\b/.test(s)) {
      openPage('voice');
    } else if (/\b(repeat|again|read|where am i|what can i do)\b/.test(s)) {
      speak(guidance());
    } else {
      speak('I did not understand. Try saying open Voice, open Memory, open Adapt, open Insight, or SOS.');
    }
  }
  function listen() {
    if (!active || !enabled || speaking || listening) return;
    if (!Recognition) {
      active = false;
      status('This browser does not support speech recognition. Use TalkBack, VoiceOver, NVDA, or keyboard navigation.');
      return;
    }
    const r = new Recognition();
    recognizer = r;
    r.lang = 'en-IN';
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.continuous = false;
    let heard = false;
    r.onstart = () => { if (recognizer !== r) return; listening = true; status('Listening for a command. Microphone in use.'); };
    r.onresult = event => {
      if (recognizer !== r) return;
      heard = true;
      errors = 0;
      const text = event.results?.[0]?.[0]?.transcript || '';
      stopRecognition();
      if (text) command(text);
    };
    r.onerror = event => {
      if (recognizer !== r) return;
      stopRecognition();
      errors++;
      active = false;
      const kind = event.error || 'unknown';
      status('Speech recognition stopped (' + kind + '). Press Listen again to retry.');
    };
    r.onend = () => {
      if (recognizer !== r) return;
      recognizer = null;
      listening = false;
      if (!heard && active) {
        active = false;
        status('No command heard. Press Listen again to continue.');
      }
    };
    try { r.start(); }
    catch (error) {
      recognizer = null;
      active = false;
      status('Could not start microphone. Press Listen again or use your screen reader.');
    }
  }
  function begin() {
    enabled = true;
    active = true;
    userStopped = false;
    errors = 0;
    speak('Welcome to UNVOX. Voice guidance is ready. ' + guidance());
  }
  function render() {
    host.querySelector('#uvc-setup').hidden = enabled;
    host.querySelector('#uvc-controls').hidden = !enabled;
  }
  function setup() {
    document.body.insertBefore(host, document.body.firstChild);
    render();
    host.querySelector('#uvc-enable').addEventListener('click', () => {
      localStorage.setItem(KEY, 'yes');
      enabled = true;
      render();
      begin();
    });
    host.querySelector('#uvc-skip').addEventListener('click', () => {
      localStorage.setItem(KEY, 'no');
      host.querySelector('#uvc-setup').hidden = true;
    });
    host.querySelector('#uvc-start').addEventListener('click', begin);
    host.querySelector('#uvc-listen').addEventListener('click', () => { active = true; userStopped = false; listen(); });
    host.querySelector('#uvc-read').addEventListener('click', () => { active = true; speak(guidance()); });
    host.querySelector('#uvc-stop').addEventListener('click', stopAll);
    host.querySelector('#uvc-off').addEventListener('click', () => {
      stopAll(); enabled = false; localStorage.setItem(KEY, 'no'); render();
      host.querySelector('#uvc-setup').hidden = false;
      status('Voice guidance disabled on this device.');
    });
    if (enabled) {
      status('Voice-guided mode remembered. Select Start voice companion.');
      host.querySelector('#uvc-start').focus();
    } else if (localStorage.getItem(KEY) === null) {
      host.querySelector('#uvc-enable').focus();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
