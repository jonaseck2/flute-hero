import type { Level } from '../game/levels';
import { DT_LIMIT, type NoteStat } from '../game/weakness';
import { barLength } from '../song/constants';
import type { Mode, Song } from '../song/types';
import type { Ev, Progression } from '../storage/store';
import { DAYS_KEPT, MASTERY_MIN_DAYS, MASTERY_MIN_N, MASTERY_RATE, P1_DATES, P1_SONGS, RECENT_N } from './config';
import { SKILLS, type SkillId } from './skills';

/** What the evidence needs to know about a run besides its notes. */
export type RunMeta = {
  mode: Mode; level: Level; tempo: number; stars: number;
  /** Listen was pressed on the song screen before Start. */
  listened: boolean;
  /** An Ear or placement item. */
  ear?: boolean;
  /** Local ISO date of the run. */
  date: string;
  /** Id of the song played. P1 needs hits on different songs. */
  songId?: string;
  /** A timed-out Ear item: notes from this index on were never reached and record nothing. 0 = silence, nothing recorded. */
  unreachedFrom?: number;
};

/** P1 hits kept (date and song). */
const P1_KEPT = 20;
const EPS = 1e-6;
const eq = (a: number, b: number): boolean => Math.abs(a - b) < EPS;
/** N11 hits only within this many cents. */
const N11_CENTS = 25;
/** T2 hits within these limits. */
const T2_WOBBLE = 12;
const T2_CENTS = 25;

/** Pitch classes the key signature alters (sharps: F C G D A E B raised; flats: B E A D G C F lowered). */
const SHARPED = [6, 1, 8, 3, 10, 5, 0];
const FLATTED = [10, 3, 8, 1, 6, 11, 4];
export function alteredPitchClasses(keySig: number): number[] {
  return keySig > 0 ? SHARPED.slice(0, keySig) : keySig < 0 ? FLATTED.slice(0, -keySig) : [];
}

/** Thumb state of a written pitch: 0 up to C sharp, 1 for D and D sharp, 2 for E and up. */
export const thumbState = (midi: number): number => (midi <= 73 ? 0 : midi <= 75 ? 1 : 2);

/** The note nodes (N*) a pitch belongs to. */
export function pitchNodes(midi: number): SkillId[] {
  if (midi === 67 || midi === 69 || midi === 71) return ['N1'];
  const one: Partial<Record<number, SkillId>> = { 72: 'N2', 74: 'N3', 64: 'N4', 62: 'N5', 60: 'N6', 66: 'N7', 65: 'N8', 70: 'N9', 73: 'N10', 76: 'N11' };
  const id = one[midi];
  if (id) return [id];
  if (midi >= 77 && midi <= 79) return ['N12'];
  if (midi >= 81) return ['N13'];
  return [];
}

/**
 * The nodes note `i` is an occurrence of.
 * T4 (slurs): a note marked `slur` in the score.
 */
export function nodesOfNote(song: Song, i: number): SkillId[] {
  const n = song.notes[i]!;
  const prev = i > 0 ? song.notes[i - 1]! : null;
  const ids: SkillId[] = [...pitchNodes(n.midi)];
  if (prev && prev.midi === n.midi) ids.push('T1');
  ids.push('T2');
  if (n.midi <= 64) ids.push('T3');
  if (n.slur) ids.push('T4');
  if (prev && thumbState(prev.midi) !== thumbState(n.midi)) ids.push('T5');
  if (n.beats >= 1 - EPS && n.beats <= 4 + EPS && eq(n.beats, Math.round(n.beats))) ids.push('R1');
  if (eq(n.beats, 0.5)) ids.push('R2');
  if (i === 0 && song.pickupBeats > 0) ids.push('R3');
  if (prev && eq(n.beats, 0.5) && eq(prev.beats, 1.5)) ids.push('R4');
  if (eq(n.beats, 0.25)) ids.push('R5');
  if (prev && eq(n.beats, 0.25) && eq(prev.beats, 0.75)) ids.push('R6');
  const bl = barLength(song.timeSig);
  const pos = (((n.beat - song.pickupBeats) % bl) + bl) % bl;
  // x.5 in a quarter-note meter. In 6/8 the dotted quarter starts at x.5 and is not syncopated.
  if (song.timeSig[1] === 4 && n.beats >= 1 - EPS && eq(pos % 1, 0.5)) ids.push('R7');
  if (song.timeSig[0] === 3 && song.timeSig[1] === 4) ids.push('M1');
  if (song.timeSig[0] === 6 && song.timeSig[1] === 8) ids.push('M2');
  if (alteredPitchClasses(song.keySig).includes(((n.midi % 12) + 12) % 12)) ids.push('K1');
  return ids;
}

/** Whether a note node counts for the player: a first-try note without a squeak. */
const noteHit = (s: NoteStat): boolean => s.firstTry && !s.squeak;
/** A graded Play-along note within DT_LIMIT of its beat. Callers skip notes with dtMs null (a miss is no rhythm evidence). */
const rhythmHit = (s: NoteStat): boolean => s.grade !== null && s.dtMs !== null && Math.abs(s.dtMs) <= DT_LIMIT;

function hitOf(id: SkillId, s: NoteStat): boolean {
  switch (id) {
    case 'N11': return noteHit(s) && Math.abs(s.cents) <= N11_CENTS;
    case 'T2': return noteHit(s) && s.wobble <= T2_WOBBLE && Math.abs(s.cents) <= T2_CENTS;
    case 'R1': case 'R2': case 'R3': case 'R4': case 'R5': case 'R6': case 'R7': case 'M1': case 'M2':
      return rhythmHit(s);
    case 'T4': return noteHit(s) && s.slur === true;
    default: return noteHit(s);
  }
}
const isRhythm = (id: SkillId): boolean => id.startsWith('R') || id.startsWith('M');

