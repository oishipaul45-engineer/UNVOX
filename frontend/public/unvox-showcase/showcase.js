// Reference-faithful visual preview, deliberately separate from authenticated React application.
const screens = {
  landing: {image:'landing.png', hotspots:[
    {title:'Voice', x:59,y:3,w:8,h:9,to:'voice'}, {title:'Adapt',x:67,y:3,w:9,h:9,action:'adapt'},
    {title:'Insight',x:76,y:3,w:10,h:9,to:'insight'}, {title:'Memory',x:86,y:3,w:10,h:9,action:'memory'},
    {title:'Enter UNVOX',x:84,y:59,w:9,h:17,to:'voice'}]},
  voice: {image:'voice.png',hotspots:[
    {title:'Voice',x:60,y:2,w:9,h:11,to:'voice'}, {title:'Adapt',x:69,y:2,w:9,h:11,action:'adapt'},
    {title:'Insight',x:77,y:2,w:9,h:11,to:'insight'}, {title:'Memory',x:86,y:2,w:9,h:11,action:'memory'},
    {title:'Speak',x:75,y:22,w:23,h:11,action:'speak'}, {title:'Type',x:75,y:33,w:23,h:10,action:'type'},
    {title:'Use symbols',x:75,y:43,w:23,h:11,action:'symbols'}, {title:'Use gestures',x:75,y:53,w:23,h:11,action:'gestures'},
    {title:'Microphone',x:46,y:78,w:10,h:17,action:'speak'}]},
  insight: {image:'insight.png',hotspots:[
    {title:'Voice',x:33,y:2,w:8,h:10,to:'voice'}, {title:'Adapt',x:41,y:2,w:9,h:10,action:'adapt'},
    {title:'Insight',x:50,y:2,w:10,h:10,to:'insight'}, {title:'Memory',x:61,y:2,w:10,h:10,action:'memory'},
    {title:'Explore reports',x:77,y:72,w:20,h:9,action:'reports'}, {title:'Connected issues',x:27,y:17,w:44,h:65,action:'reports'}]}
};
const art=document.getElementById('art');
const hotspots=document.getElementById('hotspots');
const status=document.getElementById('status');
const panel=document.getElementById('panel');
const panelTitle=document.getElementById('panelTitle');
const panelDescription=document.getElementById('panelDescription');
const panelContent=document.getElementById('panelContent');
const panelLabel=document.getElementById('panelLabel');
let stream,ctx,analyser,raf;
const descriptions={
 adapt:['Human Protocol','The real app contains accessibility preferences. This design preview does not change or save any preference. Open the working app for Geniffy-backed preferences.'],
 memory:['Geniffy Memory','The real app retrieves and saves memories through FastAPI. This reference preview intentionally does not simulate Geniffy calls.'],
 reports:['Community Insight','The pictured counts and evidence are part of the reference artwork, not live incidents. Open the working app to see real reports.'],
 gestures:['Gesture input','Gesture recognition is planned; a trained model is not yet connected in this visual preview.']
};
function notify(message){status.textContent=message;status.classList.add('show');setTimeout(()=>status.classList.remove('show'),3800)}
function showPanel(title,description,content=''){panelLabel.textContent='UNVOX · DESIGN PREVIEW';panelTitle.textContent=title;panelDescription.textContent=description;panelContent.replaceChildren();if(content)panelContent.append(content);panel.showModal()}
function area(h){const button=document.createElement('button');button.className='hotspot '+(h.to?'nav':'');button.type='button';button.setAttribute('aria-label',h.title);button.title=h.title;Object.assign(button.style,{left:h.x+'%',top:h.y+'%',width:h.w+'%',height:h.h+'%'});button.addEventListener('click',()=>h.to?navigate(h.to):act(h.action));return button}
function navigate(page){if(!screens[page])return;history.replaceState({},'',`#${page}`);art.style.backgroundImage=`url(${screens[page].image})`;art.classList.remove('enter');void art.offsetWidth;art.classList.add('enter');hotspots.replaceChildren(...screens[page].hotspots.map(area));document.title='UNVOX — '+page[0].toUpperCase()+page.slice(1)+' Preview'}
function act(name){
 if(descriptions[name]){const [title,description]=descriptions[name];showPanel(title,description);return}
 if(name==='type'){const wrap=document.createElement('div'),ta=document.createElement('textarea'),btn=document.createElement('button');ta.placeholder='Type your message (preview only)';ta.setAttribute('aria-label','Your message');btn.className='action';btn.textContent='Speak message aloud';btn.onclick=()=>{const text=ta.value.trim();if(!text)return notify('Type a message first.');if(!('speechSynthesis'in window))return notify('Speech synthesis unavailable here.');speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text));};wrap.append(ta,btn);showPanel('Type your message','Compose a message, then use your browser’s text-to-speech. This preview does not store text.',wrap);return}
 if(name==='symbols'){const wrap=document.createElement('div');wrap.className='symbols';['I need help','Please wait','Thank you','I need accessible entry','Can you repeat?'].forEach(s=>{const b=document.createElement('button');b.textContent=s;b.onclick=()=>{if('speechSynthesis'in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(s))}notify('Phrase selected: '+s)};wrap.append(b)});showPanel('Visual expressions','Select a sample phrase. Nothing here is saved to memory.',wrap);return}
 if(name==='speak') microphone();
}
async function microphone(){
 if(stream){stopMic();notify('Microphone stopped');return}
 if(!navigator.mediaDevices?.getUserMedia){notify('Microphone requires localhost or HTTPS.');return}
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true});ctx=new AudioContext();const src=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=256;src.connect(analyser);const data=new Uint8Array(analyser.frequencyBinCount);
 const update=()=>{analyser.getByteFrequencyData(data);const energy=data.reduce((a,b)=>a+b,0)/data.length;art.style.filter=`brightness(${1+Math.min(.18,energy/600)})`;raf=requestAnimationFrame(update)};update();notify('Mic active: artwork brightness responds to sound. No recording or transmission. Click Speak again to stop.');
 }catch{notify('Microphone permission not granted.')}
}
function stopMic(){cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;ctx?.close();ctx=null;art.style.filter=''}
window.addEventListener('pagehide',stopMic);window.addEventListener('hashchange',()=>navigate(location.hash.replace('#','')||'landing'));
navigate(screens[location.hash.slice(1)]?location.hash.slice(1):'landing');
