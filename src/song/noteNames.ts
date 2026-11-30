const NATURAL: Record<number, string> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
const SHARP_LABEL: Record<number, string> = { 1: 'C♯', 3: 'D♯', 6: 'F♯', 8: 'G♯', 10: 'A♯' };
const FLAT_LABEL: Record<number, string> = { 1: 'D♭', 3: 'E♭', 6: 'G♭', 8: 'A♭', 10: 'B♭' };
const SHARP_NAME: Record<number, string> = { 1: 'Ciss', 3: 'Diss', 6: 'Fiss', 8: 'Giss', 10: 'Aiss' };
const FLAT_NAME: Record<number, string> = { 1: 'Dess', 3: 'Ess', 6: 'Gess', 8: 'Ass', 10: 'B♭' };

const pc = (midi: number): number => ((midi % 12) + 12) % 12;

function baseLabel(midi: number, keySig: number): string {
  const p = pc(midi);
  return NATURAL[p] ?? (keySig < 0 ? FLAT_LABEL[p]! : SHARP_LABEL[p]!);
}

/** Lane labels for ascending, unique midis. A repeated label gets a prime per earlier occurrence. */
export function laneLabels(midis: number[], keySig: number): string[] {
  const seen = new Map<string, number>();
  return midis.map((m) => {
    const label = baseLabel(m, keySig);
    const n = seen.get(label) ?? 0;
    seen.set(label, n + 1);
    return label + '′'.repeat(n);
  });
}

/** Swedish note name. */
export function hintName(midi: number, keySig: number): string {
  const p = pc(midi);
  return NATURAL[p] ?? (keySig < 0 ? FLAT_NAME[p]! : SHARP_NAME[p]!);
}
