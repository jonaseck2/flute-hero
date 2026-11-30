// poly-test.html: records one scripted take (raw mic to WAV, band + chirp from the speaker) for the
// polyphonic-detection spike, and runs the verifier in the browser for the Android timing.
import { LIBRARY } from '../library/songs';
import { BUFFER_LEAD_S, buildTake, noteName, renderPlayback, TAKES, writtenMidi, type Part, type ScoreNote, type Sidecar, type TakeKind, type TakePlan } from './takes';
import { judge, PASS, verify } from './verify';
import { decodeWav, encodeWav16 } from './wav';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

// Records every input sample from the moment the first block arrives. `first` is that block's context frame.
const WORKLET = `
class PolyRec extends AudioWorkletProcessor {
  constructor() { super(); this.first = -1; this.buf = []; this.n = 0;
    this.port.onmessage = () => { this.port.postMessage({ first: this.first, chunks: this.buf, flushed: true }); this.buf = []; this.n = 0; }; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      if (this.first < 0) this.first = currentFrame;
      this.buf.push(ch.slice(0)); this.n += ch.length;
      if (this.n >= 8192) { this.port.postMessage({ first: this.first, chunks: this.buf }); this.buf = []; this.n = 0; }
    }
    return true;
  }
}
registerProcessor('poly-rec', PolyRec);`;

const takeSel = $<HTMLSelectElement>('take');
const songSel = $<HTMLSelectElement>('song');
for (const t of TAKES) takeSel.add(new Option(t.label, t.kind));
for (const s of LIBRARY) songSel.add(new Option(s.title, s.id));
songSel.value = 'blinka-lilla-stjarna';
const syncSongRow = () => ($('songRow').style.display = TAKES.find((t) => t.kind === takeSel.value)!.song ? '' : 'none');
takeSel.onchange = syncSongRow;
syncSongRow();

let last: { samples: Float32Array; sidecar: Sidecar } | null = null;
let stopNow: (() => void) | null = null;
const status = (s: string) => ($('status').textContent = s);

function drawParts(plan: TakePlan): Record<Part, { now: HTMLElement; next: HTMLElement; wrong: HTMLElement }> {
  const box = $('parts');
  box.innerHTML = '';
  const parts = [...new Set(plan.notes.map((n) => n.part))];
  const out = {} as Record<Part, { now: HTMLElement; next: HTMLElement; wrong: HTMLElement }>;
  for (const p of parts) {
    const d = document.createElement('div');
    d.className = 'part';
    d.innerHTML = `<h2>${p === 'soprano' ? 'Soprano' : 'Alto'}</h2><div class="now">–</div><div class="wrong"></div><div class="next"></div>`;
    box.append(d);
    out[p] = { now: d.querySelector('.now')!, wrong: d.querySelector('.wrong')!, next: d.querySelector('.next')! };
  }
  return out;
}

const shown = (n: ScoreNote) => noteName(writtenMidi(n.part, n.play));

async function record(): Promise<void> {
  const kind = takeSel.value as TakeKind;
  const song = LIBRARY.find((s) => s.id === songSel.value);
  const plan = buildTake(kind, { ...(song ? { song } : {}), tempoFactor: Number($<HTMLSelectElement>('tempo').value) });
  ($('start') as HTMLButtonElement).disabled = true;
  for (const id of ['wav', 'json', 'analyse']) ($(id) as HTMLButtonElement).disabled = true;
  $('result').innerHTML = '';
  status('Opening the microphone…');

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: plan.aec, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  } catch {
    ctx = new AudioContext({ latencyHint: 'interactive' });
  }
  if (ctx.state === 'suspended') await ctx.resume();
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url);
  const sr = ctx.sampleRate;
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'poly-rec', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(node).connect(mute).connect(ctx.destination);

  const chunks: Float32Array[] = [];
  let first = -1;
  let flushed: () => void = () => undefined;
  const gotFirst = new Promise<void>((resolve) => {
    node.port.onmessage = (e: MessageEvent<{ first: number; chunks: Float32Array[]; flushed?: boolean }>) => {
      first = e.data.first;
      chunks.push(...e.data.chunks);
      if (first >= 0) resolve();
      if (e.data.flushed) flushed();
    };
  });
  await gotFirst;

  const pcm = renderPlayback(plan, sr);
  const ab = ctx.createBuffer(1, pcm.length, sr);
  ab.getChannelData(0).set(pcm);
  const player = ctx.createBufferSource();
  player.buffer = ab;
  player.connect(ctx.destination);
  const T0 = ctx.currentTime + 0.3;
  player.start(T0);
  const expectedChirpSample = Math.round((T0 + BUFFER_LEAD_S) * sr) - first;
  status('Recording. Listen to the sweep, then the count-in.');
  ($('stop') as HTMLButtonElement).disabled = false;

  const view = drawParts(plan);
  const spb = 60 / plan.bpm;
  const endAt = T0 + pcm.length / sr + 0.3;
  let raf = 0;
  const tick = () => {
    const tt = ctx.currentTime - T0 - BUFFER_LEAD_S;
    const toSong = plan.songStartT - tt;
    $('count').textContent =
      tt < plan.chirp.dur + 0.3 ? 'Sweep — do not play yet' : toSong > 0 ? `Count-in: ${Math.min(plan.countInBeats, Math.ceil(toSong / spb))}` : tt > plan.chirp.endT - 0.5 ? 'Stop playing — end sweep' : 'Play';
    for (const p of Object.keys(view) as Part[]) {
      const mine = plan.notes.filter((n) => n.part === p);
      const cur = mine.find((n) => n.t <= tt && tt < n.t + n.dur);
      const nxt = mine.find((n) => n.t > tt);
      view[p].now.textContent = cur ? shown(cur) : '–';
      view[p].wrong.textContent = cur && cur.play !== cur.midi ? 'wrong on purpose' : '';
      view[p].next.textContent = nxt ? `next ${shown(nxt)}${nxt.play !== nxt.midi ? ' (wrong on purpose)' : ''}` : '';
    }
    $('fill').style.width = `${Math.max(0, Math.min(100, (100 * tt) / plan.durationS))}%`;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, (endAt - ctx.currentTime) * 1000);
    stopNow = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  stopNow = null;
  cancelAnimationFrame(raf);
  await new Promise<void>((resolve) => {
    flushed = resolve;
    node.port.postMessage('flush');
  });
  try {
    player.stop();
  } catch {
    /* already ended */
  }
  stream.getTracks().forEach((t) => t.stop());
  const outputLatencyS = (ctx as AudioContext & { outputLatency?: number }).outputLatency;
  const baseLatencyS = ctx.baseLatency;
  await ctx.close();
  URL.revokeObjectURL(url);

  const total = chunks.reduce((a, c) => a + c.length, 0);
  const samples = new Float32Array(total);
  let o = 0;
  for (const c of chunks) samples.set(c, (o += c.length) - c.length);
  last = {
    samples,
    sidecar: {
      ...plan,
      sampleRate: sr,
      expectedChirpSample,
      ua: navigator.userAgent,
      recordedAt: new Date().toISOString(),
      ...(Number.isFinite(outputLatencyS) ? { outputLatencyS: outputLatencyS! } : {}),
      ...(Number.isFinite(baseLatencyS) ? { baseLatencyS } : {}),
    },
  };
  $('count').textContent = 'Done';
  status(`Recorded ${(total / sr).toFixed(1)} s at ${sr} Hz. Download both files, or analyse here.`);
  ($('stop') as HTMLButtonElement).disabled = true;
  ($('start') as HTMLButtonElement).disabled = false;
  for (const id of ['wav', 'json', 'analyse']) ($(id) as HTMLButtonElement).disabled = false;
}

