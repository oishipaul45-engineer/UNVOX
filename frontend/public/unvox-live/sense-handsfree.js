
(() => {
  if (window.UNVOXHandsFree) return;
  window.UNVOXHandsFree = true;

  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  const $ = s => document.querySelector(s);
  const norm = s => String(s || '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim();

  let active = false;
  let recognition = null;
  let listening = false;
  let processing = false;
  let speaking = false;

  // UNVOX BARGE-IN ENABLED
  let interrupted = false;
  let interruptBlocked = false;
  let finishSpeech = null;

  function interruptSpeech() {
    if (!active || !speaking) return;

    interrupted = true;
    const finish = finishSpeech;

    window.speechSynthesis?.cancel();
    if (finish) finish();

    setStatus('Interrupted. Listening again...');
  }

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active && speaking) {
      event.preventDefault();
      interruptSpeech();
    }
  });
  let phase = 'command';
  let pending = '';
  let pendingAction = null;
  let restartTimer = null;
  let initialPrompt = '';
  let failures = 0;
  let buttonSnapshot = [];
  let session = 0;

  let ui, status, transcript, panel, trigger;

  const descriptions = {
    relay: 'Welcome to Relay. Request assistance from nearby available helpers.',
    landing: 'UNVOX is an accessible communication and community platform. You can open Voice, Adapt, Insight or Memory.',
    voice: 'Welcome to Voice. You can speak, type, use symbols or use gestures. Which would you prefer?',
    adapt: 'Welcome to Adapt. You can personalize language, text size, communication preferences, contrast and animations.',
    insight: 'Welcome to Insight. This section helps you explore accessibility information and community experiences.',
    memory: 'Welcome to Memory. Here you can retrieve your saved communication context and preferences.'
  };

  function setStatus(text) {
    if (status) status.textContent = text;
  }

  function updateUI() {
    if (trigger) {
      trigger.setAttribute('aria-label',
        active ? 'SENSE voice assistant active' :
          'SENSE voice assistant');
      trigger.dataset.active = String(active);
    }

    const mic = $('#mic-toggle');
    if (mic) {
      const running = active && listening &&
        phase === 'dictation';
      mic.classList.toggle('running', running);
      mic.setAttribute('aria-pressed', String(running));
    }
  }

  function clearRestart() {
    clearTimeout(restartTimer);
    restartTimer = null;
  }

  function abortRecognition() {
    clearRestart();
    try { recognition?.abort(); } catch {}
  }

  function schedule(delay = 350) {
    clearRestart();

    if (!active || recognition || document.hidden ||
        (!speaking && processing) ||
        (speaking && interruptBlocked)) return;

    restartTimer = setTimeout(startRecognition, delay);
  }

  function language() {
    const lang = localStorage.getItem('unvox_lang');
    return lang === 'Bengali' ? 'bn-IN' :
      lang === 'Hindi' ? 'hi-IN' : 'en-IN';
  }

  // Pause recognition while speaking to prevent self-transcription.
  function talk(text, lang = 'en-IN') {
    if (interrupted && processing) {
      return Promise.resolve();
    }

    interruptBlocked = false;
    speaking = true;
    abortRecognition();
    setStatus(text);

    return new Promise(resolve => {
      if (!window.speechSynthesis) {
        speaking = false;
        resolve();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.94;

      let finished = false;
      let watchdog;

      function done() {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        speaking = false;
        finishSpeech = null;
        abortRecognition();
        resolve();
        schedule(500);
      }

      finishSpeech = done;
      utterance.onend = done;
      utterance.onerror = done;

      watchdog = setTimeout(() => {
        speechSynthesis.cancel();
        done();
      }, Math.max(15000, text.length * 140));

      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);

      // Listen for interruption while SENSE is speaking.
      schedule(200);
    });
  }

  function stopSession(announce = true) {
    session++;
    active = false;
    initialPrompt = '';
    phase = 'command';
    pendingAction = null;
    abortRecognition();
    const finish = finishSpeech;
    window.speechSynthesis?.cancel();
    if (finish) finish();

    if (announce) {
      void talk('Voice assistant stopped.');
    } else {
      setStatus('Not listening');
    }

    updateUI();
  }

  function startRecognition() {
    if (!active || recognition || document.hidden ||
        (!speaking && processing) ||
        (speaking && interruptBlocked)) return;

    if (!Recognition) {
      active = false;
      setStatus('Speech recognition is unavailable in this browser.');
      void talk('Speech recognition is unavailable. Please use a supported browser.');
      return;
    }

    const interruptOnly = speaking;
    const current = new Recognition();
    recognition = current;
    current.lang = interruptOnly ? 'en-IN' :
      phase === 'dictation' ? language() : 'en-IN';

    current.continuous = false;
    current.interimResults = interruptOnly;
    current.maxAlternatives = 1;

    let handled = false;

    current.onstart = () => {
      if (recognition !== current) return;
      if (interruptOnly) {
        return;
      }

      listening = true;
      setStatus('Listening...');
      updateUI();

      if (initialPrompt) {
        const prompt = initialPrompt;
        initialPrompt = '';
        void execute(() => talk(prompt));
      }
    };

    current.onresult = event => {
      if (interruptOnly) {
        if (!active || !speaking ||
            recognition !== current) return;

        for (let i = event.resultIndex;
             i < event.results.length; i++) {

          const heard = norm(
            event.results[i][0].transcript
          );

          // Only explicit interruption phrases are accepted
          // during playback. Never activate other buttons.
          const interrupt =
            /(?:^|\s)(?:hey )?sense (?:wait|pause|stop talking)(?:$|\s)/.test(heard)
            || heard === 'stop talking';

          if (interrupt) {
            interruptSpeech();
            return;
          }
        }

        return;
      }

      if (handled || !active || speaking ||
          processing || recognition !== current) return;

      for (let i = event.resultIndex;
           i < event.results.length; i++) {
        if (!event.results[i].isFinal) continue;

        const text =
          event.results[i][0].transcript.trim();

        if (!text) continue;

        handled = true;
        failures = 0;

        if (transcript) {
          transcript.textContent = 'You: ' + text;
        }

        void execute(() => handle(text));
        break;
      }
    };

    current.onerror = event => {
      if (recognition !== current) return;

      if (interruptOnly) {
        if (!['aborted', 'no-speech'].includes(event.error)) {
          interruptBlocked = true;
        }
        return;
      }

      if (event.error === 'aborted' ||
          event.error === 'no-speech') return;

      const fatal = [
        'not-allowed',
        'service-not-allowed',
        'audio-capture',
        'language-not-supported'
      ].includes(event.error);

      failures++;

      if (fatal || failures >= 3) {
        active = false;
        initialPrompt = '';
        updateUI();

        void talk(
          'The microphone or speech service is unavailable. ' +
          'Check microphone permission and your connection.'
        );
      }
    };

    current.onend = () => {
      if (recognition !== current) return;

      recognition = null;
      listening = false;
      updateUI();

      // Normal recognition completion is not session termination.
      if (active && speaking) {
        schedule(300);
      } else if (active && !processing) {
        setStatus('Preparing to listen again...');
        schedule(failures ? 1500 : 500);
      }
    };

    try {
      current.start();
    } catch {
      recognition = null;

      if (interruptOnly) {
        interruptBlocked = true;
        return;
      }

      failures++;

      if (failures >= 3) {
        active = false;
        void talk('Unable to start speech recognition.');
        updateUI();
      } else {
        schedule(1000);
      }
    }
  }

  async function execute(task) {
    if (processing) return;

    processing = true;
    interrupted = false;
    abortRecognition();

    try {
      await task();
    } catch (error) {
      console.error('UNVOX SENSE:', error);
      await talk('That action could not be completed.');
    } finally {
      processing = false;
      schedule();
    }
  }

  function startSession(mode = 'command') {
    if (active) {
      if (mode === 'dictation') {
        void execute(beginDictation);
      }
      return;
    }

    session++;
    active = true;
    failures = 0;
    phase = mode;

    initialPrompt = mode === 'dictation'
      ? 'Speak your message after I finish talking.'
      : 'SENSE is active. Say open Voice, Adapt, Insight, Memory, or list buttons.';

    updateUI();
    startRecognition();
  }

  function getPage() {
    if ($('.landing')) return 'landing';
    if ($('#message') && $('[data-mode="speak"]')) {
      return 'voice';
    }

    const heading = norm(
      $('main h1')?.textContent || $('h1')?.textContent
    );

    return ['voice','adapt','insight','memory','relay']
      .find(name => heading.includes(name)) || '';
  }

  async function navigate(page) {
    if (getPage() !== page) {
      const target = [...document.querySelectorAll('[data-go]')]
        .find(el => el.dataset.go === page);

      if (!target) {
        await talk('I could not find the ' + page + ' page.');
        return false;
      }

      target.click();

      // Allow original UNVOX rendering to complete.
      await new Promise(resolve => setTimeout(resolve, 150));
    }

    if (getPage() !== page) {
      await talk('The page did not open as expected.');
      return false;
    }

    window.scrollTo(0, 0);
    phase = 'command';
    if (panel) panel.hidden = true;
    return true;
  }

  async function selectMode(mode) {
    if (getPage() !== 'voice') {
      if (!await navigate('voice')) return false;
    }

    const button = $(`[data-mode="${mode}"]`);

    if (!button) {
      await talk('This communication mode is unavailable.');
      return false;
    }

    button.click();
    await new Promise(resolve => setTimeout(resolve, 100));
    return true;
  }

  async function beginDictation() {
    if (!await selectMode('speak')) return;

    phase = 'dictation';

    await talk(
      'Speak your message after I finish talking.'
    );
  }

  function fillMessage(text) {
    const field = $('#message');
    if (!field) return false;

    field.value = text;
    field.dispatchEvent(new Event('input', {bubbles:true}));

    return true;
  }

  async function receiveMessage(text) {
    pending = text;

    if (!fillMessage(text)) {
      phase = 'command';
      await talk('The message field is unavailable.');
      return;
    }

    phase = 'confirm-message';

    await talk(
      'I heard: ' + text +
      '. Say yes to speak it aloud, change message, ' +
      'save message, or cancel.'
    );
  }

  function availableButtons() {
    return [...document.querySelectorAll(
      'button, a[href], input[type="checkbox"], [role="button"]'
    )].filter(el => {
      if (el.closest('#uv-companion, header.top .nav')) return false;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
        return false;
      }
      if (el.closest('[hidden], [aria-hidden="true"]')) return false;

      const style = getComputedStyle(el);

      return style.visibility !== 'hidden' &&
        style.display !== 'none' &&
        style.opacity !== '0' &&
        el.getClientRects().length > 0;
    });
  }

  function buttonLabel(el) {
    return (
      el.getAttribute('aria-label') ||
      el.labels?.[0]?.textContent ||
      el.textContent ||
      el.getAttribute('title') ||
      ''
    ).trim().replace(/\s+/g, ' ');
  }

  async function listButtons() {
    buttonSnapshot = availableButtons()
      .filter(el => buttonLabel(el));

    if (!buttonSnapshot.length) {
      await talk('No available buttons found.');
      return;
    }

    const labels = buttonSnapshot.map((el, i) =>
      `${i + 1}. ${buttonLabel(el)}`
    );

    await talk(
      'Available controls. ' + labels.join('. ') +
      '. Say press button followed by its number, ' +
      'or say press followed by its name.'
    );
  }

  async function requestAction(el) {
    if (!el) {
      await talk('I could not find that button. Say list buttons.');
      return;
    }

    pendingAction = el;
    phase = 'confirm-action';

    await talk(
      'Activate ' + buttonLabel(el) +
      '? Say confirm or cancel.'
    );
  }

  // UNVOX RELAY V2 VOICE
  let relayDraft='', relayZone='', relayAnnounced='';
  async function handle(raw) {
    const relayCmd=norm(raw).replace(/^sense\s+/, '');
    if (/^(stop listening|stop assistant|exit assistant|stop sense)$/.test(relayCmd)) { stopSession(); return; }
    if (phase==='relay-zone') {
      if (relayCmd==='cancel') { phase='command'; await talk('Request cancelled.'); return; }
      relayZone=raw.slice(0,150); phase='relay-confirm';
      await talk('Request: '+relayDraft+'. Meeting point: '+relayZone+'. Say send request to share your location and request assistance, or cancel.');return;
    }
    if (phase==='relay-confirm') {
      if (relayCmd==='cancel') {phase='command';await talk('Request cancelled.');return;}
      if (!/^(yes|confirm|send request|yes send request)$/.test(relayCmd)){await talk('Say send request or cancel.');return;}
      phase='command';
      try {const d=await window.UNVOXRelay.send(relayDraft,relayZone);relayAnnounced=d.id+':'+d.status+':'+d.stage;await talk('Request submitted. Searching for eligible nearby helpers. I will tell you if someone accepts.');}catch(e){await talk('Request was not confirmed by the server. '+e.message+' Say relay status before trying again.');}return;
    }
    if (phase==='command' && /^(request help|request assistance|send help request)(?:\s|$)/.test(relayCmd)) {
      relayDraft=raw.replace(/^(?:sense[, ]+)?(?:request help|request assistance|send help request)\s*[:,-]?\s*/i,'').slice(0,300);
      if(!relayDraft){phase='relay-message';await talk('What assistance do you need?');return;}
      phase='relay-zone';await talk('Where should the helper meet you? Say the building and floor.');return;
    }
    if (phase==='relay-message') {if(relayCmd==='cancel'){phase='command';await talk('Request cancelled.');return;}relayDraft=raw.slice(0,300);phase='relay-zone';await talk('Where should the helper meet you? Say the building and floor.');return;}
    if (phase==='command' && /^(relay status|check assistance|assistance status)$/.test(relayCmd)){try{const d=await window.UNVOXRelay.status();await talk(relayStatusText(d));}catch(e){await talk('Unable to check Relay status. '+e.message);}return;}

    let cmd = norm(raw).replace(/^sense\s+/, '');
    const yes = /^(yes|confirm|correct|speak it|say it|read it aloud|speak message|speak message aloud)$/;
    const no = /^(no|cancel|discard|go back)$/;

    // A user can explicitly end listening in every mode.
    if (/^(stop listening|stop assistant|exit assistant|stop sense)$/.test(cmd)) {
      stopSession();
      return;
    }

    if (phase === 'confirm-action') {
      if (yes.test(cmd)) {
        const el = pendingAction;
        pendingAction = null;
        phase = 'command';

        if (!el?.isConnected || el.disabled) {
          await talk('That control is no longer available.');
          return;
        }

        // Existing application handler performs the action.
        el.click();
        await talk('The selected control has been activated.');
      } else if (no.test(cmd)) {
        pendingAction = null;
        phase = 'command';
        await talk('Action cancelled.');
      } else {
        await talk('Please say confirm or cancel.');
      }
      return;
    }

    if (phase === 'dictation') {
      if (cmd === 'cancel dictation' || cmd === 'cancel') {
        phase = 'command';
        await talk('Dictation cancelled.');
      } else {
        await receiveMessage(raw);
      }
      return;
    }

    if (phase === 'confirm-message') {
      if (yes.test(cmd)) {
        phase = 'command';
        await talk(pending, language());
        return;
      }

      if (/^(change|change message|try again|edit message)$/.test(cmd)) {
        phase = 'dictation';
        await talk('Speak your replacement message.');
        return;
      }

      if (no.test(cmd)) {
        pending = '';
        fillMessage('');
        phase = 'command';
        await talk('Message discarded.');
        return;
      }

      if (/^(save|save message|remember message)$/.test(cmd)) {
        await requestAction($('#remember'));
        return;
      }

      await talk(
        'Say yes to speak the message, change message, save message, or cancel.'
      );
      return;
    }

    // Navigation commands, using original page handlers.
    const pageMatch = cmd.match(
      /^(?:(?:open|go to|navigate to|take me to|show me)\s+)?(voice|adapt|insight|memory|relay|home|landing)(?: page)?$/
    );

    if (pageMatch) {
      const page = pageMatch[1] === 'home'
        ? 'landing' : pageMatch[1];

      if (await navigate(page)) {
        await talk(descriptions[page]);
      }
      return;
    }

    const about = cmd.match(
      /^(?:tell me about|what is|explain)\s+(voice|adapt|insight|memory|unvox)$/
    );

    if (about) {
      await talk(descriptions[
        about[1] === 'unvox' ? 'landing' : about[1]
      ]);
      return;
    }

    if (/^(?:(?:i want to|i would like to|let me|choose|select|use|start)\s+)?speak$/.test(cmd)
        || /^(start dictation|start microphone|dictate|speak now)$/.test(cmd)) {
      await beginDictation();
      return;
    }

    if (/^(?:choose |use |select |i want to use )?symbols$/.test(cmd)) {
      if (await selectMode('symbols')) {
        const phrases = [...document.querySelectorAll('[data-phrase]')]
          .map(buttonLabel);

        await talk(
          'Symbols selected. Available phrases are: ' +
          phrases.join('. ') +
          '. Say the phrase you need.'
        );
      }
      return;
    }

    if (/^(?:choose |use |select |i want to use )?gestures$/.test(cmd)) {
      if (await selectMode('gestures')) {
        await talk(
          'Gesture mode selected. Say list buttons to hear its controls.'
        );
      }
      return;
    }

    if (/^(type|choose type|i want to type|use typing)$/.test(cmd)) {
      if (await selectMode('type')) {
        await talk(
          'Typing mode selected. You may type your message, or say speak to dictate it.'
        );
      }
      return;
    }

    const phraseButton =
      [...document.querySelectorAll('[data-phrase]')]
        .find(el => norm(buttonLabel(el)) === cmd);

    if (phraseButton) {
      phraseButton.click();
      await receiveMessage($('#message')?.value || raw);
      return;
    }

    if (/^(read this page|read page|describe page|where am i)$/.test(cmd)) {
      await talk(
        descriptions[getPage()] || 'You are in UNVOX.'
      );
      await listButtons();
      return;
    }

    if (/^(list buttons|show controls|list controls|what can i do)$/.test(cmd)) {
      await listButtons();
      return;
    }

    if (/^(open sos|emergency options|show sos)$/.test(cmd)) {
      const sos = availableButtons().find(el =>
        norm(buttonLabel(el)) === 'sos'
      );

      if (sos) {
        sos.click();
        await talk(
          'Emergency options opened. No call or message has been sent. Say list buttons to hear the available controls.'
        );
      } else {
        await talk('The SOS control is unavailable.');
      }
      return;
    }

    if (/^(save message|remember message|confirm and remember)$/.test(cmd)) {
      if (!$('#message')?.value.trim()) {
        await talk('There is no message to save.');
        return;
      }

      await requestAction($('#remember'));
      return;
    }

    if (/^(speak message|read message|speak message aloud)$/.test(cmd)) {
      const text = $('#message')?.value.trim();

      await talk(
        text || 'There is no message to speak.',
        text ? language() : 'en-IN'
      );
      return;
    }

    // Control any visible named button with spoken confirmation.
    const number = cmd.match(/^(?:press|click|activate|choose) button (\d+)$/);

    if (number) {
      const target = buttonSnapshot[Number(number[1]) - 1];
      await requestAction(target?.isConnected ? target : null);
      return;
    }

    const named = cmd.match(/^(?:press|click|activate)\s+(.+)$/);

    if (named) {
      const matches = availableButtons().filter(el =>
        norm(buttonLabel(el)) === named[1]
      );

      if (matches.length === 1) {
        await requestAction(matches[0]);
      } else {
        await listButtons();
      }
      return;
    }

    // Explicit dictation without first saying "choose Speak".
    const direct = raw.match(
      /^(?:say|dictate|my message is)\s+(.+)/i
    );

    if (direct) {
      if (await selectMode('speak')) {
        await receiveMessage(direct[1]);
      }
      return;
    }

    if (getPage() === 'voice' &&
        /^(i need|i want|please|could you|can you help|help me)\b/.test(cmd)) {
      if (await selectMode('speak')) {
        await receiveMessage(raw);
      }
      return;
    }

    await talk(
      'I did not recognize that instruction. ' +
      'Say speak, list buttons, read this page, or open a section.'
    );
  }

  function relayStatusText(d){return d.status==='accepted'?'A helper accepted your request.':d.status==='completed'?'Assistance was marked completed.':d.status==='unanswered'?'No helper accepted. Please seek alternative assistance.':d.status==='cancelled'?'Request cancelled.':d.status==='waiting'?(d.stage==='fallback_needed'?'No helper has accepted. No SMS or call channel is configured.':d.stage==='expanded'?'Searching within one point five kilometres.':'Searching within one kilometre.'):'No active assistance request.';}
  setInterval(async()=>{if(!active||speaking||processing||phase!=='command'||document.hidden||!window.UNVOXRelay)return;try{const d=await window.UNVOXRelay.status();const k=d.id+':'+d.status+':'+d.stage;if(!d.id||k===relayAnnounced||!active||speaking||processing||phase!=='command')return;relayAnnounced=k;void execute(()=>talk(relayStatusText(d)));}catch{}},3000);
  function mount() {
    ui = document.getElementById('uv-companion') ||
      document.createElement('div');

    ui.id = 'uv-companion';
    ui.className = 'uvc-compact uv-sense-engine';

    ui.innerHTML = `
      <button type="button" id="uv-hf-trigger"
        aria-expanded="false" aria-controls="uv-hf-panel">
        SENSE &#9662;
      </button>

      <div id="uv-hf-panel" hidden>
        <strong>SENSE / Hands-free assistant</strong>

        <p id="uv-hf-status" role="status" aria-live="polite">
          Not listening
        </p>

        <p id="uv-hf-transcript"></p>

        <button type="button" id="uv-hf-start">
          Start listening
        </button>

        <button type="button" id="uv-hf-stop">
          Stop listening
        </button>

        <button type="button" id="uv-hf-help">
          Read available controls
        </button>

        <small>Microphone access is required. Say
        "stop listening" to end your session.</small>
      </div>
    `;

    document.body.appendChild(ui);

    trigger = $('#uv-hf-trigger');
    panel = $('#uv-hf-panel');
    status = $('#uv-hf-status');
    transcript = $('#uv-hf-transcript');

    trigger.onclick = () => {
      panel.hidden = !panel.hidden;
      trigger.setAttribute('aria-expanded', String(!panel.hidden));

      if (!panel.hidden && !active) {
        startSession();
      }
    };

    $('#uv-hf-start').onclick = () => startSession();
    $('#uv-hf-stop').onclick = () => stopSession();
    $('#uv-hf-help').onclick = () => {
      void execute(listButtons);
    };

    // Replace the old visual-only microphone behavior.
    document.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;

      if (button.id === 'mic-toggle') {
        event.preventDefault();
        event.stopImmediatePropagation();

        if (active && phase === 'dictation') {
          stopSession();
        } else {
          startSession('dictation');
        }
      }

      if (button.id === 'mic-stop') {
        event.preventDefault();
        event.stopImmediatePropagation();
        stopSession();
      }

      if (event.isTrusted &&
          button.dataset.mode === 'speak') {
        queueMicrotask(() => startSession('dictation'));
      }

      if (active &&
          ['say','speak-message'].includes(button.id)) {
        event.preventDefault();
        event.stopImmediatePropagation();

        void execute(() => {
          const text = $('#message')?.value.trim();
          return talk(
            text || 'There is no message to speak.',
            text ? language() : 'en-IN'
          );
        });
      }
    }, true);

    // Keep existing UI help text accurate after page re-rendering.
    function syncHelp() {
      const help = $('#mode-help');

      if (help && help.textContent.includes(
          'Automatic speech recognition is not yet connected'
      )) {
        help.textContent =
          'Speak naturally. SENSE transcribes your message ' +
          'and asks for confirmation before playback or saving.';
      }

      updateUI();
    }

    new MutationObserver(syncHelp).observe(document.body, {
      childList:true,
      subtree:true
    });

    syncHelp();
  }

  // Never keep the microphone running in a hidden tab.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) stopSession(false);
  });

  window.addEventListener('pagehide', () => stopSession(false));

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, {
      once:true
    });
  } else {
    mount();
  }
})();
