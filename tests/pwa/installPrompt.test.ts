import { afterEach, describe, expect, it } from 'vitest';

// Final review 2026-12-02: with the `install` feature off, the browser's own install banner must stay.
describe('installPrompt', () => {
  const g = globalThis as unknown as { window?: unknown };
  afterEach(() => { delete g.window; });

  async function fire(on: boolean): Promise<{ prevented: boolean; canInstall: boolean }> {
    const handlers: Record<string, (e: unknown) => void> = {};
    g.window = { addEventListener: (type: string, h: (e: unknown) => void) => { handlers[type] = h; } };
    const pwa = await import('../../src/pwa');
    pwa.installPrompt(() => on);
    let prevented = false;
    handlers.beforeinstallprompt!({ preventDefault: () => { prevented = true; }, prompt: async () => undefined });
    const can = pwa.canInstall();
    handlers.appinstalled!({});
    return { prevented, canInstall: can };
  }

  it('keeps the prompt for the settings button when the feature is on', async () => {
    expect(await fire(true)).toEqual({ prevented: true, canInstall: true });
  });

  it('leaves the browser banner alone when the feature is off', async () => {
    expect(await fire(false)).toEqual({ prevented: false, canInstall: false });
  });
});
