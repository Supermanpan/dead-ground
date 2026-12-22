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

const deploy = async (page: Page) => {
  await page.goto('/');
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
};

test('deploy locks the mouse and losing the lock pauses', async ({ page }) => {
  await deploy(page);
  const yaw = () => page.evaluate(() => (window as any).__deadGround.state().paused);
  await page.evaluate(() => document.exitPointerLock());
  await expect.poll(yaw).toBe(true);
  await expect(page.locator('#paused')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.locator('#resumebtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
  expect((await hooks(page)).paused).toBe(false);
});

test('running is inaccurate, stopping is accurate', async ({ page }) => {
  await deploy(page);
  const still = (await hooks(page)).spread;
  await page.keyboard.down('s');
  await expect.poll(async () => (await hooks(page)).speed, { timeout: 20_000 }).toBeGreaterThan(5);
  expect((await hooks(page)).spread).toBeGreaterThan(still + 0.07);
  await page.keyboard.up('s');
  await expect.poll(async () => (await hooks(page)).spread).toBeLessThan(still + 0.005);
});

test('XP is awarded at a quarter rate', async ({ page }) => {
  await deploy(page);
  const gained = await page.evaluate(() => {
    const d = (window as any).__deadGround;
    const before = d.state().xp;
    d.test.gainXP(8);
    return d.state().xp - before;
  });
  expect(gained).toBeCloseTo(2);
});
