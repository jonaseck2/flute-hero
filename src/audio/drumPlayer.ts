import type { Song } from '../song/types';
import { barLength } from '../song/constants';
import { DRUM_GAIN, PHRASE_BARS } from './drumConfig';
import { barPattern, renderVoices, type DrumVoice, type Tier } from './drums';
import type { DrumMask } from './drumMask';

const TIMER_MS = 25;
const HORIZON_S = 0.15;

type OutputTs = {
  contextTime: number;
  /** ms on the performance clock. */
  performanceTime: number;
  /** Seconds still to add to a mapped time: 0 for a real output timestamp, the reported output latency for the fallback. */
  latency: number;
};

/**
 * A context time `c` (seconds) as seconds on the performance clock, the clock of the mic frames.
 * Web Audio spec: `getOutputTimestamp()` pairs `contextTime` with the `performanceTime` at which that sample is
 * presented at the output, so the output latency is already inside it and must not be added again. Only the fallback
 * pairing (currentTime with performance.now()) lacks it, and `ts.latency` then carries outputLatency + baseLatency.
 * The real offset is checked on a phone. The mic's own input latency is not compensated.
 */
export function perfTimeOf(c: number, ts: OutputTs): number {
  return ts.performanceTime / 1000 + (c - ts.contextTime) + ts.latency;
}

/** The output timestamp, or the pairing of the current time on both clocks when the browser has none yet. */
function outputTs(ctx: AudioContext): OutputTs {
  const ts = ctx.getOutputTimestamp?.();
  if (ts && ts.performanceTime !== undefined && ts.performanceTime > 0 && ts.contextTime !== undefined) {
    return { contextTime: ts.contextTime, performanceTime: ts.performanceTime, latency: 0 };
  }
  return {
    contextTime: ctx.currentTime,
    performanceTime: performance.now(),
    latency: (ctx.outputLatency ?? 0) + (ctx.baseLatency ?? 0),
  };
}

function voiceBuffers(ctx: AudioContext): Record<DrumVoice, AudioBuffer> {
  const raw = renderVoices(ctx.sampleRate);
  const out = {} as Record<DrumVoice, AudioBuffer>;
  for (const k of Object.keys(raw) as DrumVoice[]) {
    const b = ctx.createBuffer(1, raw[k].length, ctx.sampleRate);
    b.copyToChannel(raw[k] as Float32Array<ArrayBuffer>, 0);
    out[k] = b;
  }
  return out;
}

function play(ctx: AudioContext, buf: AudioBuffer, when: number, gain: number): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  const g = ctx.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(g);
  g.connect(ctx.destination);
  src.start(when);
  return src;
}

export type DrumsOptions = {
  song: Song;
  tempo: number;
  /** Performance-clock seconds at the song's beat 0. */
  startPerfS: number;
  /** Read once at each bar start. */
  tier: () => Tier;
  /** 0..1, multiplies every hit gain. */
  volume: number;
  /** Receives the performance-clock time of every hit when the player is not on headphones. */
  mask: DrumMask | null;
};

/**
 * Plays the drums for `song` from a lookahead scheduler: every 25 ms, the bars that start within the next 150 ms are
 * scheduled, the tier asked once per bar. Own AudioContext. `stop()` cancels what has not played.
 */
export function startDrums(o: DrumsOptions): { stop(): void } {
  const ctx = new AudioContext();
  void ctx.resume?.();
  const voices = voiceBuffers(ctx);
  const spb = 60 / (o.song.bpm * o.tempo);
  const len = barLength(o.song.timeSig);
  const end = o.song.notes.reduce((m, n) => Math.max(m, n.beat + n.beats), 0);
  const bars = Math.max(0, Math.ceil((end - o.song.pickupBeats) / len - 1e-9));
  const sources: AudioBufferSourceNode[] = [];
  let next = 0;
  let stopped = false;

  const tick = (): void => {
    if (stopped) return;
    const ts = outputTs(ctx);
    const toCtx = (perf: number): number => ts.contextTime + (perf - ts.performanceTime / 1000);
    const horizon = ctx.currentTime + HORIZON_S;
    while (next < bars) {
      const startBeat = o.song.pickupBeats + next * len;
      const barStartPerf = o.startPerfS + startBeat * spb;
      if (toCtx(barStartPerf) > horizon) break;
      const bar = next++;
      if (toCtx(barStartPerf + len * spb) <= ctx.currentTime) continue; // the bar is over
      for (const p of barPattern(o.song.timeSig, o.tier(), (bar + 1) % PHRASE_BARS === 0)) {
        const perf = o.startPerfS + (startBeat + p.beat) * spb + (p.delay ?? 0);
        const c = toCtx(perf);
        if (c < ctx.currentTime) continue;
        const src = play(ctx, voices[p.voice], c, p.gain * o.volume);
        sources.push(src);
        src.onended = () => { const i = sources.indexOf(src); if (i >= 0) sources.splice(i, 1); };
        o.mask?.add(perfTimeOf(c, ts));
      }
    }
    if (next >= bars) clearInterval(timer);
  };
  const timer = setInterval(tick, TIMER_MS);
  tick();

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
      void ctx.close().catch(() => undefined);
    },
  };
}

let rim: { ctx: AudioContext; buf: AudioBuffer } | null = null;

/** Creates and resumes the rim-click context, so the first click is not late. Call at run start. */
export function prepareRimClicks(): void {
  if (!rim) {
    const ctx = new AudioContext();
    rim = { ctx, buf: voiceBuffers(ctx).rim };
  }
  void rim.ctx.resume?.();
}

/** One rim click now, for Practice. Adds the click to `mask` when given. The context lives until `stopRimClicks()`. */
export function playRimClick(volume: number, mask: DrumMask | null): void {
  prepareRimClicks();
  if (!rim) return;
  void rim.ctx.resume?.();
  const ts = outputTs(rim.ctx);
  const c = rim.ctx.currentTime;
  play(rim.ctx, rim.buf, c, DRUM_GAIN.rim * volume);
  mask?.add(perfTimeOf(c, ts));
}

export function stopRimClicks(): void {
  if (!rim) return;
  void rim.ctx.close().catch(() => undefined);
  rim = null;
}
