/* UNVOX INTEGRATED REPAIR V1: one order, no competing placement */
(()=>{'use strict';let pending=false;function sync(){const hero=document.querySelector('section.landing');if(!hero)return;const p=hero.parentElement,suite=p?.querySelector('#uv-ability-suite');if(!suite)return;
 if(hero.nextElementSibling!==suite)hero.after(suite);
 const story=document.getElementById('uv-landing-story');if(story&&suite.nextElementSibling!==story)suite.after(story);
 suite.querySelectorAll('.uv-suite-card').forEach((card,i)=>{const number=String(i+1).padStart(2,'0');if(card.dataset.uvNumber!==number)card.dataset.uvNumber=number;});
 const bridge=[...suite.querySelectorAll('.uv-suite-card')].find(c=>c.querySelector('h3')?.textContent.trim()==='BRIDGE');
 if(bridge&&!bridge.querySelector('button,a')){const b=document.createElement('button');b.type='button';b.textContent='Open BRIDGE';b.onclick=()=>window.openUnvoxPassport(b);bridge.querySelector('small').textContent='Local, consent-controlled QR passport';bridge.append(b);}
}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});}new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});window.addEventListener('hashchange',schedule);schedule();})();