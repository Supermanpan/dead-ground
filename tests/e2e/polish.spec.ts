/* eslint-disable @typescript-eslint/no-explicit-any -- the game exposes its test hooks on window */
import { lookOf } from '../../src/net/looks';
import { expect, test, type Page } from '@playwright/test';
import { open } from './open';

const hooks = (page: Page) => page.evaluate(() => (window as any).__deadGround.state());
const slow = { timeout: 170_000 }; // the game runs in slow motion without a GPU
const deploy = async (page: Page) => {
  await open(page);
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked).toBe(true);
};

test('difficulty is chosen, remembered and changes the horde', async ({ page }) => {
  await open(page);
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
  await page.keyboard.down('Shift');
  await expect.poll(async () => (await hooks(page)).sprinting, slow).toBe(true);
  // the gun fires while the slide is still going
  const fired = page.evaluate(() => new Promise<boolean>((done) => {
    const d = (window as any).__deadGround;
    const start = d.state().shots;
    const watch = () => {
      const s = d.state();
      if (s.shots > start) done(s.slide > 0);
      else { if (s.slide > 0) d.test.fire(); requestAnimationFrame(watch); }
    };
    watch();
  }));
  await page.keyboard.down('c');
  expect(await fired).toBe(true);
});

test('a slide goes the way you move, not the way you look', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  // on the south plaza, looking north and running east
  await page.evaluate(() => (window as any).__deadGround.test.teleport(-10, 27.3, 2.4, 0));
  await page.keyboard.down('d');
  await expect.poll(async () => (await hooks(page)).speed, slow).toBeGreaterThan(5);
  const path = page.evaluate(() => new Promise<{ x: number; z: number }>((done) => {
    const d = (window as any).__deadGround;
    let from: { x: number; z: number } | null = null;
    const watch = () => {
      const s = d.state();
      if (s.slide > 0 && !from) from = { x: s.player.x, z: s.player.z };
      if (from && s.slide <= 0) done({ x: s.player.x - from.x, z: s.player.z - from.z });
      else requestAnimationFrame(watch);
    };
    watch();
  }));
  await page.keyboard.down('c');
  const { x, z } = await path;
  expect(x).toBeGreaterThan(2);
  expect(Math.abs(z)).toBeLessThan(0.5);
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

test('only the maps that exist are offered, and a saved deleted map moves to a real one', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('dg_map', 'sandgate'); } });
  await open(page);
  const shown = () => page.locator('#maprow button:visible').allTextContents();
  expect(await shown()).toEqual(['Ruined City', 'Ashgrove']);
  await page.locator('.mode[data-mode="defuse"]').click();
  expect(await shown()).toEqual(['Cinder Village', 'Dust 2', 'Mirage', 'Duneside', 'Jungle Temple']);
  await expect(page.locator('#maprow button[data-map="classic"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.mode[data-mode="ffa"]').click();
  expect(await shown()).toEqual(['Dust 2', 'Mirage', 'Duneside', 'Jungle Temple']);
  await expect(page.locator('#maprow button[data-map="duneside"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.reload();
  await page.locator('#startbtn:enabled').waitFor({ timeout: 60_000 });
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.reload();
  await page.locator('#startbtn:enabled').waitFor({ timeout: 60_000 });
  await page.locator('.mode[data-mode="defuse"]').click();
  await expect(page.locator('#maprow button[data-map="temple"]')).toHaveAttribute('aria-pressed', 'true');
});

test('free for all can be played on Duneside', async ({ page }) => {
  await open(page);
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

test('Dust 2 plays in both match modes: you stand on its floor, its walls stop you and its bullets, and the bomb goes down on A', async ({ page }) => {
  await open(page);
  const at = (v: number) => (v - 750) * 3.6475 * 0.0254;
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="dust2"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.bottom(0, 50)), slow).toBeGreaterThan(4); // loaded
  // up the middle of mid, from the doors to the top
  await page.evaluate(([x, z]) => (window as any).__deadGround.test.teleport(x, z, 1.7, Math.PI), [at(735), at(700)]);
  await page.keyboard.down('w');
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(3);
  await page.keyboard.up('w');
  // against the wall of T spawn: you stop in front of it, and so does a bullet
  const wall = await page.evaluate(([x, z]) => {
    const t = (window as any).__deadGround.test;
    return t.ray({ x, y: t.bottom(x, z) + 1.5, z }, { x: 0, y: 0, z: 1 }, 40).t;
  }, [at(640), at(1290)]);
  expect(wall).toBeGreaterThan(1);
  expect(wall).toBeLessThan(8);

  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#maprow button[data-map="dust2"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.bottom(0, 50)), slow).toBeGreaterThan(4);
  expect(Math.abs((await hooks(page)).player.y - 8.2)).toBeLessThan(0.6); // on the hill of T spawn
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05));
  await expect.poll(async () => (await hooks(page)).ffa.df.phase, slow).toBe('live');
  await expect(page.locator('body')).toContainText('plant it at A or B');
  await page.evaluate(([x, z]) => (window as any).__deadGround.test.teleport(x, z, 7.4, 0), [at(1120), at(370)]);
  await page.keyboard.down('e');
  await expect.poll(async () => (await hooks(page)).ffa.df.phase, slow).toBe('planted');
  await page.keyboard.up('e');
  expect((await hooks(page)).ffa.df.bomb.site).toBe('A');
});

test('Mirage plays in both match modes: you stand on its floor, its walls stop you, and the bomb goes down on B', async ({ page }) => {
  await open(page);
  const at = (v: number) => (v - 750) * 0.055;
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="mirage"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect.poll(() => page.evaluate(([x, z]) => (window as any).__deadGround.test.bottom(x, z), [at(800), at(1240)]), slow).toBeGreaterThan(3); // loaded
  // out of mid and up the connector
  await page.evaluate(([x, z]) => (window as any).__deadGround.test.teleport(x, z, 2, Math.PI), [at(732), at(740)]);
  expect((await hooks(page)).player.y).toBeLessThan(2.6);
  await page.keyboard.down('w');
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(3.2);
  await page.keyboard.up('w');

  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#maprow button[data-map="mirage"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect.poll(() => page.evaluate(([x, z]) => (window as any).__deadGround.test.bottom(x, z), [at(800), at(1240)]), slow).toBeGreaterThan(3);
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05));
  await expect.poll(async () => (await hooks(page)).ffa.df.phase, slow).toBe('live');
  await page.evaluate(([x, z]) => (window as any).__deadGround.test.teleport(x, z, 3.9, 0), [at(232), at(390)]);
  await page.keyboard.down('e');
  await expect.poll(async () => (await hooks(page)).ffa.df.phase, slow).toBe('planted');
  await page.keyboard.up('e');
  expect((await hooks(page)).ffa.df.bomb.site).toBe('B');
});

test('a host can change mode and map in the lobby, and the guest follows', async ({ page }) => {
  await open(page);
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

test('sprint can be set to toggle, and every setting is in the Esc menu', async ({ page }) => {
  await deploy(page);
  await page.keyboard.press('p');
  await expect(page.locator('#paused')).toBeVisible();
  for (const id of ['#sens3', '#mixbtn1', '#soundbtn1']) await expect(page.locator(`#paused ${id}`)).toBeVisible();
  await page.locator('#paused [data-sprint="toggle"]').click();
  await page.locator('#resumebtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.keyboard.down('w');
  await page.waitForTimeout(800);
  await page.keyboard.down('Shift');
  await page.waitForTimeout(800);
  await page.keyboard.up('Shift');
  await expect.poll(async () => (await hooks(page)).sprinting, slow).toBe(true);
  await page.keyboard.up('w');
  await expect.poll(async () => (await hooks(page)).sprinting, slow).toBe(false);
  // back in the main menu, the settings are where they were
  await page.keyboard.press('p');
  await page.locator('#exitbtn').click();
  await page.locator('#exitbtn').click();
  await page.locator('.tabs button[data-tab="settings"]').click();
  await expect(page.locator('#start [data-sprint="toggle"]')).toHaveAttribute('aria-pressed', 'true');
});

test('getting hurt points at the attacker', async ({ page }) => {
  await deploy(page);
  const turn = () => page.evaluate(() => {
    const d = (window as any).__deadGround;
    d.test.teleport(0, 0, 0, 0); // facing -z
    d.test.hurt(5, 10, 0); // from the right
    const m = new DOMMatrix(getComputedStyle(document.querySelector('#dmgdir i')!).transform);
    return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
  });
  expect(await turn()).toBe(90);
  // zombies that walk up would hurt us again, so keep them away while it fades
  await expect.poll(() => page.evaluate(() => { (window as any).__deadGround.test.killAll(); return document.querySelectorAll('#dmgdir i').length; }), { timeout: 180_000 }).toBe(0); // 1.8 game seconds, which is over a minute without a graphics card
});

test('chat goes to everyone, or only to your team, and the dead watch a team-mate', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#maprow button[data-map="duneside"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any;
    const net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    w.guests = [net.mockGuest('Ann'), net.mockGuest('Bo'), net.mockGuest('Cy')];
    net.startCoop();
  });
  await expect.poll(async () => (await hooks(page)).ffa?.df?.phase, slow).toBe('freeze');
  await page.evaluate(() => (window as any).guests[0].send({ t: 'chat', text: '<b>hi</b>   all', from: 'fake' }));
  await expect(page.locator('#chatlog p')).toHaveText('Ann: <b>hi</b> all');
  const got = () => page.evaluate(() => (window as any).guests.map((g: any) => g.sent.filter((m: any) => m.t === 'chat').length));
  expect(await got()).toEqual([1, 1, 1]);
  await page.keyboard.press('Enter');
  await page.keyboard.type('wasd hello');
  await page.keyboard.press('Enter');
  await expect(page.locator('#chatbox')).toBeHidden();
  expect(await got()).toEqual([2, 2, 2]);
  await page.waitForTimeout(700);
  await page.keyboard.press('u');
  await page.keyboard.type('secret');
  await page.keyboard.press('Enter');
  expect((await got()).reduce((a: number, b: number) => a + b)).toBe(7); // one team-mate

  // an enemy kills the host, whose camera then follows the team-mate, far away
  const info = await page.evaluate(() => {
    const d = (window as any).__deadGround;
    const s = d.net.state();
    const teams = d.state().ffa.df.teams;
    const others = s.players.map((p: any) => p.id).filter((id: string) => id !== s.myId);
    d.test.roundTime(0.05);
    return { me: s.myId, mate: others.findIndex((id: string) => teams[id] === teams[s.myId]), foe: others.findIndex((id: string) => teams[id] !== teams[s.myId]) };
  });
  await expect.poll(async () => (await hooks(page)).ffa.df.phase, slow).toBe('live');
  await expect.poll(async () => {
    await page.evaluate(({ foe, me }) => (window as any).guests[foe].send({ t: 'ffaHit', target: me, weapon: 'pistol', hit: { head: 1 } }), info);
    return page.evaluate(() => (window as any).__deadGround.net.state().dead);
  }, slow).toBe(true);
  const before = (await hooks(page)).player;
  const walk = (x: number) => page.evaluate(({ mate, x }) => (window as any).guests[mate].send({ t: 'input', x, y: 4.6, z: 20, yaw: 1, pitch: 0.2, hp: 100, grounded: true }), { ...info, x });
  const cam = () => page.evaluate(() => (window as any).__deadGround.test.camera());
  // in steps the host accepts
  const start = await page.evaluate(({ mate }) => { const s = (window as any).__deadGround.net.state(); return s.players.filter((p: any) => p.id !== s.myId)[mate]; }, info);
  for (let i = 1; i <= 8; i++) { await page.evaluate(({ mate, x, z, i }) => (window as any).guests[mate].send({ t: 'input', x: x + ((-10 - x) * i) / 8, y: 4.6, z: z + ((20 - z) * i) / 8, yaw: 1, pitch: 0.2, hp: 100, grounded: true }), { ...info, x: start.x, z: start.z, i }); await page.waitForTimeout(400); }
  await walk(-10);
  await expect.poll(async () => Math.hypot((await cam())[0] + 10, (await cam())[2] - 20), slow).toBeLessThan(0.3);
  const after = (await hooks(page)).player;
  expect([after.x, after.z]).toEqual([before.x, before.z]); // the body did not move
});

