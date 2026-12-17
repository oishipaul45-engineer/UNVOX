import {readFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.setTimeout(85000);
async function start(page:Page) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    sessionStorage.setItem('sentra_token','fixture');
    sessionStorage.setItem('sentra_user','test');
    const w=window as any;
    w.spoken=[];
    speechSynthesis.speak=u=>{w.spoken.push([u.lang,u.text]);setTimeout(()=>u.onend?.(new Event('end') as any),10)};
    w.SpeechRecognition=class {
      start(){w.listener=this;this.onstart?.()}
      abort(){w.listener=null;this.onend?.()}
      onend?:()=>void;onstart?:()=>void;
    };
    w.TextDetector=undefined;
  });
  await page.route('**/api/**',r=>r.fulfill({status:503,json:{detail:'Test service unavailable'}}));
  await page.goto('/',{waitUntil:'domcontentloaded'});
}
async function fakeCamera(page:Page) {
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const c=document.createElement('canvas');
      c.width=c.height=120;
      const stream=c.captureStream(12);
      (window as any).videoTrack=stream.getVideoTracks()[0];
      const timer=setInterval(()=>{
        if(!stream.active)return clearInterval(timer);
        c.getContext('2d')!.fillRect(1,1,110,110);
      },70);
      return stream;
    };
  });
}
test('VISION capture, Gemini payloads, SENSE, playback and consent',async({page})=>{
  await fakeCamera(page);
  await start(page);
  const requests:any[]=[];
  await page.route('**/api/unvox/vision',async r=>{
    const body=r.request().postDataJSON();
    requests.push(body);
    await r.fulfill({json:{text:'fixture '+body.mode}});
  });
  const click=(name:string)=>page.locator('#uv2-'+name).click();
  await page.locator('[data-uv2-link=vision]').click();
  await click('camera-start');
  await click('camera-stop');
  await click('camera-start');
  await click('capture');
  await expect(page.locator('#uv2-file-info')).toContainText('Camera photo');
  expect(await page.evaluate(()=>(window as any).videoTrack.readyState)).toBe('ended');
  await click('describe');
  expect(requests).toHaveLength(0);
  await page.locator('#uv2-consent').check();
  await click('describe');
  await expect(page.locator('#uv2-visiontext')).toHaveValue('fixture describe');
  expect(Buffer.from(requests[0].image,'base64').subarray(0,3).toString('hex')).toBe('ffd8ff');
  expect(requests[0].consent).toBe(true);
  await expect.poll(()=>page.evaluate(()=>(window as any).spoken.at(-1)[1])).toContain('fixture describe');
  await page.locator('#uv2-question').fill('How many objects?');
  await click('ask');
  await expect(page.locator('#uv2-visiontext')).toHaveValue('fixture question');
  await page.locator('#uv-hf-trigger').click();
  for(const [text,mode] of [['Describe this image.','describe'],['What is in this picture?','describe'],['Read the text in this photo.','ocr'],['Tell me what is on the table.','question'],['Repeat the description.','repeat']]){
    const count=requests.length;
    const field=page.locator('#uv-hf-conversation-input');
    await field.fill(text);
    await field.press('Enter');
    if(mode==='repeat'){
      await expect.poll(()=>page.evaluate(()=>(window as any).spoken.at(-1)[1])).toBe('fixture describe');
      expect(requests).toHaveLength(count);
    }else{
      await expect.poll(()=>requests.length).toBe(count+1);
      expect(requests.at(-1).mode).toBe(mode);
      await expect(page.locator('#uv2-visiontext')).toHaveValue('fixture '+mode);
    }
  }
  await page.locator('#uv-hf-trigger').click();
  for(const lang of ['hi-IN','bn-IN']){
    await page.locator('#uv2-lang').selectOption(lang);
    await click('describe');
    await expect.poll(()=>requests.at(-1).language).toBe(lang);
  }
  let neural=false;
  await page.route('**/api/sense/bengali-speech',r=>{neural=r.request().postDataJSON().consent;return r.fulfill({status:503})});
  await page.locator('#uv2-neural').check();
  await click('say');
  await expect.poll(()=>neural).toBe(true);
  await click('stop');
  await expect(page.locator('#uv2-feedback')).toHaveText('Stopped.');
  await page.locator('#uv2-image').setInputFiles('../tests/vision_samples/circle.jpg');
  await expect(page.locator('#uv2-consent')).not.toBeChecked();
  await expect(page.locator('#uv2-visiontext')).toHaveValue('');
});

