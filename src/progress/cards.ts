/**
 * Explorer challenge cards (spec: "Challenge cards"). Three gaps, shallowest prerequisite chain first, then the node the
 * player has met most often. Each card holds a drill made from the node and one song that uses it with everything else known.
 * Gaps the player already hits at the mastery rate (it needs one more day, not more work) get no card.
 */
import { makeDrill, type Drill, type WeaknessInput } from '../game/drills';
import type { Song } from '../song/types';
import type { Progression } from '../storage/store';
import { MASTERY_RATE } from './config';
import { gaps, known, nodesOfNote, requirements } from './evidence';
import { SKILLS, SKILL_IDS, type SkillId } from './skills';
import { sightSong } from './placement';
import { stationExercises, stationOf } from './stations';

export type Card = { node: SkillId; drill: Drill; song: Song | null };

export const CARD_COUNT = 3;
/** A gap shown in this many occurrences at the mastery rate gets no card. */
const DOING_WELL_N = 3;

/** The drill input per node. Nodes without an entry (air, slurs, K1, P1, E1) have no playable drill; E2 has the sight-read. */
const WEAKNESS: Partial<Record<SkillId, WeaknessInput>> = {
  N1: { kind: 'note', midi: 69 }, N2: { kind: 'note', midi: 72 }, N3: { kind: 'note', midi: 74 }, N4: { kind: 'note', midi: 64 },
  N5: { kind: 'note', midi: 62 }, N6: { kind: 'note', midi: 60 }, N7: { kind: 'note', midi: 66 }, N8: { kind: 'note', midi: 65 },
  N9: { kind: 'note', midi: 70 }, N10: { kind: 'note', midi: 73 }, N11: { kind: 'note', midi: 76 }, N12: { kind: 'note', midi: 77 },
  N13: { kind: 'note', midi: 81 },
  T1: { kind: 'tonguing', midi: 69 }, T5: { kind: 'transition', from: 74, to: 76 },
  R1: { kind: 'rhythm', noteBeats: 1 }, R2: { kind: 'rhythm', noteBeats: 0.5 }, R3: { kind: 'rhythm', noteBeats: 1 },
  R4: { kind: 'dotted' }, R5: { kind: 'crisp', midi: 71 }, R6: { kind: 'crisp', midi: 71 }, R7: { kind: 'rhythm', noteBeats: 1 },
  M1: { kind: 'rhythm', noteBeats: 1 }, M2: { kind: 'rhythm', noteBeats: 0.5 },
};

/** Longest chain of prerequisites below a node. */
function depthOf(id: SkillId, seen = new Set<SkillId>()): number {
  if (seen.has(id)) return 0;
  seen.add(id);
  const needs = SKILLS.find((s) => s.id === id)?.needs ?? [];
  return needs.length === 0 ? 0 : 1 + Math.max(...needs.map((n) => depthOf(n, new Set(seen))));
}

const cardDrillId = (node: SkillId): string => `card-${node}`;

/** The playable drill song of a node, with its card id (`card-N8`), or null when the node has none. Exercises resolve the same way. */
export function cardDrill(node: SkillId): Drill | null {
  const w = WEAKNESS[node];
  if (!w) return null;
  const d = makeDrill(w, stationExercises(1)[0]!);
  if (!d.song) return null;
  const id = cardDrillId(node);
  return { ...d, song: { ...d.song, id, libraryId: id } };
}

/** The song of a `card-<node>` id, or null. */
export function cardDrillById(id: string): Song | null {
  const m = /^card-([A-Z]\d+)$/.exec(id);
  const node = m ? SKILL_IDS.find((s) => s === m[1]) : undefined;
  return node ? (cardDrill(node)?.song ?? null) : null;
}

const doingWell = (p: Progression, id: SkillId): boolean => {
  const ev = p.evidence[id];
  if (!ev || ev.n < DOING_WELL_N || ev.recent.length === 0) return false;
  return [...ev.recent].filter((c) => c === '1').length >= MASTERY_RATE * ev.recent.length;
};

/** One song that uses `node` with every other requirement known, the lowest station first. */
function songFor(p: Progression, node: SkillId, library: Song[]): Song | null {
  const uses = (s: Song): boolean => s.notes.some((_, i) => nodesOfNote(s, i).includes(node));
  const open = (s: Song): boolean => requirements(s).every((id) => id === node || known(p, id));
  return library.filter((s) => uses(s) && open(s)).sort((a, b) => stationOf(a) - stationOf(b))[0] ?? null;
}

/** Up to CARD_COUNT cards for the gaps. No gap with a drill: one Ear card. */
export function pickCards(p: Progression, library: Song[]): Card[] {
  const credited = SKILL_IDS.filter((id) => known(p, id));
  const eligible = gaps(p).filter((id) => (id === 'E2' || cardDrill(id) !== null) && !doingWell(p, id));
  eligible.sort((a, b) => depthOf(a) - depthOf(b) || (p.evidence[b]?.n ?? 0) - (p.evidence[a]?.n ?? 0) || SKILL_IDS.indexOf(a) - SKILL_IDS.indexOf(b));
  const cards: Card[] = eligible.slice(0, CARD_COUNT).map((node) => {
    if (node === 'E2') {
      const read = sightSong(credited);
      return { node, drill: { kind: 'note', title: read.title, song: read }, song: null };
    }
    return { node, drill: cardDrill(node)!, song: songFor(p, node, library) };
  });
  if (cards.length > 0) return cards;
  return [{ node: 'E1', drill: { kind: 'note', title: 'Ear', song: null }, song: null }];
}