test('defusal: chat opens with the mouse locked, and the number keys follow the slots', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const held = async () => (await hooks(page)).weapon;
  for (const [key, text] of [['Enter', 'hello 1234'], ['u', 'team 5']] as const) {
    await page.keyboard.press(key);
    await expect(page.locator('#chatin')).toBeFocused();
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
    await expect(page.locator('#chatlog p').last()).toContainText(text);
  }
  expect((await hooks(page)).locked).toBe(true);
  await page.evaluate(() => { const d = (window as any).__deadGround; d.test.money(9000); });
  await page.keyboard.press('b');
  for (const k of ['51', '41', '63', '61', '62']) { await page.keyboard.press(k[0]!); await page.keyboard.press(k[1]!); await page.waitForTimeout(400); } // AK, Nova, HE, flash, smoke
  await page.keyboard.press('b');
  await expect.poll(async () => (await hooks(page)).ffa.df.guns[Object.keys((await hooks(page)).ffa.df.guns)[0]!], slow).toMatchObject({ primary: 1 }); // the Nova took the AK's place
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  for (const [key, id] of [['1', 'shotgun'], ['2', 'pistol'], ['3', 'knife'], ['4', 'nade']] as const) {
    await expect.poll(async () => { await page.keyboard.press(key === '4' ? '3' : key); return held(); }, slow).toBe(key === '4' ? 'knife' : id);
    if (key === '4') { await expect.poll(async () => (await hooks(page)).switchT, slow).toBeLessThanOrEqual(0); await page.keyboard.press('4'); await expect.poll(held, slow).toBe('nade'); }
  }
  const kinds = new Set<string | null>();
  for (let i = 0; i < 3; i++) { kinds.add(await page.locator('#weaponname').textContent()); await page.keyboard.press('4'); await page.waitForTimeout(500); }
  expect([...kinds].sort()).toEqual(['Flashbang', 'HE', 'Smoke']);
});

test('defusal: the dead drop their guns and others pick them up', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any;
    const net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    w.guests = [net.mockGuest('Ann'), net.mockGuest('Bo')];
    net.startCoop();
    w.__deadGround.test.money(9000);
  });
  await expect.poll(async () => (await hooks(page)).ffa?.df?.phase, slow).toBe('freeze');
  // the guest on the other side buys a rifle
  const info = await page.evaluate(() => {
    const d = (window as any).__deadGround;
    const s = d.net.state();
    const teams = d.state().ffa.df.teams;
    const others = s.players.filter((p: any) => p.id !== s.myId);
    const foe = others.findIndex((p: any) => teams[p.id] !== teams[s.myId]);
    (window as any).guests[foe].send({ t: 'dfBuy', item: 'rifle' });
    d.test.roundTime(0.05);
    return { me: s.myId, foe, foeId: others[foe].id };
  });
  const df = async () => (await hooks(page)).ffa.df;
  await expect.poll(async () => (await df()).phase, slow).toBe('live');
  expect((await df()).guns[info.foeId].primary).toBe(0);
  await expect.poll(async () => { await page.evaluate((i) => (window as any).__deadGround.test.claim(i.foeId, 'pistol', 1), info); return (await df()).drops.length; }, slow).toBe(1);
  expect((await df()).guns[info.foeId].primary).toBeNull();
  const drop = (await df()).drops[0];
  await page.evaluate((d) => (window as any).__deadGround.test.teleport(d.x, d.z, d.y), drop);
  await expect.poll(async () => (await df()).guns[info.me].primary, slow).toBe(0);
  await expect.poll(async () => (await hooks(page)).weapon, slow).toBe('rifle');
  expect((await df()).drops).toEqual([]);
});

test('defusal buy menu: columns, no armour, auto-buy, re-buy and a gun for a team-mate', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const df = async () => (await hooks(page)).ffa.df;
  const mine = async (what: string) => Object.values((await df())[what])[0] as any;
  await page.evaluate(() => (window as any).__deadGround.test.money(9000));
  await page.keyboard.press('b');
  await expect(page.locator('#buylist .buycol')).toHaveCount(6);
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(false); // the mouse is free to click
  await expect(page.locator('#paused')).toBeHidden();
  await expect(page.locator('#buylist [data-id="vest"], #buylist [data-id="helmet"]')).toHaveCount(0);
  await expect(page.locator('#armorstat')).toBeHidden();
  await page.locator('[data-id="rifle"]').click({ modifiers: ['Control'] });
  await expect.poll(async () => (await df()).drops.length, slow).toBe(1);
  expect((await mine('guns')).primary).toBeNull();
  expect(await mine('money')).toBe(9000 - 2700);
  await page.keyboard.press('F3');
  await expect.poll(async () => (await mine('guns')).primary, slow).toBe(0);
  await page.locator('[data-id="deagle"]').click();
  await expect.poll(async () => (await mine('guns')).pistol, slow).toBe(15);
  await page.keyboard.press('Escape');
  await expect(page.locator('#buymenu')).toBeHidden();

  // die, and buy the same again next round
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05));
  await expect.poll(async () => (await df()).phase, slow).toBe('live');
  const id = Object.keys((await df()).guns)[0]!;
  await expect.poll(async () => { await page.evaluate((i) => (window as any).__deadGround.test.claim(i, 'sniper', 1), id); return (await mine('guns')).primary; }, slow).toBeNull();
  await expect.poll(async () => {
    const d = await df();
    if (d.round < 2) await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05)); // but leave round 2 its buy time
    return d.round;
  }, slow).toBe(2);
  await page.evaluate(() => (window as any).__deadGround.test.money(9000));
  await expect.poll(async () => { if (!(await page.locator('#buymenu').isVisible())) await page.keyboard.press('b'); return page.locator('#buymenu').isVisible(); }, slow).toBe(true);
  await page.keyboard.press('F4');
  await expect.poll(async () => (await mine('guns')).pistol, slow).toBe(15); // the main gun may have been picked up instead of bought
});

test('every gun on sale can be fired, and shows its name', async ({ page }) => {
  test.setTimeout(1_200_000); // 21 guns, one after the other, without a GPU
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const names = new Set<string | null>();
  for (let i = 10; i < 31; i++) {
    await page.evaluate((n) => { const t = (window as any).__deadGround.test; t.unlock(n); t.switchTo(n); }, i);
    await expect.poll(async () => (await hooks(page)).weaponIdx, slow).toBe(i);
    const before = (await hooks(page)).ammo[i];
    await expect.poll(async () => { await page.evaluate(() => (window as any).__deadGround.test.fire()); return (await hooks(page)).ammo[i]; }, slow).toBeLessThan(before);
    names.add(await page.locator('#weaponname').textContent());
  }
  expect(names.size).toBe(21);
  expect(errors).toEqual([]);
});

test('defusal: a bought pistol takes slot 2, and the Zeus shares slot 3', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.money(9000));
  await page.keyboard.press('b');
  await expect(page.locator('#buylist .buycard')).toHaveCount(33); // everything but the defuse kit
  await page.locator('[data-id="deagle"]').click();
  await page.locator('[data-id="zeus"]').click();
  await page.locator('[data-id="scar20"]').click();
  await page.keyboard.press('b');
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect(page.locator('#slots')).toContainText('SCAR-20');
  const press = async (key: string, want: string) =>
    expect.poll(async () => { const s = await hooks(page); if (s.weapon !== want && s.switchT <= 0) await page.keyboard.press(key); return s.weapon; }, slow).toBe(want);
  await press('2', 'deagle');
  await press('1', 'scar20');
  await press('3', 'knife');
  await press('3', 'zeus');
});

