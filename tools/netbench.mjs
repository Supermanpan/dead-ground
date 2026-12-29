/* How many hits count? Runs two copies of the built game in one browser, a host and a friend, joined by a
   connection with ping, jitter and packet loss. The friend aims perfectly at what is drawn on their screen.
     npm run build && npx vite preview --port 4173 &
     CHROMIUM_PATH=... node tools/netbench.mjs [seconds per run] [ffa|zombies|both]
   "seen": shots that hit on the shooter's screen. "counted": those the host accepted. */
import process from 'node:process';
import { chromium } from '@playwright/test';

const SECONDS = Number(process.argv[2] || 20), WHICH = process.argv[3] || 'both';
const NETS = [
  { name: 'perfect', ping: 0, jitter: 0, loss: 0 },
  { name: 'good (30 ms)', ping: 30, jitter: 5, loss: 0 },
  { name: 'normal (60 ms)', ping: 60, jitter: 15, loss: 0.005 },
  { name: 'wifi (80 ms, 2% loss)', ping: 80, jitter: 30, loss: 0.02 },
  { name: 'normal, host stutters', ping: 60, jitter: 15, loss: 0.005, stall: 150 },
  { name: 'bad (150 ms, 5% loss)', ping: 150, jitter: 50, loss: 0.05 },
];
const GUNS = (process.argv[4] || 'rifle,smg,sniper').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });

async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 200 } }); // a window of its own, or it is slowed down
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('page error', e.message));
  await p.goto(process.env.URL || 'http://127.0.0.1:4173/');
  await p.locator('#startbtn:enabled').waitFor({ timeout: 180_000 });
  await p.locator(`.mode[data-mode="${mode}"]`).click();
  await p.evaluate(() => {
    const d = window.__deadGround;
    d.test.renderer.render = () => {}; // only the rules matter here, not the picture
    d.net.blockTransports({ peerjs: true, mqtt: true });
    window.net = { ping: 0, jitter: 0, loss: 0 };
    /* reliable and in order, like the game's own channel: one lost packet holds up all that follow it */
    window.link = (role) => {
      let free = 0;
      const conn = { open: true, on() {}, close() {}, send(m) {
        const n = window.net, now = performance.now();
        let late = n.ping / 2 + Math.random() * n.jitter;
        while (Math.random() < n.loss) late += Math.max(200, n.ping * 1.5);
        free = Math.max(free, now + late);
        const text = JSON.stringify(m);
        setTimeout(() => window.relay(text), free - now);
      } };
      let take = null;
      const early = [];
      window.arrive = (text) => { const m = JSON.parse(text); if (take) take(m); else early.push(m); };
      take = d.net.pipe(role, conn);
      early.forEach(take);
    };
  });
  return p;
}

