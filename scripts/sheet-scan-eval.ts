// Sheet-scan spike harness (2026-12-01). Runs src/scan/omr.ts on decoded photos and compares the
// result with the library songs that were hand-transcribed from the same photos.
// Usage: npx tsx scripts/sheet-scan-eval.ts <dir with <id>.gray + <id>.dim> [outJson]
// The photos are private: they are read from outside the repo and never copied into it.
import { readFileSync, writeFileSync } from 'node:fs';
import { LIBRARY } from '../src/library/songs';
import { scanSheet, type Crop, type ScanNote } from '../src/scan/omr';
import type { Song } from '../src/song/types';

type Case = { photo: string; song: string; crop: Crop; voices?: number };
// Hard photos, by eye before scoring: motion blur or out of focus, faint print, or a multi-voice score.
const HARD = new Set(['uti-grona-lunden', '300-arig-koral', 'kling-klang', 'langdans-fran-skane', 'skye-boat-song']);
const C = (photo: string, song: string, y0: number, y1: number, voices = 1, x0 = 0, x1 = 1): Case => ({ photo, song, crop: { x0, x1, y0, y1 }, voices });
// Crop = the region a child would drag around the song; voices = staves per system (tap your voice).
const CASES: Case[] = [
  C('81d8b106', 'jingle-bells', 0.13, 0.46),
  C('81d8b106', 'nu-tandas-tusen-juleljus', 0.64, 0.95),
  C('d6cd45cc', 'var-tupp-ar-dod', 0.47, 0.9),
  C('47aab6f1', 'uti-grona-lunden', 0.1, 0.8, 3),
  C('d6eaa11c', 'ulv-rav-och-hare', 0.18, 0.58),
  C('f6b69d11', 'vinden-gar-i-traden', 0.15, 0.52),
  C('5c64a84b', 'nu-gronskar-det', 0.2, 0.7),
  C('b301c53d', 'skye-boat-song', 0.15, 0.62),
  C('83dee6bd', 'french-branle', 0.55, 0.8),
  C('716df0fa', '300-arig-koral', 0.1, 0.6, 3),
  C('1d9e8f38', 'farandole', 0.15, 0.37),
  C('1d9e8f38', 'tra-pa-nalen', 0.42, 0.68),
  C('ce7abfac', 'det-stod-en-jungfru', 0.1, 0.7),
  C('fb7b7563', 'den-blomstertid-nu-kommer', 0.4, 0.9),
  C('085e8961', 'evighetspolskan', 0.17, 0.6),
  C('2b6f3498', 'kling-klang', 0.05, 0.34),
  C('01e18fc9', 'fairy-dance', 0.17, 0.47),
  C('367fb072', 'langdans-fran-skane', 0.08, 0.97, 3, 0.08, 1),
  C('628b3c86', 'vysjnij-volotjok', 0.2, 0.47),
];

type GtNote = { midi: number; beats: number };

/** The library plays repeats out. Collapse them back to the printed form (one copy + both endings). */
function printedForm(s: Song): { notes: GtNote[]; bars: number } {
  const barLen = (s.timeSig[0] * 4) / s.timeSig[1];
  const barOf = (b: number) => (s.pickupBeats > 0 ? (b < s.pickupBeats - 1e-6 ? 0 : 1 + Math.floor((b - s.pickupBeats + 1e-6) / barLen)) : Math.floor(b / barLen + 1e-6));
  const bars: GtNote[][] = [];
  for (const n of s.notes) (bars[barOf(n.beat)] ??= []).push({ midi: n.midi, beats: n.beats });
  let B = Array.from(bars, (b) => b ?? []);
  const key = (b: GtNote[]) => b.map((n) => `${n.midi}:${n.beats}`).join(' ');
  const eq = (i: number, j: number, k: number) => { for (let q = 0; q < k; q++) if (key(B[i + q]!) !== key(B[j + q]!)) return false; return true; };
  for (let i = 0; i < B.length; i++) {
    let done = false;
    for (let k = Math.floor((B.length - i) / 2); k >= 2 && !done; k--) for (let m = 0; m <= 2 && !done; m++) {
      if (k - m < 2) continue;
      if (eq(i, i + k, k - m) && (m === 0 || !eq(i + k - m, i + 2 * k - m, m))) {
        B = [...B.slice(0, i + k), ...B.slice(i + 2 * k - m)]; // drop the repeated body, keep ending 2
        done = true;
      }
    }
  }
  for (let k = Math.floor(B.length / 2); k >= 2; k--) if (eq(0, B.length - k, k)) { B = B.slice(0, B.length - k); break; } // D.C.
  return { notes: B.flat(), bars: B.length };
}

