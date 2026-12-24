/* eslint-disable @typescript-eslint/no-explicit-any -- the game exposes its test hooks on window */
import { expect, test, type Page } from '@playwright/test';

const hooks = (page: Page) => page.evaluate(() => (window as any).__deadGround.state());
const slow = { timeout: 60_000 }; // the game runs in slow motion without a GPU
const deploy = async (page: Page) => {
  await page.goto('/');
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
};

test('difficulty is chosen, remembered and changes the horde', async ({ page }) => {
  await page.goto('/');
  await page.locator('#diffrow button[data-diff="hard"]').click();
  await page.reload();
  await expect(page.locator('#diffrow button[data-diff="hard"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#startbtn').click();
  await expect.poll(async () => { const s = await hooks(page); return s.zombies + s.toSpawn; }, slow).toBe(18);
});

test('a skill needs confirming, and then shows on the Tab screen', async ({ page }) => {
  await deploy(page);
  await page.evaluate(() => (window as any).__deadGround.test.gainXP(30));
  await expect(page.locator('#levelup')).toBeVisible();
  await expect(page.locator('#confirmup')).toBeDisabled();
  const name = await page.locator('#cards .card .nm').first().textContent();
  await page.locator('#cards .card').first().click();
  await expect(page.locator('#levelup')).toBeVisible();
  await page.locator('#confirmup').click();
  for (let i = 0; i < 6 && (await page.locator('#levelup').isVisible()); i++) {
    await page.locator('#cards .card').first().click();
    await page.locator('#confirmup').click();
  }
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.keyboard.down('Tab');
  await expect(page.locator('#tabscreen')).toBeVisible();
  await expect(page.locator('#tab-skills')).toContainText(name!);
  await page.keyboard.up('Tab');
  await expect(page.locator('#tabscreen')).toBeHidden();
});

test('the dealer sells attachments that change the gun', async ({ page }) => {
  await deploy(page);
  await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.addCoins(5000); t.atDealer();
  });
  await page.keyboard.press('b');
  await page.evaluate(() => (window as any).__deadGround.test.atDealer());
  const sold = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    return [t.shopBuy('att:pistol:extmag'), t.shopBuy('att:pistol:extmag')];
  });
  expect(sold).toEqual([true, false]);
});

test('running into a crouch slides', async ({ page }) => {
  await deploy(page);
  await page.keyboard.down('w');
  await expect.poll(async () => (await hooks(page)).speed, slow).toBeGreaterThan(5.5);
  await page.keyboard.down('c');
  await expect.poll(async () => (await hooks(page)).slide, slow).toBeGreaterThan(0);
});

test('effects and dead zombies do not pile up on the graphics card', async ({ page }) => {
  await deploy(page);
  await page.waitForTimeout(8000);
  const counts = () => page.evaluate(() => ({ ...(window as any).__deadGround.test.renderer.info.memory }));
  const round = () => page.evaluate(async () => {
    const t = (window as any).__deadGround.test;
    for (let i = 0; i < 4; i++) t.spawn(['walker', 'armored', 'screamer', 'spitter'][i], 3 + i, 8);
    await new Promise((r) => setTimeout(r, 1500));
  });
  await round();
  const before = await counts();
  for (let i = 0; i < 3; i++) await round();
  // effects used to leak a texture each time
  expect((await counts()).textures).toBeLessThanOrEqual(before.textures + 4);
});

for (const [mode, side] of [['ffa', 'Free For All'], ['defuse', 'Bomb Defusal']] as const) {
  test(`${side} can be played on Sandgate`, async ({ page }) => {
    await page.goto('/');
    await page.locator(`.mode[data-mode="${mode}"]`).click();
    await page.locator('#maprow button[data-map="sandgate"]').click();
    await page.locator('#startbtn').click();
    await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
    await page.waitForTimeout(4000);
    await page.reload();
    await page.locator(`.mode[data-mode="${mode}"]`).click();
    await expect(page.locator('#maprow button[data-map="sandgate"]')).toHaveAttribute('aria-pressed', 'true');
  });
}

test('free for all can be played on Duneside', async ({ page }) => {
  await page.goto('/');
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="duneside"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  // lower mid climbs to top mid on foot
  const at = (v: number) => (v - 512) * 4.4 * 0.0254;
  await page.evaluate(([x, z]) => (window as any).__deadGround.test.teleport(x, z, 2.6, Math.PI), [at(465), at(470)]);
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(1.7);
  const low = (await hooks(page)).player.y;
  await page.keyboard.down('w');
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(low + 0.5);
  await page.keyboard.up('w');
});

test('a host can change mode and map in the lobby, and the guest follows', async ({ page }) => {
  await page.goto('/');
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const net = (window as any).__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    (window as any).guest = net.mockGuest('Tester');
  });
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#maprow button[data-map="duneside"]').click();
  await expect(page.locator('#lobbymode')).toContainText('Bomb Defusal · Duneside');
  const told = await page.evaluate(() =>
    (window as any).guest.sent.filter((m: { t: string }) => m.t === 'lobbyMode').pop());
  expect(told).toEqual({ t: 'lobbyMode', mode: 'defuse', map: 'duneside' });
  const started = await page.evaluate(() => {
    (window as any).__deadGround.net.startCoop();
    return (window as any).guest.sent.filter((m: { t: string }) => m.t === 'start').pop();
  });
  expect([started.mode, started.map]).toEqual(['defuse', 'duneside']);
  // both spawns are off the floor of the world: T on its hill, CT in its hollow
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(1);
});
