/**
 * The skill map: 35 nodes with their prerequisites (spec: docs/plans/archive/2026-12-01-progression-design.md,
 * "Skill-node table"). Occurrence and hit rules live in evidence.ts.
 */
export type SkillId =
  | 'N1' | 'N2' | 'N3' | 'N4' | 'N5' | 'N6' | 'N7' | 'N8' | 'N9' | 'N10' | 'N11' | 'N12' | 'N13'
  | 'T1' | 'T2' | 'T3' | 'T4' | 'T5'
  | 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7'
  | 'M1' | 'M2' | 'K1' | 'P1' | 'E1' | 'E2'
  | 'H1' | 'H2' | 'H3' | 'H4';

export type Skill = { id: SkillId; label: string; needs: SkillId[] };

export const SKILLS: Skill[] = [
  { id: 'N1', label: 'B A G', needs: [] },
  { id: 'N2', label: 'C5', needs: ['N1'] },
  { id: 'N3', label: 'D5, thumb off', needs: ['N2'] },
  { id: 'N4', label: 'Low E', needs: ['N1'] },
  { id: 'N5', label: 'Low D', needs: ['N4'] },
  { id: 'N6', label: 'Low C', needs: ['N5'] },
  { id: 'N7', label: 'F sharp', needs: ['N4'] },
  { id: 'N8', label: 'F natural, fork', needs: ['N7'] },
  { id: 'N9', label: 'B flat, cross', needs: ['N2'] },
  { id: 'N10', label: 'C sharp', needs: ['N3'] },
  { id: 'N11', label: 'E5, half thumb', needs: ['N3', 'N4'] },
  { id: 'N12', label: 'F5 to G5', needs: ['N11'] },
  { id: 'N13', label: 'A5 and up', needs: ['N12'] },
  { id: 'T1', label: 'Tonguing repeats', needs: ['N1'] },
  { id: 'T2', label: 'Steady air', needs: ['N1'] },
  { id: 'T3', label: 'Soft low air', needs: ['N5', 'T2'] },
  { id: 'T4', label: 'Slurs', needs: ['T1'] },
  { id: 'T5', label: 'Thumb break', needs: ['N3', 'N11'] },
  { id: 'R1', label: 'Quarter to whole notes', needs: [] },
  { id: 'R2', label: 'Eighths', needs: ['R1'] },
  { id: 'R3', label: 'Pickup', needs: ['R1'] },
  { id: 'R4', label: 'Dotted quarter and eighth', needs: ['R2'] },
  { id: 'R5', label: 'Sixteenths', needs: ['R2'] },
  { id: 'R6', label: 'Dotted eighth and sixteenth', needs: ['R4', 'R5'] },
  { id: 'R7', label: 'Syncopation', needs: ['R4'] },
  { id: 'M1', label: '3/4', needs: ['R1'] },
  { id: 'M2', label: '6/8', needs: ['R4'] },
  { id: 'K1', label: 'Key accidentals', needs: ['N7', 'N8', 'N9', 'N10'] },
  { id: 'P1', label: 'Full tempo', needs: [] },
  { id: 'E1', label: 'Echo a phrase', needs: ['N1'] },
  { id: 'E2', label: 'Sight-read', needs: ['N1'] },
  // Second harmony by ear (src/harmony/ladder.ts). Scored by freeScore, not by note stats, so evidence.ts has no occurrence rule for them.
  { id: 'H1', label: 'Harmony: hear it', needs: [] }, // Open always, as the ladder's step 1 (stepUnlocked).
  { id: 'H2', label: 'Harmony: hold a third', needs: ['H1'] },
  { id: 'H3', label: 'Harmony: parallel thirds', needs: ['H2'] },
  { id: 'H4', label: 'Harmony: free', needs: ['H3'] },
];

export const SKILL_IDS: SkillId[] = SKILLS.map((s) => s.id);
export const isSkillId = (v: unknown): v is SkillId => typeof v === 'string' && (SKILL_IDS as string[]).includes(v);