test('offline, denied permissions and failed AI produce no invented answer',async({page,context})=>{
  await start(page);
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}});
  await page.locator('[data-uv2-link=vision]').click();
  await page.locator('#uv2-camera-start').click();
  await expect(page.locator('#uv2-feedback')).toContainText('denied');
  await page.locator('#uv2-image').setInputFiles('../tests/vision_samples/square.jpg');
  await page.locator('#uv2-consent').check();
  await page.locator('#uv2-describe').click();
  await expect(page.locator('#uv2-feedback')).toContainText('unavailable');
  await context.setOffline(true);
  await page.locator('#uv2-ocr').click();
  await expect(page.locator('#uv2-feedback')).toContainText('Offline');
  await expect(page.locator('#uv2-visiontext')).toHaveValue('');
  await page.locator('[data-uv2-open=echo]').click();
  await page.locator('#uv2-monitor').click();
  await expect(page.locator('#uv2-status')).toContainText('Microphone unavailable');
  await page.locator('#uv2-captions').fill('Offline note');
  await page.locator('#uv2-to-voice').click();
  await expect(page.locator('#uv2-draft')).toHaveValue('Offline note');
});

test('CLARITY task approval, edits, reminder and cancellation',async({page})=>{
  await start(page);
  let calls=0;
  await page.route('**/api/unvox/clarity',r=>{calls++;return r.fulfill({json:{steps:['First','Second']}})});
  await page.locator('[data-uv2-link=clarity]').click();
  await page.locator('#uv2-task').fill('Plan');
  await page.locator('#uv2-generate').click();
  expect(calls).toBe(0);
  await page.locator('#uv2-task-consent').check();
  await page.locator('#uv2-generate').click();
  await expect(page.locator('#uv2-steps')).toHaveValue('First\nSecond');
  await page.locator('#uv2-apply').click();
  await expect(page.locator('#uv2-step')).toHaveText('First');
  await page.clock.install();
  await page.locator('#uv2-min').fill('1');
  await page.locator('#uv2-reminder').click();
  await page.clock.fastForward(61000);
  await expect(page.locator('#uv2-status')).toContainText('review your current step');
  await page.locator('#uv2-reminder').click();
  await page.locator('#uv2-cancel-reminder').click();
  await page.clock.fastForward(61000);
  await expect(page.locator('#uv2-status')).toContainText('cancelled');
});