test('free for all buy menu: everything is free, any time, and kept after dying', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any;
    const net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    w.guest = net.mockGuest('Ann');
    net.startCoop();
  });
  const s = () => hooks(page);
  await expect.poll(async () => (await s()).weapon, slow).toBe('rifle');
  await page.keyboard.press('b');
  await expect(page.locator('#buylist .buycol')).toHaveCount(6);
  await expect(page.locator('#buylist .buycard')).toHaveCount(33);
  expect(await page.locator('#buylist .buycard em').allTextContents()).not.toContainEqual(expect.stringContaining('$'));
  await expect(page.locator('#buyauto')).toBeHidden();
  for (const id of ['deagle', 'zeus', 'negev', 'smoke']) await page.locator(`#buylist [data-id="${id}"]`).click();
  await expect.poll(async () => (await s()).weapon, slow).toBe('negev');
  expect((await s()).nades).toMatchObject({ he: 1, flash: 1, smoke: 1 });
  const id = await page.evaluate(() => (window as any).__deadGround.net.state().myId);
  await page.keyboard.press('b');
  await expect(page.locator('#buymenu')).toBeHidden();
  await expect(page.locator('#slots')).toContainText('Desert Eagle');

  // die, change the main gun while waiting, and come back with all of it
  await expect.poll(async () => { await page.evaluate((i) => (window as any).__deadGround.test.claim(i, 'sniper', 1), id); return (await s()).ffa.stats[id].deaths; }, slow).toBe(1);
  await page.keyboard.press('b');
  await page.locator('#buylist [data-id="m4a4"]').click();
  await expect.poll(async () => (await s()).ffa.stats[id].dead, slow).toBe(false);
  const guns = (await s()).ffa.kit.guns;
  expect(guns.zeus).toBe(true);
  expect((await s()).nades.smoke).toBe(1);
  await expect(page.locator('#slots')).toContainText('M4A4');
  expect(errors).toEqual([]);
});

test('the gun stand sells every gun and B sells the rest, and the keys follow the order bought', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await deploy(page);
  await page.evaluate(() => (window as any).__deadGround.test.addCoins(20000));
  await page.keyboard.press('b');
  await expect(page.locator('#buylist .buycol')).toHaveCount(4);
  const ids = () => page.locator('#buylist .buycard').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id));
  expect(await ids()).not.toContain('famas');
  for (const id of ['barricade', 'armor', 'molotov']) await page.locator(`#buylist [data-id="${id}"]`).click();
  await page.keyboard.press('b');
  await expect.poll(async () => (await hooks(page)).paused, slow).toBe(false);
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); t.teleport(-43.5, 2.7); t.interact(); });
  await expect(page.locator('#buylist .buycol')).toHaveCount(5);
  for (const id of ['famas', 'zeus', 'katana', 'launcher']) expect(await ids()).toContain(id);
  for (const id of ['famas', 'zeus']) await page.locator(`#buylist [data-id="${id}"]`).click();
  const s = await hooks(page);
  expect(s.barricadeStock).toBe(1);
  expect(s.nades.molotov).toBe(1);
  expect(s.reserve[25]).toBeGreaterThan(0);
  await page.keyboard.press('b');
  await expect.poll(async () => (await hooks(page)).paused, slow).toBe(false);
  await expect(page.locator('#slots')).toContainText('FAMAS');
  const press = async (key: string, want: string) =>
    expect.poll(async () => { const t = await hooks(page); if (t.weapon !== want && t.switchT <= 0) await page.keyboard.press(key); return t.weapon; }, slow).toBe(want);
  await press('1', 'pistol');
  await press('2', 'famas');
  await press('3', 'zeus');
  expect(errors).toEqual([]);
});

test('players are the CT and T characters, by team, holding the gun they carry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const net = (window as any).__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    for (const n of ['Ann', 'Bob', 'Cy']) net.mockGuest(n);
    net.startCoop();
  });
  const net = () => page.evaluate(() => (window as any).__deadGround.net.state());
  await expect.poll(async () => (await net()).characters.length, slow).toBe(3);
  const mine = (await net()).myId;
  const teams = (await hooks(page)).ffa.df.teams;
  const expected = Object.keys(teams).filter((id) => id !== mine && teams[id] === 'ct').length;
  await expect.poll(async () => (await net()).characters.filter((c: string) => c === 'soldier').length, slow).toBe(expected);
  expect((await net()).characters.every((c: string) => c === 'soldier' || c === 'terrorist')).toBe(true);
  const arms = (side: string) => page.evaluate(([id, s]) => (window as any).__deadGround.test.match((f: any) => { f.df.teams[id!] = s; }), [mine, side]);
  const worn = () => page.evaluate(() => (window as any).__deadGround.test.armsWorn());
  await arms('ct');
  await expect.poll(worn, slow).toBe('soldier'); // your own arms match what the others see
  await arms('t');
  await expect.poll(worn, slow).toBe('terrorist');
  expect(errors).toEqual([]);
});

test('Jungle Temple: one site to plant at and water to wade', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="defuse"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const s = () => hooks(page);
  const go = (x: number, z: number, h: number, yaw = 0) =>
    page.evaluate(([a, b, c, d]) => (window as any).__deadGround.test.teleport(a - 36, b - 39, c + 2.4, d), [x, z, h, yaw] as const);
  expect((await s()).player.y).toBeCloseTo(2.4, 1); // level with the banks
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05));
  await expect.poll(async () => (await s()).ffa.df.phase, slow).toBe('live');
  await expect(page.locator('body')).toContainText('plant it at A');
  await expect(page.locator('body')).not.toContainText('plant it at A or B');

  // off the rope bridge you fall in, and the steps bring you out again
  await go(47, 45, 0);
  await expect.poll(async () => (await s()).player.y, slow).toBeLessThan(0.1);
  await go(51, 44.6, -2.4, Math.PI);
  await page.keyboard.down('w');
  await expect.poll(async () => (await s()).player.y, slow).toBeGreaterThan(2.3);
  await page.keyboard.up('w');

  await go(29, 28, 0);
  await page.keyboard.down('e');
  await expect.poll(async () => (await s()).ffa.df.phase, slow).toBe('planted');
  await page.keyboard.up('e');
  expect((await s()).ffa.df.bomb.site).toBe('A');
  expect(errors).toEqual([]);
});

test('free for all can be played in Jungle Temple, and a guest gets the same map', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any;
    const net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host();
    w.guest = net.mockGuest('Ann');
    net.startCoop();
  });
  const start = await page.evaluate(() => (window as any).guest.sent.filter((m: { t: string }) => m.t === 'start').pop());
  expect([start.mode, start.map]).toEqual(['ffa', 'temple']);
  await expect.poll(async () => (await hooks(page)).player.y, slow).toBeGreaterThan(-0.1);
  // the guest runs through the river next to us: splashes play without trouble
  for (let i = 0; i < 6; i++) {
    await page.evaluate((n) => (window as any).guest.send({ t: 'input', x: 12 + n, y: 0, z: 2, yaw: 0, pitch: 0, weapon: 0, hp: 100, maxhp: 100, grounded: true }), i);
    await page.waitForTimeout(400);
  }
  expect(errors).toEqual([]);
});

test('bullets leave holes that fade, and only where something is hit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await deploy(page);
  await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.killAll();
    t.teleport(-6, -46, 0, 0); // facing the warehouse wall
  });
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.camera()[2]), slow).toBeLessThan(-45); // the view has to get there first
  await page.evaluate(() => (window as any).__deadGround.test.fire());
  const holes = () => page.evaluate(() => (window as any).__deadGround.test.holes());
  await expect.poll(async () => (await holes()).length, slow).toBeGreaterThan(0);
  const [x, , z] = (await holes())[0];
  expect(Math.abs(x + 6)).toBeLessThan(2);
  expect(z).toBeGreaterThan(-52.3);
  expect(z).toBeLessThan(-51);
  const left = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.ageHoles(18);
    const at18 = t.holes().length;
    t.ageHoles(12);
    return [at18, t.holes().length];
  });
  expect(left[0]).toBeGreaterThan(0);
  expect(left[1]).toBe(0);
  expect(errors).toEqual([]);
});

test('turrets cannot see through walls and the shield covers only itself', async ({ page }) => {
  await deploy(page);
  const r = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.killAll();
    t.spawn('walker', 0, -60); // inside the warehouse
    const behind = t.companionTarget(0, 1.05, -48, 34, 0, null);
    t.killAll();
    t.spawn('walker', -14, -40);
    const open = t.companionTarget(-14, 1.05, -30, 34, 0, null);
    t.killAll();
    const a = t.spawn('armored', 10, 0);
    a.mesh.group.rotation.y = 0; // looks towards +z
    a.mesh.group.position.set(10, 0, 0);
    a.mesh.group.updateMatrixWorld(true);
    const s = a.mesh.group.scale.y;
    const chest = a.mesh.torsoG.localToWorld(a.mesh.group.position.clone().set(0, 0.12, 0.46));
    return {
      behind: !!behind, open: !!open,
      front: t.shield(chest.x, chest.y, 5, chest.x, chest.y, 0),
      legs: t.shield(10, 0.4 * s, 5, 10, 0.4 * s, 0),
      side: t.shield(15, chest.y, 0, 10, chest.y, 0),
      back: t.shield(10, chest.y, -5, 10, chest.y, -0.1),
      head: t.shield(10, 1.75 * s, 5, 10, 1.75 * s, 0),
    };
  });
  expect(r).toEqual({ behind: false, open: true, front: true, legs: false, side: false, back: false, head: false });
});

test('every kind of gun can be fired and reloaded, and the shotgun loads shell by shell', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  for (const gun of [0, 1, 2, 4, 6, 11, 14, 20]) { // AK, Nova, USP, AWP, M79, dual pistols, R8, P90
    await page.evaluate((i) => { const t = (window as any).__deadGround.test; t.unlock(i); t.switchTo(i); }, gun);
    const ammo = async () => (await hooks(page)).ammo[gun];
    const full = await ammo();
    await expect.poll(async () => { await page.evaluate(() => (window as any).__deadGround.test.fire()); return ammo(); }, slow).toBeLessThan(full);
    await expect.poll(async () => { await page.keyboard.press('r'); return (await hooks(page)).reloadT; }, slow).toBeGreaterThan(0);
  }
  await page.evaluate(() => (window as any).__deadGround.test.switchTo(1));
  const before = (await hooks(page)).ammo[1];
  await expect.poll(async () => { await page.keyboard.press('r'); return (await hooks(page)).ammo[1]; }, { timeout: 150_000 }).toBe(before + 1);
  expect(errors).toEqual([]);
});

