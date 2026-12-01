// Score-informed Duet judge. Input: one 4096-sample buffer per animation frame. For every expected
// note: is there harmonic-sum salience at its expected f0 in the window after its start? Onset: a
// narrowband envelope over the newest 1024 samples at the f0. Anti-goal (research section 5): a note
// is 'wrong' only when salience stays low, sound is present and no collision applies.
import { goertzelAmp } from '../poly/dsp';
import { isCollision } from './collision';
import { ABS_FLOOR, DETUNE_CENTS, HARM_W, ONSET_N, PRESENT_DB, SOUND_RMS, WINDOW_CLOSE_S } from './duetConfig';

export type PartNote = { part: number; index: number; sounding: number; t: number; dur: number };
export type NoteVerdict = { part: number; index: number; verdict: 'hit' | 'wrong' | 'missed'; byRule: 'collision' | null; onsetT: number | null };

type Open = {
  n: PartNote;
  f0: number;
  collision: boolean;
  wStart: number;
  wEnd: number;
  present: boolean;
  sound: boolean;
  env: { t: number; a: number }[];
};

const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);
const ONSET_BEFORE_S = 0.15;
const DETUNE = DETUNE_CENTS.map((c) => 2 ** (c / 1200));

export class DuetJudge {
  private readonly notes: PartNote[];
  private next = 0;
  private open: Open[] = [];

  constructor(notes: PartNote[], private readonly sampleRate: number) {
    this.notes = [...notes].sort((a, b) => a.t - b.t);
  }

  private makeOpen(n: PartNote): Open {
    const collision = this.notes.some(
      (m) => m.part !== n.part && Math.min(n.t + n.dur, m.t + m.dur) - Math.max(n.t, m.t) > 0.05 && isCollision(n.sounding, m.sounding),
    );
    const wStart = n.t + Math.min(0.08, n.dur * 0.4);
    const wEnd = Math.max(wStart + 0.02, Math.min(n.t + 0.35, n.t + n.dur - 0.04));
    return { n, f0: hz(n.sounding), collision, wStart, wEnd, present: false, sound: false, env: [] };
  }

  /** `songTime` is the time of the buffer's newest sample. Returns each note's verdict once, when its window closes. */
  push(buf: Float32Array, songTime: number): NoteVerdict[] {
    const sr = this.sampleRate;
    while (this.next < this.notes.length && this.notes[this.next]!.t - ONSET_BEFORE_S - 0.1 <= songTime) {
      this.open.push(this.makeOpen(this.notes[this.next]!));
      this.next++;
    }
    const centre = songTime - buf.length / 2 / sr;
    const eCentre = songTime - ONSET_N / 2 / sr;
    const active = this.open.filter((o) => centre >= o.wStart && centre <= o.wEnd);
    if (active.length > 0) {
      let rms = 0;
      for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!;
      rms = Math.sqrt(rms / buf.length);
      const sal = active.map((o) => {
        // A player is a few cents off: take the best of a small set of detuned f0.
        let best = 0;
        for (const d of DETUNE) {
          let s = 0;
          for (let h = 0; h < HARM_W.length; h++) s += HARM_W[h]! * goertzelAmp(buf, buf.length / 2, buf.length, (h + 1) * o.f0 * d, sr);
          best = Math.max(best, s);
        }
        return best;
      });
      const thr = Math.max(ABS_FLOOR, Math.max(...sal) * 10 ** (PRESENT_DB / 20));
      active.forEach((o, i) => {
        if (rms > SOUND_RMS) o.sound = true;
        if (sal[i]! >= thr) o.present = true;
      });
    }
    for (const o of this.open) {
      if (eCentre >= o.n.t - ONSET_BEFORE_S && eCentre <= o.n.t + WINDOW_CLOSE_S) {
        let a = 0;
        for (const d of DETUNE) a = Math.max(a, goertzelAmp(buf, buf.length - ONSET_N / 2, ONSET_N, o.f0 * d, sr));
        o.env.push({ t: eCentre, a });
      }
    }
    const out: NoteVerdict[] = [];
    this.open = this.open.filter((o) => {
      if (songTime < o.n.t + WINDOW_CLOSE_S) return true;
      out.push(this.verdict(o));
      return false;
    });
    return out;
  }

  private verdict(o: Open): NoteVerdict {
    const { part, index } = o.n;
    const onsetT = this.onset(o);
    if (o.present) return { part, index, verdict: 'hit', byRule: o.collision ? 'collision' : null, onsetT };
    if (!o.sound) return { part, index, verdict: 'missed', byRule: null, onsetT: null };
    if (o.collision) return { part, index, verdict: 'hit', byRule: 'collision', onsetT: null };
    return { part, index, verdict: 'wrong', byRule: null, onsetT: null };
  }

  /** Steepest rise of the envelope, moved back by a quarter of the envelope window. */
  private onset(o: Open): number | null {
    let peak = 0;
    for (const e of o.env) peak = Math.max(peak, e.a);
    if (peak <= 0) return null;
    let best = -Infinity;
    let at = 0;
    for (let i = 1; i < o.env.length; i++) {
      const d = o.env[i]!.a - o.env[i - 1]!.a;
      if (d > best) { best = d; at = i; }
    }
    return at > 0 ? o.env[at]!.t - ONSET_N / 2 / this.sampleRate / 2 : null;
  }
}