/**
 * Occurrences of one run, in note order. `stats[i]` belongs to `song.notes[i]`. A length mismatch (a bar loop) gives none.
 * Rhythm nodes (R*, M*) count only in Play-along, and only for notes with dtMs non-null. P1 is one occurrence per Play-along run at full tempo (hit = 3 stars). "3★ at 100 %" in the spec means 100 % tempo (research table).
 * E1 is one occurrence per Ear or placement item. E2 counts the notes of runs without Listen.
 */
export function occurrences(song: Song, stats: NoteStat[], meta: RunMeta): { id: SkillId; hit: boolean }[] {
  if (stats.length !== song.notes.length) return [];
  const out: { id: SkillId; hit: boolean }[] = [];
  const reached = meta.unreachedFrom ?? song.notes.length;
  if (reached <= 0) return out;
  song.notes.forEach((_, i) => {
    if (i >= reached) return;
    const s = stats[i]!;
    for (const id of nodesOfNote(song, i)) {
      if (isRhythm(id) && (meta.mode !== 'playalong' || s.dtMs === null)) continue;
      out.push({ id, hit: hitOf(id, s) });
    }
    if (!meta.listened && !meta.ear) out.push({ id: 'E2', hit: noteHit(s) });
  });
  if (meta.mode === 'playalong' && meta.tempo >= 1 - EPS && !meta.ear) out.push({ id: 'P1', hit: meta.stars === 3 });
  if (meta.ear && stats.length > 0) out.push({ id: 'E1', hit: stats.every((s) => s.grade !== null && noteHit(s)) });
  return out;
}

/** Nodes a song needs the player to know: the notes, rhythm values and meters in it (N*, R*, M*). */
export function requirements(song: Song): SkillId[] {
  const out = new Set<SkillId>();
  song.notes.forEach((_, i) => {
    for (const id of nodesOfNote(song, i)) if (id[0] === 'N' || id[0] === 'R' || id[0] === 'M') out.add(id);
  });
  return [...out];
}

function meets(ev: Ev, id?: SkillId): boolean {
  if (id === 'P1') {
    const p1 = ev.p1 ?? [];
    return new Set(p1.map((h) => h.songId)).size >= P1_SONGS && new Set(p1.map((h) => h.date)).size >= P1_DATES;
  }
  const hits = [...ev.recent].filter((c) => c === '1').length;
  return ev.n >= MASTERY_MIN_N && ev.days.length >= MASTERY_MIN_DAYS && ev.recent.length > 0
    && hits * 100 >= Math.round(MASTERY_RATE * 100) * ev.recent.length;
}

/**
 * Appends occurrences (true = hit) to a node's evidence. The window keeps the last RECENT_N, `days` the last
 * DAYS_KEPT distinct dates. `masteredAt` is set once when the thresholds are met and never cleared.
 * P1 is the exception: it needs hits on P1_SONGS different songs and on P1_DATES different dates (`id` selects it,
 * `songId` names the song; a hit without one counts as song '').
 */
export function addOccurrences(ev: Ev | undefined, hits: boolean[], date: string, id?: SkillId, songId = ''): Ev {
  const base: Ev = ev ?? { recent: '', n: 0, days: [] };
  const next: Ev = {
    recent: (base.recent + hits.map((h) => (h ? '1' : '0')).join('')).slice(-RECENT_N),
    n: base.n + hits.length,
    days: base.days.includes(date) ? [...base.days] : [...base.days, date].slice(-DAYS_KEPT),
  };
  if (id === 'P1') {
    const p1 = [...(base.p1 ?? [])];
    if (hits.some(Boolean) && !p1.some((h) => h.date === date && h.songId === songId)) p1.push({ date, songId });
    next.p1 = p1.slice(-P1_KEPT);
  }
  if (base.masteredAt) next.masteredAt = base.masteredAt;
  else if (meets(next, id)) next.masteredAt = date;
  return next;
}

export const isMastered = (ev: Ev | undefined): boolean => ev?.masteredAt !== undefined;

/** Mastered or credited (a song credit, the backfill or the placement check). */
export const known = (p: Progression, id: SkillId): boolean => isMastered(p.evidence[id]) || p.credited[id] !== undefined;

/** Nodes the player can work on: not known, every prerequisite known, not ignored. */
export function gaps(p: Progression): SkillId[] {
  return SKILLS.filter((s) => !known(p, s.id) && !p.ignored.includes(s.id) && s.needs.every((n) => known(p, n))).map((s) => s.id);
}

/**
 * What recordSkillRun gets for a run. The nodes come from the song as played (key shift and instrument fit applied).
 * Stats arrive in the stored song's pitch (RunToneLog removes `shift`); they move by the same `shift` to the played pitch.
 */
export function skillRunInput(played: Song, stats: NoteStat[], shift: number, meta: RunMeta): { song: Song; stats: NoteStat[]; meta: RunMeta } {
  return {
    song: played,
    stats: shift === 0 ? stats : stats.map((s) => ({ ...s, midi: s.midi + shift, prevMidi: s.prevMidi === null ? null : s.prevMidi + shift })),
    meta: { ...meta, songId: played.id },
  };
}
