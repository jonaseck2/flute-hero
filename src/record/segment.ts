import { createTracker } from '../audio/pianoTracker';
import type { Frame } from '../audio/tracker';
import { SOPRANO, type Instrument } from '../song/instruments';

export type RawNote = { midi: number; t: number; dur: number };

const MIN_NOTE_S = 0.08;

/** Runs the instrument's tracker over a recorded pitch track. A note ends at the next onset or at release. */
export function segment(frames: Frame[], inst: Pick<Instrument, 'range' | 'struck'> = SOPRANO): RawNote[] {
  if (frames.length === 0) return [];
  const first = frames[0] as Frame;
  const second = frames[1];
  const dt = second && second.t > first.t ? second.t - first.t : 0.01;
  const tracker = createTracker(inst);
  const out: RawNote[] = [];
  let open: { midi: number; t: number } | null = null;
  let lastPitchedT = first.t;

  const close = (limit: number) => {
    if (!open) return;
    const end = Math.max(open.t, Math.min(limit, lastPitchedT + dt));
    const dur = end - open.t;
    if (dur >= MIN_NOTE_S - 1e-9) out.push({ midi: open.midi, t: open.t, dur });
    open = null;
  };

  for (const f of frames) {
    for (const e of tracker.push(f)) {
      close(e.t);
      if (e.type === 'onset') open = { midi: e.midi, t: e.t };
    }
    const cur = tracker.current();
    if (cur !== null && f.midi === cur) lastPitchedT = f.t;
  }
  close(Infinity);
  return out;
}
