import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const modules = ['vision','echo','voice','motion','clarity','read'];

for (const width of [1440, 375]) {
  test(`workspace panels and accessible controls at ${width}px`, async ({page}, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({width, height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/', {waitUntil:'domcontentloaded'});
    await page.locator('[data-uv2-link=vision]').click();
    const panel = page.locator('#uv2-workspace');
    const sense = page.locator('#uv-hf-trigger');
    const sos = page.locator('#unvox-sos-trigger');
    await expect(sense).toBeVisible();
    await expect(sos).toBeVisible();
    const a = (await sense.boundingBox())!;
    const b = (await sos.boundingBox())!;
    expect(Math.abs(a.y+a.height/2-b.y-b.height/2)).toBeLessThan(12);
    expect(b.x-a.x-a.width).toBeGreaterThanOrEqual(-1);
    expect(b.x-a.x-a.width).toBeLessThan(40);
    const backgrounds = new Set<string>();
    const illustrations = new Set<string>();
    const colors = new Set<string>();
    for (const name of modules) {
      if (name !== 'vision') await panel.locator(`[data-uv2-open="${name}"]`).click();
      await expect(panel.locator('#uv2-title')).toHaveText(name === 'voice' ? 'SPEAK' : name.toUpperCase());
      const selected = panel.locator('[aria-pressed=true]');
      await expect(selected).toHaveText(name === 'voice' ? 'SPEAK' : name.toUpperCase());
      backgrounds.add(await panel.evaluate(el => getComputedStyle(el).backgroundImage));
      const svg = panel.locator('.uv2-art svg');
      await expect(svg).toBeVisible();
      illustrations.add(await svg.innerHTML());
      colors.add(await selected.evaluate(el => getComputedStyle(el).backgroundColor));
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
      const art = await panel.locator('.uv2-art').boundingBox();
      const controls = await panel.locator('.uv2-body').boundingBox();
      if (width > 740) expect(art!.x).toBeGreaterThan(controls!.x + controls!.width);
      else expect(art!.y).toBeGreaterThan(controls!.y + controls!.height);
      if (process.env.UNVOX_SCREENSHOTS) await panel.screenshot({path:info.outputPath(name+'.png')});
      if (width > 740) {
        const result = await new AxeBuilder({page}).include('#uv2-workspace').analyze();
        expect.soft(result.violations.map(v => [v.id,v.nodes.map(n => n.target)])).toEqual([]);
      }
    }
    expect(backgrounds.size).toBe(6);
    expect(illustrations.size).toBe(6);
    expect(colors.size).toBe(6);
    await panel.locator('#uv2-close').click();
    await expect(page.locator('[data-uv2-link=vision]')).toBeFocused();
  });
}

test('workspace handoffs, scanning and guided steps', async ({page}) => {
  await page.goto('/', {waitUntil:'domcontentloaded'});
  await page.locator('[data-uv2-link=vision]').click();
  await page.locator('#uv2-visiontext').fill('First\nSecond');
  await page.locator('#uv2-to-read').click();
  await page.locator('#uv2-line').click();
  await expect(page.locator('#uv2-reader .uv2-highlight')).toHaveText('First');
  await page.locator('#uv2-workspace [data-uv2-open=echo]').click();
  await page.locator('#uv2-captions').fill('Hello');
  await page.locator('#uv2-to-voice').click();
  await expect(page.locator('#uv2-draft')).toHaveValue('Hello');
  await page.locator('#uv2-workspace [data-uv2-open=motion]').click();
  await page.locator('#uv2-scan').click();
  await expect(page.locator('#uv2-targets .uv2-scanned')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#uv2-draft')).not.toHaveValue('Hello');
  await page.locator('#uv2-workspace [data-uv2-open=clarity]').click();
  await page.locator('#uv2-steps').fill('Open\nReview');
  await page.locator('#uv2-apply').click();
  await page.locator('#uv2-next').click();
  await expect(page.locator('#uv2-step')).toHaveText('Review');
});
test('workspace controls with simulated device inputs and vision API', async ({page}) => {
  test.setTimeout(90000);
  await page.route('**/api/**', async route => {
    const req = route.request();
    if (req.url().endsWith('/unvox/vision')) {
      await route.fulfill({json:{text:req.postDataJSON().mode + ' result'}});
    } else await route.fulfill({json:{}});
  });
  await page.goto('/', {waitUntil:'domcontentloaded'});
  await page.evaluate(() => {
    sessionStorage.setItem('sentra_token','test-only');
    speechSynthesis.speak = utterance => {document.body.dataset.spoken = utterance.text};
    class Recognition {
      onresult?: (event:unknown)=>void;
      start() {
        this.onresult?.({resultIndex:0,results:[{0:{transcript:'hello'},isFinal:true}]});
      }
      abort() {}
    }
    Object.assign(window, {
      SpeechRecognition:Recognition, webkitSpeechRecognition:Recognition,
      FaceDetector:class {async detect(){return [{boundingBox:{x:40,width:20}}]}}
    });
    navigator.mediaDevices.getUserMedia = async constraints => {
      if (constraints?.audio) {
        const ctx = new AudioContext();
        const output = ctx.createMediaStreamDestination();
        const source = ctx.createOscillator();
        source.connect(output);
        source.start();
        return output.stream;
      }
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 100;
      const stream = canvas.captureStream();
      requestAnimationFrame(()=>canvas.getContext('2d')!.fillRect(0,0,100,100));
      return stream;
    };
  });
  const tool = (name:string) => page.locator('#uv2-workspace [data-uv2-open='+name+']').click();
  const control = (id:string) => page.locator('#uv2-'+id);
  const click = (id:string) => control(id).click();
  const speak = async (text:string) => {
    await click('say');
    await expect(page.locator('body')).toHaveAttribute('data-spoken', text);
  };
  await page.locator('[data-uv2-link=vision]').click();
  await click('describe');
  await expect(control('feedback')).toContainText('Choose an image');
  await control('image').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:await control('title').screenshot()});
  await expect(control('preview')).toBeVisible();
  await click('describe');
  await expect(control('feedback')).toContainText('consent');
  await control('consent').check();
  for (const mode of ['describe','ocr']) {
    await click(mode);
    await expect(control('visiontext')).toHaveValue(mode+' result');
  }
  await speak('ocr result');
  await click('to-read');
  await expect(page.getByRole('region',{name:'Reading preview'})).toHaveText('ocr result');
  await control('contrast').check();
  await control('font').check();
  await control('size').press('ArrowRight');
  await control('spacing').press('ArrowRight');
  await expect(control('reader')).toHaveCSS('font-size','23px');
  await expect(control('reader')).toHaveCSS('letter-spacing','2px');
  await expect(control('reader')).toHaveCSS('background-color','rgb(0, 0, 0)');
  await click('line');
  await click('reset-line');
  await expect(control('reader').locator('.uv2-highlight')).toHaveCount(0);
  await control('reading').fill('Test reading');
  await speak('Test reading');
  await click('vision');
  await expect(control('title')).toHaveText('VISION');
  await tool('echo');
  await click('caption');
  await expect(control('captions')).toHaveValue('hello');
  await click('stop');
  await click('monitor');
  await expect(control('alert')).toContainText('Loud sound detected');
  await click('silence');
  await expect(control('alert')).toContainText('off');
  await click('to-voice');
  await page.locator('#uv2-workspace summary').click();
  await control('heard').fill('hello');
  await control('correct').fill('welcome');
  await click('correction');
  await click('dictate');
  await click('stop');
  await expect(control('draft')).toHaveValue('hello welcome');
  await click('remember-phrase');
  await control('draft').fill('');
  await control('suggestions').getByRole('button').click();
  await speak('hello welcome');
  for (const name of ['voice','motion']) {
    if (name==='motion') await tool(name);
    for (const phrase of await page.locator('#uv2-workspace [data-phrase]').all()) {
      await control('draft').fill('');
      await phrase.click();
      await expect(control('draft')).toHaveValue(await phrase.innerText());
    }
  }
  await speak('Please wait');
  await control('speed').selectOption('2000');
  await click('scan');
  await click('stop');
  await expect(page.locator('.uv2-scanned')).toHaveCount(0);
  await click('head');
  await expect(control('head-status')).toContainText('center');
  await click('calibrate');
  await expect(control('status')).toContainText('calibrated');
  await click('head-stop');
  await expect(control('camera')).toBeHidden();
  await tool('clarity');
  await click('next');
  await click('prev');
  await expect(control('prev')).toBeDisabled();
  await speak('Identify what you need.');
  await click('reminder');
  await expect(control('status')).toContainText('Reminder set');
  await click('cancel-reminder');
  await expect(control('status')).toContainText('cancelled');
});

test('Voice and Motion links open the composer and gesture training',async ({page})=>{
  test.setTimeout(60000);
  await page.route('**/api/**', route=>route.fulfill({json:{}}));
  for (const name of ['voice','motion']) {
    for (const target of ['composer','gestures']) {
      await page.goto('/',{waitUntil:'domcontentloaded'});
      await page.locator('[data-uv2-link='+name+']').click();
      await page.locator('#uv2-draft').fill('A message');
      await page.locator('#uv2-'+target).click();
      await expect(page).toHaveURL(/#voice$/);
      if(target==='composer') await expect(page.locator('#message')).toHaveValue('A message');
      else await expect(page.locator('[data-mode=gestures]')).toHaveClass(/selected/);
    }
  }
});
