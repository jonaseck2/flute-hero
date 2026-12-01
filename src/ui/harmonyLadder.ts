import type { Store } from '../storage/store';
import type { Song } from '../song/types';
import { LEAD_BEATS } from '../song/constants';
import type { Instrument } from '../song/instruments';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { NoteTracker } from '../audio/tracker';
import type { Level } from '../game/levels';
import { playMelody, MELODY_LEAD_S } from '../harmony/melodyVoice';
import { SPEAKER_MELODY_DB } from '../harmony/harmonyConfig';
import { FreeSession, LADDER, ladderLanes, recordLadderRun, stepUnlocked } from '../harmony/ladder';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { LaneView, type DrawState } from './lanes';
import { starRow } from './stars';
import { holdWakeLock } from './wakeLock';
import { localIsoDate } from './playModel';
import { secondPart, type HarmonyOutput } from './harmonySetup';

const newDraw = (n: number): DrawState => ({
  pos: -LEAD_BEATS, status: new Array(n).fill('pending'), changedAt: new Array(n).fill(0),
  current: -1, played: null, marker: null, now: 0, blocks: 'solid',
});

/**
 * Second harmony by ear, step 1-4 of the ladder. The app plays the melody. The lanes (none at step 4) only guide:
 * the score is free harmony (FreeSession), so any note that harmonises counts and a consonant note is never wrong.
 * The step's evidence (H1-H4) gets one occurrence per melody note. Returns cleanup.
 */
