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

test('hip fire spreads, aiming tightens it', async ({ page }) => {
  await deploy(page);
  const hip = (await hooks(page)).spread;
  await page.mouse.down({ button: 'right' });
  await expect.poll(async () => (await hooks(page)).ads, { timeout: 60_000 }).toBe(1);
  expect((await hooks(page)).spread).toBeLessThan(hip / 2);
  await page.mouse.up({ button: 'right' });
  await expect.poll(async () => (await hooks(page)).ads, { timeout: 60_000 }).toBe(0);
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

test('zombies drop coins and the shop sells for them', async ({ page }) => {
  const errors = collectErrors(page);
  await deploy(page);
  const state = () => hooks(page);
  await page.keyboard.press('b');
  await expect(page.locator('#shop')).toBeVisible();
  expect((await state()).paused).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.addCoins(2000));
  await page.keyboard.press('b');
  await expect.poll(async () => (await state()).shopOpen).toBe(false);
  const bought = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    return ['gun:smg', 'up:rifle', 'turret', 'barricade', 'armor'].map((id) => t.shopBuy(id));
  });
  expect(bought).toEqual([true, true, true, true, true]);
  const after = await state();
  expect(after.coins).toBeLessThan(2000);
  expect(after.unlocked[3]).toBe(true);
  expect(after.turrets).toBe(1);
  expect(after.barricadeStock).toBe(1);
  await page.evaluate(() => (window as any).__deadGround.test.build());
  expect((await state()).barricades).toBe(1);
  expect(errors).toEqual([]);
});

test('a co-op guest can build and the host receives it', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('#coopname').fill('Host');
  const count = await page.evaluate(() => {
    const d = (window as any).__deadGround;
    d.net.blockTransports({ peerjs: true, mqtt: true });
    d.net.host();
    const guest = d.net.mockGuest('Tester');
    d.net.startCoop();
    if (d.net.state().mode !== 'host') throw new Error('not hosting');
    const me = d.net.state().players.find((p: any) => p.id !== d.net.state().myId);
    guest.send({ t: 'build', x: me.x + 1.8, z: me.z, rot: 1 });
    return d.state().barricades;
  });
  expect(count).toBe(1);
  expect(errors).toEqual([]);
});

test('exit to menu ends the run and a new one can start', async ({ page }) => {
  await deploy(page);
  await page.keyboard.press('p');
  await page.locator('#exitbtn').click();
  await page.locator('#exitbtn').click();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#hud')).toBeHidden();
  await page.locator('#startbtn').click();
  await expect(page.locator('#hud')).toBeVisible();
});

test('a thrown grenade leaves the bag', async ({ page }) => {
  await deploy(page);
  expect((await hooks(page)).nades.he).toBe(1);
  await page.keyboard.press('g');
  await expect.poll(async () => (await hooks(page)).nades.he).toBe(0);
});

test('the Nova reloads one shell at a time', async ({ page }) => {
  test.setTimeout(240_000);
  await deploy(page);
  await page.keyboard.press('2');
  await expect.poll(async () => (await hooks(page)).switchT, { timeout: 60_000 }).toBeLessThanOrEqual(0);
  await page.mouse.down();
  await expect.poll(async () => (await hooks(page)).ammo[1], { timeout: 60_000 }).toBe(7);
  await page.mouse.up();
  await page.keyboard.press('r');
  await expect.poll(async () => (await hooks(page)).ammo[1], { timeout: 90_000 }).toBe(8);
  expect((await hooks(page)).reserve[1]).toBe(31);
});

test('the first wave opens with a handful and trickles the rest', async ({ page }) => {
  await deploy(page);
  const state = await hooks(page);
  expect(state.zombies).toBeLessThanOrEqual(10);
  expect(state.toSpawn).toBeGreaterThan(0);
  expect(state.zombies + state.toSpawn).toBe(14);
});

test('free for all loads the desert map without zombies, and exit restores the city', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
  await expect(page.locator('#ffa-time')).toBeVisible();
  expect((await hooks(page)).zombies).toBe(0);
  await page.keyboard.press('p');
  await page.locator('#exitbtn').click();
  await page.locator('#exitbtn').click();
  await page.locator('.mode[data-mode="zombies"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).zombies, { timeout: 45_000 }).toBeGreaterThan(0);
  await expect(page.locator('#ffa-time')).toBeHidden();
  expect(errors).toEqual([]);
});

test('free for all host welcomes a guest into the same mode', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#coopname').fill('Host');
  const result = await page.evaluate(() => {
    const net = (window as any).__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    const guest = net.mockGuest('Tester');
    net.startCoop();
    return guest.sent.map((m: { t: string; mode?: string }) => `${m.t}:${m.mode ?? ''}`);
  });
  expect(result).toContain('welcome:ffa');
  expect(result).toContain('start:ffa');
  expect(errors).toEqual([]);
});