async function match(mode) {
  const host = await open(mode), guest = await open(mode);
  await host.exposeFunction('relay', (text) => { guest.evaluate((t) => window.arrive(t), text).catch(() => {}); });
  await guest.exposeFunction('relay', (text) => { host.evaluate((t) => window.arrive(t), text).catch(() => {}); });
  await guest.evaluate(() => { window.arrive = (t) => (window.waiting ??= []).push(t); });
  await host.evaluate(() => { window.__deadGround.net.host(); window.link('host'); });
  await guest.evaluate(() => window.link('guest'));
  await host.waitForFunction(() => window.__deadGround.net.state().players.length === 2, null, { timeout: 60_000 });
  await host.waitForTimeout(3000);
  await host.evaluate(() => window.__deadGround.net.startCoop());
  await guest.waitForFunction(() => window.__deadGround.net.state().started, null, { timeout: 60_000 });
  await guest.waitForTimeout(8000);
  const spot = await host.evaluate((pvp) => { // an open stretch, 12 m long and 8 m wide
    const t = window.__deadGround.test, clear = (x, z) => [-4, -2, 0, 2, 4].every((s) => !t.ray({ x, y: 1.2, z: z + 13 }, dir(s, -13), Math.hypot(s, 13)) && !t.ray({ x: x + s, y: 0.8, z: z + 3 }, { x: 0, y: 0, z: -1 }, 6));
    const dir = (x, z) => { const l = Math.hypot(x, z); return { x: x / l, y: 0, z: z / l }; };
    if (!pvp) return [0, 0];
    for (let r = 0; r < 45; r += 1.5) for (let a = 0; a < 6.28; a += 0.4) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (clear(x, z)) return [x, z]; }
    return null;
  }, mode === 'ffa');
  if (!spot) throw new Error('no open place on this map');
  await host.evaluate(([[x, z], pvp]) => {
    const d = window.__deadGround, t = d.test;
    let targets = [], t0 = performance.now();
    if (!pvp) { t.killAll(); t.calm([]); targets = ['runner', 'runner', 'walker', 'walker'].map((k, i) => t.spawn(k, x + i - 2, z)); t.calm(targets); }
    /* a hitch every second, as when a computer cannot keep up */
    setInterval(() => { const n = window.net.stall || 0, t = performance.now(); while (performance.now() - t < n); }, 1000);
    const go = () => {
      const s = (performance.now() - t0) / 1000;
      if (pvp) { t.teleport(x + 2.8 * Math.sin(s * 1.9), z, 0, 0); d.net.noShield(); } // up to 5.3 m/s sideways
      else {                                                                            // they chase the host round and round
        t.teleport(x + 7 * Math.sin(s * 0.7), z + 4 * Math.cos(s * 0.7), 0, 0);
        t.calm(targets); targets.forEach((q) => { q.hp = q.maxhp = 1e9; });
      }
      requestAnimationFrame(go);
    };
    go();
  }, [spot, mode === 'ffa']);
  await guest.evaluate(([x, z]) => {
    const d = window.__deadGround, t = d.test;
    window.firing = false;
    const go = () => {
      if (Math.hypot(d.state().player.x - x, d.state().player.z - z - 13) < 20) t.teleport(x, z + 13, 0);
      const eye = t.camera(), all = d.net.drawn();
      if (all.length) {
        const [a, b, c] = all.sort((p, q) => Math.hypot(p[0] - eye[0], p[2] - eye[2]) - Math.hypot(q[0] - eye[0], q[2] - eye[2]))[0];
        d.net.steady(Math.atan2(-(a - eye[0]), -(c - eye[2])), Math.atan2(b - eye[1], Math.hypot(a - eye[0], c - eye[2])));
      }
      const [on, spread] = d.net.straight();
      window.aim ??= [0, 0, 0]; if (window.firing) { window.aim[0]++; window.aim[1] += on ? 1 : 0; window.aim[2] = spread; }
      t.trigger(window.firing);
      requestAnimationFrame(go);
    };
    go();
  }, spot);
  /* the host's anti-teleport check brings the friend over: tell it they are there already */
  await host.evaluate(([x, z]) => window.__deadGround.net.put(x, z + 13), spot);
  await guest.waitForTimeout(1500);
  const rows = [];
  for (const gun of GUNS) {
    await guest.evaluate((id) => { const t = window.__deadGround.test, i = { rifle: 0, smg: 3, sniper: 4 }[id] ?? t.gun(id); t.unlock(i); t.tellHost(); t.switchTo(i); }, gun);
    for (const net of NETS) {
      for (const p of [host, guest]) await p.evaluate((n) => { window.net = n; }, net);
      await guest.waitForTimeout(2500);
      const read = async () => ({ g: await guest.evaluate(() => { const s = window.__deadGround.net.hits(); return { shots: s.shots, seen: s.seen }; }), h: await host.evaluate(() => JSON.parse(JSON.stringify(window.__deadGround.net.hits().reg))) });
      const a = await read();
      await guest.evaluate(() => { window.firing = true; });
      await guest.waitForTimeout(SECONDS * 1000);
      await guest.evaluate(() => { window.firing = false; });
      await guest.waitForTimeout(2500);
      const b = await read(), seen = b.g.seen - a.g.seen, ok = b.h.ok - a.h.ok, why = {};
      for (const k of Object.keys(b.h.why)) if (b.h.why[k] - (a.h.why[k] || 0)) why[k] = b.h.why[k] - (a.h.why[k] || 0);
      rows.push({ mode, gun, connection: net.name, shots: b.g.shots - a.g.shots, seen, counted: ok, rate: seen ? (100 * ok / seen).toFixed(1) + '%' : '-', why: JSON.stringify(why) });
      console.log(JSON.stringify(rows[rows.length - 1]));
    }
  }
  console.log(mode, 'frames aimed, frames where a straight shot hits, spread:', JSON.stringify(await guest.evaluate(() => window.aim)));
  const fps = await Promise.all([host, guest].map((p) => p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); }))));
  console.log(mode, 'frames per second, host and guest:', fps.join(' and '));
  await host.context().close(); await guest.context().close();
  return rows;
}
const all = [];
for (const m of ['ffa', 'zombies']) if (WHICH === 'both' || WHICH === m) all.push(...await match(m));
console.table(all);
await browser.close();
