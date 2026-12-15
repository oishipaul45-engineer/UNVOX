
(() => {
  if (window.UNVOXHandsFree) return;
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
    ({text,lang}=senseSpeech(text,lang));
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

  function stopSession(announce = true) {
    clearMemoryDraft();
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
    current.lang = language();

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
            || heard === 'stop talking' || ['সেন্স থামো','সেন্স অপেক্ষা করো','কথা বলা বন্ধ করো','सेंस रुको','सेंस रुक जाओ','बोलना बंद करो'].map(norm).includes(heard);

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

  async function handle(raw) {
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

    await talk(
      'I did not recognize that instruction. ' +
      'Say speak, list buttons, read this page, or open a section.'
    );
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

      <div id="uv-hf-panel" hidden>
        <strong>SENSE / Hands-free assistant</strong>

        <p id="uv-hf-status" role="status" aria-live="polite">
          Not listening
        </p>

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

        <small>Microphone access is required. Say
        "stop listening" to end your session.</small>
      </div>
    `;

    document.body.appendChild(ui);

    trigger = $('#uv-hf-trigger');
    panel = $('#uv-hf-panel');
    status = $('#uv-hf-status');
    transcript = $('#uv-hf-transcript');
    $('#uv-hf-memory-help').onclick = () => {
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
