# UNVOX functional audit

15 December 2026 · Windows · Edge · FastAPI

## Results and limits

The frontend production build succeeded with a Vite size warning on the main JavaScript bundle. All 31 browser tests passed. The suite includes the original 11 tests updated for the current navigation, login dialog, preferences, microphone and WebGL routes. All 11 backend tests passed. The original landing layout and workspace illustration design were retained. At 375 and 1440 pixels the workspace checks verified distinct active palettes, backgrounds, SVGs, layouts, and SENSE beside SOS.

The table separates control behavior from real-world dependencies. PASS covers only the behavior and method in that row. Fixture responses are synthetic. BLOCKED means no end-to-end result is claimed. Rows include conditional actions, shared controls, and separate live checks for the same button. The table is not a count of unique DOM elements. Embedded third-party screens are covered through their local handoff boundaries.

- **Live Gemini verification passed.** The authenticated model list loaded. The original gemini-2.5-flash request returned 404 and gemini-flash-latest had a connection or response error. The local backend now uses gemini-flash-lite-latest, which passed all three descriptions and OCR checks. Only generated images and synthetic tasks were used.
- **Real OCR** used Tesseract in Edge. It read APPLE 427, TRAIN 519 and PARK 382 from [three JPEGs](tests/vision_samples), then read আমি বাংলা বলি and भारत एक देश है from rendered text. The local path does not send a photo to a provider. First use requires access to the app's OCR assets. The Gemini path requires sign-in and explicit consent.
- **Real speech** used a synthetic English test phrase and Hindi and Bengali greetings. The backend obtained real Microsoft speech files. An isolated browser replayed the files through the UNVOX playback handler. No user message was sent. Native English playback completed outside the sandbox. No listener evaluated pronunciation or the speakers.
- **Recognition and accessibility** used injected speech events, generated video, generated microphone audio, recorded landmark replay, keyboard interaction, Edge accessibility snapshots and scoped axe checks. There was no physical camera, microphone, tactile output, screen reader or mobile hardware session.
- **Privacy and safety** used temporary accounts, simulated Geniffy writes, isolated browser storage and an intercepted SMS provider. The emergency test replaced the audio oscillator, clipboard, geolocation, sharing and LAN host. It never entered a valid destination into a native SMS launcher. No real alarm, emergency call, SMS, peer request or personal Geniffy write was made.
- **Service diagnosis** found a stale backend returning 404 on port 8000. After replacement, VISION and CLARITY returned the expected 401 for unauthenticated requests through both the development and preview proxies. Provider errors are distinct from this app sign-in response.

## Live Gemini verification

The probe used `.venv\Scripts\python.exe -m scripts.verify_gemini` from the repository root. The active model is selected in the ignored root `.env`. Repeating the probe uses provider quota.

Edge used the development frontend, the authenticated local FastAPI service and live provider responses. A temporary local account was removed after the run. For each language, the browser checked that the text returned by Gemini populated the result field, that speech requests covered that text and that playback finished automatically. Online speech was explicitly enabled. No listener evaluated the sound. The SENSE questions were typed, leaving live microphone recognition unverified.

| HTTP code | Interpretation and repair | Evidence |
| --- | --- | --- |
| 401 | Sign in again for app authentication. For an upstream 401 check the backend key. | Actual app response and simulated upstream |
| 403 | Check access, project configuration and key restrictions. | Simulated upstream |
| 404 | Check the installed backend routes first. For an upstream 404 list available model IDs. | Actual stale service and live model 404 |
| 429 | Wait for local throttling or inspect provider quota. | Simulated upstream |
| 503 | Configure a missing key or retry a temporarily unavailable service. | Missing-key probe and simulated outage |

The adapter keeps provider credentials out of URLs, errors and the client. It reports provider 401, 403 and 404 as gateway failures with the original status in the detail. It preserves 429 and 503. See Google's [model listing](https://ai.google.dev/api/models), [image input guide](https://ai.google.dev/gemini-api/docs/image-understanding) and [troubleshooting guide](https://ai.google.dev/gemini-api/docs/troubleshooting).

## Reproduction

