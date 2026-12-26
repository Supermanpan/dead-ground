import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 300_000,
  expect: { timeout: 60_000 }, // without a GPU a frame can take seconds
  use: {
    baseURL: 'http://localhost:4173',
    // Software WebGL, so the game renders on machines without a GPU (CI).
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      // Optional: use an already installed Chromium instead of Playwright's download.
      executablePath: process.env.CHROMIUM_PATH,
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
