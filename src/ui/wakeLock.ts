// Keeps the screen on while a song plays. Every failure is ignored: the game works without it.
type Sentinel = { release(): Promise<void> };

export function holdWakeLock(): () => void {
  let sentinel: Sentinel | null = null;
  let active = true;
  const request = async (): Promise<void> => {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<Sentinel> } }).wakeLock;
      if (!wl || !active) return;
      const s = await wl.request('screen');
      if (active) sentinel = s;
      else void s.release().catch(() => undefined);
    } catch {
      /* ignored */
    }
  };
  // The browser drops the lock when the tab is hidden. Take it again on return.
  const onVis = (): void => {
    if (document.visibilityState === 'visible') void request();
  };
  document.addEventListener('visibilitychange', onVis);
  void request();
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVis);
    void sentinel?.release().catch(() => undefined);
    sentinel = null;
  };
}