test('the knife slashes with left click and stabs with right click', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.switchTo(8));
  await expect.poll(async () => (await hooks(page)).weapon, slow).toMatch(/knife/i);
  const shots = async () => (await hooks(page)).shots;
  const start = await shots();
  await expect.poll(async () => { await page.evaluate(() => (window as any).__deadGround.test.fire()); return shots(); }, slow).toBeGreaterThan(start);
  const slashed = await shots();
  await page.mouse.down({ button: 'right' });
  await expect.poll(shots, slow).toBeGreaterThan(slashed);
  await page.mouse.up({ button: 'right' });
  expect((await hooks(page)).ads).toBe(0); // no aiming down a knife
  expect(errors).toEqual([]);
});

test('the menu song plays on the title screen, stops in a match and comes back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const music = () => page.evaluate(() => (window as any).__deadGround.test.music());
  await page.locator('.tabs button[data-tab="settings"]').click();
  await page.locator('#mixbtn1').click();
  await expect(page.locator('#mix-music')).toBeVisible();
  await expect.poll(async () => (await music()).at, slow).toBeGreaterThan(1); // really moving along
  // near its end the second player takes over from the start
  const turn = (await music()).turn;
  await page.evaluate(() => (window as any).__deadGround.test.musicSeek(162));
  await expect.poll(async () => (await music()).turn, slow).not.toBe(turn);
  expect((await music()).at).toBeLessThan(20);
  await page.locator('#mixclose').click();
  await page.locator('.tabs button[data-tab="play"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await music()).playing, slow).toBe(false);
  await page.keyboard.press('p');
  await page.locator('#exitbtn').click();
  await page.locator('#exitbtn').click();
  await expect.poll(async () => (await music()).playing, slow).toBe(true);
  expect(errors).toEqual([]);
});

test('you can jump onto a log in Jungle Temple from a standstill', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.teleport(56 - 36, 26.05 - 39, 2.4, -0.2)); // right against it, facing it
  await page.waitForTimeout(3000);
  expect((await hooks(page)).player.y).toBeCloseTo(2.4, 1);
  await page.keyboard.down('w');
  await page.keyboard.down(' ');
  await expect.poll(async () => { const p = (await hooks(page)).player; return p.grounded && p.y > 3.3; }, { timeout: 60_000, intervals: [100] }).toBe(true);
  await page.keyboard.up(' ');
  await page.keyboard.up('w');
});

test('a failed objective makes the next wave harder, once', async ({ page }) => {
  test.setTimeout(400_000);
  await deploy(page);
  const run = (code: string) => page.evaluate((c) => new Function('t', c)((window as any).__deadGround.test), code);
  await run("t.objective('hold'); t.failObjective();");
  expect((await hooks(page)).hardWave).toBe(2);
  await run('t.killAll(); t.nextWave();');
  await expect(page.locator('#killfeed')).toContainText('Punishment wave');
  const hard = (await hooks(page)).waveSize;
  const brute = "return t.zombies().filter(function(z){ return z[0]==='brute'; })";
  expect(await run(brute + '.length')).toBeGreaterThanOrEqual(2);
  const tough = await run(brute + '[0][1]');
  await run('t.failObjective && 0; t.killAll(); t.nextWave();'); // the new wave has its own objective, still open
  await run("t.spawn('brute')");
  expect((await hooks(page)).wave).toBe(3);
  expect((await hooks(page)).waveSize).toBeLessThan(hard * 1.4);
  expect(await run(brute + '[0][1]')).toBeLessThan(tough);
});

test('other players can be heard running, and not when they crouch', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any, net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host(); w.guest = net.mockGuest('Ann'); net.startCoop();
  });
  await expect.poll(async () => (await hooks(page)).ffa !== null, slow).toBe(true);
  const heard = () => page.evaluate(() => (window as any).__deadGround.test.steps());
  // stand next to Ann: the host refuses guests who leap across the map
  await page.evaluate(() => {
    const g = (window as any).__deadGround, ann = g.net.state().players.find((p: { name: string }) => p.name === 'Ann');
    g.test.teleport(ann.x, ann.z + 3, ann.y);
  });
  await page.waitForTimeout(4000);
  const walk = (crouch: boolean) => page.evaluate((low) => {
    const w = window as any, p = w.__deadGround.state().player;
    clearInterval(w.walker);
    const time = () => w.__deadGround.state().ffa.time, t0 = time();
    w.walker = setInterval(() => {
      const d = (t0 - time()) * (low ? 2 : 5.5); // by the game's own clock, which is slow without a GPU
      w.guest.send({ t: 'input', x: p.x - 4 + (d % 8), y: p.y, z: p.z + 3, yaw: 0, pitch: 0, weapon: 0, hp: 100, maxhp: 100, grounded: true, crouch: low });
    }, 30);
  }, crouch);
  await walk(true);
  await page.waitForTimeout(35000);
  const quiet = await heard();
  await walk(false);
  await expect.poll(heard, { timeout: 120_000 }).toBeGreaterThan(quiet);
  expect(quiet).toBe(0);
  expect(errors).toEqual([]);
});

test('paintball marks are chosen in the settings, and shots throw out empty cases', async ({ page }) => {
  await open(page);
  await page.locator('[role="tab"]', { hasText: 'Settings' }).click();
  await expect(page.locator('[data-marks="holes"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-marks="paint"]').click();
  await page.reload();
  await expect(page.locator('[data-marks="paint"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); t.teleport(-6, -46, 0, 0); });
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.camera()[2]), slow).toBeLessThan(-45);
  await page.evaluate(() => (window as any).__deadGround.test.fire());
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.cases().length), slow).toBeGreaterThan(0);
  const marks = await page.evaluate(() => (window as any).__deadGround.test.marks());
  expect(marks.length).toBeGreaterThan(0);
  expect(marks[0]).toBeGreaterThan(0);
});

test('after a match everyone is back in the lobby and the host can start another mode', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any, net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host(); w.guest = net.mockGuest('Ann'); net.startCoop();
  });
  await expect.poll(async () => (await hooks(page)).ffa !== null, slow).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.endMatch());
  await expect(page.locator('#ffaover')).toBeVisible(slow);
  await expect(page.locator('#ffaover .lobbynote')).toContainText('back to the lobby in');
  await page.evaluate(() => (document.querySelector('#ffaover .tolobby') as HTMLElement).click()); // the browser's own click is slower than the countdown
  await expect(page.locator('#start')).toBeVisible(slow);
  await expect(page.locator('#ffaover')).toBeHidden();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#lobbyplayers')).toContainText('Ann');
  expect(await page.evaluate(() => (window as any).guest.sent.some((m: { t: string }) => m.t === 'toLobby'))).toBe(true);

  // another mode, same people; and this time nobody presses anything at the end
  await page.locator('.mode[data-mode="zombies"]').click();
  await page.locator('#coopstartbtn').click();
  await expect.poll(async () => (await hooks(page)).mode, slow).toBe('zombies');
  const start = await page.evaluate(() => (window as any).guest.sent.filter((m: { t: string }) => m.t === 'start').pop());
  expect(start.mode).toBe('zombies');
  await expect(page.locator('#hud')).toBeVisible();
  await page.evaluate(() => (window as any).__deadGround.test.endMatch());
  await expect(page.locator('#lobbyplayers')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('#lobbyplayers')).toContainText('Ann');
  await expect(page.locator('#gameover')).toBeHidden();
  expect(errors).toEqual([]);
});

test('hitboxes follow the model: the head counts, the air beside it does not', async ({ page }) => {
  await deploy(page);
  const r = await page.evaluate(() => {
    const t = (window as any).__deadGround.test;
    t.killAll();
    const z = t.spawn('walker', 0, 0);
    const at = z.mesh.headG.getWorldPosition(z.pos.clone());
    const shoot = (dx: number, dy: number) => t.bodyHit(z, { x: at.x + dx, y: at.y + dy, z: at.z + 6 }, { x: 0, y: 0, z: -1 });
    return { head: shoot(0, 0), beside: shoot(0.2, 0), above: shoot(0, 0.25), chest: shoot(0, -0.4), wide: shoot(0.45, -0.9) };
  });
  expect(r.head.head).toBe(true);
  expect(r.beside).toBeNull();
  expect(r.above).toBeNull();
  expect(r.chest.head).toBe(false);
  expect(r.wide).toBeNull();
});

/* A co-op game hosted here with one pretend friend. */
async function squad(page: import('@playwright/test').Page, mode: string) {
  await open(page);
  await page.locator(`.mode[data-mode="${mode}"]`).click();
  await page.locator('#coopname').fill('Host');
  await page.evaluate(() => {
    const w = window as any, net = w.__deadGround.net;
    net.blockTransports({ peerjs: true, mqtt: true });
    net.host(); w.guest = net.mockGuest('Ann'); net.startCoop();
    w.say = (more: object) => {
      const me = w.__deadGround.state().player;
      w.guest.send({ t: 'input', x: me.x + 2, y: me.y, z: me.z + 2, yaw: 0, pitch: 0, weapon: 2, hp: 100, maxhp: 100, grounded: true, ...more });
    };
    w.sent = (t: string) => w.guest.sent.filter((m: { t: string }) => m.t === t);
  });
  await expect.poll(async () => (await hooks(page)).wave > 0 || (await hooks(page)).ffa !== null, slow).toBe(true);
}
const net3 = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__deadGround.test.net3());

test('the squad levels together and the game waits until everyone has picked', async ({ page }) => {
  await squad(page, 'zombies');
  await page.evaluate(() => { (window as any).__deadGround.test.killAll(); (window as any).say({}); (window as any).__deadGround.test.gainXP(24); });
  await expect.poll(async () => (await net3(page)).hold, slow).toEqual(['Host']);
  await page.evaluate(() => (window as any).say({ leveling: true }));
  await expect.poll(async () => (await net3(page)).hold, slow).toEqual(['Host', 'Ann']);
  const still = (await hooks(page)).time;
  await expect.poll(() => page.evaluate(() => (window as any).sent('snap').pop()?.lv?.[0]), slow).toBe(2); // the guest is told the level
  await page.evaluate(() => (document.querySelector('#cards .card') as HTMLElement).click());
  await page.evaluate(() => (document.querySelector('#confirmup') as HTMLElement).click());
  await expect.poll(async () => (await net3(page)).hold, slow).toEqual(['Ann']);
  await expect(page.locator('#holdnote')).toHaveText('Waiting for Ann to pick a skill');
  expect((await hooks(page)).time).toBe(still);
  await page.evaluate(() => { (window as any).say({}); });
  await expect.poll(async () => (await net3(page)).hold, slow).toBeNull();
});

