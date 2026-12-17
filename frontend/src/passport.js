// No profile reads or uploads. The only QR payload is the reviewed plain text.
export function openPassport(trigger) {
  const dialog=document.createElement('dialog');
  dialog.className='panel';
  dialog.style.cssText='width:min(92vw,510px);max-height:85dvh;overflow:auto;color:#fff;background:#102b2b;border:1px solid #b6b0ff;border-radius:18px;padding:24px';
  dialog.setAttribute('aria-labelledby','passport-title');
  dialog.innerHTML=`<h2 id="passport-title">BRIDGE</h2>
    <label for="passport-note">My communication preferences</label>
    <textarea id="passport-note" class="control" rows="5" maxlength="300" placeholder="For example, please write down questions."></textarea>
    <p>Only the text above will be encoded locally. Anyone who sees the code can copy it. Avoid private details.</p>
    <label><input type="checkbox" id="passport-allow"> I approve showing this text as a QR code.</label>
    <div class="row"><button class="pill primary" id="passport-create" disabled>Show QR code</button>
    <button class="pill" id="passport-close">Clear and close</button></div>
    <p role="status"></p><div id="passport-code"></div>`;
  document.body.append(dialog);
  const get=id=>dialog.querySelector('#passport-'+id);
  const note=get('note'),allow=get('allow'),code=get('code'),create=get('create'),status=dialog.querySelector('[role=status]');
  let revision=0;
  function invalidate(){
    revision++;
    code.replaceChildren();
    status.textContent='';
    create.disabled=!allow.checked||!note.value.trim();
  }
  note.oninput=()=>{allow.checked=false;invalidate();};
  allow.onchange=invalidate;
  create.onclick=async()=>{
    if(!allow.checked||!note.value.trim())return;
    const version=++revision;
    try{
      const QR=await import('qrcode');
      const canvas=document.createElement('canvas');
      await QR.toCanvas(canvas,note.value.trim(),{width:480,margin:4});
      if(version!==revision||!dialog.open)return;
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label','QR code for the approved communication preferences above');
      canvas.style.cssText='display:block;max-width:100%;height:auto;margin:auto';
      code.replaceChildren(canvas);
      status.textContent='Code visible. No data was uploaded.';
    }catch{if(version===revision)status.textContent='Could not generate the code. Show your written preferences instead.';}
  };
  const clear=()=>{dialog.close();dialog.remove();trigger.focus();};
  get('close').onclick=clear;
  dialog.oncancel=clear;
  window.addEventListener('pagehide',clear,{once:true,signal:removeOnClose(dialog)});
  dialog.showModal();
}
function removeOnClose(dialog){
  const controller=new AbortController();
  dialog.addEventListener('close',()=>controller.abort(),{once:true});
  return controller.signal;
}