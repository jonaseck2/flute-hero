import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits for the concert playback's audio element. In CI it has failed to appear (2026-12-02/03, three runs, never
 * locally); on failure this throws with what the page showed instead: the route, any toast or alert, and the page text.
 */
export async function concertPlayback(page: Page): Promise<Locator> {
  const playback = page.getByTestId('concert-playback');
  try {
    await expect(playback).toBeAttached({ timeout: 15_000 });
  } catch (e) {
    const state = await page.evaluate(() => ({
      hash: location.hash,
      alerts: [...document.querySelectorAll('[role="alert"], [role="status"], .toast, .update-toast')].map((n) => n.textContent?.trim()),
      text: document.body.innerText.slice(0, 400),
      swController: Boolean(navigator.serviceWorker?.controller),
    }));
    throw new Error(`concert-playback not attached after 15 s. Page: ${JSON.stringify(state)}\n${String(e)}`);
  }
  return playback;
}