test('BRIDGE keyboard review, consent, QR, revocation and clearing',async({page})=>{
  await start(page);
  const open=page.getByRole('button',{name:'Open BRIDGE'});
  await open.press('Enter');
  await page.locator('#passport-note').fill('Please write questions.');
  await expect(page.locator('#passport-create')).toBeDisabled();
  await page.locator('#passport-allow').press('Space');
  await page.locator('#passport-create').press('Enter');
  await expect(page.locator('#passport-code canvas')).toBeVisible();
  const png=await page.locator('#passport-code canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL().split(',')[1]);
  const {execFileSync}=await import('node:child_process');
  const result=execFileSync('../.venv/Scripts/python.exe',['-c','import cv2,numpy as np,sys;print(cv2.QRCodeDetector().detectAndDecode(cv2.imdecode(np.frombuffer(sys.stdin.buffer.read(),np.uint8),0))[0])'],{input:Buffer.from(png,'base64')});
  expect(result.toString().trim()).toBe('Please write questions.');
  expect((await new AxeBuilder({page}).include('dialog[open]').analyze()).violations.map(v=>v.id)).toEqual([]);
  await page.locator('#passport-note').fill('Changed');
  await expect(page.locator('#passport-code canvas')).toHaveCount(0);
  await page.locator('#passport-close').click();
  await open.click();
  await expect(page.locator('#passport-note')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

test('LIFELINE isolated test mode, no real audio, dialing, sharing or SMS',async({page,context})=>{
  await page.addInitScript(()=>{
    const w=window as any;
    w.AudioContext=class {
      state='running';
      resume(){return Promise.resolve()}
      createOscillator(){return {connect(){},start(){w.alarm=true},stop(){w.alarm=false},frequency:{setTargetAtTime(){}}}}
      createGain(){return {gain:{},connect(){}}}
      close(){return Promise.resolve()}
    };
    Object.defineProperty(navigator,'vibrate',{value:()=>false});
    Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('cancel','AbortError')}});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(t:string)=>{w.copied=t}}});
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(ok:any)=>ok({coords:{latitude:0,longitude:0}})}});
    document.addEventListener('click',e=>{if((e.target as Element).closest('a[href^="tel:"],a[href^="sms:"]'))e.preventDefault();},true);
  });
  await start(page);
  let sent=0;
  await page.route('**/api/unvox/sos/sms**',r=>{
    if(r.request().method()==='POST')sent++;
    return r.fulfill({json:{sid:'fixture',status:r.request().method()==='POST'?'queued':'delivered'}});
  });
  await page.route('http://127.0.0.1:8770/**',r=>r.fulfill({body:'test host'}));
  const click=(id:string)=>page.locator('#'+id).click();
  await click('uv-suite-sos');
  await expect(page.locator('#unvox-sos-panel')).toBeVisible();
  await click('unvox-sos-location');
  await expect(page.locator('#unvox-sos-message')).toHaveValue(/maps\?q=0,0/);
  await click('unvox-sos-copy');
  expect(await page.evaluate(()=>(window as any).copied)).toContain('maps?q=0,0');
  await click('unvox-sos-share');
  await expect(page.locator('#unvox-sos-status')).toContainText('cancelled');
  await page.locator('#unvox-sos-phone').fill('bad');
  await click('unvox-sos-sms');
  await expect(page.locator('#unvox-sos-status')).toContainText('valid');
  await page.locator('#unvox-sos-phone').fill('+12025550123');
  await page.locator('#unvox-sos-message').fill('TEST ONLY');
  const ask=async(text:string)=>{
    const input=page.locator('#uv-sos-sense-input');
    await input.fill(text);
    await input.press('Enter');
    await expect(input).toHaveValue('');
    await page.waitForTimeout(300);
  };
  await ask('send emergency message');
  await ask('cancel');
  expect(sent).toBe(0);
  await ask('send emergency message');
  await ask('confirm');
  await expect(page.locator('#uv-sms-status')).toContainText('Delivery is not confirmed');
  await expect(page.locator('#uv-sms-status')).toContainText('Carrier reports delivery',{timeout:10000});
  expect(sent).toBe(1);
  await click('ll-lan-open');
  await expect(page.locator('#ll-lan-frame')).toBeVisible();
  await click('ll-lan-open');
  await context.setOffline(true);
  await page.locator('#ll-lang').selectOption('hi');
  await page.locator('#ll-text').fill('OFFLINE TEST');
  await click('ll-show');
  await expect(page.locator('#ll-large')).toHaveText('OFFLINE TEST');
  await click('ll-copy');
  expect(await page.evaluate(()=>(window as any).copied)).toBe('OFFLINE TEST');
  await page.locator('#ll-phone').fill('bad');
  await click('ll-sms');
  await expect(page.locator('#ll-status')).toContainText('valid');
  page.once('dialog',d=>d.accept());
  await click('ll-save');
  await expect(page.locator('#ll-status')).toContainText('NOT SENT');
  await click('ll-clear');
  await expect(page.locator('#ll-status')).toContainText('cleared');
  await click('ll-guide');
  await click('ll-alarm');
  await page.keyboard.press('Escape');
  await expect(page.locator('#unvox-sos-panel')).toBeVisible();
  expect(await page.evaluate(()=>(window as any).alarm)).toBe(true);
  await click('ll-stop');
  await expect.poll(()=>page.evaluate(()=>(window as any).alarm)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('#unvox-sos-panel')).toBeHidden();
  await page.keyboard.press('Alt+Shift+e');
  await expect(page.locator('#ll-alarm')).toBeFocused();
  await click('unvox-sos-close');
});

