// Score-informed verification for the polyphonic spike (research doc, sections 4–6). Pure, no DOM.
//
// For every scored note: is there energy at the EXPECTED f0 inside its time window?
// - Salience: harmonic sum (h1 + 0.5 h2 + 0.25 h3) from a Hann STFT bin evaluated at the exact
//   frequency, window 4096 (8192 below 400 Hz), hop 512, at 48 kHz.
// - Alignment: the start-up chirp found by cross-correlation; the end chirp gives the delay drift.
// - Band masking: predicted band salience from the known band partials, scaled by the chirp gain.
// - Anti-goal: a note is WRONG only if salience stays low, someone is playing, and no collision applies.
//   Collisions (unison, octave, twelfth, seconds below 400 Hz) and band-masked notes count as hit.
// - Onset: narrowband 1024-sample envelope at the expected f0, steepest rise within ±150 ms.
import { findTemplate, goertzelAmp, hannResponse, highpass, levelBlocks, percentile } from './dsp';
import { chirpSignal, midiToHz, type Part, type Sidecar } from './takes';

export const PASS = {
  credited: 95,
  creditedBand0: 90,
  falseWrong: 1,
  wrongFlag: 70,
  onsetMedianMs: 30,
  onsetP95Ms: 60,
  jitterMs: 10,
  msPerFrameP95: 2,
};

const HOP = 512;
const HARM_W = [1, 0.5, 0.25];
const PRESENT_DB = -20; // salience threshold relative to the part's reference level
const BAND_MARGIN = 2; // player salience must exceed predicted band salience by 6 dB
const MASK_FRACTION = 0.3; // predicted band at ≥ 30 % of the part's reference: undecidable, credit it
const ONSET_N = 1024;
const ONSET_HOP = 128;
const ONSET_SEARCH_S = 0.15;

export type Verdict = 'hit' | 'wrong' | 'missed';
export type NoteResult = {
  part: Part;
  midi: number;
  play: number;
  t: number;
  label?: string;
  scriptedWrong: boolean;
  collision: boolean;
  masked: boolean;
  present: boolean;
  verdict: Verdict;
  /** Why a not-present note was credited anyway. */
  byRule: 'collision' | 'band' | null;
  salienceDb: number;
  thresholdDb: number;
  onsetErrMs: number | null;
};

export type VerifyReport = {
  take: string;
  chirpFound: boolean;
  chirpScore: number;
  chirpSample: number;
  chirpDelayMs: number | null;
  endChirpFound: boolean;
  bandDelayJitterMs: number | null;
  speakerGain: number | null;
  bandMinusPlayerDb: number | null;
  notes: NoteResult[];
  counts: { correct: number; nonCollision: number; scriptedWrong: number; collisions: number; masked: number; onsetSkipped: number };
  creditedPct: number | null;
  falseWrongPct: number;
  wrongFlagPct: number | null;
  doubtPct: number;
  /** Correct notes in a collision or under band masking: the verifier cannot judge them and credits them. */
  undecidablePct: number;
  onsetMedianMs: number | null;
  onsetP95Ms: number | null;
  frames: number;
  msTotal: number;
  msPerFrameMean: number;
  msPerFrameP95: number;
};

const db = (a: number) => 20 * Math.log10(a + 1e-12);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function isCollision(a: number, b: number): boolean {
  const iv = Math.abs(a - b);
  if (iv === 0 || iv === 12 || iv === 19 || iv === 24) return true;
  return (iv === 1 || iv === 2) && midiToHz(Math.min(a, b)) < 400;
}

