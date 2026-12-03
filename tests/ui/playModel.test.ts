import { describe, it, expect } from 'vitest';
import { legendLook, loopSong, LoopCounter, levelLook, localIsoDate, practiceFeedback, PracticeClock, waitHint, ListenFlag } from '../../src/ui/playModel';
import type { Song } from '../../src/song/types';

const song: Song = {
  id: 's', title: 't', bpm: 100, timeSig: [4, 4], pickupBeats: 1, keySig: 0, source: 'library', createdAt: 0,
  notes: [0, 1, 3, 5, 9, 13].map((beat, i) => ({ midi: 60 + i, beat, beats: 1 })),
};

describe('loopSong', () => {
  it('keeps the notes in the range and shifts them by whole bars', () => {
    const s = loopSong(song, { fromBeat: 5, toBeat: 13 })!;
    expect(s.notes.map((n) => n.midi)).toEqual([63, 64]);
    expect(s.notes.map((n) => n.beat)).toEqual([1, 5]);
    expect(s.id).toBe('s');
  });
  it('returns null for a range without notes', () => {
    expect(loopSong(song, { fromBeat: 20, toBeat: 30 })).toBeNull();
  });
});

describe('LoopCounter', () => {
  it('is done after two clean passes in a row', () => {
    const c = new LoopCounter();
    expect(c.pass(true)).toBe('again');
    expect(c.pass(false)).toBe('again');
    expect(c.pass(true)).toBe('again');
    expect(c.pass(true)).toBe('done');
  });
});

describe('levelLook', () => {
  it('follows the level emphasis', () => {
    expect(levelLook('easy', true)).toEqual({ staff: 0.3, blocks: 'solid' });
    expect(levelLook('medium', true)).toEqual({ staff: 0.7, blocks: 'dim' });
    expect(levelLook('hard', true)).toEqual({ staff: 1, blocks: 'outline' });
  });
  it('hides the staff below Hard and the blocks on Hard', () => {
    expect(levelLook('easy', false)).toEqual({ staff: 0, blocks: 'solid' });
    expect(levelLook('medium', false)).toEqual({ staff: 0, blocks: 'dim' });
    expect(levelLook('hard', false)).toEqual({ staff: 1, blocks: 'none' });
  });
});

describe('localIsoDate', () => {
  it('uses the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('practiceFeedback', () => {
  it('a Close neighbour shows the Close label with the direction', () => {
    expect(practiceFeedback('close', 60, 59)).toEqual({ label: 'Close', hint: 'Close — a bit higher ↑' });
    expect(practiceFeedback('close', 60, 62)).toEqual({ label: 'Close', hint: 'Close — a bit lower ↓' });
  });
  it('a wrong note gets the hint and no label', () => {
    expect(practiceFeedback('wrong', 60, 55)).toEqual({ label: null, hint: 'A bit higher ↑' });
    expect(practiceFeedback('wrong', 60, 72)).toEqual({ label: null, hint: 'Blow softer' });
  });
});

describe('PracticeClock', () => {
  it('takes elapsed seconds and keeps running', () => {
    const c = new PracticeClock(11);
    c.start(100);
    expect(c.take(105, true)).toBe(5);
    expect(c.take(108, true)).toBe(3);
  });
  it('caps one flush at the limit', () => {
    const c = new PracticeClock(11);
    c.start(0);
    expect(c.take(3600, true)).toBe(11);
  });
  it('a pause flushes once and counts nothing until resumed', () => {
    const c = new PracticeClock(11);
    c.start(0);
    expect(c.take(4, false)).toBe(4);
    expect(c.take(500, false)).toBe(0);
    c.start(500);
    expect(c.take(502, true)).toBe(2);
  });
});

describe('waitHint', () => {
  it('is null while the note is under 2.0 s old', () => {
    expect(waitHint(0, 0, 'B')).toBeNull();
    expect(waitHint(1.99, 1.99, 'B')).toBeNull();
  });
  it('names the note from 2.0 s', () => {
    expect(waitHint(2, 0.1, 'B')).toBe('Waiting for B — play it to go on');
  });
  it('asks about the microphone from 4 s of silence, even on a young note', () => {
    expect(waitHint(3.9, 3.9, 'B')).toBe('Waiting for B — play it to go on');
    expect(waitHint(4, 4, 'B')).toBe("Can't hear you — check the microphone");
    expect(waitHint(0.5, 4, 'B')).toBe("Can't hear you — check the microphone");
  });
});

describe('ListenFlag', () => {
  it('is false until Listen is pressed, true after, false again after reset (screen closed)', () => {
    const f = new ListenFlag();
    expect(f.value).toBe(false);
    f.press();
    expect(f.value).toBe(true);
    f.press();
    expect(f.value).toBe(true);
    f.reset();
    expect(f.value).toBe(false);
  });
});

describe('legendLook: the grip lights up while Practice waits', () => {
  const base = { legend: true, waitGrip: true, practice: true, waitedS: 0, levelLegend: false, pressed: false };
  it('Hard and Medium: hidden on time, lit after 2 s on one note', () => {
    expect(legendLook({ ...base, waitedS: 1.9 })).toBe('off');
    expect(legendLook({ ...base, waitedS: 2 })).toBe('lit');
  });
  it('Easy: dimmed on time, lit after 2 s', () => {
    expect(legendLook({ ...base, levelLegend: true, waitedS: 0.5 })).toBe('dim');
    expect(legendLook({ ...base, levelLegend: true, waitedS: 3 })).toBe('lit');
  });
  it('Play along never lights it', () => {
    expect(legendLook({ ...base, practice: false, waitedS: 9 })).toBe('off');
    expect(legendLook({ ...base, practice: false, levelLegend: true, waitedS: 9 })).toBe('dim');
  });
  it('waitGrip off keeps the old rules; legend off hides it always', () => {
    expect(legendLook({ ...base, waitGrip: false, waitedS: 9 })).toBe('off');
    expect(legendLook({ ...base, waitGrip: false, pressed: true, waitedS: 9 })).toBe('dim');
    expect(legendLook({ ...base, legend: false, levelLegend: true, waitedS: 9 })).toBe('off');
  });
});
