import { describe, expect, it } from 'vitest';
import { barsUntilTurn, countInBars, playerSong, turnsPlan, TurnsSession } from '../../src/game/turns';
import { splitPhrases } from '../../src/game/phrases';
import { LIBRARY } from '../../src/library/songs';
import { INSTRUMENTS, SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';

const song = (id: string): Song => LIBRARY.find((s) => s.id === id)!;
const barBeats = (s: Song): number => (s.timeSig[0] * 4) / s.timeSig[1];

describe('countInBars', () => {
  it('is 1 bar for 4/4 at 90 bpm and 2 bars for 2/4 at 168 bpm', () => {
    expect(countInBars({ ...song('fairy-dance'), bpm: 90 }, 1)).toBe(1);
    expect(countInBars({ ...song('vysjnij-volotjok'), bpm: 168 }, 1)).toBe(2);
  });
});

describe('turnsPlan', () => {
  it('alternates owners phrase by phrase and adds count-in bars per handover', () => {
    const s = song('fairy-dance');
    const tempo = 0.85;
    const plan = turnsPlan(s, 2, tempo);
    const phrases = splitPhrases(s);
    const cib = countInBars(s, tempo);
    const q = barBeats(s);
    const phraseOf = (beat: number): number => plan.segments.findIndex((g) => beat >= g.fromBeat && beat < g.toBeat);
    expect(plan.segments.map((g) => g.player)).toEqual(phrases.map((_, i) => i % 2));
    expect(plan.handovers).toHaveLength(phrases.length - 1);
    expect(plan.song.notes).toHaveLength(s.notes.length);
    plan.song.notes.forEach((n, i) => expect(plan.owner[i]).toBe(plan.segments[phraseOf(n.beat)]!.player));
    const total = phrases[phrases.length - 1]!.toBeat + (phrases.length - 1) * cib * q;
    expect(plan.segments[plan.segments.length - 1]!.toBeat).toBeCloseTo(total, 9);
    // the last phrase's first note moves by one count-in per handover
    const last = phrases[phrases.length - 1]!;
    const first = s.notes.find((n) => n.beat >= last.fromBeat)!;
    const moved = plan.song.notes.find((n) => n.midi === first.midi && n.beat >= last.fromBeat)!;
    expect(moved.beat - first.beat).toBeCloseTo((phrases.length - 1) * cib * q, 9);
  });

  it('gives all six players a phrase on a 3-phrase song', () => {
    const s = song('french-branle');
    expect(splitPhrases(s)).toHaveLength(3);
    const plan = turnsPlan(s, 6, 0.85);
    for (let p = 0; p < 6; p++) expect(plan.owner.includes(p), `player ${p}`).toBe(true);
    expect(new Set(plan.segments.map((g) => g.player)).size).toBe(6);
  });

  it('tiles [0, end) without gaps', () => {
    for (const [id, n] of [['fairy-dance', 3], ['french-branle', 6], ['skye-boat-song', 2]] as const) {
      const plan = turnsPlan(song(id), n, 0.85);
      expect(plan.segments[0]!.fromBeat).toBe(0);
      plan.segments.forEach((g, i) => {
        if (i > 0) expect(g.fromBeat).toBeCloseTo(plan.segments[i - 1]!.toBeat, 9);
        expect(g.toBeat).toBeGreaterThan(g.fromBeat);
      });
    }
  });

  it('puts each routing boundary at a count-in midpoint', () => {
    const s = song('fairy-dance');
    const plan = turnsPlan(s, 2, 0.85);
    const half = (countInBars(s, 0.85) * barBeats(s)) / 2;
    plan.handovers.forEach((h, i) => expect(plan.segments[i + 1]!.fromBeat).toBeCloseTo(h + half, 9));
  });
});

describe('barsUntilTurn', () => {
  it('is 2 two bars before the phrase and null after the last one', () => {
    const s = song('fairy-dance');
    const plan = turnsPlan(s, 2, 0.85);
    const q = barBeats(s);
    const cib = countInBars(s, 0.85);
    // player 1's phrase starts one count-in after the first handover
    const start = plan.handovers[0]! + cib * q;
    expect(barsUntilTurn(plan, 1, start - 2 * q)).toBe(2);
    expect(barsUntilTurn(plan, 1, start)).toBe(0);
    // 4 phrases for 2 players: player 0 has phrases 1 and 3, player 1 has 2 and 4
    const inLast = plan.segments[3]!.toBeat - 1;
    expect(barsUntilTurn(plan, 1, inLast)).toBeNull();
    expect(barsUntilTurn(plan, 0, inLast)).toBeNull();
    expect(barsUntilTurn(plan, 0, plan.segments[0]!.toBeat - 1)).toBeGreaterThan(0);
  });
});

describe('TurnsSession', () => {
  it('returns the alto instrument inside the alto segments', () => {
    const s = song('fairy-dance');
    const plan = turnsPlan(s, 2, 0.85);
    const insts = [SOPRANO, INSTRUMENTS.alto];
    const sess = new TurnsSession(plan, insts, 0.85, { perfectMs: 100, latencyMs: 0 }, 1.5);
    const spb = 60 / (s.bpm * 0.85);
    plan.segments.forEach((g) => {
      const mid = 1.5 + ((g.fromBeat + g.toBeat) / 2) * spb;
      expect(sess.activePlayer(mid)).toBe(g.player);
      expect(sess.instrumentAt(mid)).toBe(insts[g.player]);
    });
  });
});

describe('TurnsSession guards', () => {
  const OPTS = { perfectMs: 100, latencyMs: 0 };
  it('throws a clear error when there are fewer instruments than players', () => {
    const plan = turnsPlan(song('fairy-dance'), 3, 0.85);
    expect(() => new TurnsSession(plan, [SOPRANO, SOPRANO], 0.85, OPTS, 1.5)).toThrow(/3 players but only 2 instruments/);
    expect(() => new TurnsSession(plan, [SOPRANO, SOPRANO, SOPRANO], 0.85, OPTS, 1.5)).not.toThrow();
  });
  it('starts a fresh tracker for a player when their segment starts, and keeps it inside the segment', () => {
    const s = song('fairy-dance');
    const plan = turnsPlan(s, 2, 0.85);
    const sess = new TurnsSession(plan, [SOPRANO, SOPRANO], 0.85, OPTS, 1.5);
    const spb = 60 / (s.bpm * 0.85);
    const frame = (beat: number) => ({ t: 1.5 + beat * spb, db: -90, midi: null, cents: 0, clarity: 0 }) as never;
    const trackers = (): unknown[] => [...(sess as unknown as { trackers: unknown[] }).trackers];
    const g = plan.segments;
    expect(g.length).toBeGreaterThan(2);
    sess.push(frame((g[0]!.fromBeat + g[0]!.toBeat) / 2));
    const afterSeg0 = trackers();
    sess.push(frame(g[0]!.toBeat - 0.1));
    trackers().forEach((tr, k) => expect(tr).toBe(afterSeg0[k])); // same segment: same tracker objects
    sess.push(frame((g[1]!.fromBeat + g[1]!.toBeat) / 2));
    sess.push(frame((g[2]!.fromBeat + g[2]!.toBeat) / 2)); // player 0 again
    expect(trackers()[0]).not.toBe(afterSeg0[0]);
  });
});

describe('playerSong', () => {
  it('keeps beats, maps indices back and shifts by whole octaves', () => {
    const s = song('fairy-dance');
    const plan = turnsPlan(s, 2, 0.85);
    const { song: ps, indices } = playerSong(plan, 1, INSTRUMENTS.alto);
    expect(ps.notes).toHaveLength(indices.length);
    ps.notes.forEach((n, k) => {
      const src = plan.song.notes[indices[k]!]!;
      expect(plan.owner[indices[k]!]).toBe(1);
      expect(n.beat).toBe(src.beat);
      expect((n.midi - src.midi) % 12).toBe(0);
    });
  });
});