export function verify(x: Float32Array, sr: number, sc: Sidecar): VerifyReport {
  const t0 = now();
  // ---- Alignment ----
  const tpl = chirpSignal(sc.chirp, sr);
  const exp = sc.expectedChirpSample;
  const hit = exp !== null ? findTemplate(x, tpl, exp - 0.2 * sr, exp + 1.5 * sr) : findTemplate(x, tpl, 0, Math.min(x.length, 10 * sr));
  const chirpFound = hit !== null && hit.score >= 0.3;
  const fallbackLatency = Math.round(((sc.outputLatencyS ?? 0) + (sc.baseLatencyS ?? 0)) * sr);
  const P = chirpFound ? hit!.index : (exp ?? 0) + fallbackLatency;
  const chirpDelayMs = chirpFound && exp !== null ? ((P - exp) / sr) * 1000 : null;
  const endExp = P + Math.round(sc.chirp.endT * sr);
  const endHit = findTemplate(x, tpl, endExp - 0.25 * sr, endExp + 0.25 * sr);
  const endChirpFound = chirpFound && endHit !== null && endHit.score >= 0.3;
  const bandDelayJitterMs = endChirpFound ? (Math.abs(endHit!.index - endExp) / sr) * 1000 : null;
  const g = chirpFound ? hit!.gain : null;

  const at = (t: number) => P + Math.round(t * sr);
  const notes = sc.notes;

  // ---- Collisions between parts (from the score, not from what was played) ----
  const collision = notes.map((n, i) =>
    notes.some((m, j) => j !== i && m.part !== n.part && Math.min(n.t + n.dur, m.t + m.dur) - Math.max(n.t, m.t) > 0.05 && isCollision(n.midi, m.midi)),
  );

  // ---- Band prediction (magnitude masking) ----
  const bandEv = sc.band.filter((e) => e.partials.some((p) => p.amp > 0));
  const bandSalience = (f: number, centreT: number, L: number): number => {
    if (g === null || g === 0) return 0;
    let s = 0;
    for (const e of bandEv) {
      if (e.t > centreT + L / 2 / sr + 0.05 || e.t + e.dur < centreT - L / 2 / sr - 0.05) continue;
      for (let h = 0; h < HARM_W.length; h++) {
        for (const p of e.partials) {
          const d = ((f * (h + 1) - p.freq) * L) / sr;
          if (Math.abs(d) < 40) s += HARM_W[h]! * p.amp * hannResponse(d);
        }
      }
    }
    return Math.abs(g) * s;
  };

  // ---- Salience per frame (frames shared by all notes active at that hop) ----
  type Acc = { L: number; f: number; frames: number[]; S: number[]; A1: number[]; B: number[] };
  const acc: Acc[] = notes.map((n) => {
    const f = midiToHz(n.midi);
    const L = f < 400 ? 8192 : 4096;
    const s = at(n.t);
    const e = at(n.t + n.dur);
    let lo = Math.ceil((s + L / 2) / HOP);
    let hi = Math.floor((e - L / 2) / HOP);
    if (hi < lo) lo = hi = Math.round((s + e) / 2 / HOP);
    const frames: number[] = [];
    for (let k = lo; k <= hi; k++) frames.push(k);
    return { L, f, frames, S: [], A1: [], B: [] };
  });
  const byFrame = new Map<number, number[]>();
  acc.forEach((a, i) => a.frames.forEach((k) => (byFrame.get(k) ?? byFrame.set(k, []).get(k)!).push(i)));
  const frameMs: number[] = [];
  for (const k of [...byFrame.keys()].sort((a, b) => a - b)) {
    const ft = now();
    const c = k * HOP;
    for (const i of byFrame.get(k)!) {
      const a = acc[i]!;
      let s = 0;
      for (let h = 0; h < HARM_W.length; h++) {
        const fh = a.f * (h + 1);
        if (fh >= sr / 2) continue;
        const amp = goertzelAmp(x, c, a.L, fh, sr);
        if (h === 0) a.A1.push(amp);
        s += HARM_W[h]! * amp;
      }
      a.S.push(s);
      a.B.push(bandSalience(a.f, (c - P) / sr, a.L));
    }
    frameMs.push(now() - ft);
  }

  // ---- Per-part reference level (stands in for the calibration template) ----
  const notePeak = acc.map((a) => percentile(a.S, 80));
  const notePeak1 = acc.map((a) => percentile(a.A1, 80));
  const ref: Record<string, number> = {};
  const ref1: Record<string, number> = {};
  for (const part of new Set(notes.map((n) => n.part))) {
    ref[part] = percentile(notes.flatMap((n, i) => (n.part === part ? [notePeak[i]!] : [])), 75);
    ref1[part] = percentile(notes.flatMap((n, i) => (n.part === part ? [notePeak1[i]!] : [])), 75);
  }

  // ---- "Someone is playing" gate: 10 ms level, high-passed above the band when a band plays ----
  const hasBand = sc.band.some((e) => e.layer !== 'tick');
  const gateSig = hasBand ? highpass(x, 450, sr) : x;
  const blocks = levelBlocks(gateSig, sr, 10);
  const blockN = Math.round(sr * 0.01);
  const songFrom = Math.floor(at(sc.songStartT) / blockN);
  const songTo = Math.floor(at(notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0)) / blockN);
  const songLevels = Array.from(blocks.subarray(Math.max(0, songFrom), Math.max(0, songTo)));
  const gateDb = Math.max(-45, percentile(songLevels, 90) - 20);

  // ---- Decisions ----
  const results: NoteResult[] = notes.map((n, i) => {
    const a = acc[i]!;
    const T = ref[n.part]! * 10 ** (PRESENT_DB / 20);
    // h1 must clear its own threshold too: otherwise a sounding note an octave up fills the h2 term
    // and credits an absent lower note (the harmonic-sum subharmonic error).
    const T1 = ref1[n.part]! * 10 ** (PRESENT_DB / 20);
    let ok = 0;
    a.S.forEach((s, j) => {
      if (s >= Math.max(T, BAND_MARGIN * a.B[j]!) && a.A1[j]! >= T1) ok++;
    });
    const present = ok >= Math.max(1, Math.ceil(0.3 * a.S.length));
    const masked = percentile(a.B, 50) >= MASK_FRACTION * ref[n.part]!;
    const b0 = Math.floor(at(n.t) / blockN);
    const b1 = Math.floor(at(n.t + n.dur) / blockN);
    let loud = 0;
    for (let b = b0; b < b1; b++) if ((blocks[b] ?? -200) >= gateDb) loud++;
    const playing = b1 > b0 && loud / (b1 - b0) >= 0.5;
    let verdict: Verdict;
    let byRule: NoteResult['byRule'] = null;
    if (present) verdict = 'hit';
    else if (collision[i]) (verdict = 'hit'), (byRule = 'collision');
    else if (masked) (verdict = 'hit'), (byRule = 'band');
    else verdict = playing ? 'wrong' : 'missed';
    return {
      part: n.part,
      midi: n.midi,
      play: n.play,
      t: n.t,
      ...(n.label !== undefined ? { label: n.label } : {}),
      scriptedWrong: n.play !== n.midi,
      collision: collision[i]!,
      masked,
      present,
      verdict,
      byRule,
      salienceDb: db(notePeak[i]!),
      thresholdDb: db(T),
      onsetErrMs: null,
    };
  });

  // ---- Onsets (credited, non-collision, correct notes) ----
  // A partner note inside the 1024-sample main lobe (±2 bins = ±94 Hz) hides the onset: not measurable.
  const lobeHz = (2 * sr) / ONSET_N;
  const onsetErr: number[] = [];
  let onsetSkipped = 0;
  results.forEach((r, i) => {
    if (!r.present || r.collision || r.masked || r.scriptedWrong) return;
    const nt = notes[i]!;
    const f = midiToHz(r.midi);
    const near = notes.some(
      (m) => m.part !== nt.part && Math.abs(midiToHz(m.play) - f) < lobeHz && m.t < nt.t + ONSET_SEARCH_S && m.t + m.dur > nt.t - ONSET_SEARCH_S,
    );
    if (near) {
      onsetSkipped++;
      return;
    }
    const s = at(nt.t);
    const n = Math.round((2 * ONSET_SEARCH_S * sr) / ONSET_HOP);
    const env: number[] = [];
    for (let k = 0; k <= n; k++) env.push(goertzelAmp(x, s - ONSET_SEARCH_S * sr + k * ONSET_HOP, ONSET_N, f, sr));
    let best = -Infinity;
    let bestK = 0;
    for (let k = 2; k < env.length - 2; k++) {
      const d = env[k + 2]! - env[k - 2]!;
      if (d > best) (best = d), (bestK = k);
    }
    const onset = s - ONSET_SEARCH_S * sr + bestK * ONSET_HOP;
    r.onsetErrMs = ((onset - s) / sr) * 1000;
    onsetErr.push(Math.abs(r.onsetErrMs));
  });

  // ---- Band level at the mic during the count-in (nobody plays) vs the soprano's reference ----
  let bandMinusPlayerDb: number | null = null;
  if (hasBand) {
    const from = at(sc.songStartT - sc.countInBeats * (60 / sc.bpm) + 0.1);
    const to = at(sc.songStartT - 0.2);
    let e = 0;
    for (let i = from; i < to; i++) e += (x[i] ?? 0) ** 2;
    const bandRms = Math.sqrt(e / Math.max(1, to - from));
    const lead = notes.some((n) => n.part === 'soprano') ? 'soprano' : notes[0]!.part;
    const playerRms = ref[lead]! / Math.SQRT2; // salience is dominated by h1 for a recorder
    bandMinusPlayerDb = db(bandRms) - db(playerRms);
  }

  const correct = results.filter((r) => !r.scriptedWrong);
  const nonColl = correct.filter((r) => !r.collision && !r.masked);
  const wrongs = results.filter((r) => r.scriptedWrong && !r.collision && !r.masked);
  const pct = (a: number, b: number) => (b === 0 ? 0 : (100 * a) / b);
  const msTotal = now() - t0;
  return {
    take: sc.take,
    chirpFound,
    chirpScore: hit?.score ?? 0,
    chirpSample: P,
    chirpDelayMs,
    endChirpFound,
    bandDelayJitterMs,
    speakerGain: g,
    bandMinusPlayerDb,
    notes: results,
    counts: {
      correct: correct.length,
      nonCollision: nonColl.length,
      scriptedWrong: wrongs.length,
      collisions: results.filter((r) => r.collision).length,
      masked: results.filter((r) => r.masked).length,
      onsetSkipped,
    },
    creditedPct: nonColl.length ? pct(nonColl.filter((r) => r.verdict === 'hit').length, nonColl.length) : null,
    falseWrongPct: pct(correct.filter((r) => r.verdict === 'wrong').length, correct.length),
    wrongFlagPct: wrongs.length ? pct(wrongs.filter((r) => r.verdict === 'wrong').length, wrongs.length) : null,
    doubtPct: pct(correct.filter((r) => r.byRule !== null).length, correct.length),
    undecidablePct: pct(correct.filter((r) => r.collision || r.masked).length, correct.length),
    onsetMedianMs: onsetErr.length ? percentile(onsetErr, 50) : null,
    onsetP95Ms: onsetErr.length ? percentile(onsetErr, 95) : null,
    frames: frameMs.length,
    msTotal,
    msPerFrameMean: frameMs.length ? frameMs.reduce((a, b) => a + b, 0) / frameMs.length : 0,
    msPerFrameP95: frameMs.length ? percentile(frameMs, 95) : 0,
  };
}

