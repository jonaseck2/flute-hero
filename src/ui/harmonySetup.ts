import type { Store } from '../storage/store';
import type { Song } from '../song/types';
import { LEAD_BEATS } from '../song/constants';
import { fitOctaves, type Instrument } from '../song/instruments';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { NoteTracker } from '../audio/tracker';
import type { Exclude } from '../audio/analyse';
import { Combo, type GradedJudgement } from '../game/grading';
import { PlayAlong, type RunSummary } from '../game/playalong';
import { LEVELS, type Level } from '../game/levels';
import { harmonyParts } from '../duet/harmony';
import { playMelody, MELODY_LEAD_S } from '../harmony/melodyVoice';
import { SPEAKER_MELODY_DB } from '../harmony/harmonyConfig';
import { stepUnlocked } from '../harmony/ladder';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { LaneView, type DrawState } from './lanes';
import { starRow } from './stars';
import { holdWakeLock } from './wakeLock';
import { localIsoDate } from './playModel';

export type HarmonyOutput = 'headphones' | 'speaker';

/** Where a half-window of the 2048-sample analyser puts the audible instant, in seconds (about 1024 samples at 48 kHz). */
const CENTRE_S = 1024 / 48000;

/** Part 2 as the player's recorder plays it (octave-fitted). Part 1 is `song` itself. */
export function secondPart(song: Song, inst: Instrument): Song {
  return fitOctaves(harmonyParts(song, 2)[1]!, inst).song;
}

/** Both parts in one song, for Listen. */
export function bothParts(song: Song, inst: Instrument): Song {
  const notes = [...song.notes, ...secondPart(song, inst).notes].sort((a, b) => a.beat - b.beat);
  return { ...song, notes };
}

/** Output choice for the setup screen. "Phone speaker" is offered only when the gap table allows a level. */
export function buildHarmonyPanel(store?: Store): { node: HTMLElement; output(): HarmonyOutput; step(): number } {
  let out: HarmonyOutput = 'headphones';
  const opts: HarmonyOutput[] = SPEAKER_MELODY_DB === null ? ['headphones'] : ['headphones', 'speaker'];
  const btns = opts.map((o) => {
    const b = el('button', { type: 'button', class: 'seg', testid: `harmony-out-${o}`, text: o === 'headphones' ? en.harmonyHeadphones : en.harmonySpeaker });
    b.addEventListener('click', () => { out = o; show(); });
    return b;
  });
  const note = el('p', { class: 'mode-info', testid: 'harmony-note' });
  // Learn by ear: step 0 is the lanes mode, 1-4 the ladder (src/harmony/ladder.ts). A step opens when the one before is mastered.
  let step = 0;
  const prog = store?.getProgression();
  const stepBtns = [0, 1, 2, 3, 4].map((n) => {
    const locked = n > 0 && !(prog && stepUnlocked(prog, n));
    const b = el('button', { type: 'button', class: 'seg', testid: `harmony-step-${n}`, text: n === 0 ? en.harmonyLanes : `${n} ${en.harmonyStepName[n - 1]!}` });
    if (locked) { b.setAttribute('disabled', ''); b.title = en.harmonyLocked(n - 1); }
    b.addEventListener('click', () => { step = n; show(); });
    return b;
  });
  function show(): void {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i] === out)));
    stepBtns.forEach((b, n) => b.setAttribute('aria-pressed', String(n === step)));
    note.textContent = step > 0 ? en.harmonyStepInfo[step - 1]! : out === 'speaker' ? en.harmonySpeakerNote : en.harmonyInfo;
  }
  show();
  const node = el('div', { class: 'harmony-panel', testid: 'harmony-panel', hidden: true },
    el('p', { class: 'more-note', text: en.harmonyOutput }),
    el('div', { class: opts.length === 2 ? 'segmented' : 'segmented three', role: 'group', 'aria-label': en.harmonyOutput }, ...btns),
    ...(store ? [el('p', { class: 'more-note', text: en.harmonyLearn }), el('div', { class: 'harmony-steps', role: 'group', 'aria-label': en.harmonyLearn, testid: 'harmony-steps' }, ...stepBtns)] : []),
    note);
  return { node, output: () => out, step: () => step };
}

const newDraw = (n: number): DrawState => ({
  pos: -LEAD_BEATS, status: new Array(n).fill('pending'), changedAt: new Array(n).fill(0),
  current: -1, played: null, marker: null, now: 0, blocks: 'solid',
});

/**
 * Second harmony: the app plays the melody, the player plays part 2 from the lanes at a fixed tempo.
 * `song` is the melody as the player's recorder plays it. Runs are stored under `${song.id}:${level}:harmony`,
 * never in the solo runs. Returns cleanup.
 */
