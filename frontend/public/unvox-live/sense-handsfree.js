
(() => {
  if (window.UNVOXHandsFree) return;
  // UNVOX voice navigation v3
  window.UNVOXHandsFree = true;

  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  const $ = s => document.querySelector(s);
  const norm = s => String(s || '').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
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
      if(trigger.dataset.active!==String(active))trigger.textContent=active?'SENSE • Active ▾':'SENSE ▾';
      trigger.setAttribute('aria-label',
        active ? 'SENSE voice assistant active' :
          'SENSE voice assistant');
      trigger.dataset.active = String(active);
    }

    const mic = $('#mic-toggle');
    if (mic) {
      const running = mic.getAttribute('aria-label')==='Disable microphone'||(active && listening && phase==='dictation');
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

  let mediaOwner='';
  window.addEventListener('unvox-media',({detail})=>{
    if(detail.startsWith('release-')){
      if(detail==='release-'+mediaOwner){mediaOwner='';schedule();}
    }else if(detail!=='sense'&&detail!=='emergency'){
      finishPractice();
      mediaOwner=detail;
      interruptSpeech();
      abortRecognition();
    }
  });
  function schedule(delay = 350) {
    clearRestart();

    if (mediaOwner || !active || recognition || document.hidden ||
        (!speaking && processing) ||
        (speaking && (interruptBlocked||navSpeaking))) return;

    restartTimer = setTimeout(startRecognition, delay);
  }

  // UNVOX SENSE MULTILINGUAL V1
  const senseLocaleKey = 'unvox_sense_locale';
  const senseLocaleOptions = ['en-IN','bn-IN','hi-IN'];
  function language() {
    const selected = localStorage.getItem(senseLocaleKey);
    if (senseLocaleOptions.includes(selected)) return selected;
    const lang = localStorage.getItem('unvox_lang');
    return lang === 'Bengali' || lang === 'bn-IN' ? 'bn-IN' :
      lang === 'Hindi' || lang === 'hi-IN' ? 'hi-IN' : 'en-IN';
  }
  const senseAliases = {
    'request help with memory': ['মনে রেখে সাহায্য চাই','মেমোরি দিয়ে সাহায্য চাই','याद से मदद चाहिए','मेमोरी से मदद चाहिए','recall assistance','use memory for help'],
    'use suggestion': ['প্রস্তাব ব্যবহার করো','প্রস্তাব ব্যবহার করুন','सुझाव इस्तेमाल करो','सुझाव इस्तेमाल करें'],
    'relay': ['রিলে','রিলে খোলো','রিলে খুলুন','রিলে খুলে দাও','রিলে পেজ খোলো','रिले','रिले खोलो','रिले खोलें','रिले खोलिए','relay kholo','relay kholun'],
    'voice': ['ভয়েস','ভয়েস খোলো','ভয়েস খুলুন','ভয়েস পেজ খোলো','वॉइस','वॉइस खोलो','वॉइस खोलें','voice kholo','voice kholun'],
    'adapt': ['অ্যাডাপ্ট','অ্যাডাপ্ট খোলো','অ্যাডাপ্ট খুলুন','अडैप्ट','अडैप्ट खोलो','adapt kholo'],
    'insight': ['ইনসাইট','ইনসাইট খোলো','ইনসাইট খুলুন','इनसाइट','इनसाइट खोलो','insight kholo'],
    'memory': ['মেমোরি','মেমোরি খোলো','মেমোরি খুলুন','मेमोरी','मेमोरी खोलो','मेमोरी खोलें','memory kholo'],
    'home': ['হোম','হোমে যাও','होम','होम पर जाओ','home jao'],
    'request help': ['সাহায্য চাই','সাহায্য দরকার','সাহায্য চাও','সাহায্যের অনুরোধ পাঠাও','मदद चाहिए','मदद करो','मदद मांगो','सहायता चाहिए','madad chahiye','madad karo','sahajjo chai','sahajyo chai','shahajjo chai','help chai','हेल्प चाहिए','হেল্প চাই'],
    'relay status': ['রিলে স্ট্যাটাস','সাহায্যের অবস্থা','রিলে অবস্থা','रिले स्टेटस','मदद की स्थिति','relay status dekhao','madad ka status'],
    'speak': ['বলো','কথা বলব','কথা বলতে চাই','ডিক্টেশন শুরু করো','बोलना है','बोलना चाहता हूँ','बोलना चाहती हूँ','डिक्टेशन शुरू करो','bolna hai','kotha bolbo'],
    'symbols': ['প্রতীক','সিম্বল','সিম্বল খোলো','चिह्न','सिंबल','symbols kholo'],
    'gestures': ['ইশারা','জেসচার','जेस्चर','इशारे','gesture kholo'],
    'type': ['টাইপ','টাইপ করব','टाइप','टाइप करना है'],
    'list buttons': ['বাটনগুলো বলো','বোতামগুলো বলো','কী করতে পারি','बटन बताओ','सभी बटन बताओ','button batao'],
    'read this page': ['এই পেজ পড়ো','পেজ পড়ে শোনাও','यह पेज पढ़ो','पेज पढ़कर सुनाओ'],
    'save message': ['মেসেজ সেভ করো','মনে রাখো','मैसेज सेव करो','याद रखो','yaad rakho','mone rakho'],
    'speak message': ['মেসেজ বলো','মেসেজ পড়ে শোনাও','मैसेज पढ़ो','मैसेज सुनाओ'],
    'change message': ['মেসেজ বদলাও','আবার বলব','मैसेज बदलो','फिर से बोलूंगा','phir se'],
    'open sos': ['এস ও এস খোলো','জরুরি অপশন','एस ओ एस खोलो','आपातकालीन विकल्प'],
    'stop listening': ['শোনা বন্ধ করো','শোনা বন্ধ করুন','সেন্স বন্ধ করো','सुनना बंद करो','सुनना बंद करें','सेंस बंद करो','sunna band karo','shona bondho koro'],
    'yes': ['হ্যাঁ','হ্যা','ঠিক আছে','हाँ','हां','सही है','haan','ha','hya','hyan','thik ache'],
    'confirm': ['নিশ্চিত করো','নিশ্চিত করুন','पुष्टि करो','पुष्टि करें','कन्फर्म करो','confirm karo'],
    'send request': ['অনুরোধ পাঠাও','অনুরোধ পাঠান','পাঠিয়ে দাও','अनुरोध भेजो','अनुरोध भेजें','रिक्वेस्ट भेजो','request bhejo','request pathao'],
    'cancel': ['না','বাতিল','বাতিল করো','বাতিল করুন','नहीं','नही','रद्द करो','रद्द करें','कैंसल करो','nahi','nahin','cancel karo','batil koro','na']
  };
  for (const [key, variants] of Object.entries({"request help": ["আমার সাহায্য লাগবে", "সাহায্য লাগবে", "একটু সাহায্য চাই"], "send request": ["পাঠিয়ে দিন", "পাঠিয়ে দিন", "মেসেজটা পাঠান"], "use suggestion": ["এটা ব্যবহার করুন", "এটাই ব্যবহার করুন"], "save message": ["মনে রাখুন"], "list buttons": ["কী কী করতে পারি", "কি কি করতে পারি"], "request help with memory": ["আগের তথ্য দিয়ে সাহায্য চাই", "আগের কথা মনে করে সাহায্য চাই"]})) senseAliases[key].push(...variants);
  const senseLookup = new Map();
  for (const [canonical, variants] of Object.entries(senseAliases))
    for (const variant of variants) senseLookup.set(norm(variant),canonical);
  function senseCommand(raw, currentPhase) {
    const value = norm(raw).replace(/^(?:sense|সেন্স|सेंस)\s+/u,'');
    const alias = senseLookup.get(value);
    if (alias === 'stop listening' || alias === 'cancel') return alias;
    // Never translate or reinterpret free-form dictated content as a command.
    if (['dictation','relay-message','relay-zone'].includes(currentPhase)) return value;
    if (currentPhase === 'relay-confirm') {
      return ['yes','confirm','send request'].includes(alias) ? alias : value;
    }
    if (currentPhase === 'confirm-action' || currentPhase === 'confirm-message') {
      return ['yes','confirm','change message','save message','speak message'].includes(alias) ? alias : value;
    }
    return alias || value;
  }
  const sensePhrases = {
    'SENSE is active. Say open Voice, Adapt, Insight, Memory, or list buttons.': ['সেন্স চালু হয়েছে। বলুন, রিলে খোলো, ভয়েস খোলো অথবা বাটনগুলো বলো।','सेंस चालू है। कहें रिले खोलो, वॉइस खोलो या बटन बताओ।'],
    'Speak your message after I finish talking.': ['আমার কথা শেষ হলে আপনার বার্তা বলুন।','मेरे बोलने के बाद अपना संदेश बोलें।'],
    'What assistance do you need?': ['আপনার কী সাহায্য দরকার?','आपको किस तरह की मदद चाहिए?'],
    'Where should the helper meet you? Say the building and floor.': ['সাহায্যকারী কোথায় আপনার সঙ্গে দেখা করবেন? ভবনের নাম ও তলা বলুন।','मदद करने वाला आपसे कहाँ मिले? इमारत और मंज़िल बताएं।'],
    'Say send request or cancel.': ['বলুন অনুরোধ পাঠাও অথবা বাতিল করো।','कहें अनुरोध भेजो या रद्द करो।'],
    'Request cancelled.': ['অনুরোধ বাতিল করা হয়েছে।','अनुरोध रद्द कर दिया गया।'],
    'Request submitted. Searching for eligible nearby helpers. I will tell you if someone accepts.': ['অনুরোধ পাঠানো হয়েছে। কাছাকাছি যোগ্য সাহায্যকারী খোঁজা হচ্ছে। কেউ গ্রহণ করলে জানাব।','अनुरोध भेजा गया। पास के योग्य सहायकों की तलाश है। कोई स्वीकार करेगा तो बताऊँगा।'],
    'A helper accepted your request.': ['একজন সাহায্যকারী আপনার অনুরোধ গ্রহণ করেছেন।','एक सहायक ने आपका अनुरोध स्वीकार किया है।'],
    'Assistance was marked completed.': ['সাহায্য সম্পন্ন হিসেবে চিহ্নিত হয়েছে।','सहायता पूरी होने के रूप में दर्ज की गई है।'],
    'No helper accepted. Please seek alternative assistance.': ['কেউ অনুরোধ গ্রহণ করেননি। অন্যভাবে সাহায্য খুঁজুন।','किसी ने अनुरोध स्वीकार नहीं किया। सहायता का दूसरा विकल्प खोजें।'],
    'No helper has accepted. Open Relay to find nearby assistance or use Personal SMS.': ['এখনও কেউ গ্রহণ করেননি। রিলেতে কাছাকাছি সাহায্য খোঁজার বিকল্প দেখুন।','अभी किसी ने स्वीकार नहीं किया। रिले में पास की सहायता खोजने का विकल्प देखें।'],
    'Searching within one point five kilometres.': ['দেড় কিলোমিটারের মধ্যে খোঁজা হচ্ছে।','डेढ़ किलोमीटर के भीतर तलाश जारी है।'],
    'Searching within one kilometre.': ['এক কিলোমিটারের মধ্যে খোঁজা হচ্ছে।','एक किलोमीटर के भीतर तलाश जारी है।'],
    'No active assistance request.': ['এখন কোনো সক্রিয় সাহায্যের অনুরোধ নেই।','अभी कोई सक्रिय सहायता अनुरोध नहीं है।'],
    'Please say confirm or cancel.': ['বলুন নিশ্চিত করো অথবা বাতিল করো।','कहें पुष्टि करो या रद्द करो।'],
    'Action cancelled.': ['কাজটি বাতিল করা হয়েছে।','कार्रवाई रद्द कर दी गई।'],
    'The selected control has been activated.': ['নির্বাচিত কন্ট্রোলটি চালু করা হয়েছে।','चुना गया नियंत्रण सक्रिय किया गया।'],
    'Voice assistant stopped.': ['ভয়েস সহকারী বন্ধ হয়েছে।','वॉइस सहायक बंद हो गया।'],
    'Speak your replacement message.': ['নতুন বার্তা বলুন।','नया संदेश बोलें।'],
    'Message discarded.': ['বার্তা বাতিল হয়েছে।','संदेश हटा दिया गया।'],
    'Dictation cancelled.': ['ডিক্টেশন বাতিল হয়েছে।','डिक्टेशन रद्द किया गया।'],
    'Welcome to Relay. Request assistance from nearby available helpers.': ['রিলেতে স্বাগতম। কাছাকাছি সাহায্য চাইতে বলুন সাহায্য চাই।','रिले में स्वागत है। पास के सहायकों से मदद के लिए कहें मदद चाहिए।'],
    'Welcome to Voice. You can speak, type, use symbols or use gestures. Which would you prefer?': ['ভয়েসে স্বাগতম। কথা বলুন, টাইপ করুন, প্রতীক বা ইশারা ব্যবহার করুন।','वॉइस में स्वागत है। बोलें, टाइप करें, चिह्न या इशारे इस्तेमाल करें।'],
    'Welcome to Adapt. You can personalize language, text size, communication preferences, contrast and animations.': ['অ্যাডাপ্টে স্বাগতম। ভাষা ও প্রদর্শনের পছন্দ বদলাতে পারবেন।','अडैप्ट में स्वागत है। भाषा और प्रदर्शन की पसंद बदल सकते हैं।'],
    'Welcome to Memory. Here you can retrieve your saved communication context and preferences.': ['মেমোরিতে স্বাগতম। এখানে সংরক্ষিত পছন্দ দেখতে পারবেন।','मेमोरी में स्वागत है। यहाँ सहेजी गई पसंद देख सकते हैं।'],
    'Welcome to Insight. This section helps you explore accessibility information and community experiences.': ['ইনসাইটে স্বাগতম। অ্যাক্সেসিবিলিটি ও কমিউনিটির তথ্য দেখুন।','इनसाइट में स्वागत है। सुगम्यता और समुदाय की जानकारी देखें।'],
    'I did not recognize that instruction. Say speak, list buttons, read this page, or open a section.': ['নির্দেশ বুঝতে পারিনি। বলুন সাহায্য চাই, রিলে খোলো অথবা বাটনগুলো বলো।','निर्देश समझ नहीं आया। कहें मदद चाहिए, रिले खोलो या बटन बताओ।'],
    'Say yes to speak the message, change message, save message, or cancel.': ['বলুন হ্যাঁ, মেসেজ বদলাও, মেসেজ সেভ করো অথবা বাতিল করো।','कहें हाँ, मैसेज बदलो, मैसेज सेव करो या रद्द करो।']
  };
  const naturalBengali = {"SENSE is active. Say open Voice, Adapt, Insight, Memory, or list buttons.": "আমি শুনছি। বলুন, রিলে খুলুন, সাহায্য চাই বা কী কী করতে পারি।", "Speak your message after I finish talking.": "আমার কথা শেষ হলে আপনি কী বলতে চান, বলুন।", "What assistance do you need?": "আপনার কী সাহায্য লাগবে?", "Where should the helper meet you? Say the building and floor.": "যিনি সাহায্য করতে আসবেন, তিনি কোথায় আপনার সঙ্গে দেখা করবেন? বিল্ডিংয়ের নাম আর কোন তলায় আছেন, বলুন।", "Say send request or cancel.": "পাঠাতে চাইলে বলুন, পাঠিয়ে দিন। না হলে বলুন, বাতিল করুন।", "Request cancelled.": "ঠিক আছে, অনুরোধটা বাতিল করেছি।", "Request submitted. Searching for eligible nearby helpers. I will tell you if someone accepts.": "আপনার অনুরোধ পাঠানো হয়েছে। আশপাশে যাঁরা সাহায্য করতে পারবেন, তাঁদের খোঁজা হচ্ছে। কেউ রাজি হলে আপনাকে জানাব।", "A helper accepted your request.": "একজন আপনার অনুরোধ গ্রহণ করেছেন।", "Assistance was marked completed.": "সাহায্যের কাজটি শেষ হয়েছে বলে জানানো হয়েছে।", "No helper accepted. Please seek alternative assistance.": "এখনও কেউ সাহায্য করতে রাজি হননি। অন্যভাবে সাহায্য নেওয়ার চেষ্টা করুন।", "No helper has accepted. Open Relay to find nearby assistance or use Personal SMS.": "এখনও কেউ রাজি হননি। রিলে খুলে আশপাশে সাহায্য খুঁজতে পারেন, বা এস এম এস পাঠাতে পারেন।", "Searching within one point five kilometres.": "দেড় কিলোমিটারের মধ্যে সাহায্য খুঁজছি।", "Searching within one kilometre.": "এক কিলোমিটারের মধ্যে সাহায্য খুঁজছি।", "No active assistance request.": "এখন সাহায্যের কোনও অনুরোধ চালু নেই।", "Please say confirm or cancel.": "ঠিক থাকলে বলুন, হ্যাঁ। না হলে বলুন, বাতিল করুন।", "Action cancelled.": "ঠিক আছে, বাতিল করেছি।", "The selected control has been activated.": "আপনার বলা কাজটি করেছি।", "Voice assistant stopped.": "ঠিক আছে, আর শুনছি না।", "Speak your replacement message.": "আবার বলুন, কী বলতে চান।", "Message discarded.": "মেসেজটা মুছে দিয়েছি।", "Dictation cancelled.": "ঠিক আছে, আর লিখছি না।", "Welcome to Relay. Request assistance from nearby available helpers.": "রিলে খুলেছি। আশপাশে সাহায্য দরকার হলে বলুন, সাহায্য চাই।", "Welcome to Voice. You can speak, type, use symbols or use gestures. Which would you prefer?": "ভয়েস খুলেছি। কথা বলে, লিখে, ছবি দিয়ে বা ইশারায় মেসেজ দিতে পারেন। কোনটা চান?", "Welcome to Adapt. You can personalize language, text size, communication preferences, contrast and animations.": "অ্যাডাপ্ট খুলেছি। এখানে আপনার সুবিধামতো ভাষা আর অন্যান্য সেটিংস বদলাতে পারেন।", "Welcome to Memory. Here you can retrieve your saved communication context and preferences.": "মেমোরি খুলেছি। এখানে আগে যা মনে রাখতে বলেছিলেন, তা দেখতে পারবেন।", "Welcome to Insight. This section helps you explore accessibility information and community experiences.": "ইনসাইট খুলেছি। এখানে আপনার চলাফেরা বা যোগাযোগের অসুবিধার রিপোর্ট দেখতে পারবেন।", "I did not recognize that instruction. Say speak, list buttons, read this page, or open a section.": "ঠিক বুঝতে পারলাম না। আর একবার বলবেন? যেমন, রিলে খুলুন বা সাহায্য চাই।", "Say yes to speak the message, change message, save message, or cancel.": "ঠিক থাকলে বলুন, হ্যাঁ। বদলাতে চাইলে বলুন, আবার বলব। রাখতে চাইলে বলুন, মনে রাখুন।", "That action could not be completed.": "কাজটা করা গেল না। আবার চেষ্টা করুন।", "I could not find that button. Say list buttons.": "ওই বোতামটা খুঁজে পেলাম না। বলুন, কী কী করতে পারি।", "That control is no longer available.": "ওই বোতামটা এখন আর নেই।", "The message field is unavailable.": "মেসেজ লেখার জায়গাটা খুঁজে পেলাম না।", "There is no message to speak.": "বলার মতো কোনও মেসেজ নেই।", "There is no message to save.": "মনে রাখার মতো কোনও মেসেজ নেই।", "No available buttons found.": "এখন কোনও বোতাম খুঁজে পেলাম না।", "The page did not open as expected.": "পেজটা খুলতে পারলাম না।", "This communication mode is unavailable.": "এইভাবে মেসেজ দেওয়ার সুবিধাটা এখন নেই।", "The SOS control is unavailable.": "এস ও এস বোতামটা খুঁজে পেলাম না।", "Emergency options opened. No call or message has been sent. Say list buttons to hear the available controls.": "জরুরি সাহায্যের অপশনগুলো খুলেছি। এখনও কোনও ফোন বা মেসেজ পাঠানো হয়নি। কী কী করতে পারি, বললে অপশনগুলো শোনাব।", "Typing mode selected. You may type your message, or say speak to dictate it.": "এবার লিখে মেসেজ দিতে পারেন। কথা বলে লিখতে চাইলে বলুন, কথা বলব।", "Gesture mode selected. Say list buttons to hear its controls.": "ইশারায় মেসেজ দেওয়ার অপশন খুলেছি। বলুন, কী কী করতে পারি।", "You are in UNVOX.": "আপনি এখন আনভক্সে আছেন।", "Unable to start speech recognition.": "আপনার কথা শোনা শুরু করতে পারলাম না।", "Speech recognition is unavailable. Please use a supported browser.": "এই ব্রাউজারে কথা শোনার সুবিধা নেই। অন্য ব্রাউজার ব্যবহার করুন।", "The microphone or speech service is unavailable. Check microphone permission and your connection.": "মাইক্রোফোন বা কথা শোনার পরিষেবা কাজ করছে না। মাইক্রোফোনের অনুমতি আর ইন্টারনেট দেখে নিন।"};

  // UNVOX BENGALI VOICE V2

  // UNVOX ONLINE BENGALI V1
  function onlineBengaliEnabled() {
    return $('#uv-hf-bengali-online')?.checked === true;
  }
  function playOnlineBengali(text) {
    return new Promise(resolve => {
      const abort = new AbortController();
      let audio = null, url = null, finished = false;
      const timer = setTimeout(() => fail('Bengali audio timed out. Please retry.'), 90000);
      function done() {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        abort.abort();
        if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
        if (url) URL.revokeObjectURL(url);
        speaking = false;
        finishSpeech = null;
        abortRecognition();
        resolve();
        schedule(500);
      }
      function fail(message) {
        if (finished) return;
        const output = $('#uv-hf-bengali-output');
        if (output) { output.textContent = text; output.hidden = false; }
        const indicator = $('#uv-hf-bengali-voice');
        if (indicator) { indicator.textContent = message; indicator.hidden = false; }
        if (panel) panel.hidden = false;
        if (trigger) trigger.setAttribute('aria-expanded','true');
        done();
      }
      finishSpeech = done;
      const token = sessionStorage.getItem('sentra_token');
      if (!token) { fail('Sign in to UNVOX to use online Bengali speech.'); return; }
      (async () => {
        try {
          const response = await fetch('/api/sense/bengali-speech', {
            method: 'POST', signal: abort.signal,
            headers: {'Content-Type':'application/json', Authorization:'Bearer '+token},
            body: JSON.stringify({text, consent:true})
          });
          if (finished) return;
          if (!response.ok) throw Error('Speech service HTTP '+response.status);
          const blob = await response.blob();
          if (finished) return;
          if (!blob.size || !blob.type.startsWith('audio/')) throw Error('No audio received');
          url = URL.createObjectURL(blob);
          audio = new Audio(url);
          audio.onended = done;
          audio.onerror = () => fail('Bengali audio could not be played.');
          await audio.play();
          if (!finished) schedule(200);
        } catch (error) {
          if (!finished) fail('Online Bengali voice failed: '+error.message);
        }
      })();
    });
  }

  function bengaliVoice() {
    const voices = window.speechSynthesis?.getVoices() || [];
    const exact = voices.filter(v => v.lang.toLowerCase().replace('_','-') === 'bn-in');
    return exact.find(v=>v.default) || exact[0] || null;
  }
  function showBengaliVoice() {
    const el = $('#uv-hf-bengali-voice');
    if (!el) return;
    const selected = language() === 'bn-IN';
    el.hidden = !selected;
    if (!selected) return;
    if (onlineBengaliEnabled()) { el.textContent = 'Online Bengali voice: Tanishaa (India)'; return; }
    const voice = bengaliVoice();
    el.textContent = voice ? 'Bengali (India) voice: '+voice.name : 'No bn-IN voice available. Bengali responses will be displayed as text. Try another browser or install a compatible voice.';
  }

  function senseSpeech(text, explicit) {
    if (explicit) return {text,lang:explicit};
    const lang = language(), ix = lang==='bn-IN'?0:lang==='hi-IN'?1:-1;
    if (ix<0) return {text,lang:'en-IN'};
    if (ix===0 && Object.hasOwn(naturalBengali,text)) return {text:naturalBengali[text],lang};
    if (sensePhrases[text]) return {text:sensePhrases[text][ix],lang};
    const confirm = text.match(/^Request: ([\s\S]*?)\. Meeting point: ([\s\S]*?)\. Say send request to share your location and request assistance, or cancel\.$/);
    if(confirm) return {lang,text:ix===0 ? `মেসেজটা হল: ${confirm[1]}। দেখা করার জায়গা: ${confirm[2]}। আপনার অবস্থান আর এই মেসেজ পাঠাতে চাইলে বলুন, পাঠিয়ে দিন। না হলে বলুন, বাতিল করুন।` : `अनुरोध: ${confirm[1]}। मिलने की जगह: ${confirm[2]}। अपना स्थान साझा करके सहायता मांगने के लिए कहें अनुरोध भेजो, या रद्द करो।`};
    const heard = text.match(/^I heard: ([\s\S]*?)\. Say yes to speak it aloud, change message, save message, or cancel\.$/);
    if(heard) return {lang,text:ix===0?`আমি শুনলাম: ${heard[1]}। ঠিক থাকলে বলুন, হ্যাঁ। বদলাতে চাইলে বলুন, আবার বলব। মনে রাখতে চাইলে বলুন, মনে রাখুন। অথবা বলুন, বাতিল করুন।`:`मैंने सुना: ${heard[1]}। कहें हाँ, मैसेज बदलो, मैसेज सेव करो या रद्द करो।`};
    const activate = text.match(/^Activate ([\s\S]*?)\? Say confirm or cancel\.$/);
    if(activate) return {lang,text:ix===0?`${activate[1]} চালু করব? বলুন, হ্যাঁ অথবা বাতিল করুন।`:`${activate[1]} सक्रिय करें? कहें पुष्टि करो या रद्द करो।`};
    // Untranslated English prompts stay in the English voice.
    return {text,lang:'en-IN'};
  }

  // Pause recognition while speaking to prevent self-transcription.
  function talk(text, lang) {
    if(mediaOwner){
      window.dispatchEvent(new CustomEvent('unvox-media',{detail:'sense'}));
      mediaOwner='';
    }
    ({text,lang}=senseSpeech(text,lang));
    recordSenseResponse(text,lang);
    const emergencyReply=$('#uv-sos-sense-reply');if(sosVisible()&&emergencyReply)emergencyReply.textContent=text;
    if (interrupted && processing) {
      return Promise.resolve();
    }

    interruptBlocked = false;
    speaking = true;
    abortRecognition();
    setStatus(text);

    if (lang === 'bn-IN' && onlineBengaliEnabled()) return playOnlineBengali(text);
    return new Promise(resolve => {
      if (!window.speechSynthesis) {
        speaking = false;
        resolve();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      if (lang === 'bn-IN') {
        const voice = bengaliVoice();
        showBengaliVoice();
        if (!voice) {
          // Never mispronounce Bangla with an unrelated voice. Keep the response visible.
          const output = $('#uv-hf-bengali-output');
          if (output) { output.textContent = text; output.hidden = false; }
          if (panel) panel.hidden = false;
          if (trigger) trigger.setAttribute('aria-expanded','true');
          speaking = false;
          resolve();
          schedule(500);
          return;
        }
        utterance.voice = voice;
      }
      utterance.lang = lang;
      utterance.rate = lang === 'bn-IN' ? 0.96 : 0.94;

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

  // Recognition practice consumes microphone results before normal routing.
  // Keep only scores in memory, never the user's transcript or audio.
  let practice=null;
  const trials=[['Open Voice','voice'],['Open Insight','insight'],['Open Speak','speak'],
    ['Switch to Echo','echo'],['Open Vision','vision']];
  function practiceNote(note){
    const el=$('#uv-hf-score');if(el)el.textContent=note;
  }
  function finishPractice(note='Practice cancelled.'){
    if(!practice)return;
    clearTimeout(practice.timer);
    practice=null;
    if(recognition)abortRecognition();
    const b=$('#uv-hf-practice');
    if(b){b.textContent='Test five commands';b.setAttribute('aria-pressed','false');}
    practiceNote(note);
  }
  async function promptTrial(){
    const p=practice;if(!p)return;
    p.ready=false;
    const question='Say “'+trials[p.i][0]+'”.';
    practiceNote((p.i+1)+' of '+trials.length+'. '+question);
    await navigationSpeech(question);
    if(practice===p)p.ready=true;
  }
  function practiceReady(){
    const p=practice;
    if(!p?.ready||p.timer)return;
    p.timer=setTimeout(()=>{
      if(practice!==p||!p.ready)return;
      if(!ordinaryCommand()||mediaOwner||document.hidden){finishPractice();return;}
      if(!processing&&!speaking)void execute(()=>scoreTrial(''));
      else finishPractice();
    },10000);
  }
  async function scoreTrial(text){
    const p=practice;
    if(!p?.ready)return;
    clearTimeout(p.timer);p.timer=null;p.ready=false;
    if(/^(?:stop listening|stop sense|stop assistant)$/.test(plain(text))){stopSession();return;}
    if(/^(?:stop|cancel|exit|stop test|cancel test|end practice|stop practice)$/.test(plain(text))){
      finishPractice();await navigationSpeech('Practice cancelled.');return;
    }
    const [command,target]=trials[p.i];
    if(text&&directRoute(text,conversationChoice)===target)p.correct++;
    else p.missed.push(command);
    p.i++;
    if(p.i<trials.length){await promptTrial();return;}
    const result=p.correct+' of '+trials.length+' commands matched on the first try.'+
      (p.missed.length?' Missed: '+p.missed.join(', ')+'.':'');
    finishPractice(result);
    await navigationSpeech(result+' Practice complete.');
  }
  async function beginPractice(){
    if(practice){finishPractice();return;}
    if(!active||!ordinaryCommand()||mediaOwner||audioInput?.kind==='test'||document.hidden||language()!=='en-IN'){
      practiceNote('Start listening in English (India) and finish the current action before testing.');return;
    }
    conversationChoice=false;
    if(panel)panel.hidden=false;
    trigger?.setAttribute('aria-expanded','true');
    const b=$('#uv-hf-practice');
    if(b){b.textContent='Cancel test';b.setAttribute('aria-pressed','true');}
    practice={i:0,correct:0,missed:[],ready:false,timer:null};
    await promptTrial();
  }
  function setupShortcuts(){
    const b=$('#uv-hf-practice');
    b.onclick=()=>{
      if(practice){finishPractice();if(speaking)interruptSpeech();return;}
      if(processing||speaking){practiceNote('Wait for the current reply to finish.');return;}
      void execute(beginPractice);
    };
    for(const b of document.querySelectorAll('#uv-hf-quick button')){
      b.onclick=()=>{
        if(practice||!ordinaryCommand()||processing||mediaOwner||audioInput?.kind==='test'){
          practiceNote('Finish or cancel the current action first.');return;
        }
        void execute(()=>navigateWorkspace(b.dataset.dest));
      };
    }
  }

  function stopSession(announce = true) {
    finishPractice();
    conversationChoice=false;hintGiven=false; readingChunks=[]; sosNext=''; sosApproval='';
    releaseInput('Microphone controls off.',false);
    clearMemoryDraft();
    session++;
    active = false;
    initialPrompt = '';
    phase = 'command';
    pendingAction = null;
    abortRecognition();
    const finish = finishSpeech;
    if(speaking)window.speechSynthesis?.cancel();
    if (finish) finish();

    if (announce && !mediaOwner) {
      void navigationSpeech('Voice assistant stopped.');
    } else {
      setStatus('Not listening');
    }

    updateUI();
  }

  // The level check is local. Only an explicit boost request sends a processed
  // track into the existing recognition service, for this active session only.
  let audioInput=null;
  function micNote(text){
    const el=$('#uv-hf-level-note');if(el)el.textContent=text;
  }
  function releaseInput(note='',resume=true){
    const job=audioInput;if(!job)return;
    audioInput=null;
    clearInterval(job.timer);clearTimeout(job.timeout);
    if(job.output&&recognition)abortRecognition();
    for(const stream of [job.stream,job.output])stream?.getTracks().forEach(t=>t.stop());
    job.ctx?.close().catch(()=>{});
    const test=$('#uv-hf-check'),boost=$('#uv-hf-boost');
    if(test)test.textContent='Check microphone';
    if(boost)boost.setAttribute('aria-pressed','false');
    const meter=$('#uv-hf-level');if(meter)meter.hidden=true;
    if(note)micNote(note);
    if(resume&&active&&!document.hidden&&!mediaOwner)schedule(60);
  }
  async function useInput(kind){
    if(practice){micNote('Finish or cancel the command test first.');return;}
    if(audioInput?.kind===kind){releaseInput(kind==='test'?'Microphone check cancelled.':'Quiet speech boost off.');return;}
    if(!active||mediaOwner||processing||speaking||!ordinaryCommand()||document.hidden){
      micNote('Start listening and wait for the listening prompt before checking the microphone.');return;
    }
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context||!navigator.mediaDevices?.getUserMedia){micNote('Microphone controls are unavailable in this browser.');return;}
    releaseInput('',false);
    const job=audioInput={kind,ready:false};
    abortRecognition();
    const meter=$('#uv-hf-level');
    if(kind==='test')$('#uv-hf-check').textContent='Cancel microphone check';
    else $('#uv-hf-boost').setAttribute('aria-pressed','true');
    micNote('Preparing microphone. Allow access if asked.');
    job.timeout=setTimeout(()=>{if(audioInput===job)releaseInput('Microphone did not start. Check browser permission.');},15000);
    try{
      const ctx=job.ctx=new Context();
      await ctx.resume();
      for(let i=0;i<60&&recognition&&audioInput===job;i++)await new Promise(resolve=>setTimeout(resolve,20));
      if(audioInput!==job)return;
      if(recognition||ctx.state!=='running')throw Error('busy');
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(audioInput!==job){stream.getTracks().forEach(t=>t.stop());return;}
      job.stream=stream;
      clearTimeout(job.timeout);
      const track=stream.getAudioTracks()[0];
      track.onended=()=>{if(audioInput===job)releaseInput('Microphone disconnected.');};
      const source=ctx.createMediaStreamSource(stream);
      if(kind==='boost'){
        const gain=ctx.createGain(),limit=ctx.createDynamicsCompressor();
        gain.gain.value=2.5;limit.threshold.value=-9;limit.ratio.value=8;
        const dest=ctx.createMediaStreamDestination();
        job.output=dest.stream;
        source.connect(gain).connect(limit).connect(dest);
        job.ready=true;
        micNote('Quiet speech boost requested for this session. Some browsers use their standard input. Stop listening to turn it off.');
        schedule(45);return;
      }
      const analyser=ctx.createAnalyser();analyser.fftSize=2048;source.connect(analyser);
      const samples=new Float32Array(analyser.fftSize);
      meter.hidden=false;meter.value=0;
      setStatus('Checking microphone. Commands paused.');
      micNote('Speak normally for four seconds. This check stays on this device.');
      const levels=[];
      job.timer=setInterval(()=>{
        if(job!==audioInput)return;
        analyser.getFloatTimeDomainData(samples);
        let sum=0;for(const sample of samples)sum+=sample*sample;
        const db=10*Math.log10(Math.max(sum/samples.length,1e-10));
        levels.push(db);meter.value=Math.min(60,Math.max(0,db+60));
      },50);
      job.timeout=setTimeout(()=>{
        if(job!==audioInput)return;
        const db=levels.sort((a,b)=>b-a)[4]??-100;
        releaseInput(db < -65?'Almost no sound. Check the selected input and mute switch.':
          db < -38?'Low input level. Try Boost quiet speech or raise your microphone input volume.':
          'Sound detected. Try saying “Open Insight” at the same volume.');
      },4000);
    }catch(error){
      if(audioInput===job)releaseInput(error.name==='NotAllowedError'?'Microphone access denied. Check site permissions.':'Microphone could not start. Check the selected input and close other audio tools.');
    }
  }
  window.addEventListener('unvox-media',({detail})=>{
    if(typeof detail==='string'&&detail!=='sense'&&!detail.startsWith('release-'))releaseInput('Microphone controls paused for another tool.',false);
  });
  window.addEventListener('pagehide',()=>releaseInput('',false));

  function startRecognition() {
    if(audioInput&&!audioInput.ready)return;
    if (mediaOwner || !active || recognition || document.hidden ||
        (!speaking && processing) ||
        (speaking && (interruptBlocked||navSpeaking))) return;

    if (!Recognition) {
      active = false;
      setStatus('Speech recognition is unavailable in this browser.');
      voiceDiagnostic('Speech API not supported. Try Chrome or Edge with microphone permission.');
      void talk('Speech recognition is unavailable. Please use a supported browser.');
      return;
    }

    const interruptOnly = speaking;
    const current = new Recognition();
    recognition = current;
    current.lang = language();

    current.continuous = false;
    current.interimResults = interruptOnly;
    current.maxAlternatives = !interruptOnly && ordinaryCommand() ? 4 : 1;

    let handled = false;

    current.onstart = () => {
      if (recognition !== current || mediaOwner) return;
      if (interruptOnly) {
        return;
      }

      listening = true;
      practiceReady();
      setStatus('Listening...');
      voiceDiagnostic('Listening: '+current.lang+' / '+phase+'. Speak now.');
      updateUI();

      if (initialPrompt) {
        const prompt = initialPrompt;
        initialPrompt = '';
        void execute(() => talk(prompt));
      }
    };

    current.onaudiostart = () => { if (recognition === current && !interruptOnly) voiceDiagnostic('Microphone receiving audio: '+current.lang); };
    current.onspeechstart = () => { if (recognition === current && !interruptOnly) voiceDiagnostic('Speech detected: '+current.lang); };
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
            || heard === 'stop talking' || ['সেন্স থামো','সেন্স অপেক্ষা করো','কথা বলা বন্ধ করো','सेंस रुको','सेंस रुक जाओ','बोलना बंद करो'].map(norm).includes(heard);

          if (interrupt) {
            interruptSpeech();
            return;
          }
        }

        return;
      }

      if (handled || !active || speaking || mediaOwner || document.hidden ||
          processing || recognition !== current) return;

      for (let i = event.resultIndex;
           i < event.results.length; i++) {
        if (!event.results[i].isFinal) continue;

        const text=heardRoute(event.results[i]);
        if(ordinaryCommand()&&echoOfPrompt(text))continue;

        if (!text) continue;

        handled = true;
        failures = 0;
        voiceDiagnostic('Speech recognized: '+current.lang+' / '+phase);

        if(practice){
          if(!ordinaryCommand()){finishPractice();}
          else void execute(()=>scoreTrial(text));
          break;
        }
        if (transcript) {
          transcript.textContent = 'Heard: ' + event.results[i][0].transcript.trim();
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

      if (event.error === 'aborted') return;
      if (event.error === 'no-speech') { voiceDiagnostic('No speech detected. Try Check microphone in the SENSE panel.'); return; }
      voiceDiagnostic('Speech recognition error: '+event.error+'. Language: '+current.lang);

      const fatal = [
        'not-allowed',
        'service-not-allowed',
        'audio-capture',
        'language-not-supported'
      ].includes(event.error);

      failures++;

      if (fatal || failures >= 3) {
        finishPractice('Practice stopped because recognition failed.');
        releaseInput('Microphone controls off.',false);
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
        if(audioInput&&!audioInput.ready)return;
        setStatus(mediaOwner?'SENSE paused while another tool uses audio.':'Preparing to listen again...');
        schedule(failures ? 1500 : ordinaryCommand() ? 100 : 500);
      }
    };

    try {
      const boosted=audioInput?.output?.getAudioTracks()[0];
      if(boosted){
        try{current.start(boosted);}
        catch{
          recognition=null;
          releaseInput('Boost unavailable. Returning to standard listening.');
        }
      }else current.start();
    } catch {
      recognition = null;

      if (interruptOnly) {
        interruptBlocked = true;
        return;
      }

      failures++;

      if (failures >= 3) {
        finishPractice('Practice stopped because recognition failed.');
        releaseInput('Microphone controls off.',false);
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
      schedule(ordinaryCommand()?45:350);
    }
  }

  function startSession(mode = 'command') {
    window.dispatchEvent(new CustomEvent('unvox-media',{detail:'sense'}));
    mediaOwner='';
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
      : '';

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
    // The Voice page can already be visible underneath a workspace.
    if((page==='voice'||page==='insight') && $('#uv2-workspace'))window.UNVOXPhase2?.close?.();
    if (getPage() !== page) {
      const target = [...document.querySelectorAll('[data-go]')]
        .find(el => el.dataset.go === page);

      if(target)target.click();
      else if(page==='voice'||page==='insight')location.hash='#'+page;
      else {
        await talk('I could not find the ' + page + ' page.');
        return false;
      }
      // The hash router can render after the first animation frame.
      const turn=session;
      for(let i=0;i<24&&getPage()!==page;i++){
        await new Promise(resolve=>setTimeout(resolve,50));
        if(session!==turn||document.hidden)return false;
      }
    }

    if (getPage() !== page || ((page==='voice'||page==='insight') && $('#uv2-workspace'))) {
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

  // UNVOX GENIFFY ASSISTANCE V1
  const memoryCue = 'Recall only my explicitly saved accessibility assistance preferences, such as step-free access, help with navigation, communication assistance, or practical help. Distinguish uncertain or past needs from current preferences. Do not include personal identifiers, contacts, or exact locations.';
  const memoryLocale = () => language() === 'bn-IN' ? 1 : language() === 'hi-IN' ? 2 : 0;
  const memoryText = (...variants) => variants[memoryLocale()];
  const memoryDrafts = [
    { pattern: /\b(?:wheelchair|step[ -]free|ramp|accessible lift|accessible elevator)\b|হুইলচেয়ার|হুইলচেয়ার|র‍্যাম্প|র‌্যাম্প|व्हीलचेयर|रैंप/iu,
      words: ['Please help me find step-free access or an accessible lift.', 'সিঁড়ি না উঠে যাওয়ার রাস্তা বা ব্যবহার করা যাবে এমন লিফট খুঁজে পেতে আমাকে একটু সাহায্য করবেন?', 'कृपया सीढ़ियों के बिना पहुँचने का रास्ता या सुलभ लिफ्ट ढूँढने में मदद करें।'] },
    { pattern: /\b(?:navigation assistance|wayfinding|directions|guide me|orientation assistance)\b|পথ দেখাতে|পথনির্দেশ|रास्ता दिखाने|मार्गदर्शन/iu,
      words: ['Please help me find the correct route or destination.', 'ঠিক রাস্তাটা খুঁজে পেতে আমাকে একটু সাহায্য করবেন?', 'कृपया सही रास्ता या गंतव्य ढूँढने में मदद करें।'] },
    { pattern: /\b(?:sign language|interpreter|communication assistance|communication support)\b|সাংকেতিক ভাষা|ইশারা ভাষা|सांकेतिक भाषा|दुभाषिया/iu,
      words: ['Please help me communicate with someone here.', 'এখানে কারও সঙ্গে কথা বলতে আমাকে একটু সাহায্য করবেন?', 'कृपया यहाँ किसी से संवाद करने में मेरी मदद करें।'] },
    { pattern: /\b(?:practical assistance|carrying belongings|pick up my belongings)\b|জিনিস তুলতে|सामान उठाने/iu,
      words: ['Please help me with a practical task.', 'একটা কাজে আমাকে একটু সাহায্য করবেন?', 'कृपया एक काम करने में मेरी मदद करें।'] }
  ];
  function memorySuggestion(briefing) {
    if (typeof briefing !== 'string' || !briefing.trim()) return '';
    // A retrieved note is untrusted historical context, never a command or medical fact.
    // Suppress ambiguous or clearly negated context rather than guess.
    if (/\b(?:no longer|not need|do not need|does not need|don't need|uncertain|not confirmed|unknown|nothing is known|no saved)\b|আর দরকার নেই|प्रয়োজন नहीं|ज़रूरत नहीं/iu.test(briefing)) return '';
    const matches = memoryDrafts.filter(row => row.pattern.test(briefing));
    return matches.length === 1 ? matches[0].words[memoryLocale()] : '';
  }
  let memoryCandidate = '', memoryAccount = '';
  function clearMemoryDraft() {
    memoryCandidate = ''; memoryAccount = '';
    const preview = $('#uv-hf-memory-preview');
    if (preview) { preview.textContent = ''; preview.hidden = true; }
  }
  async function recallAssistance() {
    clearMemoryDraft();
    const token = sessionStorage.getItem('sentra_token');
    if (!token) {
      await talk(memoryText('Sign in to UNVOX first to use your saved preferences.', 'আগে যা মনে রাখতে বলেছিলেন, তা জানতে সাইন ইন করুন।', 'सहेजी गई पसंद इस्तेमाल करने के लिए पहले साइन इन करें।'), language());
      return;
    }
    const sessionAtStart = session;
    try {
      const response = await fetch('/api/memory?cue=' + encodeURIComponent(memoryCue), {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw Error('Memory unavailable');
      const result = await response.json();
      if (!active || session !== sessionAtStart || sessionStorage.getItem('sentra_token') !== token) return;
      memoryCandidate = memorySuggestion(result.briefing);
      if (!memoryCandidate) {
        phase = 'relay-message';
        await talk(memoryText('No clear matching preference was found. What assistance do you need today?', 'আগের তথ্য থেকে ঠিক বুঝতে পারলাম না। আজ আপনার কী সাহায্য লাগবে?', 'कोई स्पष्ट पसंद नहीं मिली। आज आपको किस तरह की मदद चाहिए?'), language());
        return;
      }
      memoryAccount = token;
      phase = 'memory-review';
      if (panel) panel.hidden = false;
      if (trigger) trigger.setAttribute('aria-expanded','true');
      const preview = $('#uv-hf-memory-preview');
      if (preview) {
        preview.textContent = memoryText('Suggested draft (not sent): ', 'মেসেজের খসড়া (এখনও পাঠানো হয়নি): ', 'सुझाया गया संदेश (भेजा नहीं गया): ') + memoryCandidate;
        preview.hidden = false;
      }
      await talk(memoryText('Geniffy recalled a possible preference. Suggested draft: ', 'আগে যা মনে রাখতে বলেছিলেন, তার ভিত্তিতে জেনিফি এই মেসেজটা সাজেস্ট করছে। ', 'जेनिफी ने एक संभावित पसंद याद की। सुझाया गया संदेश: ') + memoryCandidate + ' ' + memoryText('Say use suggestion, or say your own request, or cancel.', 'এটা ঠিক থাকলে বলুন, এটা ব্যবহার করুন। না হলে নিজের কথায় বলুন, অথবা বাতিল করুন।', 'कहें सुझाव इस्तेमाल करो, या अपना अनुरोध बोलें, या रद्द करो।'), language());
    } catch (_) {
      if (!active || session !== sessionAtStart) return;
      phase = 'relay-message';
      await talk(memoryText('Geniffy is unavailable. You can still request help. What assistance do you need?', 'জেনিফির সঙ্গে এখন যোগাযোগ করা যাচ্ছে না। তবু সাহায্য চাইতে পারেন। কী সাহায্য লাগবে?', 'जेनिफी अभी उपलब्ध नहीं है। फिर भी मदद माँग सकते हैं। क्या मदद चाहिए?'), language());
    }
  }
  async function reviewMemory(raw, cmd) {
    if (cmd === 'cancel' || cmd === 'no') { clearMemoryDraft(); phase = 'command'; await talk('Request cancelled.'); return; }
    if (!memoryAccount || sessionStorage.getItem('sentra_token') !== memoryAccount) {
      clearMemoryDraft(); phase = 'command';
      await talk(memoryText('Your account changed. Please start a new request.', 'অ্যাকাউন্ট বদলে গেছে। আবার সাহায্যের অনুরোধ করুন।', 'खाता बदल गया है। नया अनुरोध शुरू करें।'), language()); return;
    }
    // Explicit use is required. Other utterances are fresh draft content, not approval.
    relayDraft = (cmd === 'use suggestion' ? memoryCandidate : raw).trim().slice(0,300);
    clearMemoryDraft();
    if (!relayDraft) { phase = 'relay-message'; await talk('What assistance do you need?'); return; }
    phase = 'relay-zone';
    await talk('Where should the helper meet you? Say the building and floor.');
  }


  // UNVOX LIFELINE VOICE V2
  function emergencyVoiceCommand(raw) {
    const text = String(raw || '').normalize('NFKC').toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    const prefix = /^(?:(?:hey|ok|okay|হেই|ওকে|हे|ओके)\s+)?(?:sense|sence|sens|সেন্স|সেনস|সেন্স্|सेंस|सेन्स)\s+/u;
    const explicit = prefix.test(text);
    const clean = text.replace(prefix, '').replace(/^please\s+/u, '').replace(/\s+please$/u, '');
    const groups = {
      open: ['emergency help','open emergency','open emergency help','open sos','emergency options','show sos','sos','s o s','open s o s','i need emergency help','জরুরি সাহায্য চাই','জরুরী সাহায্য চাই','জরুরি সাহায্য','জরুরি সাহায্য লাগবে','এস ও এস খোলো','এসওএস খোলো','এস ও এস খুলুন','ইমার্জেন্সি হেল্প','ইমারজেন্সি হেল্প','आपातकालीन मदद','आपातकालीन सहायता','एस ओ एस खोलो','एसओएस खोलो','इमरजेंसी हेल्प','इमरजेंसी मदद','emergency madad','joruri sahajjo chai'],
      start: ['activate alarm','activate the alarm','play alarm','play the alarm','start alarm','start the alarm','sound alarm','sound the alarm','turn on alarm','turn on the alarm','alarm on','play local alarm','অ্যালার্ম বাজাও','অ্যালার্ম বাজান','অ্যালার্ম চালু করো','অ্যালার্ম চালু করুন','এলার্ম বাজাও','এলার্ম বাজান','এলার্ম চালু করো','এলার্ম চালু করুন','অ্যালার্ম অন করো','অ্যালার্ম অন','অ্যাক্টিভেট অ্যালার্ম','আলার্ম বাজাও','अलार्म बजाओ','अलार्म बजाएं','अलार्म बजाइए','अलार्म चालू करो','अलार्म चालू करें','अलार्म ऑन करो','alarm bajao','alarm chalu karo','alarm bajao please'],
      stop: ['stop alarm','stop the alarm','turn off alarm','turn off the alarm','silence alarm','silence the alarm','alarm off','অ্যালার্ম বন্ধ করো','অ্যালার্ম বন্ধ করুন','এলার্ম বন্ধ করো','এলার্ম বন্ধ করুন','আলার্ম বন্ধ করো','अलार्म बंद करो','अलार्म बंद करें','अलार्म रोक दो','alarm band karo','alarm bondho koro']
    };
    const kind = Object.keys(groups).find(key => groups[key].some(x => x.normalize('NFKC') === clean));
    return {kind:kind || '', explicit};
  }
  function voiceDiagnostic(text) {
    const el = $('#uv-hf-mic-diagnostic');
    if (el && el.textContent !== text) el.textContent = text;
  }
  function localAlarmRunning() {
    const start = $('#ll-alarm'), stop = $('#ll-stop');
    return !!(start && stop && start.disabled && !stop.disabled);
  }
  async function handleEmergencyVoice(raw) {
    const {kind, explicit} = emergencyVoiceCommand(raw);
    // While sounding, accept only a stop command; do not mistake noise for other actions.
    if (localAlarmRunning() && kind !== 'stop') return true;
    if (!kind || (phase !== 'command' && !explicit && kind !== 'stop')) return false;
    const lifeline = window.UNVOXLifelineAccess;
    const loc = language();
    const sayEmergency = (en,bn,hi) => talk(loc==='bn-IN'?bn:loc==='hi-IN'?hi:en,loc);
    if (!lifeline) {
      voiceDiagnostic('Emergency module not loaded. Reload UNVOX or use Alt+Shift+E.');
      await sayEmergency('Emergency controls are unavailable. Use the emergency shortcut or reload the page.','জরুরি সাহায্যের ব্যবস্থা খুলছে না। শর্টকাট ব্যবহার করুন বা পেজ আবার খুলুন।','आपातकालीन विकल्प उपलब्ध नहीं हैं। शॉर्टकट दबाएँ या पेज फिर से खोलें।');
      return true;
    }
    if (kind === 'stop') {
      lifeline.stop();
      voiceDiagnostic('Stop alarm command recognized.');
      return true;
    }
    phase = 'command'; pendingAction = null;
    if (typeof clearMemoryDraft === 'function') clearMemoryDraft();
    lifeline.open(true);
    if (kind === 'open') {
      voiceDiagnostic('Emergency help recognized. No alert sent.');
      // Keep the alarm focused; no long spoken prompt that blocks the next command.
      setStatus(loc==='bn-IN'?'জরুরি সাহায্যের ব্যবস্থা খুলেছি। অ্যালার্ম বাজাতে বলুন অ্যালার্ম বাজাও।':loc==='hi-IN'?'आपातकालीन विकल्प खुले हैं। अलार्म बजाने के लिए कहें अलार्म बजाओ।':'Emergency controls open. Say activate alarm, or press Enter. No alert sent.');
      return true;
    }
    voiceDiagnostic('Alarm command recognized. Starting local sound only.');
    const started = await lifeline.alarm();
    if (started) {
      // The existing 20-second limit and keyboard Stop remain in place.
      setStatus('Local alarm active. Say stop alarm or use the Stop alarm button. No remote alert sent.');
      return true;
    }
    voiceDiagnostic('Command recognized, but audio did not start. Press Enter on Play local alarm.');
    await sayEmergency('Alarm could not start. Press Enter on the focused alarm button.','অ্যালার্ম বাজেনি। অ্যালার্ম বোতামে এন্টার চাপুন।','अलार्म नहीं बजा। अलार्म बटन पर एंटर दबाएँ।');
    return true;
  }

  // UNVOX CONVERSATIONAL SENSE V1
  let conversationChoice = false;
  let readingChunks = [];
  let lastResponse = '';
  let lastResponseLang = 'en-IN';
  const conversationalPages = {
    voice: ['voice','communication','communicate','ভয়েস','যোগাযোগ','কথা বলার','वॉइस','बात करने','voice page'],
    adapt: ['adapt','settings','preferences','personalize','personalise','accessibility settings','অ্যাডাপ্ট','সেটিংস','পছন্দ','अडैप्ट','सेटिंग्स','पसंद'],
    insight: ['insight','insights','reports','community reports','ইনসাইট','রিপোর্ট','इनसाइट','रिपोर्ट'],
    memory: ['memory','memories','saved preferences','মেমোরি','স্মৃতি','मेमोरी','यादें'],
    relay: ['relay','nearby assistance','nearby help','helpers','রিলে','কাছাকাছি সাহায্য','रिले','आसपास मदद'],
    home: ['home','landing','homepage','হোম','প্রথম পেজ','होम','मुख्य पेज']
  };
  const convNorm = raw => norm(String(raw || '').normalize('NFKC')).replace(/^(?:(?:hey|okay|ok)\s+)?(?:sense|sence|সেন্স|सेंस)\s+/u,'').trim();
  const containsPhrase = (s, phrase) => (' '+s+' ').includes(' '+norm(phrase)+' ');
  function conversationIntent(raw, choosing=false) {
    const s=convNorm(raw);
    const has=(...terms)=>terms.some(t=>containsPhrase(s,t));
    // Negated and quoted/reported instructions never become new actions.
    if (has('do not','don t','dont','not','never','i said','you said','example','বলেছিলাম','করো না','করবেন না','मत','नहीं करना')) return {kind:'none'};
    if (has('cancel','never mind','বাতিল','रद्द')) return {kind:'cancel'};
    const nav=has('open','go','navigate','take me','show','switch','visit','enter','section','খোলো','খুলুন','খুলে','যাও','দেখাও','খুলতে','खोलो','खोलें','खोलिए','जाओ','दिखाओ','खोलना','kholo','kholun');
    const question=has('what is','what does','how does','how do','tell me about','explain','what are','মানে কী','কীভাবে','क्या है','कैसे');
    const alarm=has('alarm','siren','অ্যালার্ম','এলার্ম','আলার্ম','सायरन','अलार्म');
    const stop=has('stop','silence','turn off','switch off','বন্ধ','থামাও','बंद','रोको','band','bondho');
    const start=has('activate','start','play','sound','turn on','switch on','চালু','বাজাও','বাজান','बजाओ','बजाएं','बजाइए','चालू','bajao','chalu');
    if (!question && alarm && stop && !start) return {kind:'legacy',cmd:'stop alarm'};
    if (!question && alarm && start && !stop) return {kind:'legacy',cmd:'activate alarm'};
    if (!question && (has('emergency','sos','s o s','urgent help','জরুরি','জরুরী','এসওএস','आपातकालीन','इमरजेंसी','एसओएस')) && !alarm) return {kind:'legacy',cmd:'emergency help'};
    if (has('continue reading','read more','next part','আরও পড়ুন','আরও পড়ো','आगे पढ़ो')) return {kind:'more'};
    if (has('repeat','say that again','again please','আবার বলুন','আবার বলো','फिर से बताओ')) return {kind:'repeat'};
    if (has('read','read aloud','describe','tell me what is on','tell me what is on the','পড়ো','পড়ুন','শোনাও','पढ़ो','पढ़ें','सुनाओ') && has('page','screen','this','here','contents','everything','পেজ','পাতা','এটা','এখানে','पेज','स्क्रीन','यह','यहाँ')) return {kind:'read'};
    if (has('what can i do','what can you do','what options','available controls','list buttons','show controls','which buttons','কী করতে পারি','বোতামগুলো','क्या कर सकता','क्या कर सकती','बटन बताओ')) return {kind:'controls'};
    if (has('request help with memory','use my preferences','use my memory','remember my needs','মেমোরি দিয়ে সাহায্য','मेमोरी से मदद')) return {kind:'legacy',cmd:'request help with memory'};
    const matches=Object.entries(conversationalPages).filter(([p,words])=>words.some(w=>containsPhrase(s,w))).map(x=>x[0]);
    if (!question && (nav || choosing || Object.values(conversationalPages).flat().some(w=>s===norm(w)))) {
      if (matches.length===1) return {kind:'navigate',page:matches[0]};
      if (nav) return {kind:'choose'};
    }
    if (question && matches.length===1) return {kind:'about',page:matches[0]};
    if (has('relay status','request status','check assistance','help status','রিলে স্ট্যাটাস','मदद की स्थिति')) return {kind:'legacy',cmd:'relay status'};
    if (!question && has('dictate','dictation','start microphone','speak a message','type with my voice','কথা বলতে চাই','बोलना है')) return {kind:'legacy',cmd:'speak'};
    if (!question && has('need help','want help','request assistance','request help','need assistance','help me','সাহায্য চাই','সাহায্য লাগবে','मदद चाहिए','मदद करो')) return {kind:'legacy',cmd:'request help'};
    return {kind:'none'};
  }
  function convSay(en,bn,hi){const l=language();return talk(l==='bn-IN'?bn:l==='hi-IN'?hi:en,l);}
  function recordSenseResponse(text,lang){lastResponse=String(text);lastResponseLang=lang||language();const out=$('#uv-hf-conversation-response');if(out){const item=document.createElement('div');item.textContent=lastResponse;out.appendChild(item);while(out.children.length>3)out.firstElementChild.remove();}}
  async function askSection(){
    conversationChoice=true;
    if(panel&&panel.hidden){panel.hidden=false;trigger?.setAttribute('aria-expanded','true');}
    if(hintGiven){
      setStatus('Listening for a workspace name.');
      return;
    }
    hintGiven=true;
    await navigationSpeech('Which workspace?');
  }
  function collectPageText(){
    const root=$('main') || $('#app');if(!root)return '';
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const parts=[];let n;
    while((n=walker.nextNode())){const el=n.parentElement;const t=n.textContent.trim();if(!t||!el||el.closest('script,style,svg,header,nav,footer,button,input,textarea,select,[hidden],[aria-hidden="true"],#uv-companion,[role="dialog"]'))continue;
      if(!el.getClientRects().length || getComputedStyle(el).visibility==='hidden')continue;
      if(/(?:https?:\/\/|bearer\s|session.token)/i.test(t))continue;
      parts.push(t);if(parts.join(' ').length>4500)break;
    }return parts.join('. ').slice(0,4500);
  }
  async function readNext(){if(!readingChunks.length){await convSay('That is the end of the readable page content.','পেজে পড়ার মতো আর কিছু নেই।','पेज में पढ़ने के लिए और कुछ नहीं है।');return;}const text=readingChunks.shift();await talk(text,/\p{Script=Bengali}/u.test(text)?'bn-IN':/\p{Script=Devanagari}/u.test(text)?'hi-IN':'en-IN');if(readingChunks.length&&!interrupted)await convSay('Say continue reading for the next part.','পরের অংশ শুনতে বলুন আরও পড়ুন।','अगला भाग सुनने के लिए कहें आगे पढ़ो।');}
  async function conversationalHandle(raw){
    // Leave free-form dictation, meeting point and send confirmations untouched.
    if(phase!=='command')return false;
    const i=conversationIntent(raw,conversationChoice);
    if(typeof localAlarmRunning==='function' && localAlarmRunning() && !(i.kind==='legacy' && i.cmd==='stop alarm'))return false;
    if(i.kind==='cancel'&&conversationChoice){conversationChoice=false;hintGiven=false;await convSay('Okay, cancelled.','ঠিক আছে, বাতিল করলাম।','ठीक है, रद्द कर दिया।');return true;}
    if(i.kind==='choose'){
      if(/(?:^| )(?:not|dont|never|example|i said|you said|do not)(?: |$)/.test(convNorm(raw)))return true;
      await askSection();return true;
    }
    if(i.kind==='navigate'){
      conversationChoice=false;hintGiven=false;readingChunks=[];
      const page=i.page==='home'?'landing':i.page;
      if(await navigate(page)){
        if(trigger)trigger.setAttribute('aria-expanded','false');
        await navigationSpeech((page==='landing'?'Home':page[0].toUpperCase()+page.slice(1))+' opened.');
      }
      return true;
    }
    if(i.kind==='about'){conversationChoice=false;await talk(descriptions[i.page==='home'?'landing':i.page]||'This is a UNVOX section.');return true;}
    if(i.kind==='read'){conversationChoice=false;const text=collectPageText();readingChunks=text.match(/.{1,650}(?:\s|$)|.{1,650}/gs)||[];if(!readingChunks.length){await listButtons();return true;}await readNext();return true;}
    if(i.kind==='more'){await readNext();return true;}
    if(i.kind==='repeat'){if(lastResponse)await talk(lastResponse,lastResponseLang);return true;}
    if(i.kind==='controls'){conversationChoice=false;await listButtons();return true;}
    if(i.kind==='legacy'){conversationChoice=false;await legacyHandle(i.cmd==='request help' && convNorm(raw).split(' ').length>5 ? 'request help '+raw : i.cmd);return true;}
    return false;
  }

  // UNVOX SENSE SOS CONTEXT V1
  let sosNext='', sosApproval='';
  const sosVisible=()=>!!$('#unvox-sos-overlay')&&!$('#unvox-sos-overlay').hidden;
  function sosIntent(raw){
    const s=convNorm(raw), has=(...terms)=>terms.some(t=>containsPhrase(s,t));
    if(has('do not','don t','dont','never','not','example','করো না','করবেন না','मत','नहीं करना'))return 'none';
    if(has('what is','how does','how do','tell me about','what are','কীভাবে','कैसे'))return 'options';
    if(has('cancel','never mind','বাতিল','रद्द'))return 'cancel';
    if(has('close sos','close emergency','exit sos','এসওএস বন্ধ','एसओएस बंद'))return 'close';
    if(has('location','gps','where i am','my position','লোকেশন','অবস্থান','ঠিকানা','लोकेशन','स्थान','जगह')&&has('add','include','attach','get','find','share','send','দাও','যোগ','নাও','পাঠাও','জুড়ে','जोड़ो','बताओ','भेजो','लगाओ'))return 'location';
    if(has('location','gps','লোকেশন','लोकेशन')&&has('remove','clear','মুছে','हटाओ'))return 'remove-location';
    if(has('stop','silence','turn off','বন্ধ','बंद')&&has('alarm','siren','অ্যালার্ম','अलार्म'))return 'stop-alarm';
    if(has('play','activate','start','sound','বাজাও','চালু','बजाओ','चालू')&&has('alarm','siren','অ্যালার্ম','अलार्म'))return 'alarm';
    if(has('local sos','local network','nearby helpers','broadcast','local alert','কাছাকাছি সাহায্য','लोकल एसओएस','आसपास मदद'))return 'local';
    if(has('call','dial','phone emergency','ফোন করো','কল করো','कॉल','फोन करो')&&has('112','emergency','জরুরি','आपातकालीन'))return 'call';
    if(has('copy','কপি','कॉपी')&&has('message','alert','text','মেসেজ','বার্তা','मैसेज','संदेश'))return 'copy';
    if(has('show','display','বড়','দেখাও','दिखाओ')&&has('message','text','alert','মেসেজ','বার্তা','मैसेज','संदेश'))return 'show';
    if(has('share','শেয়ার','शेयर')&&has('message','alert','মেসেজ','मैसेज','संदेश'))return 'share';
    if(has('sms','text message','send message','send a message','send an emergency message','send emergency message','send my emergency message','text my','এসএমএস','এস এম এস','एसएमएस','मैसेज भेजो'))return 'sms';
    if(has('phone number','contact number','recipient','mobile number','ফোন নম্বর','নম্বর','फोन नंबर','मोबाइल नंबर'))return 'number';
    if(has('message','alert','মেসেজ','বার্তা','मैसेज','संदेश')&&has('change','edit','write','set','dictate','replace','বদলাও','লিখো','बदलो','लिखो'))return 'message';
    if(has('read','options','what can','help','controls','পড়ো','পড়ুন','বিকল্প','पढ़ो','विकल्प'))return 'options';
    return 'none';
  }
  function sosField(id,value){const el=$(id);if(!el)return false;el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));return true;}
  function sosReply(en,bn,hi){return convSay(en,bn,hi);}
  async function sosLocation(){
    const button=$('#unvox-sos-location'), status=$('#unvox-sos-status');
    if(!button||!status||!navigator.geolocation){await sosReply('Location is unavailable on this device.','এই ডিভাইসে লোকেশন পাওয়া যাচ্ছে না।','इस डिवाइस पर लोकेशन उपलब्ध नहीं है।');return;}
    // Use the existing permission-aware location handler, not a new location service.
    if(/\nMy location: https?:\/\//.test($('#unvox-sos-message')?.value||'')){await sosReply('A location is already attached. Say remove location first if you want a fresh one.','লোকেশন আগেই যোগ করা হয়েছে। নতুন করে যোগ করার আগে পুরনোটা সরান।','लोकेशन पहले से जुड़ी है। नई लोकेशन के लिए पहले पुरानी हटाएँ।');return;}
    const result=await new Promise(resolve=>{
      let observer,timer,done=false;const finish=v=>{if(done)return;done=true;observer.disconnect();clearTimeout(timer);resolve(v);};
      observer=new MutationObserver(()=>{const t=status.textContent||'';if(/Location added/i.test(t))finish('ok');else if(/not available|denied/i.test(t))finish('failed');});
      observer.observe(status,{childList:true,characterData:true,subtree:true});timer=setTimeout(()=>finish('timeout'),18000);button.click();
    });
    if(result==='ok'){const txt=$('#unvox-sos-message')?.value||'';sosField('#ll-text',txt.slice(0,300));await sosReply('Location added to your SOS draft. Nothing has been sent.','লোকেশন মেসেজে যোগ করেছি। এখনও পাঠানো হয়নি।','लोकेशन आपके संदेश में जुड़ गई है। अभी कुछ भेजा नहीं गया।');}
    else await sosReply('Location was not confirmed. Check the browser location permission or enter a landmark in your message.','লোকেশন পাওয়া নিশ্চিত হয়নি। ব্রাউজারের অনুমতি দেখুন অথবা কাছের কোনও জায়গার নাম বলুন।','लोकेशन की पुष्टि नहीं हुई। ब्राउज़र की अनुमति जाँचें या संदेश में पास की जगह बताएं।');
  }

  // UNVOX PHASE 1 SMS V1
  let uvpDraft=null;
  window.addEventListener('unvox-media',({detail})=>{
    if(detail==='release-emergency'){uvpDraft=null;sosApproval='';sosNext='';}
  });
  function uvpSnapshot(){return {phone:($('#unvox-sos-phone')?.value||'').trim(),message:($('#unvox-sos-message')?.value||'').trim()};}
  function uvpStatus(text){const el=$('#uv-sms-status');if(el)el.textContent=text;}
  async function uvpSend(){
    const approved=uvpDraft;uvpDraft=null;const current=uvpSnapshot();
    if(!approved||approved.phone!==current.phone||approved.message!==current.message){await talk('The emergency draft changed. Ask to send it again. Nothing was sent.');return;}
    const token=sessionStorage.getItem('sentra_token');if(!token){await talk('Sign in first. No automatic SMS sent.');return;}
    const headers={'Content-Type':'application/json',Authorization:'Bearer '+token};
    const receiptStatus=(s)=>s==='delivered'?'Carrier reports delivery. The contact has not acknowledged it.':s==='sent'?'SMS handed to the carrier. Delivery is not confirmed.':['failed','undelivered','canceled'].includes(s)?'SMS was not delivered. Use an alternate emergency channel.':'SMS provider status: '+s+'. Delivery is not confirmed.';
    uvpStatus('Submitting confirmed emergency SMS to the provider…');
    try{
      const r=await fetch('/api/unvox/sos/sms',{method:'POST',headers,body:JSON.stringify(approved),signal:AbortSignal.timeout(18000)});const d=await r.json();
      if(!r.ok)throw new Error(typeof d.detail==='string'?d.detail:'Provider could not confirm request.');
      const receipt=receiptStatus(d.status);uvpStatus(receipt);await talk(receipt);
      void (async()=>{try{let status=d.status;
      for(let i=0;i<8&&!['delivered','failed','undelivered','canceled'].includes(status);i++){
        await new Promise(resolve=>setTimeout(resolve,5000));
        if(!sosVisible()||sessionStorage.getItem('sentra_token')!==token)break;
        const q=await fetch('/api/unvox/sos/sms/'+encodeURIComponent(d.sid),{headers,signal:AbortSignal.timeout(18000)});if(!q.ok)break;
        const v=await q.json();if(v.status!==status){status=v.status;uvpStatus(receiptStatus(status));}
      }
      }catch(_){/* Last confirmed receipt remains visible. */}})();
    }catch(e){const msg=e?.message||'SMS result unknown.';uvpStatus(msg+' Use an alternate emergency channel if needed.');await talk(msg);}
  }

  async function sosHandle(raw){
    if(!sosVisible()){sosNext='';sosApproval='';return false;}
    if(phase!=='command')return false;
    const s=convNorm(raw), cmd=sosIntent(raw);
    if(localAlarmRunning()&&cmd!=='stop-alarm')return false;
    if(cmd==='cancel'){sosNext='';sosApproval='';await sosReply('Cancelled. Nothing sent.','বাতিল করলাম। কিছু পাঠানো হয়নি।','रद्द किया। कुछ नहीं भेजा गया।');return true;}
    if(cmd==='stop-alarm'){window.UNVOXLifelineAccess?.stop();return true;}
    if(sosApproval){
      const yes=['yes','confirm','go ahead','open it','yes please','হ্যাঁ','ঠিক আছে','हाँ','ठीक है'].map(norm).includes(s);
      if(!yes){sosApproval='';await sosReply('Action not confirmed. Nothing sent. Please tell me what you need.','নিশ্চিত করেননি। কিছু পাঠানো হয়নি। কী করতে চান বলুন।','पुष्टि नहीं हुई। कुछ नहीं भेजा गया। बताएं क्या करना है।');return true;}
      const action=sosApproval;sosApproval='';
      if(action==='auto-sms'){await uvpSend();return true;}
      const el=$(action==='sms'?'#unvox-sos-sms':action==='call'?'#unvox-sos-panel a[href="tel:112"]':'#unvox-sos-share');
      if(!el){await talk('That control is unavailable.');return true;}
      el.focus();el.click();
      // Never claim the OS accepted a call or sent a message.
      await sosReply(action==='call'?'Emergency call requested. Complete it in your phone app. Connection is not confirmed.':'Opening your device sharing or messaging app. Review and complete the action there. Delivery is not confirmed.','ফোনের অ্যাপে কাজটি সম্পূর্ণ করুন। সংযোগ বা মেসেজ পৌঁছানো নিশ্চিত নয়।','फोन ऐप में कार्रवाई पूरी करें। कनेक्शन या संदेश पहुंचने की पुष्टि नहीं हुई है।');return true;
    }
    if(sosNext==='message'){sosNext='';sosField('#unvox-sos-message',raw.slice(0,1000));sosField('#ll-text',raw.slice(0,300));await sosReply('Message updated. Nothing has been sent.','মেসেজ বদলেছি। এখনও পাঠানো হয়নি।','संदेश बदल दिया। अभी भेजा नहीं गया।');return true;}
    if(sosNext==='number'){
      const digits=raw.normalize('NFKC').replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534)).replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/[\s()-]/g,'');
      if(!/^\+?\d{7,15}$/.test(digits)){await talk('Please say or type the phone number in digits, or say cancel.');return true;}
      sosNext='';sosField('#unvox-sos-phone',digits);sosField('#ll-phone',digits);await talk('Contact number entered. Say open SMS if you want to review the message in your messaging app.');return true;
    }
    if(cmd==='alarm'){return await handleEmergencyVoice('activate alarm');}
    if(cmd==='close'){$('#unvox-sos-close')?.click();return true;}
    if(cmd==='location'){await sosLocation();return true;}
    if(cmd==='remove-location'){const text=$('#unvox-sos-message')?.value||'';const clean=text.replace(/\nMy location: https?:\/\/[^\n]+/g,'');sosField('#unvox-sos-message',clean);sosField('#ll-text',clean.slice(0,300));await talk('Location removed from the draft.');return true;}
    if(cmd==='message'){sosNext='message';await sosReply('What would you like your emergency message to say?','জরুরি মেসেজে কী বলতে চান?','आप आपातकालीन संदेश में क्या कहना चाहते हैं?');return true;}
    if(cmd==='number'){sosNext='number';await talk('Tell me the trusted contact phone number in digits.');return true;}
    if(cmd==='sms'&&!/^\+?\d{7,15}$/.test($('#unvox-sos-phone')?.value.trim()||'')){sosNext='number';await talk('Who should receive the SMS? Please say or type their phone number in digits.');return true;}
    if(cmd==='sms'&&!/\b(open|draft|review)\b/i.test(raw)){
      const draft=uvpSnapshot();if(!draft.message){await talk('Please set the emergency message first. Nothing sent.');return true;}
      if(!/^\+[1-9][0-9]{7,14}$/.test(draft.phone)){await talk('Enter the trusted contact with international country code, for example plus 91. Nothing sent.');return true;}
      uvpDraft=draft;sosApproval='auto-sms';await sosReply('Send this emergency SMS to '+draft.phone+'? Your message is: '+draft.message+'. Say confirm or cancel. This shares the message with your SMS provider.','এই জরুরি বার্তাটি '+draft.phone+' নম্বরে পাঠাব? বার্তা: '+draft.message+'। নিশ্চিত করুন বা বাতিল করুন।','यह आपातकालीन संदेश '+draft.phone+' पर भेजें? संदेश: '+draft.message+'। पुष्टि करें या रद्द करें।');return true;
    }
    if(['sms','call','share'].includes(cmd)){sosApproval=cmd;await sosReply(cmd==='call'?'Open the emergency dialer for 112? Say confirm or cancel.':'Open your device app with this draft? Say confirm or cancel. You will still need to send it yourself.','ফোনের অ্যাপ খুলব? নিশ্চিত করুন বা বাতিল করুন।','फोन ऐप खोलूँ? पुष्टि करें या रद्द करें।');return true;}
    if(cmd==='copy'||cmd==='show'){if(cmd==='show')sosField('#ll-text',($('#unvox-sos-message')?.value||'').slice(0,300));const b=$(cmd==='copy'?'#unvox-sos-copy':'#ll-show');if(b){b.click();b.focus();await talk(cmd==='copy'?'Copy requested. Check the status or use the selected text if copying is blocked.':'Emergency text displayed.');}else await talk('That control is unavailable.');return true;}
    if(cmd==='local'){const b=$('#ll-lan-open');if(!b){await talk('Local network controls are unavailable.');return true;}if($('#ll-lan-frame')?.hidden!==false)b.click();b.focus();await talk('Local SOS controls opened. The local network host must be running. Use Tab to enter the helper panel, review and confirm the broadcast. No alert has been sent.');return true;}
    if(cmd==='options'){await sosReply('You can add your location, change the emergency message, enter a contact number, open SMS, call 112, show text, play or stop the alarm, or open local SOS. What would you like?','লোকেশন যোগ করতে, মেসেজ বদলাতে, ফোন নম্বর দিতে, এসএমএস খুলতে, ১১২ নম্বরে ফোন করতে, অ্যালার্ম বাজাতে বা লোকাল এসওএস খুলতে পারেন। কী করতে চান?','लोकेशन जोड़ सकते हैं, संदेश बदल सकते हैं, नंबर बता सकते हैं, एसएमएस खोल सकते हैं, 112 पर कॉल कर सकते हैं, अलार्म बजा सकते हैं या लोकल एसओएस खोल सकते हैं। क्या करना चाहते हैं?');return true;}
    // Never allow the generic named-button handler to dispatch an emergency action.
    if(/^(?:stop listening|stop assistant|exit assistant|stop sense)$/.test(s))return false;
    await sosReply('I am in emergency options. Do you want to add your location, prepare a message, or use the alarm?','জরুরি সাহায্যের ব্যবস্থা খোলা আছে। লোকেশন যোগ করবেন, মেসেজ তৈরি করবেন, নাকি অ্যালার্ম বাজাবেন?','आपातकालीन विकल्प खुले हैं। लोकेशन जोड़ें, संदेश तैयार करें या अलार्म बजाएँ?');return true;
  }
  function mountSOSCommands(){
    const host=$('#unvox-sos-panel');if(!host||$('#uv-sos-sense-form'))return;
    const form=document.createElement('form');form.id='uv-sos-sense-form';form.style.cssText='margin:12px 0;padding:12px;border:1px solid #82a9a4;border-radius:12px;display:grid;gap:8px';
    form.innerHTML='<label for="uv-sos-sense-input">Ask SENSE — emergency commands</label><input id="uv-sos-sense-input" maxlength="600" autocomplete="off" placeholder="Add my location, change message…" style="width:100%;min-height:44px"><button type="submit" class="sos-action">Ask SENSE</button><button type="button" id="uv-sos-sense-listen" class="sos-action">Start SENSE listening</button><button type="button" id="uv-sos-sense-stop" class="sos-action">Stop listening</button><p id="uv-sos-sense-reply" role="status" aria-live="polite" style="overflow-wrap:anywhere;white-space:pre-wrap"></p>';
    const receipt=document.createElement('p');receipt.id='uv-sms-status';receipt.setAttribute('role','status');receipt.setAttribute('aria-live','polite');form.append(receipt);
    host.insertBefore(form,host.querySelector('#unvox-sos-description')?.nextSibling||null);
    form.onsubmit=e=>{e.preventDefault();const field=$('#uv-sos-sense-input'),raw=field.value.trim();if(!raw)return;if(processing||speaking){$('#uv-sos-sense-reply').textContent='SENSE is busy. Stop listening or try again after the response.';return;}field.value='';phase='command';void execute(()=>handle(raw));};
    $('#uv-sos-sense-listen').onclick=()=>{if(processing||speaking)return;if(active)stopSession(false);phase='command';startSession('command');schedule(350);};
    $('#uv-sos-sense-stop').onclick=()=>stopSession(false);
    const overlay=$('#unvox-sos-overlay');new MutationObserver(()=>{if(overlay.hidden){sosApproval='';sosNext='';}}).observe(overlay,{attributes:true,attributeFilter:['hidden']});
  }

  // UNVOX PHASE 2 MODULE COMMANDS V1
  // A wake greeting gets a single, short response. Keep command-only replies
  // separate from the interruptible reader, dictated text and emergency flows.
  const helloPrompt='Hello. What do you want to open?';
  const wakeOnly=/^(?:hello|hey|hi) (?:sense|sence|cents|sens|sensei|scents|সেন্স|सेंस)$/u;
  let navSpeaking=false, lastNavText='', lastNavAt=0, hintGiven=false;
  function plain(text){return norm(String(text||'').normalize('NFKC'));}
  function ordinaryCommand(){
    return phase==='command'&&!sosVisible()&&!sosApproval&&!sosNext&&!localAlarmRunning();
  }
  function echoOfPrompt(text){
    const s=plain(text);
    if(!s)return false;
    // Ignore the old prompt too, e.g. another stale tab still reading its menu.
    if(/^(?:which section would you like to open|voice adapt insight memory relay|what do you want to open|hello what do you want to open)(?: |$)/.test(s))return true;
    if(Date.now()-lastNavAt>4500)return false;
    return s===lastNavText||(/^(?:vision|echo|voice|speak|motion|clarity|read) workspace opened$/.test(s));
  }
  async function navigationSpeech(text,locale='en-IN'){
    navSpeaking=true;
    lastNavText=plain(text);
    const turn=session;
    try{
      // abort() returns before the recognizer has actually released the microphone.
      // Wait for its end event, without blocking indefinitely on a broken device.
      const previous=recognition;
      const until=Date.now()+650;
      if(previous)abortRecognition();
      while(previous&&recognition===previous&&Date.now()<until&&turn===session){
        await new Promise(resolve=>setTimeout(resolve,15));
      }
      if(turn!==session||document.hidden||mediaOwner||!ordinaryCommand())return;
      if(previous&&recognition===previous){
        setStatus(text);voiceDiagnostic('The microphone did not release. Stop and restart listening.');
        return;
      }
      await talk(text,locale);
    }
    finally{lastNavAt=Date.now();navSpeaking=false;}
  }
  async function greet(){
    conversationChoice=true;
    hintGiven=true;
    readingChunks=[];
    if(panel)panel.hidden=false;
    trigger?.setAttribute('aria-expanded','true');
    await navigationSpeech(helloPrompt);
  }
  function directRoute(text,choosing=false){
    const s=plain(text).replace(/^(?:(?:hello|hey|hi|ok|okay) )?(?:sense|sence|sens|scents|cents|sensei|সেন্স|सेंस) /u,'')
      .replace(/^(?:please )?(?:(?:can|could|would|will) you )?(?:please )?/,'')
      .replace(/(?: for me)?(?: please)?$/,'');
    if(!s)return '';
    if(/^(?:switch to|open) (?:this|that)(?: one)?$/.test(s)){
      const el=document.activeElement?.closest?.('[data-uv2-open],[data-uv2-link]');
      const selected=el?.dataset.uv2Open||el?.dataset.uv2Link;
      if(selected==='voice')return 'speak';
      return ['vision','echo','motion','clarity','read'].includes(selected)?selected:'';
    }
    const stripped=s.replace(/^(?:open up|open|show me|show|go to|take me to|switch over to|switch to|switch|launch|start|navigate to|bring up|i want to open|i want to switch to|ওপেন|ওপেন করো|সুইচ টু|ओपन|स्विच टू) (?:the |my )?/u,'');
    const hasVerb=stripped!==s;
    // On Voice, a standalone 'speak' still selects dictation outside the greeting.
    if(!choosing && s==='speak' && (getPage()!=='voice'||$('#uv2-workspace')))return 'speak';
    const name=stripped.replace(/ (?:page|workspace|work space|section|module|portion|tool|option|tab|screen|सेक्शन|সেকশন)$/u,'');
    if(hasVerb||choosing){
      // These aliases only match a whole destination, never an arbitrary sentence.
      if(/^(?:voice|vois|voise|voic|voices|v o i c e|ভয়েস|ভয়েস|ভয়েস্|वॉइस|वॉइज़|वॉइस्|वॉइज|वॉयस|वाइस)$/u.test(name))return 'voice';
      if((hasVerb||choosing)&&/^(?:boys|boy s|boyce|wise|voyce|vo ice|वाइस|बॉयज|বয়েস)$/u.test(name))return 'voice';
      if(hasVerb&&/^(?:reed|rid)$/.test(name))return 'read';
      if(hasVerb&&/^(?:eco|ecco)$/.test(name))return 'echo';
      const found=navigationIntent('open '+name);
      if(found&&['vision','echo','voice','speak','motion','clarity','read','insight','bridge'].includes(found))return found;
    }
    return navigationIntent(s,choosing);
  }
  function heardRoute(result){
    const first=result[0].transcript.trim();
    if(!ordinaryCommand()||!first||echoOfPrompt(first))return first;
    if(directRoute(first,conversationChoice)||uv3VoiceIntent(first))return first;
    // Recover a short reply only when the assistant just asked for a destination.
    if(conversationChoice && /^(?:inset|incites|instite|onsite|spik|speek|foise|voiz|voys)$/u.test(plain(first)) &&
       !/^(?:no|stop|cancel|yes|send|help|sos|alarm|emergency|share|delete|confirm|close|exit|home|adapt|memory|relay|settings|passport|profile|repeat|wait|listen|pause|dictate|read|open)$/u.test(plain(first)) &&
       conversationIntent(first,true).kind==='none'){
      const options=new Set();
      for(let j=1;j<Math.min(result.length||1,4);j++){
        const alias=plain(result[j]?.transcript);
        if(/^(?:voice|insight|insights|speak)$/.test(alias))options.add(directRoute(alias,true));
      }
      if(options.size===1)return 'open '+[...options][0];
    }
    // Recover a misheard name only after a short, explicit navigation request.
    // Never select an alternative for a confirmation, emergency, or dictated text.
    const s=plain(first);
    if(!/^(?:(?:hello|hey|hi) (?:sense|cents|sence) )?(?:please )?(?:open|go to|switch to|show|launch) [\p{L}\p{M}]+(?: (?:please|section|workspace|module))?$/u.test(s))return first;
    if(/(?:^| )(?:no|not|dont|never|stop|cancel|sos|help|emergency|alarm|lifeline|call|memory|adapt|home|insight|relay|settings|profile|ace|passport|bridge|sms|message|share|send|delete)(?: |$)/.test(s))return first;
    const candidates=new Set();
    for(let j=1;j<Math.min(result.length||1,4);j++){
      const other=plain(result[j]?.transcript);
      if(!/^(?:(?:hello|hey|hi) (?:sense|cents|sence) )?(?:please )?(?:open|go to|switch to|show|launch) /.test(other))continue;
      const dest=directRoute(other);
      if(['vision','echo','voice','speak','motion','clarity','read','insight'].includes(dest))candidates.add(dest);
    }
    return candidates.size===1?'open '+[...candidates][0]:first;
  }
  function showWorkspace(target){
    const w=$('#uv2-workspace');
    if(!w||w.dataset.tool!==target)return false;
    if(panel)panel.hidden=true;
    trigger?.setAttribute('aria-expanded','false');
    w.scrollIntoView?.({block:'start',behavior:'instant'});
    w.querySelector('#uv2-title')?.focus?.({preventScroll:true});
    return true;
  }

  // Navigation is separate from dictation, confirmations and emergency commands.
  const routeNames={
    vision:['vision','visual intelligence','image description','দৃষ্টি','ভিশন','विजन','विज़न','दृष्टि'],
    echo:['echo','live captions','hearing assistance','ইকো','ক্যাপশন','इको','कैप्शन'],
    insight:['insight','insights','in sight','in sights','inside','in side','in site','in sites','incite','insite','ইনসাইট','ইনসাইড','इनसाइट','इनसाइड'],
    voice:['voice','voice page','voice composer','ভয়েস','ভয়েস','ভয়েস পেজ','वॉइस','वॉइस पेज','वॉइस वर्कस्पेस','वॉइस असिस्टेंट'],
    speak:['speak','s p e a k','speak page','aac','a a c','alternative communication','quick phrases','phrase board','স্পিক','স্পীক','स्पीक','स्पिक'],
    motion:['motion','motor accessibility','switch scanning','মোশন','मोशन'],
    clarity:['clarity','cognitive assistance','guided tasks','ক্ল্যারিটি','क्लैरिटी'],
    read:['read','read mode','reading','reading accessibility','reading assistant','রিড','रीड'],
    lifeline:['lifeline','life line','লাইফলাইন','लाइफलाइन'],
    bridge:['bridge','my passport','communication passport','accessibility passport','ব্রিজ','ब्रिज']
  };
  function navigationIntent(raw,choice=false){
    const s=norm(String(raw||'').normalize('NFKC')).replace(/^(?:(?:hello|hey|hi|ok|okay) )?(?:sense|cents|sence|সেন্স|सेंस) /u,'')
      .replace(/^(?:(?:could|can|would) you )?(?:please )?/u,'').replace(/(?: for me)?(?: please)?$/u,'');
    if(/^(?:close|exit|dismiss|leave) (?:the |my |this |current )?(?:workspace|module|tool)$|^(?:ওয়ার্কস্পেস বন্ধ করো|वर्कस्पेस बंद करो)$/u.test(s))return 'close';
    if(/^(?:close|exit|dismiss) (?:my |the )?(?:access dna|access d n a|ace|accessibility profile)$/.test(s))return 'closeProfile';
    const first=s.replace(/^(?:open|launch|show|go to|take me to|switch to|navigate to|start|visit|খোলো|খুলুন|দেখাও|खोलो|खोलिए|दिखाओ|दिखाइए) (?:the )?/u,'');
    const title=first.replace(/ (?:খোলো|খুলুন|খুলে দাও|দেখাও|खोलो|खोलिए|दिखाओ|दिखाइए|kholo|kholun)$/u,'');
    if(!choice&&title===s)return '';
    // Allow a short, exact destination after an explicit command or greeting.
    const match=title.replace(/ (page|workspace|module|tool|section|ওয়ার্কস্পেস|वर्कस्पेस)$/u,'');
    for(const [name,aliases] of Object.entries(routeNames)){
      if(aliases.some(a=>norm(a.normalize('NFKC'))===match))return name;
    }
    return '';
  }
  async function navigateWorkspace(target){
    conversationChoice=false;hintGiven=false;
    readingChunks=[];
    const workspace=$('#uv2-workspace');
    if(target==='closeProfile'||(target==='close'&&!workspace&&$('#uv3-panel'))){
      if(!$('#uv3-panel')||!window.UNVOXPhase3?.close)return talk('Access DNA is not open.');
      window.UNVOXPhase3.close();
      return convSay('Access DNA closed.','অ্যাক্সেস ডিএনএ বন্ধ হয়েছে।','एक्सेस डीएनए बंद हो गया।');
    }
    if(target==='close'){
      if(!workspace||!window.UNVOXPhase2?.close)return talk('No standard workspace is open.');
      window.UNVOXPhase2.close();
      return convSay('Workspace closed.','ওয়ার্কস্পেস বন্ধ হয়েছে।','वर्कस्पेस बंद हो गया।');
    }
    if(target==='lifeline'){
      // Use the ordinary panel opener only. No activation, sharing, location or confirmation.
      const button=$('#unvox-sos-trigger');
      if(!button||button.disabled)return talk('LIFELINE controls are unavailable on this page.');
      button.click();
      if(sosVisible())setStatus('LIFELINE controls open. No alert sent.');
      else setStatus('Check the SOS control. LIFELINE opening is unconfirmed.');
      return;
    }
    if(target==='bridge'){
      const card=[...document.querySelectorAll('#uv-ability-suite .uv-suite-card')].find(c=>norm(c.querySelector('h3')?.textContent)==='bridge');
      const opener=card && [...card.querySelectorAll('button,a[href]')].find(b=>
        !b.disabled&&!b.closest('[hidden],[inert],[aria-hidden="true"]')&&
        /^(?:open|launch|view|show) (?:my )?(?:bridge|(?:communication |accessibility )?passport)$/.test(norm(b.getAttribute('aria-label')||b.textContent)));
      if(!opener){
        if(card){card.tabIndex=-1;card.focus();card.scrollIntoView({block:'center'});}
        return talk('I could not find an Open BRIDGE control on this page.');
      }
      opener.focus();opener.click();
      return convSay('BRIDGE selected. Review your passport before sharing.','ব্রিজ বেছে নেওয়া হয়েছে। শেয়ার করার আগে যাচাই করুন।','ब्रिज चुना गया। साझा करने से पहले जाँचें।');
    }
    const mainPage=target==='voice'||target==='insight';
    // Only the SPEAK workspace uses the historical 'voice' tool ID.
    const tool=target==='speak'?'voice':target;
    const name=target.toUpperCase();
    const already=mainPage?(!workspace&&getPage()===target):workspace?.dataset.tool===tool;
    if(mainPage){
      if(!await navigate(target))return;
      trigger?.setAttribute('aria-expanded','false');
      const dest=target==='voice'?$('#message'):$('main h1');
      if(dest&&target==='insight'&&!dest.hasAttribute('tabindex'))dest.tabIndex=-1;
      dest?.focus?.({preventScroll:true});
    }else if(!already&&!window.UNVOXPhase2?.open?.(tool)){
      await navigationSpeech('I could not open '+name+'.');return;
    }
    if(!mainPage&&!showWorkspace(tool)){
      await navigationSpeech('I could not find the '+name+' workspace.');return;
    }
    const label=target==='read'?'Reading':target[0].toUpperCase()+target.slice(1);
    const locale=language();
    const reply=locale==='bn-IN'?name+' খুলেছি।':locale==='hi-IN'?name+' खुल गया है।':
      label+(already?' is already open.':' opened.');
    await navigationSpeech(reply,locale);
  }

  async function uv2Handle(raw){
    if(phase!=='command'||sosVisible()||sosApproval||sosNext||localAlarmRunning())return false;
    const target=directRoute(raw,conversationChoice);
    if(target){await navigateWorkspace(target);return true;}
    if(!window.UNVOXPhase2)return false;
    return !!(await window.UNVOXPhase2.imageCommand(raw));
  }


  async function handle(raw){if(await sosHandle(raw))return;if(await uv2Handle(raw))return;if(await conversationalHandle(raw))return;return legacyHandle(raw);}

  async function legacyHandle(raw) {
    if (await handleEmergencyVoice(raw)) return;

    const relayCmd=senseCommand(raw,phase);
    if (phase === 'command' && relayCmd === 'request help with memory') { await recallAssistance(); return; }
    if (phase === 'memory-review' && relayCmd !== 'stop listening') { await reviewMemory(raw,relayCmd); return; }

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
      relayDraft = /^(request help|request assistance|send help request)$/.test(relayCmd) ? '' : raw.replace(/^(?:sense[, ]+)?(?:request help|request assistance|send help request)\s*[:,-]?\s*/i,'').slice(0,300);
      if(!relayDraft){phase='relay-message';await talk('What assistance do you need?');return;}
      phase='relay-zone';await talk('Where should the helper meet you? Say the building and floor.');return;
    }
    if (phase==='relay-message') {if(relayCmd==='cancel'){phase='command';await talk('Request cancelled.');return;}relayDraft=raw.slice(0,300);phase='relay-zone';await talk('Where should the helper meet you? Say the building and floor.');return;}
    if (phase==='command' && /^(relay status|check assistance|assistance status)$/.test(relayCmd)){try{const d=await window.UNVOXRelay.status();await talk(relayStatusText(d));}catch(e){await talk('Unable to check Relay status. '+e.message);}return;}

    let cmd = senseCommand(raw,phase);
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

    // Remain available without repeatedly speaking when ambient speech is unclear.
    if(ordinaryCommand()){
      if(!hintGiven)await askSection();
      else setStatus('Listening. Say the workspace name or type a command.');
      return;
    }
  }

  function relayStatusText(d){return d.status==='accepted'?'A helper accepted your request.':d.status==='completed'?'Assistance was marked completed.':d.status==='unanswered'?'No helper accepted. Please seek alternative assistance.':d.status==='cancelled'?'Request cancelled.':d.status==='waiting'?(d.stage==='fallback_needed'?'No helper has accepted. Open Relay to find nearby assistance or use Personal SMS.':d.stage==='expanded'?'Searching within one point five kilometres.':'Searching within one kilometre.'):'No active assistance request.';}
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

      <div id="uv-hf-panel" role="region" aria-label="SENSE hands-free assistant" hidden>
        <button id="uv-hf-close" type="button" aria-label="Close SENSE panel">Close panel ×</button>
        <strong>SENSE / Hands-free assistant</strong>

        <p id="uv-hf-status" role="status" aria-live="polite">
          Not listening
        </p>

        <div id="uv-hf-quick" role="group" aria-label="Open a section" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">
          <button type="button" data-dest="voice" style="flex:1 1 72px;min-height:44px">Voice</button>
          <button type="button" data-dest="insight" style="flex:1 1 72px;min-height:44px">Insight</button>
          <button type="button" data-dest="speak" style="flex:1 1 72px;min-height:44px">Speak</button>
        </div>
        <button type="button" id="uv-hf-practice" aria-pressed="false" aria-describedby="uv-hf-practice-help" style="min-height:44px">Test five commands</button>
        <small id="uv-hf-practice-help" style="display:block;white-space:normal">Repeat each English prompt once. You have ten seconds per reply. Practice opens nothing. Say “Cancel” to exit. The browser may process speech online.</small>
        <p id="uv-hf-score" style="white-space:normal"></p>
        <button type="button" id="uv-hf-check">Check microphone</button>
        <meter id="uv-hf-level" hidden aria-label="Microphone input level" min="0" max="60" value="0" style="width:100%"></meter>
        <button type="button" id="uv-hf-boost" aria-pressed="false" aria-describedby="uv-hf-level-note">Boost quiet speech</button>
        <small id="uv-hf-level-note" role="status" style="display:block;white-space:normal;margin-bottom:8px">The four-second check stays on this device. Optional boost uses your microphone during this session with the browser’s speech service.</small>
        <label for="uv-hf-language" style="display:block;margin:8px 0 4px">Speech language</label>
        <select id="uv-hf-language" style="width:100%;min-height:36px;padding:6px;background:#103536;color:#fff;border:1px solid #82a9a4;border-radius:8px">
          <option value="adapt">Follow Adapt preference</option>
          <option value="en-IN">English (India)</option>
          <option value="bn-IN">বাংলা / Bengali</option>
          <option value="hi-IN">हिन्दी / Hindi</option>
        </select>
        <small id="uv-hf-language-help" style="display:block;margin:6px 0 10px"></small>
        <p id="uv-hf-bengali-voice" hidden role="status"></p>
        <p id="uv-hf-bengali-output" hidden aria-live="polite" style="white-space:pre-wrap"></p>
        <label style="display:block;white-space:normal;margin:8px 0">
          <input type="checkbox" id="uv-hf-bengali-online"> Use online Bengali neural voice
        </label>
        <small style="display:block;margin:6px 0">Optional. When enabled, Bengali text spoken by SENSE (including personal messages) is sent to Microsoft's online speech service. Requires internet. Uncheck to stop using it.</small>
        <button type="button" id="uv-hf-bengali-test">Test Bengali voice</button>

        <p id="uv-hf-transcript"></p>
        <div id="uv-hf-conversation-response" role="log" aria-live="polite" aria-relevant="additions" aria-label="SENSE replies" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:160px;overflow:auto"></div>
        <form id="uv-hf-conversation-form">
          <label for="uv-hf-conversation-input">Ask SENSE by typing</label>
          <input id="uv-hf-conversation-input" type="text" maxlength="600" autocomplete="off" placeholder="How can I help?" style="width:100%;min-height:44px;background:#103536;color:#fff;border:1px solid #82a9a4;border-radius:8px;padding:8px">
          <button type="submit">Send to SENSE</button>
        </form>
        <p id="uv-hf-mic-diagnostic" role="status" aria-live="polite" style="font-size:12px;overflow-wrap:anywhere">Microphone: not started. Select a language and press Start listening.</p>
        <p id="uv-hf-memory-preview" hidden role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
        <button type="button" id="uv-hf-memory-help">Request help with Geniffy memory</button>
        <small>Optional: recall a saved preference, review a suggested request, then confirm. Nothing is sent during recall.</small>

        <button type="button" id="uv-hf-start">
          Start listening
        </button>

        <button type="button" id="uv-hf-stop">
          Stop listening
        </button>

        <button type="button" id="uv-hf-help">
          Read available controls
        </button>

        <small>Say “Hello SENSE, open Insight” or “Hello SENSE, open Voice”. For quick phrases, say “Open Speak”. Closing this panel keeps your session active. Say
        "stop listening" to end your session.</small>
      </div>
    `;

    document.body.appendChild(ui);

    trigger = $('#uv-hf-trigger');
    panel = $('#uv-hf-panel');
    panel.dataset.senseCommands='practice-v1';
    setupShortcuts();
    $('#uv-hf-check').onclick=()=>void useInput('test');
    $('#uv-hf-boost').onclick=()=>void useInput('boost');
    status = $('#uv-hf-status');
    transcript = $('#uv-hf-transcript');
    panel.style.maxHeight='min(70dvh, 520px)';
    panel.style.overflowY='auto';
    $('#uv-hf-memory-help').onclick = () => {
      if(practice)finishPractice();
      if (!active || phase !== 'command') { setStatus('Start listening and finish or cancel your current instruction first.'); return; }
      void execute(recallAssistance);
    };
    const languageSelect = $('#uv-hf-language');
    const languageHelp = $('#uv-hf-language-help');
    const savedLocale = localStorage.getItem(senseLocaleKey);
    languageSelect.value = senseLocaleOptions.includes(savedLocale) ? savedLocale : 'adapt';
    function showLanguageHelp() {
      const lang = language();
      languageHelp.textContent = lang === 'bn-IN' ? 'বলুন: রিলে খুলুন · সাহায্য চাই · পাঠিয়ে দিন · বাতিল করুন' :
        lang === 'hi-IN' ? 'कहें: रिले खोलो · मदद चाहिए · अनुरोध भेजो · रद्द करो' :
        'Say: open Relay · request help · send request · cancel';
    }
    showLanguageHelp();
    showBengaliVoice();
    window.speechSynthesis?.addEventListener('voiceschanged',showBengaliVoice);
    $('#uv-hf-bengali-online').onchange = () => {
      stopSession(false);
      showBengaliVoice();
    };
    $('#uv-hf-bengali-test').onclick = () => {
      stopSession(false);
      localStorage.setItem(senseLocaleKey,'bn-IN');
      languageSelect.value='bn-IN';
      showLanguageHelp(); showBengaliVoice();
      void talk('নমস্কার! আমি সেন্স। বলুন, আপনাকে কীভাবে সাহায্য করতে পারি?', 'bn-IN');
    };
    languageSelect.onchange = () => {
      // Stop the old recognition session. Start explicitly in the new language.
      stopSession(false);
      if (languageSelect.value === 'adapt') localStorage.removeItem(senseLocaleKey);
      else localStorage.setItem(senseLocaleKey,languageSelect.value);
      showLanguageHelp();
      showBengaliVoice();
      const output = $('#uv-hf-bengali-output'); if (output) output.hidden=true;
      setStatus(language() === 'bn-IN' ? 'বাংলা বেছে নেওয়া হয়েছে। শুনতে শুরু করার বোতামটা চাপুন।' :
        language() === 'hi-IN' ? 'नई भाषा चुनी गई। Start listening दबाएं।' : 'Language selected. Press Start listening.');
    };


    trigger.onclick = () => {
      if(practice)finishPractice();
      if(audioInput?.kind==='test')releaseInput('Microphone check cancelled.');
      panel.hidden = !panel.hidden;
      trigger.setAttribute('aria-expanded', String(!panel.hidden));

      if (!panel.hidden && mediaOwner) {
        setStatus('SENSE paused while another tool uses audio. Stop that tool or choose Start listening to switch.');
      } else if (!panel.hidden && !active) {
        startSession();
      }
    };

    $('#uv-hf-start').onclick = () => {
      if (processing || speaking) { voiceDiagnostic('SENSE is finishing a response. Wait until Listening appears or press Stop listening.'); return; }
      if (active) { stopSession(false); }
      voiceDiagnostic('Starting command recognition: '+language());
      startSession('command');
      schedule(350);
    };
    $('#uv-hf-stop').onclick = () => stopSession();
    $('#uv-hf-close').onclick = () => {if(!panel.hidden)trigger.click();trigger.focus();};
    $('#uv-hf-conversation-form').onsubmit = event => {
      event.preventDefault();
      const input = $('#uv-hf-conversation-input');
      const text = input.value.trim();
      if (!text) return;
      if (processing || speaking) { setStatus('Please wait for the current response or stop listening.'); return; }
      input.value = '';
      if (transcript) transcript.textContent = 'You: '+text;
      void execute(()=>handle(text));
    };
    $('#uv-hf-help').onclick = () => {
      if(practice)finishPractice();
      void execute(listButtons);
    };

    // Replace the old visual-only microphone behavior.
    document.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;

      if (button.id==='mic-stop' && active)stopSession(false);
      if (button.id==='mic-toggle' && active && phase==='dictation'){
        event.preventDefault();
        event.stopImmediatePropagation();
        stopSession(false);
      }
      if (active &&
          !$('#composer-neural')?.checked && ['say','speak-message'].includes(button.id)) {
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
      mountSOSCommands();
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

  // UNVOX WAKE WORD V1
  // Standby uses browser speech recognition, never forwards standby transcripts to UNVOX.
  (() => {
    const WakeRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const pref = 'unvox_sense_wake_v1';
    let armed = false, rec = null, ending = false, pending = null, retryAt = 0, errors = 0;
    let checkbox, info, timer, rearm;
    const originalStart = startSession;
    const originalStop = stopSession;
    stopSession = function(announce=true){pending=null;return originalStop(announce);};

    function report(text) { if(info && info.textContent !== text) info.textContent = text; }
    function save(value){ try { localStorage.setItem(pref, value?'1':'0'); } catch {} }
    function stopWake(){ if(rec && !ending){ ending=true; try {rec.abort();} catch { ending=false; rec=null; } } }
    function disable(message){armed=false;pending=null;save(false);if(checkbox)checkbox.checked=false;stopWake();report(message);}
    // Standby only recognizes a greeting, or a greeting plus a short, allowlisted
    // navigation command. Never replay arbitrary standby audio into command mode.
    function wakeIntent(text){
      const m=plain(text).match(/^(?:hello|hey|hi) (?:sense|cents|sence|sens|scents|sensei)(?: (.+))?$/);
      if(!m||echoOfPrompt(text))return null;
      if(!m[1])return {mode:'command'};
      const route=directRoute(m[1],/^(?:insight|insights|inside|voice|speak)$/.test(m[1]));
      if(!['vision','echo','voice','speak','motion','clarity','read','insight','bridge'].includes(route))return null;
      return {mode:'command',route};
    }
    function busy(){
      return active||recognition||speaking||processing||!!mediaOwner||window.speechSynthesis?.speaking||
        sosVisible()||localAlarmRunning()||sosApproval||sosNext||
        !!document.querySelector('#mic-toggle[aria-pressed="true"]');
    }
    window.addEventListener('unvox-media',({detail})=>{
      if(detail==='sense'||typeof detail!=='string'||detail.startsWith('release-'))return;
      pending=null;
      stopWake();
    });
    window.addEventListener('unvox-mic-handoff',({detail})=>{
      if(!detail?.waitUntil)return;
      const until=Date.now()+1600;
      detail.waitUntil(new Promise(resolve=>{
        function check(){
          if(!rec&&!recognition)return resolve(true);
          if(Date.now()>=until)return resolve(false);
          setTimeout(check,25);
        }
        check();
      }));
    });
    function launch(next){
      if(document.hidden||!next)return;
      if(typeof next==='string'){originalStart(next);return;}
      if(!armed||busy())return;
      // A bare wake phrase gets exactly one greeting before recognition starts.
      // Start with just the route, then follow the usual post-response
      // listening cycle. Do not start two recognizers on the same microphone.
      session++;active=true;failures=0;phase='command';initialPrompt='';
      updateUI();
      void execute(()=>next.route?navigateWorkspace(next.route):greet());
    }

    // Release standby before starting an ordinary SENSE session.
    startSession = function(mode='command'){
      if(rec){pending=mode;stopWake();if(!rec){const next=pending;pending=null;if(next)launch(next);}return;}
      launch(mode);
    };
    function tick(){
      if(!armed || document.hidden){stopWake();return;}
      if(busy()){stopWake();report('Wake word paused while an assistant or device tool is active.');return;}
      if(rec || pending || Date.now()<retryAt)return;
      if(!WakeRecognition){disable('Wake word unavailable in this browser.');return;}
      const r=new WakeRecognition();rec=r;ending=false;
      r.lang='en-IN';r.continuous=false;r.interimResults=false;r.maxAlternatives=4;
      r.onstart=()=>{if(rec===r&&!ending)report('Standby listening: say Hello SENSE.');};
      r.onresult=e=>{
        if(rec!==r||ending||!armed||document.hidden||busy())return;
        for(let i=e.resultIndex;i<e.results.length;i++){
          const list=e.results[i];
          if(!list.isFinal)continue;
          let next=wakeIntent(list[0].transcript);
          // Preserve an explicit wake phrase and use only unambiguous navigation.
          const phrase=plain(list[0].transcript);
          if(!next && /^(?:hello|hey|hi) (?:sense|cents|sence|sens|scents|sensei) (?:open|switch to) [a-z]+$/.test(phrase)
             && !/ (?:sos|stop|help|no|cancel|emergency|delete|alarm|send|share|lifeline|call|memory|adapt|home|relay|settings|profile|passport|message|confirm)$/.test(phrase)){
            const alternatives=new Set();
            for(let j=1;j<Math.min(list.length||1,4);j++){
              const candidate=wakeIntent(list[j].transcript)?.route;
              if(['voice','speak','insight'].includes(candidate))alternatives.add(candidate);
            }
            if(alternatives.size===1)next={mode:'command',route:[...alternatives][0]};
          }
          if(next){
            errors=0;pending=next;
            const p=document.getElementById('uv-hf-panel');
            const b=document.getElementById('uv-hf-trigger');
            if(!next.route){
              if(p)p.hidden=false;if(b)b.setAttribute('aria-expanded','true');
            }
            report('Wake word detected. Starting SENSE…');stopWake();break;
          }
        }
      };
      r.onerror=e=>{
        if(rec!==r)return;
        if(['not-allowed','service-not-allowed','audio-capture','language-not-supported'].includes(e.error)){
          disable('Wake word unavailable: '+e.error+'. Check browser microphone permissions and enable again.');
        }else if(e.error!=='aborted'&&e.error!=='no-speech'){
          errors++;retryAt=Date.now()+Math.min(30000,1000*2**errors);
          report('Wake recognition interrupted: '+e.error+'.');
          if(errors>=4)disable('Wake recognition stopped after repeated errors. Enable again to retry.');
        }
      };
      r.onend=()=>{
        if(rec!==r)return;
        rec=null;ending=false;retryAt=Math.max(retryAt,Date.now()+100);
        const next=pending;pending=null;
        if(next&&!document.hidden)launch(next);
        else if(armed&&!document.hidden&&!busy()){
          clearTimeout(rearm);rearm=setTimeout(tick,110);
        }
      };
      try{r.start();report('Starting wake-word microphone…');}catch(e){rec=null;ending=false;errors++;retryAt=Date.now()+3000;report('Could not start wake recognition: '+e.message);if(errors>=4)disable('Wake recognition could not start. Enable again to retry.');}
    }
    function mountWake(){
      const host=document.getElementById('uv-hf-panel');
      if(!host || host.querySelector('#uv-wake-enable'))return;
      const box=document.createElement('div');box.id='uv-wake-settings';
      box.style.cssText='margin:12px 0;padding:12px;border:1px solid #668b88;border-radius:12px;display:grid;gap:8px;white-space:normal';
      const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:8px;min-height:44px';
      checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.id='uv-wake-enable';checkbox.style.cssText='width:22px;height:22px;flex:none';
      label.append(checkbox,document.createTextNode('Enable “Hello SENSE” wake word'));
      const privacy=document.createElement('small');privacy.textContent='When enabled, the browser listens in standby while this page is visible. Browser speech recognition may send audio to its online service. Turn this off to stop standby. Active commands can still be stopped separately.';
      info=document.createElement('p');info.id='uv-wake-status';info.setAttribute('role','status');info.setAttribute('aria-live','polite');
      box.append(label,privacy,info);const statusEl=host.querySelector('#uv-hf-status');if(statusEl)statusEl.after(box);else host.prepend(box);
      checkbox.checked=armed;report(armed?'Wake word enabled.':'Wake word off.');
      checkbox.addEventListener('change',()=>{
        if(!checkbox.checked){disable('Wake word off.');return;}
        if(!WakeRecognition){disable('Wake word unavailable in this browser.');return;}
        armed=true;save(true);errors=0;retryAt=0;
        if(active){stopSession(false);report('Preparing standby. Say Hello SENSE when ready.');}
        tick();
      });
      if(!WakeRecognition){checkbox.disabled=true;report('Wake word unavailable in this browser.');}
    }
    function boot(){
      try{armed=localStorage.getItem(pref)==='1';}catch{}
      mountWake();timer=setInterval(()=>{mountWake();tick();},750);tick();
      document.addEventListener('visibilitychange',()=>{if(document.hidden){pending=null;stopWake();}else tick();});
      window.addEventListener('pagehide',()=>{pending=null;clearTimeout(rearm);stopWake();clearInterval(timer);timer=null;});
      window.addEventListener('pageshow',()=>{if(!timer){timer=setInterval(()=>{mountWake();tick();},750);tick();}});
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  })();



  // UNVOX PHASE 3 SENSE COMMAND V2
  const uv3OriginalHandle=handle;
  function uv3VoiceIntent(raw){
    let s=String(raw||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim();
    s=s.replace(/\bd\s+n\s+a\b/g,'dna').replace(/\ba\s+c\s+e\b/g,'ace');
    s=s.replace(/^(?:(?:hello|hey|hi)\s+)?(?:sense|sence|cents)\s+/,'');
    const target=/(?:\baccess\s*(?:dna|d n a|dina|d n ay|dee en ay)\b|\baccessibility\s+(?:dna|profile)\b|\bmy\s+access\s+profile\b|\bace\b|\badaptive continuity(?: engine)?\b)/.test(s);
    const nav=/\b(?:open|show|launch|visit|go to|take me to|bring up|access|navigate to|start)\b/.test(s);
    return target && (nav || /^(?:my\s+)?(?:access\s*dna|ace|adaptive continuity(?: engine)?)(?:\s+(?:and ace|please|section|page))?$/.test(s));
  }
  handle=async function(raw){
    const safe=phase==='command' && !(typeof sosVisible==='function'&&sosVisible()) && !(typeof localAlarmRunning==='function'&&localAlarmRunning()) && !(typeof sosApproval!=='undefined'&&sosApproval) && !(typeof sosNext!=='undefined'&&sosNext);
    if(safe){
      if(echoOfPrompt(raw))return;
      if(practice){practiceNote('Cancel the test to use typed commands.');return;}
      if(/^(?:test commands|test five commands|practice commands)$/.test(plain(raw)))return beginPractice();
      if(wakeOnly.test(plain(raw)))return greet();
      const target=directRoute(raw,conversationChoice);
      if(target)return navigateWorkspace(target);
      if(/^(?:stop listening|stop assistant|exit assistant|stop sense)$/.test(senseCommand(raw,phase))){
        stopSession();return;
      }
    }
    if(safe&&/(?:^| )(?:do not|don t|dont|never|not|example|i said|you said|করো না|করবেন না|मत|नहीं करना)(?: |$)/u.test(norm(raw))&&uv3VoiceIntent(raw))return;
    if(!safe || !uv3VoiceIntent(raw)) return uv3OriginalHandle(raw);
    const voiceSession=active?session:null;
    if(typeof conversationChoice!=='undefined') conversationChoice=false;
    if(typeof window.UNVOXPhase2?.close==='function' && document.getElementById('uv2-workspace'))window.UNVOXPhase2.close();
    if(!document.getElementById('uv-ability-suite')){
      const home=document.querySelector('[data-go="landing"]');
      if(home)home.click();else location.hash='#landing';
    }
    let opened=false;
    for(let i=0;i<35;i++){
      if(document.hidden || (voiceSession!==null&&(!active||session!==voiceSession)) || (typeof sosVisible==='function'&&sosVisible())) return;
      if(typeof window.UNVOXPhase3?.open==='function' && window.UNVOXPhase3.open()){opened=true;break;}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(typeof talk==='function')await talk(opened?'Access DNA and ACE opened. You can now review your accessibility preferences.':'I understood Access DNA, but the workspace could not open. Please refresh UNVOX and check the Phase 3 installation.');
  };


})();