test('downed players crawl and shoot, and the dead watch a friend', async ({ page }) => {
  await squad(page, 'zombies');
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); (window as any).say({}); t.teleport(0, 10, 0, 0); t.hurt(500); });
  await expect.poll(async () => (await net3(page)).downed, slow).toBe(true);
  const from = (await hooks(page)).player;
  await page.evaluate(() => { const w = window as any; w.keep = setInterval(() => { w.say({}); w.__deadGround.test.killAll(); w.__deadGround.test.keys.w = true; }, 100); });
  await expect.poll(async () => { const p = (await hooks(page)).player; return Math.hypot(p.x - from.x, p.z - from.z); }, slow).toBeGreaterThan(0.6);
  const ammo = (await hooks(page)).shots;
  await page.evaluate(() => (window as any).__deadGround.test.fire());
  await expect.poll(async () => (await hooks(page)).shots, slow).toBeGreaterThan(ammo);
  await page.evaluate(() => (window as any).__deadGround.test.bleedOut());
  await expect.poll(async () => (await net3(page)).dead, slow).toBe(true);
  await expect.poll(async () => (await net3(page)).spec !== null, slow).toBe(true);
  await expect(page.locator('#downedsub')).toContainText('Watching Ann');
});

test('the game goes on for everyone while the host looks at another tab', async ({ page }) => {
  await squad(page, 'zombies');
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await page.waitForTimeout(3000); // the browser draws nothing any more
  const time = async () => (await hooks(page)).time;
  const before = await time();
  await page.waitForTimeout(1500);
  expect(await time()).toBe(before);
  await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
  await expect.poll(time, slow).toBeGreaterThan(before + 2);
});

test('the menu button never breaks up the group, and a guest can leave a match and come back', async ({ page }) => {
  await squad(page, 'ffa');
  await page.evaluate(() => (window as any).guest.send({ t: 'away' }));
  await expect.poll(() => page.evaluate(() => (window as any).sent('snap').pop()?.players.find((p: { name: string }) => p.name === 'Ann')?.away), slow).toBe(true);
  const starts = await page.evaluate(() => (window as any).sent('start').length);
  await page.evaluate(() => (window as any).guest.send({ t: 'rejoin' }));
  await expect.poll(() => page.evaluate(() => (window as any).sent('start').length), slow).toBe(starts + 1);
  await page.evaluate(() => (window as any).__deadGround.test.endMatch());
  await expect(page.locator('#ffaover')).toBeVisible(slow);
  await page.evaluate(() => (document.querySelector('#ffa-menu') as HTMLElement).click());
  await expect(page.locator('#lobbyplayers')).toContainText('Ann', slow);
  expect((await net3(page)).mode).toBe('host');
  expect(await page.evaluate(() => (window as any).sent('toLobby').length)).toBe(1);
  expect(await page.evaluate(() => (window as any).sent('hostleft').length)).toBe(0);
});

test('a knife hit shows a hit marker, and does knife damage', async ({ page }) => {
  await squad(page, 'ffa');
  await page.evaluate(() => {
    const w = window as any, ann = w.__deadGround.net.state().players.find((p: { name: string }) => p.name === 'Ann');
    w.__deadGround.test.teleport(ann.x, ann.z + 1.2, ann.y, 0);
    w.stay = setInterval(() => w.guest.send({ t: 'input', x: ann.x, y: ann.y, z: ann.z, yaw: Math.PI, pitch: 0, weapon: 0, hp: 100, maxhp: 100, grounded: true }), 100);
  });
  await page.waitForTimeout(6000); // past the spawn shield
  await page.keyboard.press('3');
  await expect.poll(async () => { const s = await hooks(page); return s.weapon === 'knife' && s.switchT <= 0; }, slow).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    const w = window as any;
    w.__deadGround.test.fire();
    return w.__deadGround.state().hits;
  }), slow).toBeGreaterThan(0);
  // the spawn shield runs on the game's slow clock, so keep at it
  await expect.poll(() => page.evaluate(() => {
    const w = window as any;
    w.__deadGround.test.fire();
    return w.sent('ffaState').some((m: { stats: Record<string, number[]> }) => Object.values(m.stats).some((s) => s[0]! < 100));
  }), { timeout: 150_000 }).toBe(true);
});

test('grenades leave the hand like in Counter-Strike: far, short and in between', async ({ page }) => {
  await deploy(page);
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); t.teleport(0, 10, 0, 0); });
  await page.keyboard.press('4');
  await expect.poll(async () => { const s = await hooks(page); return s.weapon === 'nade' && s.switchT <= 0; }, slow).toBe(true);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => (window as any).__deadGround.test.nadesLive().length)).toBe(0); // still in the hand
  await page.mouse.up({ button: 'right' });
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.nadesLive().length), { ...slow, intervals: [50] }).toBe(1);
  const v = await page.evaluate(() => (window as any).__deadGround.test.nadesLive()[0]);
  expect(Math.hypot(v.vx, v.vz)).toBeLessThan(5.5); // underhand: 202.5 units a second
});

test('keys can be changed in the menu and in the Esc menu, work in the game and are remembered', async ({ page }) => {
  test.setTimeout(1_200_000);
  await open(page);
  await page.locator('[role="tab"]', { hasText: 'Settings' }).click();
  await page.locator('#keysbtn').click();
  const bind = (id: string) => page.locator(`#keyrows [data-bind="${id}"]`);
  await bind('r').click();
  await page.keyboard.press('g');
  await expect(bind('r')).toHaveText('G');
  await bind(' ').click();
  await page.mouse.down({ button: 'middle' });
  await page.mouse.up({ button: 'middle' });
  await expect(bind(' ')).toHaveText('Middle click');
  await bind('mouse0').click();
  await page.mouse.click(300, 300); // the same button again: nothing changes, and nothing else gets clicked
  await expect(bind('mouse0')).toHaveText('Left click');
  await bind('c').click();
  await expect(page.locator('#ctrlnote')).toBeHidden();
  await page.keyboard.press('Control');
  await expect(bind('c')).toHaveText('Ctrl');
  await expect(page.locator('#ctrltext')).toContainText('closes the tab');
  await page.locator('#keysclose').click();
  await page.reload();
  await page.locator('#startbtn:enabled').waitFor({ timeout: 60_000 });
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); t.fire(); });
  await expect.poll(async () => (await hooks(page)).shots, slow).toBeGreaterThan(0);
  /* Ctrl crouches, also together with other keys */
  const eye = async () => (await hooks(page)).player.eyeH;
  await page.keyboard.down('Control');
  await expect.poll(eye, slow).toBeLessThan(1.3);
  const x = (await hooks(page)).player.x;
  await page.keyboard.down('d');
  await expect.poll(async () => Math.abs((await hooks(page)).player.x - x), slow).toBeGreaterThan(0.3);
  await page.keyboard.up('d');
  await page.keyboard.up('Control');
  await expect.poll(eye, slow).toBeGreaterThan(1.5);
  await page.keyboard.press('r');
  await page.waitForTimeout(2500);
  expect((await hooks(page)).reloadT).toBeLessThanOrEqual(0);
  await expect.poll(async () => { await page.keyboard.press('g'); return (await hooks(page)).reloadT; }, slow).toBeGreaterThan(0);
  await page.mouse.down({ button: 'middle' });
  await expect.poll(async () => (await hooks(page)).player.y, { ...slow, intervals: [50] }).toBeGreaterThan(0.1);
  await page.mouse.up({ button: 'middle' });
  await page.keyboard.press('p');
  await expect(page.locator('#paused')).toBeVisible();
  await page.locator('#paused #keysbtn').click();
  await page.locator('#keysreset').click();
  await expect(bind('r')).toHaveText('R');
  await page.keyboard.press('Escape');
  await expect(page.locator('#keybinds')).toBeHidden();
  await expect(page.locator('#paused')).toBeVisible();
});

test('jumping under the bridge does not throw you out from under it', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#maprow button[data-map="temple"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await page.evaluate(() => (window as any).__deadGround.test.teleport(63 - 36, 35.4 - 39, 0));
  await page.waitForTimeout(2000);
  const from = (await hooks(page)).player;
  expect(from.y).toBeLessThan(0.1);
  await page.keyboard.down(' ');
  for (let i = 0; i < 25; i++) {
    const p = (await hooks(page)).player;
    expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(0.2);
    expect(p.y).toBeLessThan(0.3);
    await page.waitForTimeout(150);
  }
  await page.keyboard.up(' ');
  // out in the open the same key does jump
  await page.evaluate(() => (window as any).__deadGround.test.teleport(55 - 36, 42 - 39, 0));
  await page.waitForTimeout(1500);
  await page.keyboard.down(' ');
  await expect.poll(async () => (await hooks(page)).player.y, { ...slow, intervals: [50] }).toBeGreaterThan(0.4);
  await page.keyboard.up(' ');
});

test('the red dot fits guns without a scope, the AUG doubles the view, and frames are counted', async ({ page }) => {
  await open(page);
  await page.locator('[role="tab"]', { hasText: 'Settings' }).click();
  await expect(page.locator('#sprintfeel')).toHaveCount(0);
  await page.locator('.tabs button').first().click();
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect(page.locator('#fps')).toHaveText(/^\d+ FPS$/);
  await page.keyboard.press('b');
  await page.locator('#buylist [data-id="reddot"]').click();
  await expect(page.locator('#buylist [data-id="reddot"]')).toContainText('On');
  await page.keyboard.press('b');
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const dot = () => page.evaluate(() => (window as any).__deadGround.test.redDot());
  const hold = async (i: number) => {
    await page.evaluate((n) => { const t = (window as any).__deadGround.test; t.unlock(n); t.switchTo(n); }, i);
    await expect.poll(async () => { const s = await hooks(page); return s.weaponIdx === i && s.switchT <= 0; }, slow).toBe(true);
  };
  await page.mouse.down({ button: 'right' });
  for (const [gun, fits] of [[0, true], [3, true], [4, false]] as const) {
    await hold(gun);
    await expect.poll(async () => (await hooks(page)).ads, slow).toBe(1);
    await expect.poll(dot, slow).toEqual({ on: fits, seen: fits });
  }
  const aug = await page.evaluate(() => (window as any).__deadGround.test.gun('aug'));
  await hold(aug);
  await expect.poll(async () => (await hooks(page)).ads, slow).toBe(1);
  const half = (d: number) => Math.tan((d * Math.PI) / 360);
  await expect.poll(async () => { const s = await hooks(page); return half(s.baseFov) / half(s.fov); }, slow).toBeCloseTo(2, 1);
  await page.mouse.up({ button: 'right' });
});

