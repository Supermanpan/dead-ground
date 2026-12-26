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

test('the first hip shot is tight, the next ones spread, and aiming is never worse', async ({ page }) => {
  await deploy(page);
  const hip = (await hooks(page)).spread;
  const fired = await page.evaluate(() => new Promise<number>((done) => {
    const d = (window as any).__deadGround, before = d.state().shots;
    d.test.fire();
    (function look() { const s = d.state(); if (s.shots > before) done(s.spread); else requestAnimationFrame(look); })();
  }));
  expect(fired).toBeGreaterThan(hip * 10);
  await page.mouse.down({ button: 'right' });
  await expect.poll(async () => (await hooks(page)).ads, { timeout: 60_000 }).toBe(1);
  await expect.poll(async () => (await hooks(page)).spread, { timeout: 60_000 }).toBeLessThanOrEqual(hip * 1.01); // once it has settled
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

test('a kill gives its XP at once, however far away, with no orb to collect', async ({ page }) => {
  const errors = collectErrors(page);
  await deploy(page);
  const r = await page.evaluate(() => {
    const d = (window as any).__deadGround;
    d.test.killAll();
    const before = d.state();
    d.test.spawn('walker', before.player.x + 30, before.player.z);
    d.test.killAll();
    const after = d.state();
    return { xp: after.xp + after.level * 1000 - before.xp - before.level * 1000, kills: after.kills - before.kills };
  });
  expect(r.kills).toBeGreaterThan(0);
  expect(r.xp).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('zombies drop coins and the shop sells for them', async ({ page }) => {
  const errors = collectErrors(page);
  await deploy(page);
  const state = () => hooks(page);
  await page.keyboard.press('b');
  await expect(page.locator('#buymenu')).toBeVisible();
  expect((await state()).paused).toBe(true);
  await expect(page.locator('#buylist [data-id="turret"]')).toBeDisabled(); // no coins yet
  await expect(page.locator('#buylist [data-id="smg"]')).toHaveCount(0); // guns are sold at the stand
  await page.evaluate(() => (window as any).__deadGround.test.addCoins(2000));
  await page.keyboard.press('b');
  await expect(page.locator('#buymenu')).toBeHidden();
  expect((await state()).paused).toBe(false);
  const bought = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    const remote = t.shopBuy('up:pistol') || t.shopBuy('gun:smg'); // only at the stand
    t.atDealer();
    const ids = ['gun:smg', 'gun:rifle', 'up:rifle', 'turret', 'barricade', 'armor'];
    const sold = ids.map((id) => t.shopBuy(id));
    t.atDealer(false);
    return [remote, ...sold];
  });
  expect(bought).toEqual([false, true, true, true, true, true, true]);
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
  test.setTimeout(300_000);
  await deploy(page);
  expect((await hooks(page)).nades.he).toBe(1);
  await page.keyboard.press('g'); // G does nothing any more
  await page.keyboard.press('4');
  await expect.poll(async () => { const s = await hooks(page); return s.weapon === 'nade' && s.switchT <= 0; }, { timeout: 60_000 }).toBe(true);
  expect((await hooks(page)).nades.he).toBe(1);
  await page.mouse.click(400, 300, { button: 'right' });
  await expect.poll(async () => (await hooks(page)).nades.he).toBe(0);
  /* throw whatever is left: with an empty bag you are holding a gun again */
  await expect.poll(async () => {
    const t = await hooks(page);
    if (t.weapon === 'nade' && t.switchT <= 0) await page.mouse.click(400, 300);
    return [t.weapon, Object.values(t.nades as Record<string, number>).reduce((n, k) => n + k, 0)];
  }, { timeout: 90_000 }).toEqual(['pistol', 0]);
});

test('the Nova reloads one shell at a time', async ({ page }) => {
  test.setTimeout(240_000);
  await deploy(page);
  await page.evaluate(() => (window as any).__deadGround.test.unlock(1));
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

test('a run starts with only the pistol, and the dealer points to the guns', async ({ page }) => {
  await deploy(page);
  expect((await hooks(page)).unlocked).toEqual([false, false, true, false, false, false, false, false]);
  await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.addCoins(500);
    t.teleport(-43.5, 2.7);
  });
  await page.keyboard.press('e');
  await expect(page.locator('#buymenu')).toBeVisible();
  await page.locator('#buyupgrades').click();
  await expect(page.locator('#buymenu')).toBeHidden();
  await expect(page.locator('#paused')).toBeHidden();
  await expect(page.locator('.shopitem[data-id="up:pistol"]')).toBeVisible();
  await page.locator('#shopguns').click();
  await expect(page.locator('#shop')).toBeHidden();
  await page.locator('#buylist [data-id="rifle"]').click();
  expect((await hooks(page)).unlocked[0]).toBe(true);
});

test('sensitivity can be typed and the outline colour is remembered', async ({ page }) => {
  await page.goto('/');
  const tab = () => page.locator('.tabs [data-tab="settings"], [data-tab="settings"]').first().click();
  await tab();
  const box = page.locator('#start .sensnum');
  await box.fill('0.35');
  await expect(page.locator('#start .sensslider')).toHaveValue('0.35');
  await expect(page.locator('#outlineon')).not.toBeChecked(); // off until you ask for it
  await page.locator('.swatch[data-color="#00f0ff"]').click();
  await expect(page.locator('#outlineon')).toBeChecked();
  await page.reload();
  await tab();
  await expect(box).toHaveValue('0.35');
  await expect(page.locator('#outlinecustom')).toHaveValue('#00f0ff');
});

test('bomb defusal: buy, plant at a site and the bomb wins the round', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
  const df = async () => (await hooks(page)).ffa.df;
  expect((await hooks(page)).zombies).toBe(0);
  expect((await df()).phase).toBe('freeze');
  /* money is 800: a flashbang is affordable, the AK is not */
  await page.keyboard.press('b');
  await expect(page.locator('#buymenu')).toBeVisible();
  await page.keyboard.press('6'); /* grenades, then the first one: flashbang */
  await page.keyboard.press('1');
  await expect.poll(async () => (await hooks(page)).nades.flash).toBe(1);
  await expect(page.locator('#buylist button[data-id="rifle"]')).toBeDisabled();
  await page.keyboard.press('b');
  await page.evaluate(() => ((window as any).__deadGround.test.roundTime(0.05)));
  await expect.poll(async () => (await df()).phase).toBe('live');
  await page.evaluate(() => (window as any).__deadGround.test.teleport(26.25, 16.25));
  await page.keyboard.down('e');
  await expect.poll(async () => (await df()).phase, { timeout: 120_000 }).toBe('planted');
  await page.keyboard.up('e');
  await page.evaluate(() => ((window as any).__deadGround.test.roundTime(0.05)));
  await expect.poll(async () => (await df()).score.t).toBe(1);
  expect(errors).toEqual([]);
});

test('bomb defusal: a guest joins the other team', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#coopname').fill('Host');
  const result = await page.evaluate(async () => {
    const d = (window as any).__deadGround;
    d.net.blockTransports({ peerjs: true, mqtt: true });
    d.net.host();
    const guest = d.net.mockGuest('Tester');
    d.net.startCoop();
    const state = d.state().ffa.df;
    const sides = Object.values(state.teams).sort();
    d.test.roundTime(0.05);
    await new Promise((r) => setTimeout(r, 3000));
    return { sides, got: guest.sent.map((m: { t: string }) => m.t) };
  });
  expect(result.sides).toEqual(['ct', 't']);
  expect(result.got).toContain('ffaSpawn');
  /* the sandbox may refuse the public message servers */
  expect(errors.filter((e) => !e.startsWith('WebSocket connection'))).toEqual([]);
});

