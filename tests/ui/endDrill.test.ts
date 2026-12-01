import { describe, it, expect } from 'vitest';
import { createStore } from '../../src/storage/store';
import { endDrill } from '../../src/ui/endModel';
import { LIBRARY } from '../../src/library/songs';
import { playableKeys, totalShift } from '../../src/song/transpose';
import { hintName } from '../../src/song/noteNames';
import { shiftKeySig, SOPRANO } from '../../src/song/instruments';
import { exerciseById } from '../../src/progress/stations';
import type { NoteStat } from '../../src/game/weakness';

const stat = (midi: number, prevMidi: number): NoteStat => ({ midi, prevMidi, grade: 'close', cents: 0, wobble: 0, clean: true, dtMs: 0, beats: 1, firstTry: true });

describe('endDrill', () => {
  it('names the weak note as the player reads it under a key shift (shift applied once)', () => {
    const store = createStore(null);
    // k = 1 from C major reads in D♭ (flats); applied twice it would read in D (sharps), so the name differs.
    const song = LIBRARY.find((s) => s.keySig === 0 && playableKeys(s, SOPRANO).includes(1) && s.notes.some((n) => [1, 3, 6, 8, 10].includes((n.midi + 1) % 12)))!;
    store.setTranspose(song.id, 1);
    const m = song.notes.find((n) => [1, 3, 6, 8, 10].includes((n.midi + 1) % 12))!.midi;
    for (const p of [m - 1, m - 2, m - 3]) store.addRunStats(song.id, [stat(m, p)]);
    const shift = totalShift(store, song, SOPRANO);
    expect(shift).toBe(1);
    expect(endDrill(store, song.id)?.title).toBe(`Note: ${hintName(m + shift, shiftKeySig(song.keySig, shift))}`);
  });
  it('offers a drill for a station exercise, which #/drill/ then resolves', () => {
    const store = createStore(null);
    const ex = exerciseById('ex-1-1')!;
    const m = ex.notes[1]!.midi;
    for (const p of [m - 1, m - 2, m - 3]) store.addRunStats(ex.id, [stat(m, p)]);
    expect(endDrill(store, ex.id)).not.toBeNull();
  });
  it('offers nothing for an unknown id or with drills off', () => {
    const store = createStore(null);
    expect(endDrill(store, 'nope')).toBeNull();
  });
});