export function renderLadderScreen(
  root: HTMLElement, store: Store, song: Song, inst: Instrument, level: Level, tempo: number, output: HarmonyOutput, stepN: number,
): () => void {
  const step = LADDER[Math.max(1, Math.min(4, stepN)) - 1]!;
  const part2 = secondPart(song, inst);
  const lanesSong = ladderLanes(step, song, part2, inst.range);
  const bps = (song.bpm * tempo) / 60;
  const firstBeat = song.notes[0]?.beat ?? 0;
  const latencyS = store.getSettings().latencyMs / 1000;
  const session = new FreeSession(song, tempo);

  const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true', hidden: lanesSong === null });
  const view = lanesSong ? new LaneView(canvas, lanesSong) : null;
  const ds = newDraw(lanesSong?.notes.length ?? 0);
  const hint = el('p', { class: 'hint tg-hint', 'aria-live': 'polite', text: en.harmonyStepInfo[step.n - 1]! });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const stopBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'together-stop', text: en.stop });
  const dots = song.notes.map(() => el('span', { class: 'hl-dot' }));
  const stage = el('div', { class: 'tg-stage' }, canvas, el('div', { class: 'hl-dots', testid: 'harmony-dots' }, ...dots));
  const col = el('div', { class: 'tg-col' }, el('div', { class: 'tg-head' }, el('span', { class: 'tg-name', text: `${step.n} ${en.harmonyStepName[step.n - 1]!}` })), stage);
  const screen = el('section', { class: 'play together-screen', testid: 'harmony-screen' },
    el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title })), stopBtn),
    hint, micError, el('div', { class: 'tg-cols single', style: '--n:1' }, col));
  root.replaceChildren(screen);
  const ro = new ResizeObserver(() => view?.resize());
  ro.observe(canvas);

  const now = (): number => performance.now() / 1000;
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let releaseWake: (() => void) | null = null;
  let melody: { stop(): void } | null = null;
  let t0 = 0;
  let raf = 0;
  let finishAt = 0;
  let disposed = false;
  let running = false;
  const endBeat = Math.max(...song.notes.map((n) => n.beat + n.beats));

  function stopAudio(): void {
    unsub?.(); unsub = null;
    mic?.close(); mic = null;
    releaseWake?.(); releaseWake = null;
    melody?.stop(); melody = null;
  }
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    running = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    stopAudio();
    window.removeEventListener('hashchange', dispose);
  }
  window.addEventListener('hashchange', dispose);
  stopBtn.addEventListener('click', () => { dispose(); location.hash = '#/'; });

  /** The melody note sounding at the microphone at frame time `t`. No `expect`: any harmony is allowed, only the melody itself is excluded. */
  function heardMelody(t: number): { midi: number; cents: 50 } | undefined {
    const beat = (t - 1024 / 48000 - latencyS - t0) * bps;
    const n = song.notes.find((x) => beat >= x.beat && beat < x.beat + Math.max(0.08 * bps, x.beats * 0.9));
    return n ? { midi: n.midi, cents: 50 } : undefined;
  }

  function finish(): void {
    running = false;
    const endT = (now() - t0 - latencyS);
    const sum = session.summary(endT);
    stopAudio();
    const date = localIsoDate(new Date());
    const before = store.getProgression();
    recordLadderRun(store, step, sum.results.map((r) => r === 'hit'), date);
    const opened = LADDER[step.n] && !stepUnlocked(before, step.n + 1) && stepUnlocked(store.getProgression(), step.n + 1);
    const stars = sum.stars === 0 ? null : sum.stars;
    if (stars !== null) {
      store.recordTogetherRun(song.id, level, 'harmony', {
        score: sum.hits * 100, stars, date, perfect: 0, great: 0, good: sum.hits, tempo,
      });
    }
    window.removeEventListener('hashchange', dispose);
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    const again = el('button', { class: 'btn primary', type: 'button', testid: 'together-again', text: en.playAgain });
    again.addEventListener('click', () => { cleanupRef.current = renderLadderScreen(root, store, song, inst, level, tempo, output, step.n); });
    root.replaceChildren(el('section', { class: 'end together-end' },
      el('p', { class: 'end-song', text: song.title }),
      el('p', { class: 'end-mode', text: `${en.harmonyMode}: ${step.n} ${en.harmonyStepName[step.n - 1]!}` }),
      el('div', { class: 'end-stars', role: 'img', 'aria-label': en.starsLabel(sum.stars) },
        starRow(sum.stars, 'stars big'),
        el('span', { class: 'visually-hidden', testid: 'harmony-stars', text: String(sum.stars) })),
      el('p', { class: 'end-note', testid: 'harmony-hits', text: en.harmonyHits(sum.hits, sum.total) }),
      el('p', { class: 'more-note', text: opened ? en.harmonyMastered : en.harmonyKeepGoing }),
      el('div', { class: 'end-spacer' }),
      el('div', { class: 'end-actions' }, again, el('a', { class: 'btn ghost', href: '#/', text: en.toSongs }))));
  }

  function frame(): void {
    if (disposed) return;
    if (!screen.isConnected) return dispose();
    const t = now();
    if (running) {
      const pos = (t - t0) * bps;
      ds.pos = pos;
      ds.now = t;
      if (lanesSong) ds.current = lanesSong.notes.findIndex((n) => n.beat + n.beats > pos);
      hint.hidden = pos >= firstBeat;
      const st = t - t0 - latencyS;
      song.notes.forEach((n, i) => { if (st > (n.beat + n.beats) / bps && session.resultOf(i, st) === 'hit') dots[i]!.classList.add('hit'); });
      if (pos > endBeat + 0.5 * bps && !finishAt) finishAt = t + 0.3;
    }
    view?.draw(ds);
    if (finishAt && t >= finishAt) {
      finishAt = 0;
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  void (async () => {
    try {
      mic = await openMic(inst);
      if (disposed) return stopAudio();
      releaseWake = holdWakeLock();
      const lead = LEAD_BEATS - firstBeat;
      const shifted: Song = { ...song, notes: song.notes.map((n) => ({ ...n, beat: n.beat + lead })) };
      const level01 = output === 'speaker' && SPEAKER_MELODY_DB !== null ? 10 ** (SPEAKER_MELODY_DB / 20) : 1;
      melody = playMelody(shifted, tempo, inst.writtenOffset, { level: level01, timbre: 'triangle-soft' });
      t0 = now() + MELODY_LEAD_S + lead / bps;
      mic.setExclude(heardMelody);
      const tracker = new NoteTracker({ range: inst.range });
      running = true;
      unsub = mic.frames((f) => {
        for (const e of tracker.push(f)) session.onEvent(e, e.t - t0 - latencyS);
      });
    } catch (err) {
      micError.textContent = micErrorMessage(err);
      micError.hidden = false;
      hint.hidden = true;
    }
  })();

  const cleanupRef = { current: dispose as () => void };
  return () => cleanupRef.current();
}