test('gesture recognition, training and cleanup with synthetic landmarks',async({page})=>{
  await fakeCamera(page);
  await start(page);
  await page.route('**/vision_bundle.mjs',r=>r.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:`
    export const FilesetResolver={forVisionTasks:async()=>({})};
    export const GestureRecognizer={createFromOptions:async()=>({
      close(){},recognizeForVideo(){return {landmarks:[Array.from({length:21},(_,i)=>({x:i/30,y:i/32,z:0}))],gestures:[[{categoryName:'Open_Palm',score:.97}]]}}
    })};`}));
  await page.locator('[data-uv2-link=motion]').click();
  await page.locator('#uv2-gestures').click();
  const click=(id:string)=>page.locator('#unvox-'+id).click();
  await click('camera-start');
  await expect(page.locator('#unvox-use')).toBeEnabled({timeout:10000});
  await click('use');
  await expect(page.locator('#message')).toHaveValue('Please wait');
  await click('train');
  await expect(page.locator('#unvox-training-status')).toContainText('Trained',{timeout:10000});
  await page.locator('#gesture-studio-host summary').click();
  await click('save-model');
  await click('load-model');
  await expect(page.locator('#unvox-training-status')).toContainText('Loaded 12');
  await click('camera-stop');
  expect(await page.evaluate(()=>(window as any).videoTrack.readyState)).toBe('ended');
  await click('clear-model');
  expect(await page.evaluate(()=>localStorage.getItem('unvox_gesture_training_v1'))).toBeNull();
});

test('keyboard, SENSE and workspace audio ownership, predictive phrases',async({page})=>{
  await start(page);
  await page.locator('[data-uv2-link=echo]').press('Enter');
  await page.locator('#uv-hf-trigger').click();
  await page.locator('#uv-hf-start').click();
  await expect.poll(()=>page.evaluate(()=>!!(window as any).listener)).toBe(true);
  await page.locator('#uv2-caption').press('Enter');
  await page.evaluate(()=>{
    (window as any).listener.onresult({resultIndex:0,results:[{0:{transcript:'Hello'},isFinal:true}]});
  });
  await expect(page.locator('#uv2-captions')).toHaveValue('Hello');
  await page.locator('#uv2-stop').press('Enter');
  await expect.poll(()=>page.evaluate(()=>!!(window as any).listener)).toBe(true);
  await page.locator('#uv-hf-trigger').click();
  await expect(page.locator('#uv-hf-stop')).toBeVisible();
  await page.locator('#uv-hf-stop').click();
  await page.locator('#uv2-to-voice').press('Enter');
  await page.locator('#uv2-draft').fill('Please w');
  await page.locator('#uv2-suggestions button').first().press('Enter');
  await expect(page.locator('#uv2-draft')).toHaveValue('Please wait');
  await page.locator('#uv2-close').press('Enter');
  await expect(page.locator('[data-uv2-link=echo]')).toBeFocused();
});

