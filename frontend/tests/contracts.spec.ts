async function navigate(page:Page,name:string){
  await page.locator('#uv-dashboard-button').click();
  await page.locator('[data-uv-page='+name+']').click();
  await expect(page).toHaveURL(new RegExp('#'+name+'$'));
}
import {test, expect, type Page} from '@playwright/test';
async function signedIn(page:Page) {
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(() => {sessionStorage.setItem('sentra_token','test-session');sessionStorage.setItem('sentra_user','test-person');});
 await page.goto('/#voice');
}
test('confirmed message payload and source receipt are preserved', async ({page}) => {
 let body:unknown;
 await page.route('**/api/communicate',async route => {body=route.request().postDataJSON();await route.fulfill({json:{memory_briefing:'Test response briefing',source_id:'test-source-123',confirmed_message:'Please guide me'}});});
 await signedIn(page);
 await page.getByRole('button',{name:'Please guide me'}).click();
 await page.getByRole('button',{name:'Confirm & remember'}).click();
 await expect(page.locator('#notice')).toContainText(/saved to Geniffy/i);
 expect(body).toEqual({text:'Please guide me'});
 await navigate(page,'memory');
 await expect(page.getByText('test-source-123')).toBeVisible();
});
test('microphone denial keeps all text controls usable', async ({page}) => {
 await page.addInitScript(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('denied','NotAllowedError');}});});
 await signedIn(page);
 await page.getByRole('button',{name:'Enable microphone'}).click();
 await expect(page.locator('#notice')).toContainText('permission was declined');
 await page.getByLabel('Your confirmed message',{exact:true}).fill('I can still type.');
 await expect(page.getByRole('button',{name:'Speak message aloud'})).toBeEnabled();
});
test('preference write preserves backend schema', async ({page}) => {
 let body:unknown;
 await page.route('**/api/preferences',async route=>{body=route.request().postDataJSON();await route.fulfill({json:{saved:true,source_id:'test-preference-source'}});});
 await signedIn(page);
 await navigate(page,'adapt');
 await page.getByLabel('Text size',{exact:true}).selectOption('extra-large');
 await page.locator('#method').selectOption('typing');
 await page.getByRole('button',{name:'Save preferences with Geniffy'}).click();
 await expect(page.locator('#notice')).toContainText(/saved to Geniffy/i);
 expect(body).toEqual({language:'English',text_size:'extra-large',communication:'typing',notes:''});
});
test('successful microphone stream is stopped when leaving Voice', async ({page}) => {
 // Test-only stream double; production always requests a real MediaStream.
 await page.addInitScript(()=>{
  const state=window as unknown as {streamStopped:boolean;audioClosed:boolean};
  state.streamStopped=false;state.audioClosed=false;
  const track={stop:()=>{state.streamStopped=true;},addEventListener:()=>{}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>({getTracks:()=>[track]})});
  class TestAudioContext {
   resume(){return Promise.resolve();} close(){state.audioClosed=true;return Promise.resolve();}
   createAnalyser(){return {fftSize:512,getFloatTimeDomainData:(samples:Float32Array)=>samples.fill(.04)};}
   createMediaStreamSource(){return {connect:()=>{}};}
  }
  Object.defineProperty(window,'AudioContext',{value:TestAudioContext});
 });
 await signedIn(page);
 await page.getByRole('button',{name:'Enable microphone'}).click();
 await expect(page.getByRole('button',{name:'Stop microphone'})).toBeVisible();
 await navigate(page,'adapt');
 expect(await page.evaluate(()=>({stopped:(window as any).streamStopped,closed:(window as any).audioClosed}))).toEqual({stopped:true,closed:true});
});
