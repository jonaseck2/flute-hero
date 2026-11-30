import type { Note } from './types';

/** Any F-sharp gives +1, B-flat without F-sharp gives -1, otherwise 0. */
export function deriveKeySig(notes: Note[]): number {
  if (notes.some((n) => n.midi % 12 === 6)) return 1;
  if (notes.some((n) => n.midi % 12 === 10)) return -1;
  return 0;
}
