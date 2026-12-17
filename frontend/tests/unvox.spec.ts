async function navigate(page:Page,name:string){
  await page.locator('#uv-dashboard-button').click();
  await page.locator('[data-uv-page='+name+']').click();
  await expect(page).toHaveURL(new RegExp('#'+name+'$'));
}
import {test, expect, type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Deliberate fixtures are confined to tests. The shipped app always uses the API.
async function signIn(page: Page) {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/auth/login') ? {token:'test-token',username:'test_user'}
      : path.endsWith('/incidents') ? {incidents:[
        {id:1,category:'Missing ramp',location:'North station',description:'Steps at the entrance.',created_at:'2026-12-12'},
        {id:2,category:'Missing ramp',location:'Library',description:'No step-free entrance.',created_at:'2026-12-12'},
      ]} : path.endsWith('/insights') ? {patterns:[]}
      : path.endsWith('/memory') ? {briefing:'Test fixture: Bengali, large text.'}
      : {saved:true,source_id:'test-source',memory_briefing:'Test fixture briefing'};
    await route.fulfill({json:data});
  });
  await page.goto('/');
  await page.locator('#account').click();
  await page.locator('#username').fill('test_user');
  await page.getByLabel('Password', {exact:true}).fill('test-password');
  await page.locator('#auth-form [type=submit]').click();
  await expect(page.locator('#auth-form')).toHaveCount(0);
  await expect(page.locator('#account')).toContainText('test_user');
  await navigate(page,'voice');
}

test('landing, keyboard entry, reduced motion and mobile reflow', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page).toHaveTitle(/UNVOX/);
  await expect(page.locator('.uv-phase1-skip')).toBeAttached();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', {name:'Skip to main content'})).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});

test('input preferences change DOM order, scale and contrast', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await navigate(page,'adapt');
  await page.getByLabel('Text size',{exact:true}).selectOption('extra-large');
  await page.locator('#contrast').check();
  await page.locator('#method').selectOption('typing');
  await expect(page.locator('body')).toHaveAttribute('data-contrast','true');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.style.getPropertyValue('--scale'))).toBe('1.20');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await navigate(page,'voice');
  await expect(page.locator('[data-mode=type]')).toHaveClass(/selected/);
  await expect(page.locator('#symbol-controls button')).toHaveCount(0);
  await page.getByLabel('Your confirmed message').fill('Please guide me');
  await page.getByRole('button', {name:'Confirm & remember'}).click();
  await expect(page.locator('#notice')).toContainText(/saved to Geniffy/i);
});

test('real response fields reach memory and private incident views', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await navigate(page,'insight');
  await expect(page.locator('.issue .mini-list li')).toHaveCount(2);
  await expect(page.locator('.issue .count')).toHaveText('2 reports');
  await page.locator('.issue summary').first().click();
  await expect(page.locator('.issue details[open]')).toContainText('same category');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await navigate(page,'memory');
  await page.getByRole('button', {name:'Retrieve from Geniffy'}).click();
  await expect(page.locator('#memory-result')).toHaveText('Test fixture: Bengali, large text.');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  page.once('dialog',d=>d.accept());
  await page.locator('#account').click();
  expect(await page.evaluate(() => sessionStorage.getItem('sentra_token'))).toBeNull();
  await expect(page.locator('#memory-result')).toHaveCount(0);
});

test('API errors never become successful memory writes', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.route('**/api/communicate', route => route.fulfill({status:503,json:{detail:'Memory service unavailable'}}));
  await page.getByLabel('Your confirmed message').fill('Keep my confirmed message');
  await page.getByRole('button', {name:'Confirm & remember'}).click();
  await expect(page.locator('#notice')).toContainText('Memory service unavailable');
  await expect(page.getByLabel('Your confirmed message')).toHaveValue('Keep my confirmed message');
});

test('WebGL mounts, pauses and falls back without blocking entry', async ({page}) => {
  await page.goto('/#voice');
  await expect(page.locator('.artwork canvas')).toBeVisible();
  await navigate(page,'adapt');
  await page.locator('#reduce').check();
  await navigate(page,'voice');
  await expect(page.locator('.artwork canvas')).toHaveCount(0);
  await expect(page.locator('.artwork img')).toBeVisible();
  await page.locator('#account').click();
  await expect(page.locator('#username')).toBeInViewport();
});

test('microphone denial keeps text communication available', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value:async () => {throw new DOMException('Test denial', 'NotAllowedError');}});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.getByRole('button', {name:'Enable microphone'}).click();
  await expect(page.locator('#notice')).toContainText('permission was declined');
  await page.getByLabel('Your confirmed message').fill('I can still type');
  await expect(page.getByRole('button', {name:'Speak message aloud'})).toBeEnabled();
});

test('late permission result is released after cancellation', async ({page}) => {
  await page.addInitScript(() => {
    const state = window as unknown as {finishPermission:()=>void;trackStopped:boolean};
    state.trackStopped = false;
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value:() => new Promise(resolve => {
      state.finishPermission = () => resolve({getTracks:() => [{stop:() => {state.trackStopped = true;}}]});
    })});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.getByRole('button', {name:'Enable microphone'}).click();
  await page.getByRole('button', {name:'Cancel microphone request'}).click();
  await page.evaluate(() => (window as unknown as {finishPermission:()=>void}).finishPermission());
  await expect.poll(() => page.evaluate(() => (window as unknown as {trackStopped:boolean}).trackStopped)).toBe(true);
  await expect(page.getByRole('button', {name:'Enable microphone'})).toBeEnabled();
});
