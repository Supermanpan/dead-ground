import { expect, test, type Page } from '@playwright/test';

/* The game exposes window.__deadGround for tests (src/debug/testHooks.js). */
/* eslint-disable @typescript-eslint/no-explicit-any */
const hooks = (page: Page) => page.evaluate(() => (window as any).__deadGround.state());

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

test('solo run starts, spawns zombies and the gun fires', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('#startbtn').click();
  await expect(page.locator('#hud')).toBeVisible();
  await expect.poll(async () => (await hooks(page)).zombies, { timeout: 45_000 }).toBeGreaterThan(0);

  const ammo = await page.locator('#ammo').textContent();
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await expect.poll(() => page.locator('#ammo').textContent()).not.toBe(ammo);
  await page.mouse.up();

  expect(await page.evaluate(() => (window as any).__deadGround.akSampleReady())).toBe(true);
  await expect(page.locator('#errbox')).toBeHidden();
  expect(errors).toEqual([]);
});

test('host accepts a guest over the loopback transport', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  const replies = await page.evaluate(() => {
    const net = (window as any).__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    return net.mockGuest('Tester').sent.map((m: { t: string }) => m.t);
  });
  expect(replies).toContain('welcome');
  expect(errors).toEqual([]);
});

test('invite link points at the address the game is served from', async ({ page, baseURL }) => {
  await page.goto('/');
  const link = await page.evaluate(() => (window as any).__deadGround.net.inviteLink('ABCD'));
  expect(link).toBe(`${baseURL}/#room=ABCD`);
});
