import type { Page } from '@playwright/test';

/** Opens the game and waits until it can be played: its models load first. */
export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#startbtn:enabled').waitFor({ timeout: 60_000 });
}