export type Check = { name: string; value: number | null; limit: string; pass: boolean };

/** Pass/fail against the research thresholds. S2x and S3 are comparison takes: info = true. */
export function judge(r: VerifyReport, sc: Pick<Sidecar, 'take'>): { checks: Check[]; pass: boolean; info: boolean } {
  const checks: Check[] = [];
  const w = sc.take.startsWith('W');
  checks.push({ name: 'chirp found', value: r.chirpFound ? 1 : 0, limit: 'yes', pass: r.chirpFound });
  if (!w && r.creditedPct !== null) {
    const lim = sc.take === 'S2-0' ? PASS.creditedBand0 : PASS.credited;
    checks.push({ name: 'credited %', value: r.creditedPct, limit: `≥ ${lim}`, pass: r.creditedPct >= lim });
  }
  checks.push({ name: 'false wrong %', value: r.falseWrongPct, limit: `≤ ${PASS.falseWrong}`, pass: r.falseWrongPct <= PASS.falseWrong });
  if (r.wrongFlagPct !== null) checks.push({ name: 'wrong flagged %', value: r.wrongFlagPct, limit: `≥ ${PASS.wrongFlag}`, pass: r.wrongFlagPct >= PASS.wrongFlag });
  if (r.onsetMedianMs !== null) {
    checks.push({ name: 'onset median ms', value: r.onsetMedianMs, limit: `≤ ${PASS.onsetMedianMs}`, pass: r.onsetMedianMs <= PASS.onsetMedianMs });
    checks.push({ name: 'onset p95 ms', value: r.onsetP95Ms, limit: `≤ ${PASS.onsetP95Ms}`, pass: r.onsetP95Ms! <= PASS.onsetP95Ms });
  }
  if (r.bandDelayJitterMs !== null) checks.push({ name: 'delay jitter ms', value: r.bandDelayJitterMs, limit: `≤ ${PASS.jitterMs}`, pass: r.bandDelayJitterMs <= PASS.jitterMs });
  return { checks, pass: checks.every((c) => c.pass), info: sc.take === 'S2x' || sc.take === 'S3' };
}
