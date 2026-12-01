import { analyseFrame } from './audio/analyse';
import { SILENCE_DB } from './audio/pitch';
import { currentInstrument } from './features';
import { createStore } from './storage/store';

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
// The instrument chosen in the game's settings (soprano when the instruments feature is off).
const inst = currentInstrument(createStore(safeStorage()));

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const midiToName = (m: number) => (NAMES[((m % 12) + 12) % 12] ?? '?') + (Math.floor(m / 12) - 1);

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

interface Sample {
  t: number;
  sounding: boolean;
  midi: number | null;
  cents: number;
}
const history: Sample[] = [];
const HIST_MS = 10000;

$('start').onclick = async () => {
  ($('start') as HTMLButtonElement).disabled = true;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const sr = ctx.sampleRate;

  function tick() {
    an.getFloatTimeDomainData(buf);
    // Same per-frame analysis as src/audio/mic.ts, so this page tests the game's pipeline.
    const now = performance.now();
    const f = analyseFrame(buf, sr, now / 1000, inst);
    const db = f.db;
    $('lvl').textContent = (Number.isFinite(db) ? db.toFixed(0) : '-∞') + ' dB';
    const sounding = db >= SILENCE_DB;
    if (f.midi !== null) {
      const cents = Math.round(f.cents);
      const soundingMidi = f.midi - inst.writtenOffset;
      const shown = ($('soprano') as HTMLInputElement).checked ? f.midi : soundingMidi;
      $('note').textContent = midiToName(shown);
      $('freq').textContent = (440 * 2 ** ((soundingMidi + f.cents / 100 - 69) / 12)).toFixed(1) + ' Hz';
      $('centsTxt').textContent = (cents > 0 ? '+' : '') + cents;
      $('clar').textContent = f.clarity.toFixed(2);
      $('needle').style.left = 50 + cents + '%';
      $('needle').style.background = Math.abs(cents) < 20 ? 'var(--ok)' : 'var(--warn)';
      history.push({ t: now, sounding, midi: shown, cents });
    } else {
      if (!sounding) $('note').textContent = '–';
      history.push({ t: now, sounding, midi: null, cents: 0 });
    }
    while (history.length && now - history[0]!.t > HIST_MS) history.shift();
    stats();
    draw(now);
    requestAnimationFrame(tick);
  }
  tick();
};

function stats() {
  const s = history.filter((h) => h.sounding);
  if (!s.length) return;
  const det = s.filter((h) => h.midi !== null);
  $('hit').textContent = Math.round((100 * det.length) / s.length) + '%';
  let flips = 0;
  for (let i = 1; i < det.length; i++) if (det[i]!.midi !== det[i - 1]!.midi) flips++;
  const secs = (history[history.length - 1]!.t - history[0]!.t) / 1000 || 1;
  $('flips').textContent = (flips / secs).toFixed(1);
  const abs = det.map((h) => Math.abs(h.cents)).sort((a, b) => a - b);
  $('jit').textContent = abs.length ? String(Math.round(abs[Math.floor(abs.length / 2)]!)) : '–';
}

function draw(now: number) {
  const cv = $('graph') as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const dpr = devicePixelRatio;
  const W = (cv.width = cv.clientWidth * dpr);
  const H = (cv.height = cv.clientHeight * dpr);
  const lo = inst.range[0] - 2;
  const hi = inst.range[1] + 2;
  const y = (m: number) => H - ((m - lo) / (hi - lo)) * H;
  g.font = `${11 * dpr}px system-ui`;
  for (let m = lo; m <= hi; m++) {
    if (![0, 2, 4, 5, 7, 9, 11].includes(m % 12)) continue;
    g.fillStyle = '#262b42';
    g.fillRect(0, y(m), W, 1);
    g.fillStyle = '#8a90a8';
    g.fillText(midiToName(m), 4, y(m) - 2);
  }
  g.fillStyle = '#5ad19a';
  for (const h of history) {
    if (h.midi === null) continue;
    const x = W - ((now - h.t) / HIST_MS) * W;
    g.fillRect(x, y(h.midi + h.cents / 100) - 2 * dpr, 3 * dpr, 4 * dpr);
  }
}