test('accessible route controls and protected actions use isolated accounts',async({page})=>{
  await start(page);
  const writes:string[]=[];
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(r.request().method()!=='GET')writes.push(path);
    return r.fulfill({json:{source_id:'fixture',briefing:'wheelchair',patterns:[],incidents:[]}});
  });
  await page.route('http://127.0.0.1:8766/**',r=>r.fulfill({contentType:'text/html',body:'<p>Relay test</p>'}));
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}}));
  const click=(id:string)=>page.locator('#'+id).click();
  async function go(name:string){
    await click('uv-dashboard-button');
    await page.locator('[data-uv-page='+name+']').click();
    await expect(page).toHaveURL(new RegExp('#'+name+'$'));
  }
  await click('uv-dashboard-button');
  await click('uv-dashboard-close');
  await click('unvox-nexus-launcher');
  await click('nx-recall');
  await expect(page.locator('#nx-message')).toHaveValue(/step-free/);
  await click('nx-analyze');
  await expect(page.locator('#nx-status')).toContainText('authorized');
  await click('nx-close');
  await go('voice');
  for(const b of await page.locator('#symbol-controls button').all()){
    await b.click();
    await expect(page.locator('#message')).toHaveValue((await b.innerText()).replace(/\u2197/g,'').trim());
  }
  await click('say');
  await click('speak-message');
  await page.locator('[data-mode=type]').click();
  await page.locator('[data-mode=symbols]').click();
  await page.locator('[data-mode=speak]').click();
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext();
      return ctx.createMediaStreamDestination().stream;
    };
  });
  await click('mic-toggle');
  await expect.poll(()=>page.evaluate(()=>!!(window as any).listener)).toBe(true);
  await page.evaluate(()=>(window as any).listener.onresult({resultIndex:0,results:[{0:{transcript:'test dictation'},isFinal:true}]}));
  await expect(page.locator('#message')).toHaveValue(/test dictation/);
  await click('mic-stop');
  expect(writes).toEqual([]);
  await page.locator('.workbench [data-go=memory]').click();
  await click('recall');
  await expect(page.locator('#memory-result')).toHaveText('wheelchair');
  page.once('dialog',d=>d.dismiss());
  await click('forget');
  expect(writes).toEqual([]);
  page.once('dialog',d=>d.accept());
  await click('forget');
  await expect(page.locator('#memory-result')).toContainText('erased');
  await page.locator('.memory-stream [data-go=voice]').click();
  await go('insight');
  await click('explore');
  await page.locator('#location').fill('Test library');
  await page.locator('#description').fill('A test description');
  await click('submit-incident');
  await expect(page.locator('#notice')).toContainText('Private report saved');
  await click('reload-insights');
  await expect(page.locator('#notice')).toContainText('Loaded');
  expect(writes).toEqual(['/api/memory','/api/incidents']);
  await go('relay');
  await click('relay-connect');
  await expect(page.locator('#relay-connect-status')).toContainText('private');
  await page.locator('[data-copy]').click();
  await expect(page.locator('[data-copy]')).toHaveText('Link copied');
  await page.locator('#relay-private-link').fill('http://127.0.0.1:8766/#requester:fixture');
  await click('relay-connect');
  await expect(page.locator('#uv-relay-host iframe')).toBeVisible();
});

test('sign-in returns to VISION, keyboard controls and all launch buttons',async({page})=>{
  await page.route('**/api/**',r=>r.fulfill({json:{username:'tester',token:'fixture'}}));
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.locator('#account').click();
  await page.locator('#switch-auth').click();
  await expect(page.locator('#auth-title')).toContainText('Create');
  await page.locator('#close-auth').click();
  await page.locator('[data-uv2-link=vision]').click();
  await page.locator('#uv2-login').click();
  await page.locator('#username').fill('tester');
  await page.locator('#password').fill('fixture-pass');
  await page.locator('#auth-form [type=submit]').click();
  await expect(page.locator('#account')).toContainText('tester');
  await expect(page.locator('#uv2-title')).toHaveText('VISION');
  await page.locator('#uv2-close').click();
  for(const name of ['vision','echo','voice','motion','clarity','read']){
    const launch=page.locator('[data-uv2-link='+name+']');
    await launch.press('Enter');
    await expect(page.locator('#uv2-title')).toHaveText(name === 'voice' ? 'SPEAK' : name.toUpperCase());
    await page.locator('#uv2-close').press('Enter');
    await expect(launch).toBeFocused();
  }
});

