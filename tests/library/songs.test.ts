import { describe, it, expect } from 'vitest';
import { LIBRARY, LIBRARY_SOURCES } from '../../src/library/songs';
import { isValidSong } from '../../src/song/validate';
import songsSource from '../../src/library/songs.ts?raw';

/** Marches and period tunes from Colonization (1994), transcribed from public-domain books. */
const MARCH_IDS = [
  'york-fusiliers',
  'road-to-boston',
  'success-to-the-campaign',
  'morellis-lesson',
  'the-general-toast',
  'god-save-the-king',
  'la-marseillaise',
  'british-grenadiers',
];

/** Public-domain tunes for the Path stations (progression plan, Task 5). */
const PATH_IDS = ['au-clair-de-la-lune', 'amazing-grace', 'oh-susanna', 'swing-low-sweet-chariot', 'joy-to-the-world'];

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

  it('has every march, each valid and with a public-domain source', () => {
    for (const id of MARCH_IDS) {
      const s = LIBRARY.find((x) => x.id === id);
      expect(s, id).toBeDefined();
      expect(isValidSong(s), id).toBe(true);
      const src = LIBRARY_SOURCES[id];
      expect(src, id).toBeDefined();
      expect(src!.url, id).toMatch(/^https:\/\//);
      expect(src!.edition.length, id).toBeGreaterThan(0);
      expect(src!.page.length, id).toBeGreaterThan(0);
      expect(src!.transcribed, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('cites each march source URL in a comment in songs.ts', () => {
    for (const id of MARCH_IDS) expect(songsSource, id).toContain(`// Source: ${LIBRARY_SOURCES[id]!.url}`);
  });

  it('has every Path song, each valid and with an opened public-domain source', () => {
    for (const id of PATH_IDS) {
      const s = LIBRARY.find((x) => x.id === id);
      expect(s, id).toBeDefined();
      expect(isValidSong(s), id).toBe(true);
      const src = LIBRARY_SOURCES[id];
      expect(src, id).toBeDefined();
      expect(src!.url, id).toMatch(/^https:\/\//);
      expect(src!.edition.length, id).toBeGreaterThan(0);
      expect(src!.page.length, id).toBeGreaterThan(0);
      expect(src!.transcribed, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('cites each Path song source URL in a comment in songs.ts', () => {
    for (const id of PATH_IDS) expect(songsSource, id).toContain(`// Source: ${LIBRARY_SOURCES[id]!.url}`);
  });

  it('marks slurs only where a source note says they are printed', () => {
    for (const s of LIBRARY) {
      if (!s.notes.some((n) => n.slur)) continue;
      expect(LIBRARY_SOURCES[s.id]?.note ?? '', s.id).toMatch(/slur/i);
    }
  });
});
