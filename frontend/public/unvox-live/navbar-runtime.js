/* UNVOX INTEGRATED REPAIR V1: real controls only; viewport coordinates */
(()=>{'use strict';
 const $=s=>document.querySelector(s);
 function set(el,rules){if(!el)return;for(const [k,v] of Object.entries(rules)){if(el.style.getPropertyValue(k)!==v||el.style.getPropertyPriority(k)!=='important')el.style.setProperty(k,v,'important');}}
 const base={position:'fixed',bottom:'auto',left:'auto',transform:'none',translate:'none',margin:'0px',visibility:'visible',opacity:'1','pointer-events':'auto','z-index':'90010'};
 function align(){
  const header=$('header.top'), account=header?.querySelector('.account'), logo=$('#uv-dashboard-button'), sense=$('#uv-companion'), trigger=$('#uv-hf-trigger'), sos=$('#unvox-sos-trigger');
  if(header)set(header,{position:'absolute',top:'0px',left:'0px',right:'0px',bottom:'auto',height:'0px','min-height':'0px',padding:'0px',margin:'0px',background:'transparent',border:'none','box-shadow':'none','backdrop-filter':'none',overflow:'visible',transform:'none','pointer-events':'none','z-index':'50000'});
  const width=document.documentElement.clientWidth, mobile=width<=650, gap=mobile?6:16, margin=mobile?10:28, top=mobile?12:25, slot=Math.max(0,Math.floor((width-2*margin-3*gap)/4));
  const controls=[logo,sense&&trigger?sense:null,sos,account];
  for(const el of controls){if(!el)continue;set(el,{...base,display:el===sense?'block':'inline-flex',top:top+'px',height:el===sense?'auto':'44px','min-height':el===sense?'0px':'44px',width:mobile?slot+'px':'max-content','max-width':mobile?slot+'px':'none','min-width':'0px','box-sizing':'border-box',overflow:el===sense?'visible':'hidden','align-items':'center','justify-content':'center',...(mobile?{padding:'0 4px'}:{})});}
  if(sense&&trigger)set(trigger,{position:'relative',inset:'auto',display:'inline-flex',visibility:'visible',opacity:'1','pointer-events':'auto',transform:'none',translate:'none',margin:'0px',width:mobile?'100%':'max-content','min-width':'0px','max-width':mobile?'100%':'none',height:'44px','min-height':'44px','align-items':'center','justify-content':'center','box-sizing':'border-box'});
  if(mobile){controls.forEach((el,i)=>{if(el)set(el,{left:(margin+i*(slot+gap))+'px',right:'auto'});});}
  else{if(logo)set(logo,{left:margin+'px',right:'auto'});let right=margin;for(const el of [account,sos,sense&&trigger?sense:null]){if(!el)continue;set(el,{left:'auto',right:right+'px'});right+=Math.ceil(el.getBoundingClientRect().width)+gap;}}
 }
 let pending=false;function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;align();});}
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});window.addEventListener('resize',schedule);window.addEventListener('load',schedule);window.addEventListener('hashchange',schedule);schedule();
})();