test('standalone offline page, 18 cards and saved audio',async({page,context})=>{
  await page.goto('/unvox-live/offline/index.html');
  await expect(page.locator('#cache-status')).toContainText('18 audio clips',{timeout:25000});
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#cache-status')).toContainText('18 audio clips');
  for (const code of ['en','bn','hi']){
    await page.locator('#language').selectOption(code);
    const buttons=page.locator('#cards button');
    await expect(buttons).toHaveCount(6);
    for(const card of await buttons.all()){
      await card.click();
      await expect(page.locator('#message')).toHaveValue(await card.innerText());
    }
    await buttons.first().click();
    await page.locator('#show').click();
    await expect(page.locator('#large')).toContainText(await buttons.first().innerText());
    await page.locator('#speak').click();
    await expect(page.locator('#voice-status')).toHaveText('Card played.',{timeout:14000});
  }
  await page.locator('#save').click();
  expect(await page.evaluate(()=>!!localStorage.getItem('unvox_offline_preferences_v1'))).toBe(true);
  await page.locator('#clear').click();
  expect(await page.evaluate(()=>localStorage.getItem('unvox_offline_preferences_v1'))).toBeNull();
});

test('SENSE controls, accessible image input and stopped sessions',async({page})=>{
  await start(page);
  await page.route('**/api/memory**',r=>r.fulfill({json:{briefing:'I use a wheelchair.'}}));
  const click=(id:string)=>page.locator('#'+id).click();
  await page.locator('[data-uv2-link=vision]').click();
  const panel=page.locator('#uv2-workspace');
  const snapshot=await panel.ariaSnapshot();
  expect(snapshot).toContain('Choose a photograph');
  expect(snapshot).toContain('Allow Gemini to analyze this photo');
  expect(snapshot).toContain('Describe & Speak');
  await click('uv-hf-trigger');
  await click('uv-hf-help');
  await expect(page.locator('#uv-hf-conversation-response')).toContainText('Available controls');
  await click('uv-hf-memory-help');
  await expect(page.locator('#uv-hf-conversation-response')).toContainText(/Geniffy|preference/);
  await click('uv-hf-stop');
  await click('uv-hf-bengali-test');
  await expect(page.locator('#uv-hf-language')).toHaveValue('bn-IN');
  await click('uv-hf-trigger');
  await click('unvox-sos-trigger');
  await click('uv-sos-sense-listen');
  await expect.poll(()=>page.evaluate(()=>!!(window as any).listener)).toBe(true);
  await click('uv-sos-sense-stop');
  await expect.poll(()=>page.evaluate(()=>!!(window as any).listener)).toBe(false);
  await click('unvox-sos-close');
});

test('NEXUS review and Access Pass handoff, simulated RELAY acknowledgments only',async({page})=>{
  await start(page);
  await page.evaluate(()=>sessionStorage.setItem('unvox_relay_requester','fixture'));
  await page.route('http://127.0.0.1:8766/**',r=>{
    if(r.request().url().includes('nexus/preview'))return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{route:'fixture',intent:'test'}});
    return r.fulfill({contentType:'text/html',body:`<script>
      addEventListener('message',event=>{
        if(event.data.type!=='unvox-nexus-widget-handoff')return;
        document.body.textContent=event.data.action;
        parent.postMessage({type:'unvox-nexus-widget-ack',ok:true,nonce:event.data.nonce},event.origin);
      })
      </script><body></body>`});
  });
  for (const [id,action] of [['review','draft'],['pass','pass']]){
    await page.locator('#unvox-nexus-launcher').click();
    await page.locator('#nx-message').fill('Test fixture only.');
    await page.locator('#nx-analyze').click();
    await page.locator('#nx-'+id).click({timeout:8000});
    await expect(page.frameLocator('#uv-relay-host iframe').locator('body')).toHaveText(action);
    await expect(page.locator('#unvox-nexus-dialog')).toBeHidden();
    await page.goto('/',{waitUntil:'domcontentloaded'});
  }
});

test('actual device OCR reads three local photographs without Gemini uploads',async({page})=>{
  let requests=0;
  await page.route('**/api/unvox/vision',r=>{requests++;return r.abort()});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{speechSynthesis.speak=u=>u.onend?.(new Event('end') as any)});
  await page.locator('[data-uv2-link=vision]').click();
  for(const [shape,expected] of [['circle','APPLE 427'],['square','TRAIN 519'],['triangle','PARK 382']]){
    await page.locator('#uv2-image').setInputFiles('../tests/vision_samples/'+shape+'.jpg');
    await page.locator('#uv2-ocr').click();
    await expect(page.locator('#uv2-visiontext')).toHaveValue(expected,{timeout:16000});
    await expect(page.locator('#uv2-feedback')).toContainText('Device OCR');
  }
  expect(requests).toBe(0);
  await page.locator('#uv2-to-read').click();
  await expect(page.locator('#uv2-reader')).toHaveText('PARK 382');
});

