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
  await page.getByLabel('Username', {exact:true}).fill('test_user');
  await page.getByLabel('Password', {exact:true}).fill('test-password');
  await page.getByRole('button', {name:'Sign in',exact:true}).click();
  await expect(page.getByRole('navigation')).toBeVisible();
}

test('landing, keyboard entry, reduced motion and mobile reflow', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page).toHaveTitle(/UNVOX/);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', {name:'Skip to sign in'})).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});

test('input preferences change DOM order, scale and contrast', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.getByRole('button', {name:/02 Adapt/}).click();
  await page.getByLabel('01 / Type scale').selectOption('extra-large');
  await page.getByRole('button', {name:'High contrast'}).click();
  await page.getByLabel('04 / Preferred input').selectOption('typed text');
  await expect(page.locator('.unvox')).toHaveClass(/high-contrast/);
  await expect(page.locator('.specimen-foot')).toContainText('125% TYPE');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await page.getByRole('button', {name:/01 Voice/}).click();
  await expect(page.locator('.communication').locator('textarea,button').first()).toHaveJSProperty('tagName','TEXTAREA');
  await page.getByLabel('Your message').fill('Please guide me');
  await page.getByRole('button', {name:'Confirm & remember'}).click();
  await expect(page.locator('.notice')).toContainText('saved to Geniffy');
});

test('real response fields reach memory and private incident views', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.getByRole('button', {name:/03 Insight/}).click();
  await expect(page.locator('.report-list li')).toHaveCount(2);
  await expect(page.locator('.edge')).toHaveCount(1);
  await page.locator('.report-list button').first().click();
  await expect(page.locator('.report-detail')).toContainText('same category');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await page.getByRole('button', {name:/04 Memory/}).click();
  await page.getByRole('button', {name:'Retrieve from Geniffy'}).click();
  await expect(page.locator('.memory-output')).toHaveText('Test fixture: Bengali, large text.');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  await page.getByRole('button', {name:'Sign out'}).click();
  expect(await page.evaluate(() => sessionStorage.getItem('sentra_token'))).toBeNull();
  await expect(page.locator('.memory-output')).toHaveCount(0);
});

test('API errors never become successful memory writes', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.route('**/api/communicate', route => route.fulfill({status:503,json:{detail:'Memory service unavailable'}}));
  await page.getByLabel('Your message').fill('Keep my confirmed message');
  await page.getByRole('button', {name:'Confirm & remember'}).click();
  await expect(page.locator('.notice')).toContainText('Memory service unavailable');
  await expect(page.getByLabel('Your message')).toHaveValue('Keep my confirmed message');
});

test('WebGL mounts, pauses and falls back without blocking entry', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', {name:'Pause motion'}).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('.static-organism')).toBeVisible();
  await page.getByRole('link', {name:'Find your expression'}).click();
  await expect(page.getByLabel('Username', {exact:true})).toBeInViewport();
});

test('microphone denial keeps text communication available', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value:async () => {throw new DOMException('Test denial', 'NotAllowedError');}});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await signIn(page);
  await page.getByRole('button', {name:'Enable microphone'}).click();
  await expect(page.getByRole('alert')).toContainText('permission was declined');
  await page.getByLabel('Your message').fill('I can still type');
  await expect(page.getByRole('button', {name:'Speak aloud'})).toBeEnabled();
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