test('Ashgrove: a run in the town, its bell and shops, and back to the city', async ({ page }) => {
  await open(page);
  const cityStops = await page.evaluate(() => (window as any).__deadGround.test.solids().interact.length);
  await page.locator('#maprow button[data-map="ashgrove"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.test.busy()), slow).toBe(false);
  const town = await page.evaluate(() => {
    const t = (window as any).__deadGround.test, s = t.solids(), nav = t.place().nav;
    t.killAll();
    const blocked = s.interact.filter((o: any) => ![[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, b]) => nav.reaches(o.x + a!, o.y || 0, o.z + b!))).map((o: any) => `${o.kind} ${o.x} ${o.z}`);
    t.teleport(-3.4, -46.6, 0, 0); t.interact();
    return { kinds: [...new Set(s.interact.map((o: any) => o.kind))].sort(), blocked, bell: t.place().bell.until > 0, zone: t.place().zoneOf(0, -50) };
  });
  expect(town.kinds).toEqual(['ammostation', 'bell', 'dealer', 'generator', 'healthstation', 'loot', 'service']);
  expect(town.blocked).toEqual([]);
  expect(town.bell).toBe(true);
  expect(town.zone).toBe('Church');
  // everything of the city comes back afterwards
  await page.evaluate(() => document.getElementById('exitbtn')!.click());
  await page.evaluate(() => document.getElementById('exitbtn')!.click());
  await expect.poll(() => page.evaluate(() => (window as any).__deadGround.state().inMenu), slow).toBe(true);
  expect(await page.evaluate(() => (window as any).__deadGround.test.solids().interact.length)).toBe(cityStops);
  expect(await page.evaluate(() => (window as any).__deadGround.test.place().zoneOf(0, -60))).toBe('Warehouse');
});

test('the crosshair can be changed in both menus, shows in the game and is remembered', async ({ page }) => {
  await open(page);
  await page.locator('[role="tab"]', { hasText: 'Settings' }).click();
  await page.locator('#crossbtn').click();
  await page.locator('#xhpresets button', { hasText: 'T-shape' }).click();
  await page.locator('#xhcolors [data-color="#00ffff"]').click();
  await page.locator('#xh-length').fill('14');
  await page.keyboard.press('Escape'); // one press, though the slider has the focus
  await expect(page.locator('#crosshairs')).toBeHidden();
  await page.reload();
  await page.locator('#startbtn:enabled').waitFor({ timeout: 60_000 });
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect(page.locator('#cross .xh-b')).toBeVisible();
  await expect(page.locator('#cross .xh-b')).toHaveCSS('height', '14px');
  await expect(page.locator('#cross .xh-b')).toHaveCSS('background-color', 'rgb(0, 255, 255)');
  await expect(page.locator('#cross .xh-t')).toBeHidden();
  await page.keyboard.press('p');
  await expect(page.locator('#paused')).toBeVisible();
  await page.locator('#paused #crossbtn').click();
  await page.locator('#xhcode').fill('DG-ff3b30-0-2-5-6-0-1-100-1-0');
  await expect(page.locator('#cross .xh-dot')).toHaveCSS('width', '6px');
  await expect(page.locator('#cross .xh-b')).toBeHidden();
  await page.locator('#xhreset').click();
  await expect(page.locator('#cross .xh-t')).toHaveCSS('height', '9px');
  await page.locator('#xhclose').click();
  await expect(page.locator('#paused')).toBeVisible();
});

test('you can jump while sprinting, with Space and with the wheel', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dg_keys', '{"jump2":"wheelup"}'));
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  // watch every frame from inside the page: did we leave the ground while sprinting?
  await page.evaluate(() => {
    const w = window as any;
    w.leaps = 0;
    const look = () => { const s = w.__deadGround.state(); if (s.sprinting && s.player.y > 0.25) w.leaps++; requestAnimationFrame(look); };
    look();
  });
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  const leaps = (jump: () => Promise<unknown>) =>
    expect.poll(async () => {
      await page.evaluate(() => (window as any).__deadGround.test.teleport(0, 0, 0));
      await jump();
      await page.waitForTimeout(500);
      return page.evaluate(() => (window as any).leaps);
    }, slow).toBeGreaterThan(0);
  await expect.poll(async () => (await hooks(page)).sprinting, slow).toBe(true);
  await leaps(() => page.keyboard.press(' ', { delay: 150 }));
  await expect.poll(async () => (await hooks(page)).player.grounded, slow).toBe(true);
  await page.evaluate(() => { (window as any).leaps = 0; });
  // what a browser sends for a wheel turn with Shift held
  await leaps(() => page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel', { deltaX: -100, deltaY: 0, shiftKey: true }))));
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
});

test('hits that a bad connection delivers all at once still count', async ({ page }) => {
  await squad(page, 'ffa');
  await page.evaluate(() => { const w = window as any; w.keep = setInterval(() => w.say({}), 100); });
  const burst = () => page.evaluate(() => {
    const w = window as any, d = w.__deadGround;
    d.net.noShield();
    const before = d.net.hits().reg.ok;
    for (let i = 0; i < 6; i++) w.guest.send({ t: 'ffaHit', target: d.net.state().myId, weapon: 'smg', hit: { leg: 1 } });
    return d.net.hits().reg.ok - before;
  });
  expect(await burst()).toBeGreaterThanOrEqual(5); // six leg shots may already kill
});

test('a friend hits the zombie they saw, though it has run on since', async ({ page }) => {
  await squad(page, 'zombies');
  const got = await page.evaluate(async () => {
    const w = window as any, d = w.__deadGround, t = d.test;
    t.killAll();
    w.say({});
    const z = t.spawn('walker', 0, 0); // two metres to the side of where the friend aims
    t.calm([z]);
    z.hp = z.maxhp = 1000;
    w.guest.send({ t: 'stats', stats: {}, unlocked: [true, true, true, true, true, true, true, true] });
    const ann = d.net.state().players.find((p: { name: string }) => p.name === 'Ann');
    const from = [ann.x, ann.y + 1.62, ann.z], to = [z.pos.x + 2, z.pos.y + 1.2, z.pos.z];
    const len = Math.hypot(to[0] - from[0]!, to[1] - from[1]!, to[2] - from[2]!);
    const dir = [0, 1, 2].map((i) => (to[i]! - from[i]!) / len);
    const shoot = (on?: unknown) => { const hp = z.hp; w.guest.send({ t: 'shot', weapon: 0, origin: from, dirs: [dir], on }); return hp - z.hp; };
    return { claimed: shoot([[[z.netId, len, 0, 0]]]), missed: shoot([[]]), far: shoot([[[z.netId, len + 30, 0, 0]]]) };
  });
  expect(got.claimed).toBeGreaterThan(0);
  expect(got.missed).toBe(0);
  expect(got.far).toBe(0);
});

test('the scoreboard counts damage, assists and rounds, and the map shows the bomb to the right team', async ({ page }) => {
  await squad(page, 'defuse');
  const call = (fn: string, ...args: any[]) => page.evaluate(([f, a]) => (window as any).__deadGround.test[f as string](...(a as any[])), [fn, args]);
  const teams = async () => (await hooks(page)).ffa.df;
  await expect.poll(async () => (await teams())?.phase, slow).toBe('freeze');
  const d = await teams();
  const [mine, ann] = ['Host', 'Ann'].map((n) => Object.keys(d.teams).find((id) => (id === 'p0') === (n === 'Host'))!) as [string, string];
  // whoever is not on the terrorists' side is told nothing until the bomb is down
  expect(((await call('bombOnMap')) !== null)).toBe(d.teams[mine] === 't');
  await page.evaluate(([id]) => (window as any).__deadGround.test.match((f: any) => { f.df.phase = 'live'; f.df.t = 90; f.df.bomb.carrier = id; }), [d.teams[mine] === 't' ? mine : ann]);
  await page.evaluate((id) => { (window as any).say({}); (window as any).guest.send({ t: 'ffaHit', target: id, weapon: 'rifle', hit: { leg: 1 } }); }, mine);
  await expect.poll(async () => (await hooks(page)).ffa.stats[ann].dmg, slow).toBeGreaterThan(10);
  await expect.poll(() => page.evaluate(() => (window as any).sent('ffaState').pop()?.stats && Object.values((window as any).sent('ffaState').pop().stats).some((v: any) => v[6] > 10)), slow).toBe(true);
  await page.keyboard.down('Tab');
  await expect(page.locator('.sbteam.ct')).toBeVisible();
  await expect(page.locator('.sbteam.t')).toBeVisible();
  await expect(page.locator('.sbround')).toHaveCount(15);
  await expect(page.locator('#tab-run')).toBeHidden();
  await expect(page.locator('.sbteam tr', { hasText: 'Ann' })).not.toContainText('$'); // their money is theirs to know
  await expect(page.locator('.sbteam tr', { hasText: 'Host' })).toContainText('$');
  await page.evaluate(() => (window as any).__deadGround.test.match((f: any) => { f.df.phase = 'planted'; f.df.t = 30; f.df.bomb.planted = true; f.df.bomb.carrier = null; }));
  expect((await call('bombOnMap')).how).toBe('planted');
  await page.evaluate(() => (window as any).__deadGround.test.match((f: any) => { f.df.t = 0.01; }));
  await expect(page.locator('.sbround svg.w-t')).toHaveCount(1, slow); // the round the bomb won
  await page.keyboard.up('Tab');
});