function stem(sc: Sidecar): string {
  return `${sc.take}-${sc.recordedAt.replace(/[:.]/g, '-').slice(0, 19)}`;
}

function download(data: BlobPart, name: string, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function analyse(samples: Float32Array, sr: number, sc: Sidecar): void {
  status('Analysing…');
  setTimeout(() => {
    const r = verify(samples, sr, sc);
    const j = judge(r, sc);
    const cls = (ok: boolean) => (ok ? 'pass' : 'fail');
    const fmt = (v: number | null) => (v === null ? '–' : v.toFixed(1));
    const rows = j.checks.map((c) => `<tr><td>${c.name}</td><td>${fmt(c.value)}</td><td>${c.limit}</td><td class="${cls(c.pass)}">${c.pass ? 'PASS' : 'FAIL'}</td></tr>`);
    const timeOk = r.msPerFrameP95 <= PASS.msPerFrameP95;
    rows.push(`<tr><td>verifier ms per frame (mean / p95)</td><td>${r.msPerFrameMean.toFixed(3)} / ${r.msPerFrameP95.toFixed(3)}</td><td>p95 ≤ ${PASS.msPerFrameP95}</td><td class="${cls(timeOk)}">${timeOk ? 'PASS' : 'FAIL'}</td></tr>`);
    const notes = r.notes.filter((n) => n.verdict !== 'hit' || n.scriptedWrong).map((n) => `${esc(n.part)} ${noteName(writtenMidi(n.part, n.midi))} at ${n.t.toFixed(1)} s: ${n.verdict}${n.scriptedWrong ? ' (scripted wrong)' : ''}`);
    $('result').innerHTML =
      `<p><b>${esc(String(sc.label))}</b> — ${j.info ? 'comparison take, ' : ''}<span class="${cls(j.pass)}">${j.pass ? 'PASS' : 'FAIL'}</span></p>` +
      `<p>Chirp delay ${fmt(r.chirpDelayMs)} ms · band − player ${fmt(r.bandMinusPlayerDb)} dB · undecidable ${fmt(r.undecidablePct)} % · ${r.frames} frames, ${r.msTotal.toFixed(0)} ms total</p>` +
      `<table><tr><th>Check</th><th>Value</th><th>Limit</th><th></th></tr>${rows.join('')}</table>` +
      (notes.length ? `<p>${notes.join('<br>')}</p>` : '');
    status('');
  }, 30);
}

$('start').onclick = () => {
  record().catch((e: unknown) => {
    status(`Error: ${e instanceof Error ? e.message : String(e)}`);
    ($('start') as HTMLButtonElement).disabled = false;
    ($('stop') as HTMLButtonElement).disabled = true;
  });
};
$('stop').onclick = () => stopNow?.();
$('wav').onclick = () => last && download(encodeWav16(last.samples, last.sidecar.sampleRate) as BlobPart, `${stem(last.sidecar)}.wav`, 'audio/wav');
$('json').onclick = () => last && download(JSON.stringify(last.sidecar, null, 1), `${stem(last.sidecar)}.json`, 'application/json');
$('analyse').onclick = () => last && analyse(last.samples, last.sidecar.sampleRate, last.sidecar);
$<HTMLInputElement>('files').onchange = async (e) => {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  const wav = files.find((f) => f.name.endsWith('.wav'));
  const json = files.find((f) => f.name.endsWith('.json'));
  if (!wav || !json) return status('Choose one .wav and one .json file together.');
  const { samples, sampleRate } = decodeWav(new Uint8Array(await wav.arrayBuffer()));
  analyse(samples, sampleRate, JSON.parse(await json.text()) as Sidecar);
};