Run `npm.cmd run build` and `npx.cmd playwright test --workers=2` from [frontend](frontend). Run `.venv\Scripts\python.exe -m unittest discover -s tests -v` from the root. The QR decode check uses the existing Windows Python environment with NumPy and OpenCV. The script samples use Pillow and the Windows Arial font. The Indic browser tests use Nirmala UI. The speech provider check and stored-data replay were separate from the automated suites.

## Button and control audit

| Module | Button | Expected behavior | Actual result | Test method | PASS/FAIL/BLOCKED |
| --- | --- | --- | --- | --- | --- |
| Landing | Skip to main content | Move focus to main | Enter focused the main landmark. | Edge keyboard | PASS |
| Landing | Skip to emergency assistance | Open local emergency controls | Enter opened the emergency panel and focused the alarm control without activating it. | Edge keyboard | PASS |
| Landing | Open VISION | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open ECHO | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open VOICE | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open MOTION | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open CLARITY | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open READ | Open named workspace | Correct heading and focus return after close | Keyboard | PASS |
| Landing | Open SOS | Show LIFELINE | Emergency panel opened without sending | Isolated browser | PASS |
| Landing | Open BRIDGE | Show passport | Opened a blank local passport dialog | Keyboard | PASS |
| Header | UNVOX dashboard | Toggle dashboard | Dashboard opened and closed | Browser | PASS |
| Header | Close dashboard | Toggle dashboard | Dashboard opened and closed | Browser | PASS |
| Dashboard | Voice | Open matching route | Dashboard routed to requested page | Browser | PASS |
| Dashboard | Adapt | Open matching route | Dashboard routed to requested page | Browser | PASS |
| Dashboard | Insight | Open matching route | Dashboard routed to requested page | Browser | PASS |
| Dashboard | Memory | Open matching route | Dashboard routed to requested page | Browser | PASS |
| Dashboard | Relay | Open matching route | Dashboard routed to requested page | Browser | PASS |
| Header | Sign in | Sign in and return | Simulated session opened and VISION reopened | Test API | PASS |
| Header | Continue | Sign in and return | Simulated session opened and VISION reopened | Test API | PASS |
| Account | Create an account instead | Switch form | Signup view opened | Browser | PASS |
| Account | I already have an account | Restore login form | The login form returned. | Edge browser | PASS |
| Account | Close | Dismiss dialog | Closed with no authentication request | Browser | PASS |
| Account | Continue (signup) | Create account | Isolated server created test accounts. UI submit selects signup endpoint. | FastAPI temporary database and source | PASS |
| Account | Signed-in account | Confirm sign out | Cleared session token and removed memory view | Test account | PASS |
| Workspace | VISION | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | ECHO | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | VOICE | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | MOTION | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | CLARITY | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | READ | Switch tools | Matching pressed state, theme, art and heading on both viewports | Edge 375 and 1440 px | PASS |
| Workspace | Close workspace | Release resources and return focus | Launcher regained focus | Keyboard | PASS |
| VISION | Sign in for Gemini | Enter account flow | Returned to VISION with session | Test API | PASS |
| VISION | Choose file | Select an image without describing it | Real JPEG preview and selection status. Replacement revoked prior consent. | Browser, local JPEG | PASS |
| VISION | Open camera | Request video and show preview | Canvas video accepted. Denial led to file fallback. | Simulated camera and permission | PASS |
| VISION | Take photo | Freeze a frame and stop camera | JPEG generated and video track ended | Simulated camera | PASS |
| VISION | Close camera | Cancel pending or active capture | Closed and reopened without sending | Simulated camera | PASS |
| VISION | Open camera / Take photo on a physical device | Capture real camera scene | No physical device tested | Hardware | BLOCKED |
| VISION | Allow Gemini | Require explicit consent before uploading | No request before consent. Replacement revoked approval. | Browser network assertions | PASS |
| VISION | Speech language | Select English, Bengali or Hindi | Verified English, Bengali and Hindi OCR locally and simulated upload language selection. | Browser and test API | PASS |
| VISION | Describe & Speak | Send real JPEG bytes and speak returned text | Verified JPEG header, mode, result and synthesis invocation. Failure and offline paths left result empty. | Simulated provider and speech | PASS |
| VISION | Describe & Speak (live Gemini) | Describe each of three known images | Correctly described a red circle, blue square and green triangle. | Live Gemini API | PASS |
| VISION | Extract text (local) | Read image pixels without uploading | Exact English matches on all three JPEGs and exact Bengali and Hindi samples. Zero Gemini uploads for the JPEGs. | Real Tesseract in Edge | PASS |
| VISION | Extract text (Gemini request) | Submit OCR mode and populate result | Verified mode and returned fixture text | Simulated Gemini | PASS |
| VISION | Extract text (live Gemini) | Verify all three image transcriptions | Exactly matched APPLE 427, TRAIN 519 and PARK 382. | Live Gemini API | PASS |
| VISION | Ask about photo | Send question with selected photo | Question request returned fixture answer | Simulated Gemini | PASS |
| VISION | Ask about photo (live) | Answer using real pixels | Two typed SENSE follow-ups correctly identified the blue square and the number 519. | Edge with live Gemini | PASS |
| VISION | Repeat result | Speak the displayed result again | Captured the requested text for playback | Speech test double | PASS |
| VISION | Stop | Cancel analysis, speech and camera | Stopped status and cleanup path | Browser and source | PASS |
| VISION | Online Bengali playback consent | Gate online neural speech | Opt-in passed consent. Backend returned 11,232 bytes of MPEG audio for a synthetic greeting. | Browser fixture and real Microsoft service | PASS |
| VISION | Open result in READ | Transfer current text | Exact OCR output reached the reading preview | Real OCR and browser | PASS |
| SENSE | SENSE voice assistant | Toggle assistant | Panel opened and closed. Recognition started with simulated input. | Browser, recognition double | PASS |
| SENSE | Send to SENSE | Handle all five requested commands | Description, second description, OCR and table question routed correctly. Repeat used the cached description without another request. | Typed commands and simulated provider | PASS |
| SENSE | Start listening | Control assistant microphone | Yielded to ECHO and resumed after stopping captions. Explicit stop ended recognition. | Recognition double | PASS |
| SENSE | Stop listening | Control assistant microphone | Yielded to ECHO and resumed after stopping captions. Explicit stop ended recognition. | Recognition double | PASS |
| SENSE | Read available controls | Announce current controls | Available control list reached the SENSE response log | Speech double | PASS |
| SENSE | Test Bengali voice | Select Bengali and request test | Locale switched. Real backend synthesis checked separately. | Browser and live service | PASS |
| SENSE | Request help with Geniffy memory | Recall a preference for review | Assistant responded to the simulated briefing | Test API | PASS |
| SENSE | Spoken commands on physical microphone | Recognize live speech in selected language | Transcription service and microphone acoustics unverified | Hardware | BLOCKED |
| ECHO | Start live captions | Transcribe final recognition events | Transcript appeared from simulated recognition | Speech recognition double | PASS |
| ECHO | Start live captions (live) | Transcribe real microphone speech | No microphone session with a live speaker | Hardware and speech provider | BLOCKED |
| ECHO | Stop listening | End caption session | Recognition aborted and SENSE released | Recognition double | PASS |
| ECHO | Start sound monitoring | Measure amplitude and show loud alert | Web Audio oscillator crossed threshold. Permission rejection surfaced. | Generated audio stream | PASS |
| ECHO | Stop monitoring | Release resources and stop alerts | Monitoring off with cleanup | Browser | PASS |
| ECHO | Use captions in VOICE | Copy current captions | Captured and manually entered offline captions transferred | Browser | PASS |
| VOICE | I need help | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | Please wait | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | Yes | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | No | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | I need water | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | Please repeat | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | I want to go home | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | I need a break | Append selected AAC phrase | Each phrase matched its draft | Browser | PASS |
| VOICE | Dictate message | Append corrected final speech | Exact correction applied before inserting transcript | Recognition double | PASS |
| VOICE | Stop listening | End dictation | Abort invoked and message retained | Recognition double | PASS |
| VOICE | Speak message | Read current draft | Captured expected utterance | Speech double | PASS |
| VOICE | Learn this phrase for this session | Offer learned message | Learned phrase became selectable | Browser | PASS |
| VOICE | Suggested phrase | Complete a typed prefix or retrieve learned text | Please w completed to Please wait. Saved session suggestion restored. | Keyboard and browser | PASS |
| VOICE | Personal speech correction | Register session-only substitution | Recognized fixture was corrected | Recognition double | PASS |
| VOICE | Add correction | Register session-only substitution | Recognized fixture was corrected | Recognition double | PASS |
| VOICE | Continue in existing Voice composer | Transfer draft | Message reached main composer | Browser | PASS |
| VOICE | Open personal gesture training | Open gesture mode | Gesture mode selected | Browser | PASS |
| Voice composer | Speak | Activate communication mode | Correct mode controls available | Browser | PASS |
| Voice composer | Type | Activate communication mode | Correct mode controls available | Browser | PASS |
| Voice composer | Use symbols | Activate communication mode | Correct mode controls available | Browser | PASS |
| Voice composer | Use gestures | Activate communication mode | Correct mode controls available | Browser | PASS |
| Voice composer | I need a lift | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | Please guide me | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | I need step-free access | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | I want to communicate | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | I need assistance | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | There is a barrier | Select AAC phrase | Confirmed editor contains selected label | Browser | PASS |
| Voice composer | Enable microphone | Control microphone and release stream | Start, denial, late permission release, explicit stop and navigation cleanup checked. Disable shares stop handler. | Browser, simulated devices and source | PASS |
| Voice composer | Disable microphone | Control microphone and release stream | Start, denial, late permission release, explicit stop and navigation cleanup checked. Disable shares stop handler. | Browser, simulated devices and source | PASS |
| Voice composer | Cancel microphone request | Control microphone and release stream | Start, denial, late permission release, explicit stop and navigation cleanup checked. Disable shares stop handler. | Browser, simulated devices and source | PASS |
| Voice composer | Stop microphone | Control microphone and release stream | Start, denial, late permission release, explicit stop and navigation cleanup checked. Disable shares stop handler. | Browser, simulated devices and source | PASS |
| Voice composer | Read message aloud | Speak editor contents | Ran synthesis handlers | Speech double | PASS |
| Voice composer | Speak message aloud | Speak editor contents | Ran synthesis handlers | Speech double | PASS |
| Voice composer | Confirm & remember with Geniffy | Write only after approval | Exact POST body and source receipt checked. Failed write preserved text. | Test API and backend doubles | PASS |
| Voice composer | Confirm & remember (live Geniffy) | Save and retrieve a real personal record | No real user account or approved test memory was used | External account | BLOCKED |
| Voice composer | View memory | Open private Memory page | Recall controls appeared | Browser | PASS |
| MOTION | Open personal gesture training | Route to gesture studio | Gesture panel mounted | Browser | PASS |
| MOTION | Start switch scanning | Cycle through tiles at selected interval | Highlighted tile selected using Space | Keyboard | PASS |
| MOTION | Stop scanning | Stop cycling | Highlight removed | Browser | PASS |
| MOTION | I need help | Select tile | Each message matched its tile | Browser | PASS |
| MOTION | Yes | Select tile | Each message matched its tile | Browser | PASS |
| MOTION | No | Select tile | Each message matched its tile | Browser | PASS |
| MOTION | Please wait | Select tile | Each message matched its tile | Browser | PASS |
| MOTION | Speak selected message | Speak tile output | Captured matching text | Speech double | PASS |
| MOTION | Continue in Voice | Transfer selection | Composer received draft | Browser | PASS |
| MOTION | Enable head-position preview | Preview experimental position and release video | Synthetic face centered and calibrated. Video closed. | Simulated FaceDetector and video | PASS |
| MOTION | Calibrate center | Preview experimental position and release video | Synthetic face centered and calibrated. Video closed. | Simulated FaceDetector and video | PASS |
| MOTION | Stop camera | Preview experimental position and release video | Synthetic face centered and calibrated. Video closed. | Simulated FaceDetector and video | PASS |
| MOTION | Physical tracking | Recognize real gestures and head movement | No physical capture. Unsupported browsers report missing FaceDetector. | Hardware | BLOCKED |
| Gesture studio | Enable camera | Start recognition | Synthetic landmarks and preset Open_Palm produced Please wait | Mock MediaPipe and canvas stream | PASS |
| Gesture studio | Use suggested message | Require explicit application | Message placed in editor after click | Simulated recognition | PASS |
| Gesture studio | Train selected phrase (12 frames) | Collect 12 examples | Collected 12 generated landmark frames | Synthetic frames and local classifier | PASS |
| Gesture studio | Training & privacy controls | Reveal local storage controls | Opened disclosure | Browser | PASS |
| Gesture studio | Save training on this device | Persist and restore local examples | 12 examples loaded | Isolated browser storage | PASS |
| Gesture studio | Load saved local training | Persist and restore local examples | 12 examples loaded | Isolated browser storage | PASS |
| Gesture studio | Erase training and saved examples | Remove saved training | Storage key removed | Isolated browser storage | PASS |
| Gesture studio | Stop camera | Release recognition stream | Video track ended | Generated video | PASS |
| Gesture studio | Use my Python-trained gesture model | Submit explicitly approved coordinates | Local classifier matched all 1,200 recorded samples across eight labels. This can include training data. Inspected opt-in wiring separately. | Local Python model replay and handler inspection | PASS |
| CLARITY | Sign in for Gemini | Authenticate before generation | Shared sign-in handler returns to active workspace | Source and VISION flow | PASS |
| CLARITY | Suggest steps with Gemini | Require consent and show editable steps | No POST before consent. Suggestions reviewed before use. | Simulated Gemini | PASS |
| CLARITY | Suggest steps with Gemini (live) | Generate a real task breakdown | Four steps for arranging books by author populated the editor. Applying and advancing showed the second step. | Edge with live Gemini | PASS |
| CLARITY | Use these steps | Apply edited plan | First step and progress updated | Browser | PASS |
| CLARITY | Previous step | Move within plan | Returned to first step and disabled previous at boundary | Browser | PASS |
| CLARITY | Next step | Move within plan | Returned to first step and disabled previous at boundary | Browser | PASS |
| CLARITY | Read this step aloud | Speak current instruction | Expected step reached speech API | Speech double | PASS |
| CLARITY | Start reminder | Schedule and cancel session timer | Advanced timer fired once and cancelled timer stayed silent | Browser virtual clock | PASS |
| CLARITY | Cancel reminder | Schedule and cancel session timer | Advanced timer fired once and cancelled timer stayed silent | Browser virtual clock | PASS |
| READ | Read aloud | Speak supplied text | Expected reading reached synthesis | Speech double | PASS |
| READ | Highlight next paragraph | Move and reset paragraph marker | First paragraph highlighted then cleared | Browser | PASS |
| READ | Clear highlight | Move and reset paragraph marker | First paragraph highlighted then cleared | Browser | PASS |
| READ | Extract text from a photo | Open VISION | VISION heading received focus | Browser | PASS |
| READ | Text size | Adjust preview | Size, spacing and contrast reflected selection. Font toggle exercised. | Keyboard and computed CSS | PASS |
| READ | Letter spacing | Adjust preview | Size, spacing and contrast reflected selection. Font toggle exercised. | Keyboard and computed CSS | PASS |
| READ | High-contrast reading view | Adjust preview | Size, spacing and contrast reflected selection. Font toggle exercised. | Keyboard and computed CSS | PASS |
| READ | Use simple sans-serif font | Adjust preview | Size, spacing and contrast reflected selection. Font toggle exercised. | Keyboard and computed CSS | PASS |
| Shared speech | Playback through device speakers | Hear language, volume and pronunciation | Synthetic speech checks and real audio bytes cannot establish audibility | Physical output | BLOCKED |
| Accessibility | Screen reader announcement sequence | Confirm spoken focus, labels and results with assistive technology | Accessibility tree, keyboard and axe inspected. No end-to-end screen reader session. | Manual assistive technology | BLOCKED |
| LIFELINE | SOS | Open and close the emergency dialog | Opened and closed through keyboard, card and trigger. Closed alarm stopped. | Test mode only | PASS |
| LIFELINE | Close SOS panel | Open and close the emergency dialog | Opened and closed through keyboard, card and trigger. Closed alarm stopped. | Test mode only | PASS |
| LIFELINE | Call 112 | Offer phone dialer | tel link inspected only. Never dialed. | No emergency action authorized | BLOCKED |
| LIFELINE | Add my location | Append location after permission | Appended simulated 0,0 location to draft only | Mock geolocation | PASS |
| LIFELINE | Trusted contact and Open SMS app | Validate destination | Invalid number rejected before dispatch | Isolated browser | PASS |
| LIFELINE | Share alert | Open device share with reviewed message | Simulated cancellation displayed. No share left the browser. | Share double | PASS |
| LIFELINE | Copy message | Copy current emergency draft | Clipboard double contained test coordinates | Simulated clipboard | PASS |
| LIFELINE | Ask SENSE | Require explicit SMS confirmation and support cancellation | Cancel made no POST. Confirm made one intercepted POST. Queued and carrier-delivered messages were distinguished. | Simulated gateway and backend provider double | PASS |
| LIFELINE | Start SENSE listening | Manage SOS voice input | Observed start and stop | Recognition double | PASS |
| LIFELINE | Stop listening | Manage SOS voice input | Observed start and stop | Recognition double | PASS |
| LIFELINE | Show emergency text | Display local draft at large size | Displayed entered text offline | Browser offline | PASS |
| LIFELINE | Play local alarm | Start local audio and allow cancellation | Test oscillator state changed and stopped on button and Escape. Nothing sounded. | Fake AudioContext | PASS |
| LIFELINE | Stop alarm | Start local audio and allow cancellation | Test oscillator state changed and stopped on button and Escape. Nothing sounded. | Fake AudioContext | PASS |
| LIFELINE | Vibrate after alarm starts | Optional tactile cue | Physical vibration disabled during tests | Physical hardware | BLOCKED |
| LIFELINE | Read emergency guidance aloud | Use installed local voice or give fallback | Handler exercised in isolated browser. Sound not verified. | Simulated speech | PASS |
| LIFELINE | Open SMS app (offline draft) | Validate local draft recipient | Invalid input rejected | Browser offline | PASS |
| LIFELINE | SMS composer and carrier delivery (live) | Verify app launch and receipt | No real contact, call, SMS or delivery attempted | No authorized test recipient | BLOCKED |
| LIFELINE | Copy message (offline) | Copy current draft | Stub captured exact test string | Simulated clipboard | PASS |
| LIFELINE | Keep pending draft for 30 min | Store only with consent and clear unsent draft | Confirmed save and clear, no automatic transmission | Isolated browser storage | PASS |
| LIFELINE | Clear pending draft | Store only with consent and clear unsent draft | Confirmed save and clear, no automatic transmission | Isolated browser storage | PASS |
| LIFELINE | Open local SOS controls | Toggle LAN requester | Frame opened and closed against a test host | Simulated LAN | PASS |
| LIFELINE | Close local SOS controls | Toggle LAN requester | Frame opened and closed against a test host | Simulated LAN | PASS |
| LIFELINE | Local network broadcast | Verify peer acknowledgement | No live network alert sent | External peer | BLOCKED |
| LIFELINE | Open and cache the offline emergency page | Keep cards usable without network | Real service worker cached 18 audio files and supported offline reload | Edge offline | PASS |
| Offline | English card 1 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | English card 2 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | English card 3 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | English card 4 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | English card 5 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | English card 6 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 1 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 2 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 3 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 4 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 5 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Bengali card 6 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 1 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 2 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 3 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 4 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 5 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Hindi card 6 | Copy selected localized card | Editor matched clicked card | Real browser offline | PASS |
| Offline | Show large text | Show current phrase | Verified first card for each language | Browser offline | PASS |
| Offline | Play message audio | Play bundled clip | Playback ended for one real MP3 per language. Speaker output not confirmed. | Browser media events | PASS |
| Offline | Save selected preferences on this device | Store and remove preferences | Storage key present and then absent | Browser storage | PASS |
| Offline | Clear offline preferences | Store and remove preferences | Storage key present and then absent | Browser storage | PASS |
| BRIDGE | I approve showing this text as a QR code | Gate local rendering | Disabled until consent. Edits revoked approval and removed code. | Keyboard | PASS |
| BRIDGE | Show QR code | Encode only reviewed plain text | Decoded QR exactly matched approved preference. No profile import or remote QR service. | Local QR encoder and OpenCV decoder | PASS |
| BRIDGE | Clear and close | Remove note and QR | Reopened blank. Escape restored focus. | Browser | PASS |
| Adapt | Save preferences with Geniffy | Submit selected settings | Exact language, size, method and notes payload verified | Test API | PASS |
| Adapt | High contrast | Change local presentation | Body contrast flag changed. WebGL canvas removed with motion preference. | Browser | PASS |
| Adapt | Reduce animations | Change local presentation | Body contrast flag changed. WebGL canvas removed with motion preference. | Browser | PASS |
| Insight | Explore reports | Navigate to reports | Opened report tools in current page | Browser | PASS |
| Insight | Recent report summary | Inspect details | Expanded private report and same-category count | Fixture records | PASS |
| Insight | Save a private report | Post approved report and refresh | Recorded test-only POST and reload | Test API | PASS |
| Insight | Refresh evidence | Post approved report and refresh | Recorded test-only POST and reload | Test API | PASS |
| Memory | Retrieve from Geniffy | Show account briefing | Mocked briefing reached memory panel | Test API | PASS |
| Memory | Continue in Voice | Open editor | Returned to Voice route | Browser | PASS |
| Memory | Forget my saved memory | Require confirmation before erasure | Cancellation made no write. Confirmed DELETE intercepted and fake record cleared. | Mocked isolated account | PASS |
| Relay | Connect Relay | Validate private requester link | Invalid input rejected. Local fixture iframe opened for test link. | Simulated Relay | PASS |
| Relay | Copy community link | Copy configured invitation | Clipboard handler changed label. No invitation sent. | Clipboard double | PASS |
| Relay | Live external session | Verify peer-side workflow | No real requester credentials or external contact used | External service | BLOCKED |
| NEXUS | Ask NEXUS | Open and dismiss assistant | Opened and closed dialog | Browser | PASS |
| NEXUS | Close NEXUS | Open and dismiss assistant | Opened and closed dialog | Browser | PASS |
| NEXUS | Analyze request | Require Relay session and display preview | Missing session reported. Test preview rendered when authorized. | Simulated Relay | PASS |
| NEXUS | Recall with Geniffy | Offer draft for review | Fixture preference populated draft without sending | Test API | PASS |
| NEXUS | Review draft in RELAY | Route into Relay with acknowledgement | Verified action and nonce-based reply in test frame | Simulated Relay | PASS |
| NEXUS | Open Access Pass | Route into Relay with acknowledgement | Verified action and nonce-based reply in test frame | Simulated Relay | PASS |
| Shared speech | Installed device voices | Speak text via Web Speech synthesis | Edge reported synthesis-failed inside the sandbox. The English UNVOX playback completed outside it. No Bengali device voice was listed. | Native Edge speech API, English | PASS |
| Shared speech | Neural speech opt-in | Play text using the selected language with consent | Microsoft returned 12,384 bytes for English and 11,232 each for Hindi and Bengali. Edge played the three recorded responses to their end events. | Live speech provider, local browser replay | PASS |
| Voice composer | Use online neural speech | Submit only on explicit playback | Opt-in used the authenticated speech route. Stop ended playback. | Browser and audio fixture | PASS |
| VISION | Describe & Speak (automatic multilingual playback) | Speak the full generated result without pressing Repeat | English, Bengali and Hindi described the blue square and TRAIN 519. All three completed automatic playback. | Live Gemini, Microsoft neural speech and Edge playback events | PASS |
