import { describe, it, expect } from 'vitest';
import { LIBRARY } from '../../src/library/songs';

const EXCLUDED =
  /Genom eld|blommorna|Blockflöjtsfest|Skye Dance|Premiärlåten|Johanna|Ettan|Svärdsdans|Mörker|Pavane|ABC|Emma/;

describe('LIBRARY', () => {
  it('holds at least 24 songs', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(24);
  });

  it('omits the five songs written from memory with unreliable notes', () => {
    const banned = ['grodorna', 'tomtegubbar', 'staffan', 'jul igen', 'kråka'];
    for (const s of LIBRARY)
      for (const b of banned) expect(s.title.toLowerCase(), s.id).not.toContain(b);
  });

  it('has unique ids', () => {
    const ids = LIBRARY.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('includes the ids later tasks depend on', () => {
    const ids = LIBRARY.map((s) => s.id);
    for (const id of ['jingle-bells', 'var-tupp-ar-dod', 'tra-pa-nalen']) expect(ids).toContain(id);
  });

  it('marks every song as a library song', () => {
    for (const s of LIBRARY) {
      expect(s.source, s.id).toBe('library');
      expect(s.libraryId, s.id).toBe(s.id);
      expect(s.createdAt, s.id).toBe(0);
      expect(s.id, s.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('keeps every note within C4..D6', () => {
    for (const s of LIBRARY)
      for (const n of s.notes) {
        expect(n.midi, s.id).toBeGreaterThanOrEqual(60);
        expect(n.midi, s.id).toBeLessThanOrEqual(86);
      }
  });

  it('puts every beat on a 1/12 grid', () => {
    for (const s of LIBRARY)
      for (const n of s.notes) {
        const x = n.beat * 12;
        expect(Math.abs(x - Math.round(x)), `${s.id} beat ${n.beat}`).toBeLessThan(1e-9);
      }
  });

  it('has at least 8 notes with strictly increasing beats', () => {
    for (const s of LIBRARY) {
      expect(s.notes.length, s.id).toBeGreaterThanOrEqual(8);
      for (let i = 1; i < s.notes.length; i++)
        expect(s.notes[i]!.beat, `${s.id} note ${i}`).toBeGreaterThan(s.notes[i - 1]!.beat);
    }
  });

  it('holds no copyrighted song', () => {
    for (const s of LIBRARY) expect(s.title).not.toMatch(EXCLUDED);
  });
});
