import { en } from '../i18n/en';
import type { InstrumentId } from '../song/instruments';

/** The chip text for a fitted song, or null when the song was not moved. */
export function transposedLabel(shift: number, id: InstrumentId): string | null {
  return shift === 0 ? null : en.transposed(shift, en.instrumentNames[id] ?? id);
}