test('strafing reaches run speed, a jump keeps it, and a counter-strafe stops', async ({ page }) => {
  await deploy(page);
  const slow = { timeout: 60_000 }; // the game runs in slow motion without a GPU
  const speed = async () => (await hooks(page)).speed;
  await page.keyboard.down('a');
  await expect.poll(speed, slow).toBeGreaterThan(4);
  await page.keyboard.down(' ');
  await expect.poll(async () => (await hooks(page)).player.grounded, slow).toBe(false);
  expect(await speed()).toBeGreaterThan(4);
  await page.keyboard.up(' ');
  await page.keyboard.up('a');
  await expect.poll(async () => (await hooks(page)).player.grounded, slow).toBe(true);
  await expect.poll(speed, slow).toBeLessThan(0.3);
});

test('every zombie and prop model loads, and a shot to the head counts as one', async ({ page }) => {
  const errors = collectErrors(page);
  await deploy(page);
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.models().length), { timeout: 45_000 }).toBe(56);
  const heads = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    return ['walker', 'runner', 'screamer', 'spitter', 'exploder', 'leaper', 'bloater', 'armored', 'stalker', 'brute'].map((k) => {
      const z = t.spawn(k, 0, 8);
      z.mesh.group.updateWorldMatrix(true, true);
      const h = z.pos.clone();
      z.mesh.headG.getWorldPosition(h);
      return k + ' ' + !!t.bodyHit(z, { x: h.x, y: h.y + 0.03, z: h.z + 5 }, { x: 0, y: 0, z: -1 })?.head;
    });
  });
  expect(heads.filter((h) => h.endsWith('false'))).toEqual([]);
  expect(errors).toEqual([]);
});