test('defusal pays each side for the round, for kills by weapon, and more after every loss', async ({ page }) => {
  await squad(page, 'defuse');
  const df = async () => (await hooks(page)).ffa.df;
  await expect.poll(async () => (await df())?.phase, slow).toBe('freeze');
  const ids = Object.keys((await df()).teams);
  const host = ids.find((id) => id === 'p0')!, ann = ids.find((id) => id !== 'p0')!;
  const start = () => page.evaluate(([h, a]) => {
    const w = window as any; w.say({});
    w.__deadGround.test.match((f: any) => {
      f.df.teams[h!] = 'ct'; f.df.teams[a!] = 't'; f.df.money[h!] = f.df.money[a!] = 0; f.df.phase = 'live'; f.df.t = 90;
      f.stats[a!].dead = false; f.stats[a!].hp = 1;
    });
    w.__deadGround.test.claim(a, 'pistol', 1); // not theirs to refuse: the host's own shot
  }, [host, ann]);
  await start();
  /* a pistol kill 300, the team's share 50, the round 2750; the loser's first loss pays 1400 */
  await expect.poll(async () => (await df()).money[host], slow).toBe(3100);
  expect((await df()).money[ann]).toBe(1400);
  expect((await df()).loss).toEqual({ ct: 0, t: 2 });
  await expect(page.locator('#df-paid')).toContainText('+$3100');
  expect(await page.evaluate(() => (window as any).sent('dfPaid').pop().list)).toEqual([['Round lost', 1400]]);
  await page.screenshot({ path: '/tmp/paid.jpg', type: 'jpeg' });
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05)); // no need to sit through the break
  await expect.poll(async () => (await df()).phase, slow).toBe('freeze');
  await start();
  await expect.poll(async () => (await df()).money[ann], slow).toBe(1900);
});

test('against zombies everyone is the soldier; in free for all a draw decides, the same for everybody', async ({ page }) => {
  const seen = () => page.evaluate(() => (window as any).__deadGround.net.state().characters);
  const worn = () => page.evaluate(() => (window as any).__deadGround.test.armsWorn());
  await squad(page, 'zombies');
  await expect.poll(seen, slow).toEqual(['soldier']);
  await expect.poll(worn, slow).toBe('soldier');
  await squad(page, 'ffa');
  const told = await page.evaluate(() => (window as any).sent('start').pop().looks);
  expect(told).toBeGreaterThan(0); // the guest is told the draw
  const [me, ann] = await page.evaluate(() => { const n = (window as any).__deadGround.net.state(); return [n.myId, n.players.find((p: any) => p.id !== n.myId).id]; });
  await expect.poll(seen, slow).toEqual([lookOf(ann, told)]);
  await expect.poll(worn, slow).toBe(lookOf(me, told));
});

test('fighters move smoothly: planted feet stay put, nothing flips, and bullets hit what is drawn', async ({ page }) => {
  await open(page);
  await expect.poll(() => page.evaluate(() => { const m = (window as any).__deadGround.test.models(); return m.includes('soldier') && m.includes('terrorist') && m.includes('grifle'); }), slow).toBe(true);
  const hits = await page.evaluate(() => {
    const g = (window as any).__deadGround, t = g.test, out: Record<string, number[]> = {};
    for (const who of ['soldier', 'terrorist']) for (const [name, io] of [['stand', {}], ['crouch', { crouch: true }], ['slide', { slide: true }], ['jump', { air: true }], ['look up', { pitch: 0.9 }], ['reload', { reload: 0.45 }]] as const) {
      const av = t.stand(who, 0, 30, 0.6, 0);
      for (let i = 0; i < 60; i++) t.act(av, 1 / 60, { weapon: 0, pitch: 0, ...io });
      const s = g.net.shootPicture(av, [2, 1.4, 34], 64);
      out[`${who} ${name}`] = [s.both, s.missed, s.phantom];
      av.group.removeFromParent();
    }
    return out;
  });
  for (const [name, [both, missed, phantom]] of Object.entries(hits)) {
    expect(both, name).toBeGreaterThan(100);
    expect(missed! / both!, `${name}: drawn but not hit`).toBeLessThan(0.01);
    expect(phantom! / both!, `${name}: hit but not drawn`).toBeLessThan(0.01);
  }
  const r = await page.evaluate(() => {
    const t = (window as any).__deadGround.test, out: Record<string, number[]> = {};
    for (const who of ['soldier', 'terrorist']) for (const [name, v, dir, io] of [['walk', 1.8, 0, {}], ['run', 5.4, 0, {}], ['strafe', 5, 1.57, {}], ['back', 5, 3.14, {}], ['sprint', 7.8, 0, { run: true }], ['crouch', 1.9, 0, { crouch: true }]] as const) {
      const av = t.stand(who, 0, 30, 0, 0), J = av.joints, V = J.head.position.constructor;
      const last: Record<string, any> = {}, at: Record<string, any> = {};
      let drift = 0, turn = 0, planted = 0;
      for (let i = 0; i < 200; i++) {
        av.group.position.x += (Math.sin(dir) * v) / 60; av.group.position.z += (Math.cos(dir) * v) / 60;
        t.act(av, 1 / 60, { weapon: 0, pitch: 0, ...io }); av.group.updateMatrixWorld(true);
        if (i < 40) continue;
        for (const n in J) { const q = J[n].quaternion; if (last[n]) turn = Math.max(turn, 2 * Math.acos(Math.min(1, Math.abs(q.dot(last[n]))))); last[n] = q.clone(); }
        for (const f of ['L', 'R']) {
          const m = av.motion[f], w = J['toe' + f].getWorldPosition(new V()), was = at[f];
          if (m.down && was && was.x === m.x && was.z === m.z) { if (++was.n > 4) { drift += w.distanceTo(was.w); planted++; } was.w = w; } else at[f] = m.down ? { x: m.x, z: m.z, w, n: 0 } : null;
        }
      }
      out[`${who} ${name}`] = [drift / Math.max(1, planted) / (v / 60), turn, planted];
      av.group.removeFromParent();
    }
    return out;
  });
  for (const [name, [drift, turn, planted]] of Object.entries(r)) {
    expect(planted, name).toBeGreaterThan(5);
    expect(drift!, `${name}: how far a planted foot slips, as a share of how far the body goes`).toBeLessThan(0.08);
    expect(turn!, `${name}: most a joint turns in a frame`).toBeLessThan(1.3);
  }
});

test('the barrel points at the crosshair, and flash and tracer leave its end', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  expect((await hooks(page)).baseFov).toBe(60);
  await expect(page.locator('#fovmenu')).toHaveCount(0);
  const barrel = () => page.evaluate(() => (window as any).__deadGround.test.barrel());
  for (const gun of [0, 1, 2, 3, 4, 5, 10, 14]) {
    await page.evaluate((n) => { const t = (window as any).__deadGround.test; t.unlock(n); t.switchTo(n); }, gun);
    await expect.poll(async () => { const s = await hooks(page); return s.weaponIdx === gun && s.switchT <= 0; }, slow).toBe(true);
    await expect.poll(async () => { const b = await barrel(); return Math.hypot(b.at[0], b.at[1]); }, slow).toBeLessThan(0.03);
    // strafing while firing: the picture right after the shot has all three in one place
    const gap = await page.evaluate(() => new Promise<number[]>((done) => {
      const t = (window as any).__deadGround.test, g = (window as any).__deadGround;
      const shots = g.state().shots; t.keys.a = true; t.trigger(true);
      const look = () => {
        if (g.state().shots === shots) { requestAnimationFrame(look); return; }
        t.trigger(false); t.keys.a = false;
        const b = t.barrel(), d = (p: number[]) => Math.hypot(p[0]! - b.end[0], p[1]! - b.end[1], p[2]! - b.end[2]);
        done([b.tracer ? d(b.tracer) : 9, d(b.flash)]);
      };
      requestAnimationFrame(look);
    }));
    expect(gap[0], `tracer of gun ${gun}`).toBeLessThan(0.02);
    expect(gap[1], `flash of gun ${gun}`).toBeLessThan(0.06);
  }
});

const ground = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__deadGround.test.onGround());
const goTo = (page: import('@playwright/test').Page, d: { x: number; y: number; z: number }) => page.evaluate((o) => (window as any).__deadGround.test.teleport(o.x, o.z, o.y), d);

test('free for all has one main gun and nothing on the ground', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  await expect(page.locator('#slots .slot')).toHaveCount(4);
  await page.keyboard.press('g');
  await page.waitForTimeout(1500);
  expect((await hooks(page)).weapon).toBe('rifle');
  expect(await ground(page)).toEqual([]);
  await page.keyboard.press('b');
  await page.locator('#buylist [data-id="sniper"]').click();
  await expect(page.locator('#slots')).toContainText('AWP');
  await expect(page.locator('#slots')).not.toContainText('AK-47');
});

test('zombies: a dropped gun goes to one friend only, with the rounds left in it', async ({ page }) => {
  await squad(page, 'zombies');
  await page.evaluate(() => { const t = (window as any).__deadGround.test; t.killAll(); t.unlock(3); t.switchTo(3); (window as any).say({ x: 0, z: 0 }); });
  await expect.poll(async () => (await hooks(page)).switchT, slow).toBeLessThanOrEqual(0);
  await page.keyboard.press('g');
  await expect.poll(async () => (await ground(page)).length, slow).toBe(1);
  expect((await hooks(page)).unlocked[3]).toBe(false);
  await expect.poll(async () => (await hooks(page)).switchT, slow).toBeLessThanOrEqual(0);
  await page.keyboard.press('g'); // the last gun stays: there is no knife here
  await page.waitForTimeout(1000);
  expect((await hooks(page)).unlocked[2]).toBe(true);
  const [gun] = await ground(page);
  expect(gun.spare).toBeGreaterThan(0);
  await page.evaluate((o) => {
    const w = window as any;
    w.__deadGround.test.teleport(o.x + 6, o.z, o.y);
    w.guest.send({ t: 'input', x: o.x + 0.5, y: o.y, z: o.z, yaw: 0, pitch: 0, weapon: 2, hp: 100, maxhp: 100, grounded: true });
    w.guest.send({ t: 'gunTake', id: o.id });
    w.guest.send({ t: 'gunTake', id: o.id });
  }, gun);
  expect(await page.evaluate(() => (window as any).sent('gunGot'))).toEqual([{ t: 'gunGot', gun: 3, mag: gun.mag, spare: gun.spare }]);
  expect(await ground(page)).toEqual([]);
  // and back again
  await page.evaluate((o) => (window as any).guest.send({ t: 'gunDrop', gun: 3, x: o.x, z: o.z, mag: 5, spare: 40 }), gun);
  await goTo(page, gun);
  await expect.poll(async () => (await hooks(page)).unlocked[3], slow).toBe(true);
  expect((await hooks(page)).ammo[3]).toBe(5);
});