test('local OCR recognizes Bengali and Hindi printed samples',async({page})=>{
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{speechSynthesis.speak=u=>u.onend?.(new Event('end') as any)});
  await page.locator('[data-uv2-link=vision]').click();

  const samples=[
    {lang:'bn-IN',text:'\u0986\u09ae\u09bf \u09ac\u09be\u0982\u09b2\u09be \u09ac\u09b2\u09bf',fontData:readFileSync(new URL('../public/test-fonts/bengali.woff2',import.meta.url)).toString('base64'),range:/[\u0980-\u09FF]/},
    {lang:'hi-IN',text:'\u092d\u093e\u0930\u0924 \u090f\u0915 \u0926\u0947\u0936 \u0939\u0948',fontData:readFileSync(new URL('../public/test-fonts/devanagari.woff2',import.meta.url)).toString('base64'),range:/[\u0900-\u097F]/}
  ];

  for(const sample of samples){
    await page.locator('#uv2-lang').selectOption(sample.lang);

    const data=await page.evaluate(async sample=>{
      const font=new FontFace('UNVOX Indic',`url(data:font/woff2;base64,${sample.fontData})`);
      await font.load();
      document.fonts.add(font);

      const canvas=document.createElement('canvas');
      canvas.width=1200;
      canvas.height=240;
      const ctx=canvas.getContext('2d')!;
      ctx.fillStyle='white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='black';
      ctx.font='80px "UNVOX Indic"';
      ctx.fillText(sample.text,45,155);
      return canvas.toDataURL('image/png').split(',')[1];
    },sample);

    await page.locator('#uv2-image').setInputFiles({
      name:'indic-sample.png',
      mimeType:'image/png',
      buffer:Buffer.from(data,'base64')
    });
    await page.locator('#uv2-ocr').click();

    await expect.poll(
      ()=>page.locator('#uv2-visiontext').inputValue(),
      {timeout:45000}
    ).toMatch(sample.range);
  }
});

test('online speech consent, language routing and cancellation',async({page})=>{
  await start(page);
  const seen:string[]=[];
  const handler=async (r:import('@playwright/test').Route)=>{
    const {text,language,consent}=r.request().postDataJSON();
    expect(consent).toBe(true);
    expect(text).toBe('Test');
    const code=language||'bn-IN';
    seen.push(code);
    await r.fulfill({path:'public/unvox-live/offline/audio/'+code.slice(0,2)+'-1.mp3',contentType:'audio/mpeg'});
  };
  await page.route('**/api/unvox/speech',handler);
  await page.route('**/api/sense/bengali-speech',handler);
  await page.locator('[data-uv2-link=vision]').click();
  await page.locator('#uv2-visiontext').fill('Test');
  await page.locator('#uv2-say').click();
  expect(seen).toEqual([]);
  await page.locator('#uv2-neural').check();
  for(const language of ['en-IN','hi-IN','bn-IN']){
    await page.locator('#uv2-lang').selectOption(language);
    await page.locator('#uv2-say').click();
    await expect.poll(()=>seen.at(-1)).toBe(language);
    await page.locator('#uv2-stop').click();
  }
  await page.locator('[data-uv2-open=voice]').click();
  await expect(page.locator('#uv2-neural')).not.toBeChecked();
  await page.locator('#uv2-draft').fill('Test');
  await page.locator('#uv2-composer').click();
  await expect(page.locator('#message')).toHaveValue('Test');
  await page.locator('#composer-neural').check();
  await page.locator('#say').click();
  await expect.poll(()=>seen.length).toBe(4);
  await page.locator('#mic-stop').click();
});