import { NoteTracker } from '../../src/audio/tracker';
import { PlayAlong } from '../../src/game/playalong';
import { Practice } from '../../src/game/practice';
import { LEVELS, type Level } from '../../src/game/levels';
import { statsOfRun, type RunJudgement } from '../../src/game/runStats';
import { toneOf, type ToneSample } from '../../src/game/tone';
import type { NoteStat } from '../../src/game/weakness';
import type { Mode, Result, Song } from '../../src/song/types';
import { SOPRANO } from '../../src/song/instruments';
import { LEAD_S } from './virtualPlayer';
import { runOffline } from './offline';

/**
 * A whole run, offline, through the code path playScreen uses: runOffline -> NoteTracker -> Practice or
 * PlayAlong -> toneOf -> statsOfRun. Render `audio` at LEVELS[level].tempo for Play-along. Test helper only.
 */
export function playOffline(song: Song, audio: Float32Array, sampleRate: number, mode: Mode, level: Level):
  { result: Result; stars: number; stats: NoteStat[] } {
  const frames = runOffline(audio, sampleRate);
  const tracker = new NoteTracker({ range: SOPRANO.range });
  const engine = mode === 'practice' ? new Practice(song) : new PlayAlong(song, LEVELS[level].tempo, { perfectMs: LEVELS[level].perfectMs, latencyMs: 0 });
  const judged: RunJudgement[] = [];
  const tones: (ToneSample | null)[] = song.notes.map(() => null);
  let owner: number | null = null;
  const ended = (fr: ReturnType<NoteTracker['heldFrames']>): void => {
    if (owner === null || fr.length === 0) return;
    const s = toneOf(fr);
    if (s.midi !== song.notes[owner]!.midi) return;
    tones[owner] = s;
    owner = null;
  };
  for (const f of frames) {
    const events = tracker.push(f);
    ended(tracker.endedFrames());
    for (const e of events) {
      if (e.type === 'release') owner = null;
      const j = engine instanceof Practice ? engine.onEvent(e) : engine.onEvent(e, e.t - LEAD_S);
      if (!j) {
        if (e.type === 'onset') owner = null;
        continue;
      }
      const resolved = j.kind === 'hit' || (engine instanceof PlayAlong && j.kind === 'close' && j.played === j.expected);
      if (resolved) {
        const dtMs = engine instanceof PlayAlong ? Math.round((e.t - LEAD_S - engine.noteTime(j.index)) * 1000) : null;
        judged.push({ ...j, dtMs });
        owner = j.index;
      } else owner = null;
    }
    if (engine instanceof PlayAlong) engine.tick(f.t - LEAD_S);
  }
  ended(tracker.heldFrames());
  const result = engine.result();
  return { result, stars: result.stars, stats: statsOfRun(song, judged, tones, mode) };
}