test('defusal: G drops a gun for a team-mate, who gets what is left in it', async ({ page }) => {
  await squad(page, 'defuse');
  const df = async () => (await hooks(page)).ffa.df;
  await expect.poll(async () => (await df())?.phase, slow).toBe('freeze');
  await page.evaluate(() => (window as any).__deadGround.test.money(9000));
  await page.keyboard.press('b');
  await page.locator('#buylist [data-id="rifle"]').click();
  await page.locator('#buylist [data-id="sniper"]').click(); // one main gun: the AK lands at your feet
  await page.keyboard.press('b');
  const ids = Object.keys((await df()).teams), ann = ids.find((id) => id !== 'p0')!;
  await expect.poll(async () => (await df()).guns.p0.primary, slow).toBe(4);
  expect((await df()).drops.map((o: any) => o.gun)).toEqual([0]);
  await expect.poll(async () => { const h = await hooks(page); return h.weapon === 'sniper' && h.switchT <= 0; }, slow).toBe(true);
  await page.keyboard.press('g');
  await expect.poll(async () => (await df()).guns.p0.primary, slow).toBeNull();
  const awp = (await df()).drops.find((o: any) => o.gun === 4);
  expect(awp.mag).toBe(5);
  const at = awp.id;
  await page.evaluate((id) => (window as any).__deadGround.test.match((f: any) => { f.df.drops.find((x: any) => x.id === id).mag = 3; }), at);
  await page.evaluate((o) => (window as any).__deadGround.net.put(o.x, o.z), awp); // Ann spawned across the map
  await expect.poll(async () => { await page.evaluate((o) => (window as any).guest.send({ t: 'input', x: o.x, y: o.y, z: o.z, yaw: 0, pitch: 0, weapon: 2, hp: 100, maxhp: 100, grounded: true }), awp); return (await df()).guns[ann].primary; }, slow).toBe(4);
  expect((await df()).mags[ann][4]).toBe(3);
  // the starting pistol goes too, and the knife comes out
  await expect.poll(async () => { const h = await hooks(page); return h.weapon === 'pistol' && h.switchT <= 0; }, slow).toBe(true);
  await page.keyboard.press('g');
  await expect.poll(async () => (await hooks(page)).weapon, slow).toBe('knife');
  const usp = (await df()).drops.find((o: any) => o.gun === 2);
  expect((await df()).guns.p0.pistol).toBeNull();
  await page.evaluate(() => (window as any).__deadGround.test.roundTime(0.05));
  await expect.poll(async () => (await df()).phase, slow).toBe('live');
  await goTo(page, { x: usp.x + 4, y: usp.y, z: usp.z });
  await page.waitForTimeout(1500);
  await goTo(page, usp);
  await expect.poll(async () => (await hooks(page)).weapon, slow).toBe('pistol');
});

test('a bullet that lands slows you down for a moment, and the shooter sees the hit', async ({ page }) => {
  await squad(page, 'ffa');
  const tag = () => page.evaluate(() => (window as any).__deadGround.test.tag());
  await page.evaluate(() => {
    const w = window as any, d = w.__deadGround;
    w.lowest = 1; w.most = { drops: 0, puffs: 0 };
    const look = () => {
      const b = d.test.bloodCount();
      w.lowest = Math.min(w.lowest, d.test.tag() ?? 1); w.most = { drops: Math.max(w.most.drops, b.drops), puffs: Math.max(w.most.puffs, b.puffs) };
      requestAnimationFrame(look);
    };
    look();
    d.net.noShield(); w.say({});
    w.guest.send({ t: 'ffaHit', target: d.net.state().myId, weapon: 'rifle', hit: { leg: 1 } });
  });
  await expect.poll(() => page.evaluate(() => (window as any).lowest), slow).toBeLessThan(0.6);
  await expect.poll(tag, slow).toBe(1);
  // and the other way round: a guest is told how much of their speed is left, and bleeds on our screen
  await page.evaluate(() => {
    const d = (window as any).__deadGround, p = d.state().player;
    d.test.teleport(p.x, p.z, p.y, 0); d.net.put(p.x, p.z - 4);
    (window as any).keep = setInterval(() => (window as any).guest.send({ t: 'input', x: p.x, y: p.y, z: p.z - 4, yaw: 0, pitch: 0, weapon: 2, hp: 100, maxhp: 100, grounded: true }), 100);
  });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const w = window as any; w.most = { drops: 0, puffs: 0 }; w.__deadGround.net.noShield(); w.__deadGround.test.trigger(true); });
  await expect.poll(() => page.evaluate(() => (window as any).most.puffs), slow).toBeGreaterThan(1);
  await page.evaluate(() => (window as any).__deadGround.test.trigger(false));
  expect(await page.evaluate(() => (window as any).most.drops)).toBeGreaterThan(8);
  const hurt = await page.evaluate(() => (window as any).sent('ffaHurt'));
  expect(hurt[0].keep).toBeLessThan(0.75);
});

test('blood and full screen are settings, and blood can be off', async ({ page }) => {
  await open(page);
  await page.locator('.tabs button[data-tab="settings"]').click();
  await expect(page.locator('[data-blood="normal"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-screen="window"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-screen="full"]').click();
  await expect(page.locator('[data-screen="full"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.locator('[data-screen="window"]').click();
  await expect(page.locator('[data-screen="window"]')).toHaveAttribute('aria-pressed', 'true');
  const burst = () => page.evaluate(() => {
    const t = (window as any).__deadGround.test, had = t.bloodCount().drops, av = t.stand('soldier', 0, 0, 0, 0);
    t.hitBy(av, 0, 1, 1, false);
    return t.bloodCount().drops - had;
  });
  await page.locator('[data-blood="off"]').click();
  await page.reload();
  await expect(page.locator('[data-blood="off"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await burst()).toBe(0);
  await page.locator('.tabs button[data-tab="settings"]').click();
  await page.locator('[data-blood="low"]').click();
  const low = await burst();
  await page.locator('[data-blood="high"]').click();
  expect(low).toBeGreaterThan(5);
  expect(await burst()).toBeGreaterThan(low * 2);
});

test('the belt of the Negev feeds with every shot and runs out with the box', async ({ page }) => {
  await open(page);
  await page.locator('.mode[data-mode="ffa"]').click();
  await page.locator('#startbtn').click();
  await expect.poll(async () => (await hooks(page)).locked, slow).toBe(true);
  const n = await page.evaluate(() => { const t = (window as any).__deadGround.test, i = t.gun('negev'); t.unlock(i); t.switchTo(i); return i; });
  const belt = () => page.evaluate(() => (window as any).__deadGround.test.belt('negev'));
  await expect.poll(async () => { const h = await hooks(page), b = await belt(); return h.weapon === 'negev' && h.switchT <= 0 && !!b; }, slow).toBe(true);
  const rest = await belt();
  expect(rest.cut).toBeGreaterThan(300); // the fixed rounds of the model are gone
  expect(rest.rounds.length).toBeGreaterThan(7);
  await page.evaluate(() => {
    const w = window as any, t = w.__deadGround.test;
    w.moved = 0;
    const look = () => { w.moved = Math.max(w.moved, Math.abs(t.belt('negev').rounds[4][1] - w.at4)); requestAnimationFrame(look); };
    w.at4 = t.belt('negev').rounds[4][1];
    look(); t.trigger(true);
  });
  await expect.poll(() => page.evaluate(() => (window as any).moved), slow).toBeGreaterThan(0.0005);
  await page.evaluate(() => (window as any).__deadGround.test.trigger(false));
  await page.evaluate((i) => (window as any).__deadGround.test.ammo(i, 3), n);
  await expect.poll(async () => (await belt()).rounds.filter((r: number[]) => r[2]).length, slow).toBe(3);
});

test('the shopkeeper draws a shotgun on zombies near the stand, and puts it away after', async ({ page }) => {
  await squad(page, 'zombies');
  const keeper = () => page.evaluate(() => (window as any).__deadGround.test.keeper());
  /* a zombie that far in front of the counter, and that far to the side; it stays where it is */
  const put = (dx: number, dz: number) => page.evaluate(([x, z]) => {
    const w = window as any, t = w.__deadGround.test, k = t.keeper();
    t.calm([]); t.teleport(k.x + 26, k.z, 0, 0);
    w.z = t.spawn('walker', k.x + x, k.z + z); w.z.pos.set(k.x + x, 0, k.z + z); w.z.speed = 0; w.z.hp = w.z.maxhp = 60;
  }, [dx, dz]);
  await put(22, 0); // too far
  await page.waitForTimeout(6000);
  expect((await keeper()).armed).toBe(false);
  await put(-4, 0); // behind the stand
  await page.waitForTimeout(6000);
  expect((await keeper()).armed).toBe(false);
  const mine = await page.evaluate(() => (window as any).__deadGround.net.state().players.map((p: any) => p.kills));
  await put(8, 2);
  await expect.poll(async () => (await keeper()).gun, slow).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).z.dead), slow).toBe(true);
  expect((await keeper()).shots).toBeGreaterThan(1);
  const seen = await page.evaluate(() => (window as any).sent('fx').filter((m: any) => (m.fx || m).kind === 'keeper').length);
  expect(seen).toBeGreaterThan(1); // friends see and hear it
  expect(await page.evaluate(() => (window as any).__deadGround.net.state().players.map((p: any) => p.kills))).toEqual(mine); // nobody is credited
  const after = (s: number) => page.evaluate((n) => { const t = (window as any).__deadGround.test; t.calm([]); t.keeperWait(n); return t.keeper(); }, s);
  await after(0.5);
  expect((await keeper()).draw).toBe(1); // not at once
  expect((await after(5)).draw).toBe(0);
  expect((await keeper()).gun).toBe(false);
});
