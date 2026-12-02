/** Seconds the reference tone lasts. */
export const REF_SECONDS = 2;
const ATTACK_S = 0.02;
const RELEASE_S = 0.08;

/** Plays a 2 s sine with two quiet harmonics at the sounding MIDI note. Resolves when it ends. */
/** `signal` stops the tone early (leaving the screen) and resolves at once. */
export async function playRef(midiSounding: number, ctx: AudioContext = new AudioContext(), signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) { void ctx.close().catch(() => undefined); return; }
  if (ctx.state === 'suspended') await ctx.resume();
  const t0 = ctx.currentTime + 0.02;
  const f0 = 440 * 2 ** ((midiSounding - 69) / 12);
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(0.22, t0 + ATTACK_S);
  master.gain.setValueAtTime(0.22, t0 + REF_SECONDS - RELEASE_S);
  master.gain.linearRampToValueAtTime(0, t0 + REF_SECONDS);
  master.connect(ctx.destination);
  for (const [mult, gain] of [[1, 1], [2, 0.18], [3, 0.08]] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f0 * mult;
    const g = ctx.createGain();
    g.gain.value = gain;
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + REF_SECONDS + 0.01);
  }
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, (t0 + REF_SECONDS - ctx.currentTime) * 1000 + 30);
    signal?.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
  void ctx.close().catch(() => undefined);
}