export function renderHarmonyScreen(
  root: HTMLElement, store: Store, song: Song, inst: Instrument, level: Level, tempo: number, output: HarmonyOutput,
): () => void {
  const part2 = secondPart(song, inst);
  const bps = (song.bpm * tempo) / 60;
  const firstBeat = part2.notes[0]?.beat ?? 0;
  const latencyS = store.getSettings().latencyMs / 1000;

  const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true' });
  const view = new LaneView(canvas, part2);
  const ds = newDraw(part2.notes.length);
  const combo = new Combo();
  const comboOut = el('span', { class: 'tg-combo', testid: 'combo-0', text: '×1' });
  const hint = el('p', { class: 'hint tg-hint', 'aria-live': 'polite', text: en.getReady });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const stopBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'together-stop', text: en.stop });
  const col = el('div', { class: 'tg-col' },
    el('div', { class: 'tg-head' }, el('span', { class: 'tg-name', text: en.harmonyMode }), comboOut),
    el('div', { class: 'tg-stage' }, canvas));
  const screen = el('section', { class: 'play together-screen', testid: 'harmony-screen' },
    el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title })), stopBtn),
    hint, micError, el('div', { class: 'tg-cols single', style: '--n:1' }, col));
  root.replaceChildren(screen);
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(canvas);

  const now = (): number => performance.now() / 1000;
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let releaseWake: (() => void) | null = null;
  let melody: { stop(): void } | null = null;
  let along: PlayAlong | null = null;
  let t0 = 0;
  let raf = 0;
  let finishAt = 0;
  let disposed = false;
  let running = false;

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

  function onJudgement(j: GradedJudgement): void {
    const t = now();
    const resolved = j.kind === 'hit' || (j.kind === 'close' && j.played === j.expected);
    if (resolved) {
      if (j.grade) combo.hit(j.grade);
      ds.status[j.index] = 'hit';
      ds.changedAt[j.index] = t;
    } else ds.marker = { midi: j.played, at: t };
    comboOut.textContent = `×${combo.multiplier}`;
  }

  /** The melody note sounding at the microphone at frame time `t`: the speaker's delay is the stored output latency. */
  function heardMelody(t: number): Exclude | undefined {
    const beat = (t - CENTRE_S - latencyS - t0) * bps;
    const n = song.notes.find((x) => beat >= x.beat && beat < x.beat + Math.max(0.08 * bps, x.beats * 0.9));
    if (!n) return undefined;
    const own = (t - CENTRE_S - t0) * bps;
    const mine = part2.notes.find((x) => own >= x.beat && own < x.beat + Math.max(0.08 * bps, x.beats * 0.9));
    return { midi: n.midi, cents: 50, expect: mine?.midi };
  }

  function finish(): void {
    running = false;
    const summary: RunSummary = along!.summary();
    stopAudio();
    store.recordTogetherRun(song.id, level, 'harmony', {
      score: summary.score, stars: summary.stars, date: localIsoDate(new Date()),
      perfect: summary.grades.filter((g) => g === 'perfect').length,
      great: summary.grades.filter((g) => g === 'great').length,
      good: summary.grades.filter((g) => g === 'good').length,
      tempo,
    });
    window.removeEventListener('hashchange', dispose);
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    const again = el('button', { class: 'btn primary', type: 'button', testid: 'together-again', text: en.playAgain });
    again.addEventListener('click', () => { cleanupRef.current = renderHarmonyScreen(root, store, song, inst, level, tempo, output); });
    root.replaceChildren(el('section', { class: 'end together-end' },
      el('p', { class: 'end-song', text: song.title }),
      el('p', { class: 'end-mode', text: en.harmonyMode }),
      el('div', { class: 'end-stars', role: 'img', 'aria-label': en.starsLabel(summary.stars) },
        starRow(summary.stars, 'stars big'),
        el('span', { class: 'visually-hidden', testid: 'harmony-stars', text: String(summary.stars) })),
      el('div', { class: 'end-spacer' }),
      el('div', { class: 'end-actions' }, again, el('a', { class: 'btn ghost', href: '#/', text: en.toSongs }))));
  }

  function frame(): void {
    if (disposed) return;
    if (!screen.isConnected) return dispose();
    const t = now();
    if (running && along) {
      const st = t - t0 - latencyS;
      const pos = (t - t0) * bps;
      ds.pos = pos;
      ds.now = t;
      for (const i of along.tick(st - 0.1)) {
        ds.status[i] = 'missed';
        ds.changedAt[i] = t;
        combo.miss();
        comboOut.textContent = `×${combo.multiplier}`;
      }
      const lim = pos - 0.35 * bps;
      ds.current = ds.status.findIndex((s, i) => s === 'pending' && part2.notes[i]!.beat >= lim);
      hint.hidden = pos >= firstBeat;
      if (along.done(st - 0.1) && !finishAt) finishAt = t + 0.9;
    }
    view.draw(ds);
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
      // The melody song is shifted so that its first note meets the lead-in the lanes show.
      const lead = LEAD_BEATS - firstBeat;
      const shifted: Song = { ...song, notes: song.notes.map((n) => ({ ...n, beat: n.beat + lead })) };
      const level01 = output === 'speaker' && SPEAKER_MELODY_DB !== null ? 10 ** (SPEAKER_MELODY_DB / 20) : 1;
      melody = playMelody(shifted, tempo, inst.writtenOffset, { level: level01, timbre: 'triangle-soft' });
      t0 = now() + MELODY_LEAD_S + lead / bps;
      mic.setExclude(heardMelody);
      along = new PlayAlong(part2, tempo, { perfectMs: LEVELS[level].perfectMs, latencyMs: 0 });
      const tracker = new NoteTracker({ range: inst.range });
      running = true;
      unsub = mic.frames((f) => {
        for (const e of tracker.push(f)) {
          const j = along!.onEvent(e, e.t - t0 - latencyS);
          if (j) onJudgement(j);
        }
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