/** Levenshtein alignment on pitch; returns aligned (det, gt) index pairs. */
function align(det: number[], gt: number[]): [number, number][] {
  const n = det.length, m = gt.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i]![j] = Math.min(D[i - 1]![j]! + 1, D[i]![j - 1]! + 1, D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1));
  const pairs: [number, number][] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (D[i]![j] === D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1)) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (D[i]![j] === D[i - 1]![j]! + 1) i--; else j--;
  }
  return pairs.reverse();
}

function score(det: GtNote[], gt: GtNote[]) {
  const pairs = align(det.map((n) => n.midi), gt.map((n) => n.midi));
  const exact = pairs.filter(([a, b]) => det[a]!.midi === gt[b]!.midi);
  const durOk = exact.filter(([a, b]) => Math.abs(det[a]!.beats - gt[b]!.beats) < 1e-6).length;
  return { pitch: exact.length / gt.length, dur: exact.length ? durOk / exact.length : 0, pairs };
}

const P_FLAG = 0.4, D_FLAG = 0.6;

// --engine classic (spike 1, default) | detector (spike 2: ONNX models from ~/flute-hero-private/models)
// --set dev (default: the 19 photos spike 1 was built on) | test (frozen 2026-12-02: photos never used during
//   development, cases and ground truth in ~/flute-hero-private/testset/, copyrighted, never in the repo)
const argv = process.argv.slice(2);
const opt = (name: string, def: string) => { const i = argv.indexOf(name); return i >= 0 ? argv.splice(i, 2)[1]! : def; };
const engine = opt('--engine', 'classic');
const set = opt('--set', 'dev');
if (engine !== 'classic' && engine !== 'detector' && engine !== 'seq') throw new Error(`unknown --engine ${engine}`);
if (set !== 'dev' && set !== 'test') throw new Error(`unknown --set ${set}`);
const TESTSET = `${(await import('node:os')).homedir()}/flute-hero-private/testset`;
const songs = new Map<string, Song>(LIBRARY.map((s) => [s.id, s]));
let cases: Case[] = CASES;
if (set === 'test') {
  const spec = JSON.parse(readFileSync(`${TESTSET}/cases.json`, 'utf8')) as { cases: { photo: string; song: string; y0: number; y1: number; voices: number }[] };
  cases = spec.cases.map((c) => C(c.photo, c.song, c.y0, c.y1, c.voices));
  for (const c of spec.cases) songs.set(c.song, JSON.parse(readFileSync(`${TESTSET}/${c.song}.json`, 'utf8')) as Song);
}
const models = engine === 'detector' ? await (await import('./scan2-models')).loadModels() : undefined;
const seqModels = engine === 'seq' ? await (await import('./scan2-models')).loadSeqModels() : undefined;
const { scanSheetDetector } = await import('../src/scan2/scan');
const { scanSheetSeq } = await import('../src/scan2/seq');
const dir = argv[0]!;
const outJson = argv[1];
const rows: string[] = [];
const cal = { fl: 0, flWrong: 0, un: 0, unWrong: 0 };
const dump: unknown[] = [];
const easy = { n: 0, pitch: 0, dur: 0, wrongP: 0, wrongD: 0, gt: 0 };
const tot = { pitch: 0, dur: 0, pitchTop: 0, durTop: 0, pitchOr: 0, durOr: 0, flagged: 0, det: 0, gt: 0, ms: 0, barErr: 0, key: 0 };
rows.push('song                        photo     gt  det  pitch  dur   flag  pitch+top dur+top  pitch+pick dur+pick  bars(gt/det) key(gt/det)  ms');
const perPage: { pitch: number; dur: number; clear: boolean }[] = [];
const err = { ins: 0, del: 0, sub: 0 };
for (const c of cases) {
  const [w, h] = readFileSync(`${dir}/${c.photo}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/${c.photo}.gray`)) };
  const song = songs.get(c.song)!;
  const gt = printedForm(song);
  const t0 = performance.now();
  const opts = { crop: c.crop, voicesPerSystem: c.voices ?? 1 };
  const res = models ? await scanSheetDetector(img, models, opts) : seqModels ? await scanSheetSeq(img, seqModels, opts) : scanSheet(img, opts);
  const ms = performance.now() - t0;
  const det: GtNote[] = res.notes.map((n) => ({ midi: n.midi, beats: n.beats }));
  const base = score(det, gt.notes);
  perPage.push({ pitch: base.pitch, dur: base.dur, clear: !HARD.has(c.song) });
  const matched = base.pairs.length;
  err.ins += det.length - matched; err.del += gt.notes.length - matched;
  err.sub += base.pairs.filter(([a, b]) => det[a]!.midi !== gt.notes[b]!.midi).length;
  const flagP = (n: ScanNote) => n.pitchConf < P_FLAG;
  const flagD = (n: ScanNote) => n.durConf < D_FLAG;
  const flagged = res.notes.filter((n) => flagP(n) || flagD(n)).length;
  // A: the child taps the top suggestion on every flagged note.
  const top = res.notes.map((n) => ({ midi: flagP(n) ? n.pitchAlts[0]! : n.midi, beats: flagD(n) ? n.durAlts[0] ?? n.beats : n.beats }));
  const sTop = score(top, gt.notes);
  // B: the child picks the right one when it is among the shown candidates (detected + 2 alternatives).
  const gtOf = new Map(base.pairs.map(([a, b]) => [a, gt.notes[b]!]));
  const pick = res.notes.map((n, i) => {
    const g = gtOf.get(i);
    const midi = g && flagP(n) && [n.midi, ...n.pitchAlts.slice(0, 2)].includes(g.midi) ? g.midi : n.midi;
    const beats = g && flagD(n) && [n.beats, ...n.durAlts.slice(0, 2)].includes(g.beats) ? g.beats : n.beats;
    return { midi, beats };
  });
  const sPick = score(pick, gt.notes);
  // calibration: is a flagged note more often wrong than an unflagged one?
  res.notes.forEach((nt, i) => {
    const g = gtOf.get(i);
    const right = !!g && g.midi === nt.midi && Math.abs(g.beats - nt.beats) < 1e-6;
    const fl = flagP(nt) || flagD(nt);
    cal[fl ? 'fl' : 'un']++;
    if (!right) cal[fl ? 'flWrong' : 'unWrong']++;
  });
  const f = (x: number) => (100 * x).toFixed(0).padStart(4) + '%';
  rows.push(`${String(res.staves.length).padStart(2)}st ${c.song.padEnd(24).slice(0,24)} ${c.photo}  ${String(gt.notes.length).padStart(3)} ${String(det.length).padStart(4)} ${f(base.pitch)} ${f(base.dur)} ${String(flagged).padStart(5)} ${f(sTop.pitch)}     ${f(sTop.dur)}    ${f(sPick.pitch)}      ${f(sPick.dur)}     ${String(gt.bars).padStart(3)}/${String(res.barlines).padEnd(3)}      ${String(song.keySig).padStart(2)}/${String(res.keySig).padEnd(2)}    ${ms.toFixed(0).padStart(5)}`);
  tot.pitch += base.pitch; tot.dur += base.dur; tot.pitchTop += sTop.pitch; tot.durTop += sTop.dur; tot.pitchOr += sPick.pitch; tot.durOr += sPick.dur;
  tot.flagged += flagged; tot.det += det.length; tot.gt += gt.notes.length; tot.ms += ms; tot.barErr += Math.abs(gt.bars - res.barlines); tot.key += song.keySig === res.keySig ? 1 : 0;
  if (!HARD.has(c.song)) {
    easy.n++; easy.pitch += base.pitch; easy.dur += base.dur; easy.gt += gt.notes.length;
    const exact = base.pairs.filter(([a, b2]) => det[a]!.midi === gt.notes[b2]!.midi);
    easy.wrongP += gt.notes.length - exact.length;
    easy.wrongD += exact.filter(([a, b2]) => Math.abs(det[a]!.beats - gt.notes[b2]!.beats) > 1e-6).length;
  }
  dump.push({ ...c, staves: res.staves, used: res.used, notes: res.notes, gt: gt.notes });
}
const n = cases.length;
// 95% interval of the mean over pages, by resampling pages (fixed seed, 4000 draws)
function bootstrap(xs: number[]): [number, number] {
  if (xs.length < 2) return [NaN, NaN];
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const means: number[] = [];
  for (let k = 0; k < 4000; k++) { let t = 0; for (let i = 0; i < xs.length; i++) t += xs[Math.floor(rnd() * xs.length)]!; means.push(t / xs.length); }
  means.sort((a, b) => a - b);
  return [means[Math.floor(0.025 * means.length)]!, means[Math.floor(0.975 * means.length)]!];
}
const ci = (xs: number[]) => { const [a, b] = bootstrap(xs); return `95% CI ${(100 * a).toFixed(1)}–${(100 * b).toFixed(1)}%`; };
const clearP = perPage.filter((p) => p.clear);
const f = (x: number) => (100 * x / n).toFixed(1) + '%';
rows.push(`MEAN over ${n}: pitch ${f(tot.pitch)}  dur ${f(tot.dur)}  | top-suggestion: pitch ${f(tot.pitchTop)} dur ${f(tot.durTop)} | pick-from-3: pitch ${f(tot.pitchOr)} dur ${f(tot.durOr)}`);
rows.push(`notes gt ${tot.gt} det ${tot.det}; flagged ${tot.flagged} (${(tot.flagged / n).toFixed(1)}/page); mean |bar error| ${(tot.barErr / n).toFixed(1)}; key right ${tot.key}/${n}; mean ${(tot.ms / n).toFixed(0)} ms/page`);
rows.push(`clear photos (${easy.n}): pitch ${(100 * easy.pitch / easy.n).toFixed(1)}% dur ${(100 * easy.dur / easy.n).toFixed(1)}%; per page ${(easy.gt / easy.n).toFixed(0)} notes, ${(easy.wrongP / easy.n).toFixed(1)} pitch fixes + ${(easy.wrongD / easy.n).toFixed(1)} length fixes`);
rows.push(`set ${set}, engine ${engine}: pitch ${ci(perPage.map((p) => p.pitch))}; clear pages (${clearP.length}) pitch ${ci(clearP.map((p) => p.pitch))} dur ${ci(clearP.map((p) => p.dur))}`);
rows.push(`errors vs truth: ${err.sub} wrong pitch, ${err.del} missed notes, ${err.ins} extra notes (of ${tot.gt} notes)`);
rows.push(`calibration: flagged ${cal.fl} notes, ${(100 * cal.flWrong / cal.fl).toFixed(0)}% wrong; unflagged ${cal.un} notes, ${(100 * cal.unWrong / cal.un).toFixed(0)}% wrong`);
console.log(rows.join('\n'));
if (outJson) writeFileSync(outJson, JSON.stringify(dump));
