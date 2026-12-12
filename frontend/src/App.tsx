import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {motion, MotionConfig, useReducedMotion} from 'motion/react';
import {ArrowUpRight, ArrowDown, AudioLines, Accessibility, Network, Fingerprint, LogOut, Mic, MicOff, ArrowRight, Check, X, Hand, ShieldCheck} from 'lucide-react';
import Scene from './Scene';
import Communication from './Communication';
import IncidentNetwork, {type Incident} from './IncidentNetwork';
import {useMicrophone} from './useMicrophone';

type Tab = 'voice' | 'adapt' | 'insight' | 'memory';
const sections = [ ['voice', 'Voice', AudioLines], ['adapt', 'Adapt', Accessibility], ['insight', 'Insight', Network], ['memory', 'Memory', Fingerprint] ] as const;

export default function App() {
 const [token,setToken] = useState(() => sessionStorage.getItem('sentra_token') || '');
 const [username,setUsername] = useState(() => sessionStorage.getItem('sentra_user') || '');
 const [login,setLogin] = useState(true), [userEntry,setUserEntry] = useState(''), [password,setPassword] = useState('');
 const [tab,setTab] = useState<Tab>('voice'), [busy,setBusy] = useState(false), [notice,setNotice] = useState('');
 const [message,setMessage] = useState(''), [briefing,setBriefing] = useState(''), [sourceId,setSourceId] = useState(''), [retrieved,setRetrieved] = useState('');
 const [cue,setCue] = useState('My accessibility preferences, communication methods and prior difficulties');
 const [language,setLanguage] = useState('English'), [size,setSize] = useState('normal'), [method,setMethod] = useState('symbol cards'), [notes,setNotes] = useState('');
 const [contrast,setContrast] = useState(false), [reduce,setReduce] = useState(false);
 const systemReduced = useReducedMotion(); const reduced = Boolean(systemReduced || reduce);
 const [category,setCategory] = useState('Missing ramp'), [location,setLocation] = useState(''), [description,setDescription] = useState('');
 const [incidents,setIncidents] = useState<Incident[]>([]), [loaded,setLoaded] = useState(false);
 const [patterns,setPatterns] = useState<{category:string;location:string;count:number}[]>([]);
 const [memoryStage,setMemoryStage] = useState<'save'|'recall'|'control'>('recall');
 const heading = useRef<HTMLHeadingElement>(null);
 const mic = useMicrophone();
 const operation = useRef(false);
 const session = useRef(0);

 async function api(path:string, options:RequestInit = {}) {
  const response = await fetch('/api' + path, {...options, headers:{'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {}), ...options.headers}});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
   if (response.status === 401 && token) logout();
   throw new Error(typeof data.detail === 'string' ? data.detail : `Request failed (${response.status}). Please check your input and try again.`);
  }
  return data;
 }
 async function task(fn:() => Promise<void>) {
  if (operation.current) return;
  operation.current = true; setBusy(true); setNotice('');
  try {await fn();} catch (error) {setNotice(error instanceof Error ? error.message : 'Something went wrong. Please try again.');}
  finally {operation.current = false; setBusy(false);}
 }
 function logout() {
  session.current++;
  sessionStorage.removeItem('sentra_token'); sessionStorage.removeItem('sentra_user');
  setToken(''); setUsername(''); setBriefing(''); setSourceId(''); setRetrieved(''); setIncidents([]); setPatterns([]); setLoaded(false);
  setCue('My accessibility preferences, communication methods and prior difficulties'); setUserEntry(''); setPassword(''); setMemoryStage('recall'); setMessage(''); setNotes(''); setDescription(''); setLocation(''); setLanguage('English'); setSize('normal'); setMethod('symbol cards');
  mic.stop(); window.speechSynthesis?.cancel(); setNotice('Signed out. Sign in again to retrieve your memory.');
 }
 useEffect(() => () => window.speechSynthesis?.cancel(), []);
 async function auth() {
  await task(async () => {
   const result = await api(login ? '/auth/login' : '/auth/signup', {method:'POST',body:JSON.stringify({username:userEntry,password})});
   setToken(result.token); setUsername(result.username); setPassword('');
   sessionStorage.setItem('sentra_token',result.token); sessionStorage.setItem('sentra_user',result.username);
   setTab('voice'); setNotice('Your private space is ready.');
   requestAnimationFrame(() => { window.scrollTo(0,0); heading.current?.focus(); });
  });
 }
 async function recall() {
  await task(async () => {
   const current = session.current; const result = await api('/memory?cue=' + encodeURIComponent(cue));
   if (current !== session.current) return;
   setBriefing(result.briefing); setRetrieved(new Date().toLocaleTimeString());
   setNotice('Retrieved from your personal Geniffy space.');
  });
 }
 async function rememberMessage() {
  await task(async () => {
   const result = await api('/communicate',{method:'POST',body:JSON.stringify({text:message})});
   setBriefing(result.memory_briefing); setSourceId(result.source_id); setRetrieved(new Date().toLocaleTimeString());
   setNotice('Your confirmed words were saved to Geniffy. Learning may take a moment.');
  });
 }
 function speak() {
  if (!('speechSynthesis' in window)) {setNotice('Speech output is unavailable in this browser. Your message is still readable below.'); return;}
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = language === 'Bengali' ? 'bn-IN' : language === 'Hindi' ? 'hi-IN' : 'en-IN';
  utterance.onerror = event => {if (event.error !== 'interrupted' && event.error !== 'canceled') setNotice('Speech output could not play. Your message remains available as text.');};
  window.speechSynthesis.speak(utterance);
 }
 async function savePrefs() {
  await task(async () => {
   const result = await api('/preferences',{method:'POST',body:JSON.stringify({language,text_size:size,communication:method,notes})});
   setSourceId(result.source_id); setNotice('Language, text size, communication method and notes saved to Geniffy. Contrast and motion are session controls.');
  });
 }
 async function loadInsights() {
  const current = session.current;
  const [a,b] = await Promise.all([api('/incidents'),api('/insights')]);
  if (current !== session.current) return;
  setIncidents(a.incidents); setPatterns(b.patterns); setLoaded(true);
 }
 async function report() {
  await task(async () => {
   const result = await api('/incidents',{method:'POST',body:JSON.stringify({category,location,description,share_anonymized:false})});
   setSourceId(result.source_id); setDescription(''); setNotice('Report saved privately. Community sharing is not enabled.');
   await loadInsights();
  });
 }
 async function forget() {
  if (!confirm('Permanently delete your Geniffy memories and all stored reports? Your account will remain. This cannot be undone.')) return;
  await task(async () => {await api('/memory',{method:'DELETE'}); setBriefing(''); setSourceId(''); setRetrieved(''); setIncidents([]); setPatterns([]); setLoaded(true); setNotice('Geniffy memory and local reports deleted. Your account remains.');});
 }
 function navigate(next:Tab) {
  mic.stop(); window.speechSynthesis?.cancel(); setTab(next);
  if (next === 'insight') void task(loadInsights);
  requestAnimationFrame(() => heading.current?.focus({preventScroll:true}));
 }
 const scale = size === 'extra-large' ? 1.25 : size === 'large' ? 1.125 : 1;
 const style = {'--text-scale':scale} as CSSProperties;

 return <MotionConfig reducedMotion={reduced ? 'always' : 'never'}><div className={`unvox ${contrast ? 'high-contrast' : ''} ${reduced ? 'reduced' : ''}`} style={style}>
  <a className="skip" href={token ? '#workspace' : '#begin'}>Skip to {token ? 'workspace' : 'sign in'}</a>
  <header className="masthead"><a className="wordmark" href="#" aria-label="UNVOX home">UNV<span>O</span>X<span className="brand-star">✳</span></a><span className="masthead-note">HUMAN EXPRESSION,<br/>WITHOUT LIMITS.</span>
   {token ? <div className="account"><span>{username}<small>PRIVATE SPACE</small></span><button className="icon-button" aria-label="Sign out" disabled={busy} onClick={logout}><LogOut size={19}/></button></div> : <a className="entry-link" href="#begin">Your space <ArrowUpRight size={18}/></a>}
  </header>
  {!token ? <main>
   <section className="hero" aria-labelledby="hero-title"><div className="hero-meta"><span className="eyebrow">01 / A MORE HUMAN INTERNET</span><button className="quiet" aria-pressed={reduced} disabled={Boolean(systemReduced)} onClick={() => setReduce(!reduce)}>{systemReduced ? 'Device motion setting' : reduce ? 'Resume motion' : 'Pause motion'}</button></div>
    <div className="hero-art"><Scene reduced={reduced}/></div>
    <div className="hero-copy"><motion.h1 id="hero-title" initial={reduced ? false : {opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.8}}>Beyond<br/>words.<br/><span>Into <em>being.</em></span></motion.h1><p>A voice that takes your shape.<br/>A world that learns to listen.</p><a className="primary hero-cta" href="#begin" onPointerMove={event => {
      if (reduced || event.pointerType !== 'mouse') return;
      const bounds = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty('--pull-x', `${(event.clientX - bounds.left - bounds.width / 2) * .045}px`);
      event.currentTarget.style.setProperty('--pull-y', `${(event.clientY - bounds.top - bounds.height / 2) * .1}px`);
    }} onPointerLeave={event => {event.currentTarget.style.setProperty('--pull-x', '0px');event.currentTarget.style.setProperty('--pull-y', '0px');}}>Find your expression <ArrowUpRight size={20}/></a></div>
    <div className="specimen-label"><span className="tiny-cross">+</span> FIG. 001 / THE RESONANCE MEMBRANE<br/><span>MOVE YOUR POINTER. SEE IT RESPOND.</span></div>
    <div className="hero-bottom"><span>ASSISTIVE BY DESIGN. HUMAN BY NATURE.</span><a href="#possibilities">Explore the organism <ArrowDown size={15}/></a><span>STUDIO1 / 2026</span></div>
   </section>
   <section className="manifesto" id="possibilities"><span className="eyebrow">DIFFERENT WAYS. EQUAL POSSIBILITIES.</span><h2>You shouldn't have to<br/><em>fit the interface.</em></h2><div className="manifesto-bottom"><p>Words, symbols, sound, silence. There is no single way to be heard. UNVOX brings expression, access and lived experience into one personal space.</p><span className="oversized-star" aria-hidden="true">✳</span></div>
    <div className="chapter-list">{sections.map(([id,label,Icon],i) => <a href="#begin" key={id}><span>0{i+1}</span><Icon size={24}/><h3>{label}</h3><p>{['Make yourself heard, in your own way.','Let the interface meet you where you are.','Give everyday barriers a visible shape.','Carry your context into the next conversation.'][i]}</p><ArrowUpRight/></a>)}</div>
   </section>
   <section className="begin" id="begin"><div><span className="eyebrow">YOUR CONTEXT. YOUR CONTINUITY.</span><h2>Start with<br/><em>you.</em></h2><p>A private space for your words and experiences.<br/>Return with the same account to recall your Geniffy memory.</p><div className="privacy-line"><ShieldCheck size={18}/> Only the words you confirm are saved.</div></div><form onSubmit={e => {e.preventDefault(); void auth();}} aria-label={login ? 'Sign in' : 'Create account'}><span className="eyebrow">UNVOX / PERSONAL SPACE</span><h3>{login ? 'Welcome back.' : 'Make room for yourself.'}</h3><label>Username<input autoComplete="username" required minLength={3} maxLength={48} pattern="[A-Za-z0-9_-]+" value={userEntry} onChange={e=>setUserEntry(e.target.value)} aria-describedby="username-help"/></label><small id="username-help">3–48 letters, numbers, underscores or hyphens.</small><label>Password<input autoComplete={login ? 'current-password' : 'new-password'} type="password" required minLength={8} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary" disabled={busy}>{busy ? 'Opening your space…' : login ? 'Sign in' : 'Create private space'}<ArrowRight size={18}/></button><button className="quiet switch-auth" type="button" onClick={()=>{setLogin(!login);setNotice('');}}>{login ? 'New here? Create an account' : 'Already have an account? Sign in'}</button></form></section>
  </main> : <main id="workspace" className={`workspace input-${method.replaceAll(' ','-')}`}>
   <nav className="workspace-nav" aria-label="UNVOX experiences">{sections.map(([id,label,Icon],i)=><button key={id} aria-current={tab===id ? 'page' : undefined} onClick={()=>navigate(id)} disabled={busy}><span>0{i+1}</span><Icon size={18}/>{label}<ArrowUpRight size={16}/></button>)}</nav>
   <motion.section key={tab} className="experience" initial={reduced ? false : {opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.35}} aria-busy={busy}>
    <div className="experience-heading"><span className="eyebrow">UNVOX / {tab.toUpperCase()}</span><h1 ref={heading} tabIndex={-1}>{tab==='voice' ? <>Expression has<br/><em>many forms.</em></> : tab==='adapt' ? <>Your rhythm.<br/><em>Your interface.</em></> : tab==='insight' ? <>Seen together.<br/><em>Understood better.</em></> : <>You are more than<br/><em>one conversation.</em></>}</h1><p>{tab==='voice' ? 'Choose a phrase. Write a thought. Let it be heard.' : tab==='adapt' ? 'Change the space around you. Every adjustment is visible, immediately.' : tab==='insight' ? 'A map of the barriers you encounter. Connections reveal shared details, not causes.' : 'Retrieve your context from Geniffy. Keep the thread, even when you start again.'}</p></div>
    {tab==='voice' && <div className="voice-layout"><div className="voice-instrument"><Scene reduced={reduced} level={mic.level} intent={Math.min(1,message.length/120)}/><div className="instrument-caption"><span className="eyebrow">{mic.state==='on' ? 'LIVE MICROPHONE / ON DEVICE' : reduced ? 'RESONANCE / STILL FORM' : 'RESONANCE / AMBIENT MOTION'}</span><p>{mic.state==='on' ? 'The membrane responds to your microphone signal.' : 'Enable your microphone to see your sound take shape.'}</p><button className={mic.state==='on' ? 'secondary listening' : 'secondary'} onClick={()=>mic.state==='on' || mic.state==='requesting' ? mic.stop() : void mic.start()}>{mic.state==='on' ? <MicOff size={18}/> : <Mic size={18}/>} {mic.state==='requesting' ? 'Requesting permission…' : mic.state==='on' ? 'Stop microphone' : 'Enable microphone'}</button><p className="fine-print">Audio is not recorded, uploaded or transcribed.{reduced && ' The visual is static while reduced motion is active.'}</p>{mic.error && <p role="alert">{mic.error}</p>}</div></div>
     <Communication message={message} method={method} busy={busy} onChange={setMessage} onSpeak={speak} onRemember={()=>void rememberMessage()}/></div>}
    {tab==='adapt' && <div className="adapt-layout"><form onSubmit={e=>{e.preventDefault();void savePrefs();}}><div className="control-row"><label htmlFor="font-size">01 / Type scale</label><select id="font-size" value={size} onChange={e=>setSize(e.target.value)}><option value="normal">100% / Standard</option><option value="large">112.5% / Large</option><option value="extra-large">125% / Extra large</option></select></div><div className="control-row"><span>02 / High contrast</span><button className="toggle" type="button" aria-label={`High contrast ${contrast ? "On" : "Off"}`} aria-pressed={contrast} onClick={()=>setContrast(!contrast)}>{contrast ? 'On' : 'Off'}<span/></button></div><div className="control-row"><span>03 / Reduced motion</span><button className="toggle" type="button" aria-label={`Reduced motion ${reduced ? "On" : "Off"}`} aria-pressed={reduced} disabled={Boolean(systemReduced)} onClick={()=>setReduce(!reduce)}>{reduced ? 'On' : 'Off'}<span/></button></div>{systemReduced && <p className="fine-print">Your device's reduced-motion setting is respected.</p>}<label>04 / Preferred input<select value={method} onChange={e=>setMethod(e.target.value)}><option>symbol cards</option><option>typed text</option><option>speech output</option></select></label><label>05 / Speech language<select value={language} onChange={e=>setLanguage(e.target.value)}><option>English</option><option>Bengali</option><option>Hindi</option></select></label><label>Additional needs<textarea rows={2} maxLength={600} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Only share what you want remembered"/></label><button className="primary" disabled={busy}><Fingerprint size={18}/> Save preferences to Geniffy</button><p className="fine-print">Language, type scale, input preference and notes are saved. Contrast and motion apply in this session. Recalled preferences can be reviewed in Memory; automatic restoration is not supported yet.</p></form><motion.div layout={!reduced} className="adapt-specimen"><span className="eyebrow">LIVE / YOUR SPACE TAKES SHAPE</span><div className="type-specimen"><span>Aa</span><i aria-hidden="true">✳</i></div><h2>Room to<br/><em>be yourself.</em></h2><p>This text follows your selected scale. Voice will prioritize {method === 'typed text' ? 'your text editor' : method === 'speech output' ? 'speech controls' : 'the phrase board'}.</p><div className="preview-phrases"><span><Hand size={24}/></span><p>I need assistance</p><Check size={20}/></div><span className="specimen-foot">{Math.round(scale*100)}% TYPE / {contrast ? 'HIGH' : 'STANDARD'} CONTRAST / {reduced ? 'STILL' : 'FLUID'}</span></motion.div></div>}
    {tab==='insight' && <><div className="scope-note"><span className="status-dot"/> YOUR PRIVATE REPORTS <span>Community aggregation is not enabled in this version.</span></div><div className="insight-layout"><div>{loaded ? <IncidentNetwork incidents={incidents}/> : <div className="empty-network"><h2>{busy ? 'Retrieving your reports…' : 'Reports have not loaded.'}</h2><p>Use refresh to try again.</p></div>}<button className="secondary" disabled={busy} onClick={()=>void task(loadInsights)}>Refresh reports</button>{patterns.length>0 && <details className="recurrence"><summary>Recurrence by category and location</summary>{patterns.map((pattern,i)=><p key={i}>{pattern.category} · {pattern.location} <strong>{pattern.count} report{pattern.count===1?'':'s'}</strong></p>)}</details>}</div><form className="report-form" onSubmit={e=>{e.preventDefault();void report();}}><span className="eyebrow">ADD YOUR EXPERIENCE</span><h2>Make a barrier<br/><em>visible.</em></h2><label>Barrier type<select value={category} onChange={e=>setCategory(e.target.value)}>{['Missing ramp','Blocked sidewalk','Broken lift','Unsafe crossing','Other barrier'].map(item=><option key={item}>{item}</option>)}</select></label><label>Location<input required minLength={3} maxLength={120} value={location} onChange={e=>setLocation(e.target.value)} placeholder="Building or neighbourhood"/></label><label>What happened?<textarea required minLength={8} maxLength={1200} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describe what you encountered."/></label><button className="primary" disabled={busy}>Save private report <ArrowUpRight size={18}/></button></form></div></>}
    {tab==='memory' && <div className="memory-layout"><div className="memory-thread" aria-label="Memory lifecycle">{(['save','recall','control'] as const).map((stage,i)=><button key={stage} className={memoryStage===stage?'active':''} aria-pressed={memoryStage===stage} onClick={()=>setMemoryStage(stage)}><span className="thread-node">0{i+1}</span><span><strong>{['Leave a trace','Pick up the thread','Keep control'][i]}</strong><small>{['Your confirmed words','Retrieval across sessions','Your data, your choice'][i]}</small></span><ArrowUpRight size={18}/></button>)}<p>{memoryStage==='save' ? 'Confirm a message in Voice, save preferences in Adapt or record a report in Insight. Each successful write returns its actual Geniffy source ID.' : memoryStage==='recall' ? 'Sign in with the same account on your next visit and retrieve again. Geniffy recalls your context from your private space.' : 'You can erase your Geniffy memory and local reports. Your sign-in account remains.'}</p><div className="source-receipt"><span className="eyebrow">LATEST WRITE / THIS SESSION</span><code>{sourceId || 'No source received yet.'}</code><small>{sourceId ? 'Source ID returned by the backend. Full source metadata is not available through this API.' : 'A successful save will show its real source ID here.'}</small></div></div><div className="memory-retrieval"><label>What would you like to recall?<textarea rows={2} maxLength={2000} value={cue} onChange={e=>setCue(e.target.value)}/></label><button className="primary" disabled={busy || !cue.trim()} onClick={()=>void recall()}><Fingerprint size={18}/>{busy ? 'Retrieving…' : 'Retrieve from Geniffy'}</button><div className="briefing-heading"><span className="eyebrow">RETURNED CONTEXT</span><small>{retrieved ? `Retrieved ${retrieved}` : 'Awaiting retrieval'}</small></div><div className="memory-output" aria-live="polite">{briefing || 'Your real briefing will appear here. Nothing has been filled in for you.'}</div><p className="fine-print">Newly saved information may take time to appear. Retrieval text is displayed as returned, never interpreted as instructions.</p><details className="danger-zone"><summary>Erase my memory and reports</summary><p>This permanently deletes your Geniffy memory and local reports. Your account remains active.</p><button className="danger" disabled={busy} onClick={()=>void forget()}>Forget my data</button></details></div></div>}
   </motion.section>
  </main>}
  <div className="notice-region" aria-live="polite" aria-atomic="true">{notice && <div className="notice"><span>{notice}</span><button aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={18}/></button></div>}</div>
  <footer><a className="wordmark" href="#">UNVOX<span className="brand-star">✳</span></a><span>DESIGNED AROUND HUMAN POSSIBILITY.</span><span>STUDIO1 BUILDATHON / 2026</span></footer>
 </div></MotionConfig>;
}
