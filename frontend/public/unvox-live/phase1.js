/* UNVOX dashboard circular badge v2 */
;(() => {
  const id = 'uv-dashboard-badge-v2';
  if (document.getElementById(id)) return;
  const badge = new Image();
  badge.onload = () => {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      body button#uv-dashboard-button > span.uv-logo {
        background: transparent url("/unvox-live/unvox-circular-badge.png") center / contain no-repeat !important;
        border-radius: 50% !important;
        box-shadow: none !important;
        border-color: transparent !important;
      }
      body button#uv-dashboard-button > span.uv-logo::before,
      body button#uv-dashboard-button > span.uv-logo::after { content: none !important; }
    `;
    document.head.appendChild(style);
  };
  badge.src = '/unvox-live/unvox-circular-badge.png';
})();

/* UNVOX PHASE 1 */
(()=>{
'use strict';
const entries=[
['VISION','Visual intelligence','#65b5ff','<path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>','Phase 2 · Camera and reading assistance'],
['ECHO','Hearing assistance','#c2a1ff','<path d="M6 9a6 6 0 1 1 10 4.5c-2 1.8-3 2-3 5a3 3 0 0 1-6 0M9 9a3 3 0 1 1 5 2.5c-2 1-3 2-3 3"/>','Phase 2 · Captions and sound alerts'],
['SPEAK','Quick phrases and text to speech','#5ed7b3','<path d="M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.4-4.6a9 9 0 1 1 16.6-4.9Z"/>','Compose a message and hear it aloud'],
['MOTION','Motor accessibility','#ffba65','<path d="M6 12V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v8-3a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-3a7 7 0 0 1-6-3l-3-5a2 2 0 0 1 3-2l2 2"/>','Existing · Gesture composer; eye tracking planned','voice'],
['CLARITY','Cognitive assistance','#f4a1ca','<path d="M12 5a4 4 0 0 0-7-2 4 4 0 0 0-2 6 4 4 0 0 0 1 7 4 4 0 0 0 8 2V5Zm0 0a4 4 0 0 1 7-2 4 4 0 0 1 2 6 4 4 0 0 1-1 7 4 4 0 0 1-8 2M7 8v4m10-4v4"/>','Phase 2 · Guided, simplified interactions'],
['READ','Reading accessibility','#77d9df','<path d="M12 6C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v15"/>','Phase 2 · Reading and document assistance'],
['LIFELINE','Emergency assistance','#ff9183','<path d="M6 17v-6a6 6 0 0 1 12 0v6M4 17h16v4H4zM12 1v2M3 5l2 2m14 0 2-2"/>','Existing · SOS, location and local alerts','sos'],
['BRIDGE','Communication passport','#b6b0ff','<path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M9 10h.01M15 10h.01M9 15c2 2 4 2 6 0"/>','Phase 3 · Consent-controlled passport']
];
function mount(){
 const main=document.querySelector('main.shell')||document.querySelector('main');if(!main)return;
 if(!main.id)main.id='uv-phase1-main';
 let skip=document.querySelector('.uv-phase1-skip');if(!skip){skip=document.createElement('a');skip.className='uv-phase1-skip';skip.textContent='Skip to main content';document.body.prepend(skip);skip.addEventListener('click',e=>{e.preventDefault();const m=document.querySelector('main.shell')||document.querySelector('main');if(m){m.tabIndex=-1;m.focus();m.scrollIntoView({block:'start'});}});}skip.href='#'+main.id;
 const landing=main.querySelector('.landing');if(!landing||main.querySelector('#uv-ability-suite'))return;
 const section=document.createElement('section');section.id='uv-ability-suite';section.setAttribute('aria-labelledby','uv-suite-title');
 section.innerHTML='<div class="eyebrow">UNVOX / UNIVERSAL ACCESSIBILITY</div><h2 id="uv-suite-title">One platform. Every ability.</h2><p class="uv-suite-intro">Choose the support that works for you. Combine accessibility methods without losing your personal context.</p><div class="uv-suite-grid">'+entries.map(([n,d,c,icon,status,route])=>`<article class="uv-suite-card" style="--accent:${c}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><h3>${n}</h3><p>${d}</p><small>${status}</small>${route==='voice'?`<a href="#voice" aria-label="Open ${n} in Voice">Open ${n}</a>`:route==='sos'?'<button type="button" id="uv-suite-sos">Open SOS</button>':''}</article>`).join('')+'</div>';
 landing.after(section);section.querySelector('#uv-suite-sos').onclick=()=>{const b=document.querySelector('#unvox-sos-trigger');if(b){b.click();}else{const p=section.querySelector('#uv-suite-sos');p.textContent='Use the existing SOS control after entering UNVOX';}};
}
let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;mount();});}
new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});window.addEventListener('hashchange',schedule);schedule();
})();
