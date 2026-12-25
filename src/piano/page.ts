// piano-test.html: records a guided take on a real piano (raw microphone to WAV) for the piano spike.
// Nothing is uploaded: the WAV is saved on the device. It starts at the script's time 0, so it needs no second file.
import { encodeWav16 } from '../poly/wav';
import { yin } from '../audio/yin';
import { octaveCheck, pianoPlan } from './plan';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const name = (m: number): string => NAMES[m % 12]! + (Math.floor(m / 12) - 1);
const isBlack = (m: number): boolean => NAMES[m % 12]!.length > 1;

const WORKLET = `
registerProcessor('piano-rec', class extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage({ first: currentFrame, data: c.slice(0) }); return true; }
});`;

const plan = pianoPlan();
const endT = plan.at(-1)!.t + plan.at(-1)!.hold + 2;

const LO = 60, HI = 86;
const whites = Array.from({ length: HI - LO + 1 }, (_, i) => LO + i).filter((m) => !isBlack(m));
const keys = new Map<number, HTMLElement>();
for (let m = LO; m <= HI; m++) {
  const k = document.createElement('i');
  const w = 100 / whites.length;
  const before = whites.filter((x) => x < m).length;
  k.className = isBlack(m) ? 'black' : 'white';
  k.style.left = `${isBlack(m) ? before * w - w * 0.3 : before * w}%`;
  k.style.width = `${isBlack(m) ? w * 0.6 : w}%`;
  if (m % 12 === 0) k.textContent = name(m);
  $('keys').append(k);
  keys.set(m, k);
}

let blobs: { wav: Blob; stem: string } | null = null;

function save(blob: Blob, file: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function record(): Promise<void> {
  $<HTMLButtonElement>('start').disabled = true;
  $<HTMLButtonElement>('wav').disabled = true;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  // A 3-minute take must not lose the screen: the page stops drawing prompts when it sleeps.
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  const ctx = new AudioContext();
  await ctx.resume();
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(ctx, 'piano-rec', { channelCount: 1, channelCountMode: 'explicit' });
  const chunks: Float32Array[] = [];
  let first = -1;
  node.port.onmessage = (e: MessageEvent<{ first: number; data: Float32Array }>) => {
    if (first < 0) first = e.data.first;
    chunks.push(e.data.data);
  };
  ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination); // the worklet writes no output: silent

  // Middle C first: a player one octave off is told so, instead of recording the wrong keys.
  await new Promise<void>((done) => {
    const tail = new Float32Array(4096);
    let ok = 0;
    let used = 0;
    keys.get(60)!.dataset.on = 'now';
    $('section').textContent = 'Find middle C: the C closest to the middle of the piano. Press it and hold.';
    $('now').textContent = 'C4';
    $('next').textContent = '';
    $('skip').hidden = false;
    let over = false;
    $('skip').onclick = () => { over = true; };
    const listen = (): void => {
      if (over) return done();
      for (; used < chunks.length; used++) { const c = chunks[used]!; tail.copyWithin(0, c.length); tail.set(c, tail.length - c.length); }
      const loud = Math.sqrt(tail.reduce((a, v) => a + v * v, 0) / tail.length) > 0.006;
      const p = loud ? yin(tail, ctx.sampleRate, { fmin: 60, fmax: 1500 }) : null;
      const where = p && octaveCheck(69 + 12 * Math.log2(p.freq / 440));
      ok = where === 'ok' ? ok + 1 : 0;
      if (where === 'low') $('section').textContent = 'That C is too low. Find the next C to the right.';
      if (where === 'high') $('section').textContent = 'That C is too high. Find the next C to the left.';
      if (ok >= 12) return done();
      requestAnimationFrame(listen);
    };
    listen();
  });
  $('skip').hidden = true;
  chunks.length = 0;
  first = -1;

  $<HTMLButtonElement>('stop').disabled = false;
  await new Promise<void>((done) => {
    let on = true;
    $('stop').onclick = () => { on = false; };
    const tick = (): void => {
      const t = first < 0 ? 0 : ctx.currentTime - first / ctx.sampleRate;
      if (!on || t >= endT) return done();
      const cur = plan.find((s) => t >= s.t && t < s.t + s.hold);
      const next = plan.find((s) => s.t > t);
      keys.forEach((k, m) => { k.dataset.on = cur?.midi === m ? 'now' : next?.midi === m ? 'next' : ''; });
      $('section').textContent = (cur ?? next)?.section ?? 'Done, let the last note ring';
      $('now').textContent = cur ? name(cur.midi) : next && next.t - t > 1.5 ? `in ${Math.ceil(next.t - t)}` : '·';
      $('next').textContent = next ? `next: ${name(next.midi)}` : '';
      $('fill').style.width = `${(100 * t) / endT}%`;
      requestAnimationFrame(tick);
    };
    tick();
  });

  $<HTMLButtonElement>('stop').disabled = true;
  stream.getTracks().forEach((s) => s.stop());
  const sampleRate = ctx.sampleRate;
  await ctx.close();
  void lock?.release();
  const samples = new Float32Array(chunks.reduce((a, c) => a + c.length, 0));
  let o = 0;
  for (const c of chunks) { samples.set(c, o); o += c.length; }
  const peak = samples.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  const recordedAt = new Date().toISOString();
  blobs = {
    wav: new Blob([encodeWav16(samples, sampleRate) as BlobPart], { type: 'audio/wav' }),
    stem: `piano2-${recordedAt.replace(/[:.]/g, '-').slice(0, 19)}`,
  };
  $('section').textContent = `Recorded ${(samples.length / sampleRate).toFixed(0)} s. ` +
    (peak < 0.02 ? 'Very quiet: move the phone closer and record again.' : peak > 0.99 ? 'Too loud: move the phone further away and record again.' : 'The level is good. Tap Save sound.');
  $('now').textContent = '✓';
  $('next').textContent = '';
  for (const id of ['wav', 'start']) $<HTMLButtonElement>(id).disabled = false;
}

$('start').onclick = () => {
  record().catch((e: unknown) => {
    $('section').textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
    $<HTMLButtonElement>('start').disabled = false;
  });
};
$('wav').onclick = () => blobs && save(blobs.wav, `${blobs.stem}.wav`);
