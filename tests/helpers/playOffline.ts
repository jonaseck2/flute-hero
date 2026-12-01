import { NoteTracker } from '../../src/audio/tracker';
import { PlayAlong } from '../../src/game/playalong';
import type { SongClock } from '../../src/game/songClock';
import { Practice } from '../../src/game/practice';
import { LEVELS, type Level } from '../../src/game/levels';
import { RunToneLog } from '../../src/ui/toneModel';
import type { Grade } from '../../src/game/grading';
import type { NoteStat } from '../../src/game/weakness';
import type { Mode, Result, Song } from '../../src/song/types';
import { SOPRANO } from '../../src/song/instruments';
import { LEAD_S } from './virtualPlayer';
import { runOffline } from './offline';

/**
 * A whole run, offline, through the code path playScreen uses: runOffline -> NoteTracker -> Practice or
 * PlayAlong -> RunToneLog (the one evidence path). Render `audio` at LEVELS[level].tempo for Play-along, or pass a SongClock (fed onsets at latency 0) for a player who is not at that tempo. Test helper only.
 */
export function playOffline(song: Song, audio: Float32Array, sampleRate: number, mode: Mode, level: Level, clock?: SongClock, latencyMs = 0):
  { result: Result; stars: number; stats: NoteStat[]; wrong: number; grades: (Grade | null)[]; dts: number[] } {
  // Like playScreen: the microphone delay comes off the wall time before the clock makes song time; dts are reported before that correction.
  const lat = latencyMs / 1000;
  const frames = runOffline(audio, sampleRate);
  const tracker = new NoteTracker({ range: SOPRANO.range });
  const engine = mode === 'practice' ? new Practice(song) : new PlayAlong(song, LEVELS[level].tempo, { perfectMs: LEVELS[level].perfectMs, latencyMs: 0 });
  const log = new RunToneLog(song.notes);
  let wrong = 0;
  for (const f of frames) {
    const events = tracker.push(f);
    log.onEnded(tracker.endedFrames());
    for (const e of events) {
      if (e.type === 'release') log.onRelease();
      // Judge before pulling: the clock moves toward the note only after PlayAlong has graded the onset.
      const songT = clock ? clock.songTime(e.t - LEAD_S - lat) : e.t - LEAD_S - lat;
      const j = engine instanceof Practice ? engine.onEvent(e) : engine.onEvent(e, songT);
      if (clock && e.type === 'onset') clock.onOnset(e.midi, e.t - LEAD_S);
      if (!j) {
        if (e.type === 'onset') log.onWrong();
        continue;
      }
      const resolved = j.kind === 'hit' || (engine instanceof PlayAlong && j.kind === 'close' && j.played === j.expected);
      if (resolved) {
        const dtMs = engine instanceof PlayAlong ? Math.round((songT - engine.noteTime(j.index)) * 1000) : null;
        log.onHit(j.index, j.grade, dtMs, j.firstTry, e.type === 'onset' && e.slur === true);
      } else {
        if (j.kind === 'wrong') wrong++;
        log.onWrong();
      }
    }
    if (engine instanceof PlayAlong) engine.tick(clock ? clock.songTime(f.t - LEAD_S - lat) : f.t - LEAD_S - lat);
    if (clock) clock.tick(f.t - LEAD_S);
  }
  log.onEnded(tracker.heldFrames());
  const result = engine.result();
  return { result, stars: result.stars, stats: log.stats(mode), wrong, grades: engine instanceof PlayAlong ? engine.summary().grades : [], dts: engine instanceof PlayAlong ? engine.summary().dts.map((d) => d + latencyMs) : [] };
}
