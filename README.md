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

CI runs on pull requests and on `main`, and publishes `dist/` to GitHub Pages from `main`.
Set repo Settings → Pages → Source to **GitHub Actions**.

Invite links still point at the address in `NET_PUBLIC_LINK` (`src/net/lobby.js`).
Change it to wherever you host the game.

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
src/net/         co-op
tests/           unit and browser tests
```

Most game code is still JavaScript. New files can be TypeScript, and old ones can be converted one at a time.
Each module has an `init...()` function that `main.js` calls in order, so keep that order when moving code.
Values reassigned from several modules live on `S` in `src/core/state.js`.

## Controls

- WASD move, mouse aim, Shift sprint, Ctrl crouch, Space jump
- Left click fire, right click ADS, R reload, 1–8 / scroll / Q weapons
- E interact/revive, T turret redeploy, G decoy, F orbital strike, V aim mode, P/Esc pause, M mute

## Co-op

Hit HOST GAME, copy the invite link, send it to friends. They click, enter a name, and join — up to 4 players. Co-op is peer-to-peer (host browser runs the world) with relay fallbacks and manual backup codes if a network blocks the easy join.
