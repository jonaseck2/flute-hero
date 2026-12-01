import { describe, it, expect } from 'vitest';
import { pickWeakness, type NoteStat } from '../../src/game/weakness';

const ok = (o: Partial<NoteStat> = {}): NoteStat => ({
  midi: 67, prevMidi: 64, grade: 'perfect', cents: 0, wobble: 2, clean: true, dtMs: 0, beats: 1, firstTry: true, ...o,
});
const runs = (n: number, s: NoteStat): NoteStat[][] => Array.from({ length: n }, () => [ok(), s]);

describe('pickWeakness', () => {
  it('returns null for clean play', () => expect(pickWeakness(runs(5, ok()))).toBeNull());
  it('returns null below 3 occurrences', () => {
    expect(pickWeakness(runs(2, ok({ grade: null })))).toBeNull();
    expect(pickWeakness(runs(2, ok({ cents: 40, clean: false })))).toBeNull();
  });
  it('detects a transition', () => {
    expect(pickWeakness(runs(3, ok({ midi: 72, prevMidi: 65, grade: null })))).toEqual({ kind: 'transition', from: 65, to: 72, evidence: 3 });
  });
  it('detects a note when predecessors differ', () => {
    const r = [64, 65, 66].map((p) => [ok({ midi: 72, prevMidi: p, grade: 'close' })]);
    expect(pickWeakness(r)).toEqual({ kind: 'note', midi: 72, evidence: 3 });
  });
  it('detects air by direction and wobble', () => {
    expect(pickWeakness(runs(3, ok({ cents: 40, clean: false })))).toEqual({ kind: 'air', airDir: 'sharp', midi: 67, evidence: 3 });
    expect(pickWeakness(runs(3, ok({ cents: -40, clean: false })))).toEqual({ kind: 'air', airDir: 'flat', midi: 67, evidence: 3 });
    expect(pickWeakness(runs(3, ok({ cents: 5, wobble: 20, clean: false })))).toEqual({ kind: 'air', airDir: 'wobble', midi: 67, evidence: 3 });
  });
  it('mixed sharp and flat does not accumulate', () => {
    const r = [[ok({ cents: 40, clean: false })], [ok({ cents: -40, clean: false })], [ok({ cents: 40, clean: false })], [ok({ cents: -40, clean: false })]];
    expect(pickWeakness(r)).toBeNull();
  });
  it('detects tonguing on repeated notes', () => {
    const r = [[ok({ midi: 67, prevMidi: 67, grade: null }), ok({ midi: 69, prevMidi: 69, grade: null }), ok({ midi: 71, prevMidi: 71, grade: null })]];
    expect(pickWeakness(r)).toEqual({ kind: 'tonguing', midi: 67, evidence: 3 });
    const r2 = [[ok({ midi: 71, prevMidi: 71, grade: null }), ok({ midi: 69, prevMidi: 69, grade: null }), ok({ midi: 69, prevMidi: 69, grade: null }), ok({ midi: 71, prevMidi: 71, grade: null }), ok({ midi: 72, prevMidi: 72, grade: null })]];
    expect(pickWeakness(r2)).toEqual({ kind: 'tonguing', midi: 69, evidence: 5 }); // 69 and 71 tie, smallest
  });
  it('detects rhythm with a consistent sign and beats length', () => {
    expect(pickWeakness(runs(3, ok({ dtMs: 150, beats: 2 })))).toEqual({ kind: 'rhythm', noteBeats: 2, evidence: 3 });
    const mixed = [[ok({ dtMs: 150 })], [ok({ dtMs: -150 })], [ok({ dtMs: 150 })], [ok({ dtMs: -150 })]];
    expect(pickWeakness(mixed)).toBeNull();
  });
  it('air carries the most frequent pitch among counted notes', () => {
    const r = [[ok({ midi: 74, cents: 40, clean: false }), ok({ midi: 72, cents: 40, clean: false }), ok({ midi: 72, cents: 40, clean: false }), ok({ midi: 74, cents: 40, clean: false }), ok({ midi: 66, cents: 40, clean: false })]];
    expect(pickWeakness(r)).toEqual({ kind: 'air', airDir: 'sharp', midi: 72, evidence: 5 }); // 72 and 74 tie, smallest
  });
  it('needs 10 % of the key opportunities: 3 closes in 100 plays is not a weakness, 3 in 20 is', () => {
    const play = (close: boolean): NoteStat => ok({ midi: 72, prevMidi: 72, grade: close ? 'close' : 'perfect' });
    const make = (perRun: number, closes: number): NoteStat[][] => {
      let left = closes;
      return Array.from({ length: 10 }, () => Array.from({ length: perRun }, () => play(left-- > 0)));
    };
    expect(pickWeakness(make(10, 3))).toBeNull();
    expect(pickWeakness(make(2, 3))).toEqual({ kind: 'note', midi: 72, evidence: 3 });
  });
  it('ties resolve transition > note > air > tonguing > rhythm', () => {
    const t = ok({ midi: 72, prevMidi: 65, grade: null });
    const a = ok({ cents: 40, clean: false });
    const r = ok({ dtMs: 150 });
    expect(pickWeakness(runs(3, t))?.kind).toBe('transition');
    expect(pickWeakness([[a, r], [a, r], [a, r]])?.kind).toBe('air');
    expect(pickWeakness([[r, a], [r, a], [r, a]])?.kind).toBe('air');
  });
  it('higher evidence beats priority', () => {
    const a = ok({ cents: 40, clean: false });
    const t = ok({ midi: 72, prevMidi: 65, grade: null });
    const r = [[a, a, t], [a, a, t], [a, a, t]]; // air 6, transition 3
    expect(pickWeakness(r)?.kind).toBe('air');
  });
  it('is deterministic and counts only the last 10 runs', () => {
    const all = [...runs(3, ok({ midi: 72, prevMidi: 65, grade: null })), ...Array.from({ length: 10 }, () => [ok()])];
    expect(pickWeakness(all)).toBeNull();
    const x = runs(4, ok({ cents: 40, clean: false }));
    expect(pickWeakness(x)).toEqual(pickWeakness(x));
  });

  describe('Practice evidence (firstTry)', () => {
    const retry = (o: Partial<NoteStat> = {}): NoteStat => ok({ grade: 'good', firstTry: false, dtMs: null, ...o });
    it('a hit that needed retries counts as a miss for a transition', () => {
      expect(pickWeakness(runs(3, retry({ midi: 72, prevMidi: 65 })))).toEqual({ kind: 'transition', from: 65, to: 72, evidence: 3 });
    });
    it('a hit that needed retries counts as a miss for a note', () => {
      const r = [64, 65, 66].map((p) => [ok({ midi: 72, prevMidi: p, grade: 'good', firstTry: false })]);
      expect(pickWeakness(r)).toEqual({ kind: 'note', midi: 72, evidence: 3 });
    });
    it('a first-try hit is no evidence', () => {
      expect(pickWeakness(runs(5, ok({ midi: 72, prevMidi: 65, grade: 'perfect', firstTry: true, dtMs: null })))).toBeNull();
    });
    it('Practice notes (no timing) do not dilute the rhythm rate', () => {
      // 3 late long notes from Play along, 40 untimed Practice notes of the same length.
      const timed = [[ok({ dtMs: 150, beats: 2 }), ok({ dtMs: 150, beats: 2 }), ok({ dtMs: 150, beats: 2 })]];
      const practice = Array.from({ length: 4 }, () => Array.from({ length: 10 }, () => ok({ dtMs: null, beats: 2 })));
      expect(pickWeakness([...timed, ...practice])).toEqual({ kind: 'rhythm', noteBeats: 2, evidence: 3 });
    });
  });

  describe('march kinds', () => {
    const dotted = (dt: number | null): NoteStat[] => [ok({ beats: 0.75 }), ok({ beats: 0.25, dtMs: dt })];
    it('detects dotted at 3 late short notes, not at 2', () => {
      expect(pickWeakness([dotted(90), dotted(90), dotted(90)])).toEqual({ kind: 'dotted', evidence: 3 });
      expect(pickWeakness([dotted(-90), dotted(90), dotted(70)])).toEqual({ kind: 'dotted', evidence: 3 });
      expect(pickWeakness([dotted(90), dotted(90)])).toBeNull();
    });
    it('ignores a short note within 60 ms and one not after a 0.75 note', () => {
      expect(pickWeakness([dotted(50), dotted(50), dotted(50)])).toBeNull();
      expect(pickWeakness(runs(3, ok({ beats: 0.25, dtMs: 100 })))).toBeNull();
    });
    const merged = ok({ midi: 72, prevMidi: 72, beats: 0.25, grade: null });
    it('detects crisp at 3 merged sixteenth repeats, not at 2', () => {
      expect(pickWeakness(runs(3, merged))).toEqual({ kind: 'crisp', midi: 72, evidence: 3 });
      expect(pickWeakness(runs(2, merged))).toBeNull();
    });
    it('dotted needs 10 % of timed opportunities: 3 of 40 is null, 3 of 30 is a weakness', () => {
      const run = (late: number, fine: number): NoteStat[] => [...Array(late).fill(0).flatMap(() => dotted(90)), ...Array(fine).fill(0).flatMap(() => dotted(0))];
      expect(pickWeakness([run(3, 37)])).toBeNull();
      expect(pickWeakness([run(3, 27)])).toEqual({ kind: 'dotted', evidence: 3 });
    });
    it('untimed notes (Practice, missed) are not dotted opportunities', () => {
      const untimed: NoteStat[] = Array(40).fill(0).flatMap(() => dotted(null));
      expect(pickWeakness([[...untimed, ...dotted(90), ...dotted(90), ...dotted(90)]])).toEqual({ kind: 'dotted', evidence: 3 });
    });
    it('crisp needs 10 % of the sixteenth repeats: 3 of 40 is null, 3 of 30 is a weakness', () => {
      const fine = ok({ midi: 72, prevMidi: 72, beats: 0.25 });
      expect(pickWeakness([[merged, merged, merged, ...Array(37).fill(fine)]])).toBeNull();
      expect(pickWeakness([[merged, merged, merged, ...Array(27).fill(fine)]])).toEqual({ kind: 'crisp', midi: 72, evidence: 3 });
    });
    it('crisp is ignored above 120 bpm (sixteenth under 125 ms)', () => {
      expect(pickWeakness(runs(3, merged), { bpm: 120 })).toEqual({ kind: 'crisp', midi: 72, evidence: 3 });
      expect(pickWeakness(runs(3, merged), { bpm: 121 })?.kind).not.toBe('crisp');
      expect(pickWeakness(runs(3, merged), { bpm: 140 })?.kind).not.toBe('crisp'); // the older kinds still see a missed repeat
    });
    it('a merged repeat of a long note stays tonguing', () => {
      const r = [72, 74, 76].map((m) => [ok({ midi: m, prevMidi: m, beats: 1, grade: null })]);
      expect(pickWeakness(r)?.kind).toBe('tonguing');
    });
    it('march: false leaves the old kinds only', () => {
      expect(pickWeakness([dotted(90), dotted(90), dotted(90)], { march: false })).toBeNull();
      const r = [72, 74, 76].map((m) => [ok({ midi: m, prevMidi: m, beats: 0.25, grade: null })]);
      expect(pickWeakness(r, { march: false })?.kind).toBe('tonguing');
      expect(pickWeakness(r)?.kind).toBe('crisp');
    });
  });
});
