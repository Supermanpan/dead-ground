# Dead Ground

A browser FPS zombie survival roguelike. Survive swarming hordes, level up and draft elemental upgrades (chain lightning, fire, cryo, void...), deploy turrets and drones, fight bosses every 5 waves, and play 4-player co-op with friends.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # local dev server with hot reload
npm run build      # production build in dist/
npm run preview    # serve the production build
```

Opening `index.html` straight from disk no longer works; use one of the commands above.

## Checks

```sh
npm run check      # lint, type check, unit tests, build
npm run test:e2e   # browser tests (run after a build; first time: npx playwright install chromium)
```

## Deploy

Hosted on Vercel, which builds with `npm run build` and serves `dist/`.
CI checks pull requests and `main`. Invite links use whatever address the game is open on.

## Stack

Vite, Three.js, PeerJS; ESLint, TypeScript, Vitest and Playwright for checks.

## Layout

```
index.html       page markup
src/main.js      start-up order
src/core/        utilities, shared state (TypeScript starts here)
src/game/        run state, waves, upgrades, main loop
src/entities/    player, zombies, companions
src/combat/      weapons
src/world/       map, props, weather
src/render/      renderer, camera, particles, textures
src/audio/       sound engine and gun sounds
src/input/       mouse, keyboard, touch
src/ui/          HUD and menus
src/modes/       free-for-all mode and its desert map
src/net/         co-op and multiplayer
tests/           unit and browser tests
```

Most game code is still JavaScript. New files can be TypeScript, and old ones can be converted one at a time.
Each module has an `init...()` function that `main.js` calls in order, so keep that order when moving code.
Values reassigned from several modules live on `S` in `src/core/state.js`.

## Controls

- WASD move, mouse aim, Shift sprint, Ctrl or C crouch, Space jump, B shop, V build a barricade
- Left click fire, hold right click to aim, crouch while sprinting to slide,
  counter-strafe to stop, air strafe with A/D plus the mouse, press Space just before landing to bunny hop, R reload, 1–8 / scroll / Q weapons
- E interact/revive, T turret redeploy, G throw grenade, Z switch grenade, X decoy, F orbital strike, V aim mode, P/Esc pause, M mute

## Free for all

Pick Free For All on the menu for a deathmatch on Duneside, a desert town, or Jungle Temple. Up to 8 players, first to 25 kills or the best score after 10 minutes. Health regenerates and you respawn after 3 seconds. Host and invite friends the same way as co-op.

## Co-op

Under Play on the menu, host a game, copy the invite link, send it to friends. They click, enter a name, and join — up to 4 players. Co-op is peer-to-peer (host browser runs the world) with relay fallbacks and manual backup codes if a network blocks the easy join.

## Relay server

Some networks block direct connections, and the game then needs a relay (TURN) server. By default it uses a shared public login. To use your own, set `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL` in Vercel (Preview and Production) and redeploy. `VITE_TURN_URLS` is only needed if your provider is not Metered. These values end up in the page, so use a login made for this game.

## Characters

The soldier and the terrorist share one skeleton (`src/render/fighters.js`) and one way of moving (`src/render/motion.js`, `src/render/gait.ts`): feet lock to the ground, hips and chest turn separately, arms follow the gun.
`tools/players/fighter.py` turns a model into such a body. In Free For All the host draws a character for everyone at the start of each match.

Terrorist: ["Cs2 Terrorist"](https://sketchfab.com/3d-models/cs2-terrorist-819cae24597f467aa975b05ee5528fd0) by Toast, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed for this game.

## Dust 2 and Mirage

`src/assets/models/dust2/dust2.glb` is made from ["de_dust2 - CS map"](https://sketchfab.com/3d-models/de-dust2-cs-map-056008d59eb849a29c0ab6884c0c3d87) by vrchris, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed for this game.
`src/assets/models/mirage/mirage.glb` is made from ["De_mirage CS 1.6 port full"](https://sketchfab.com/3d-models/de-mirage-cs-16-port-full-eef66ae95fa94a30b70a03bcd22b5d54) by voeni20ka, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), changed for this game. That licence does not allow commercial use.
`tools/csmap/upscale.py` sharpens a map's pictures, `build.py` sets the size and bakes the shade, and `walk.mjs` walks the result to find where people can stand, the minimap and the spawns. The settings of each map are in `tools/csmap/places/`. Collision is the drawn mesh itself (`src/world/walkMesh.js`).

## The golden monkey
The statue in Jungle Temple is our own: `tools/monkey/shape.py` shapes it and `bake.py` makes `src/assets/models/maps/vidol.glb` out of it.
