import type { Store } from '../storage/store';
import type { Frame } from '../audio/tracker';
import type { AnalysedFrame } from '../audio/analyse';
import { openMic, type Mic } from '../audio/mic';
import { playClicks, playSong } from '../audio/synth';
import { ECHO_RUNGS, EchoRun, nextRung } from '../progress/echo';
import {
  ECHO_ITEMS, TUNE_S, SWEEP_S, SightRun, SweepRun, applyPlacement, echoPassed, heardNotes, place, recordEchoItem, recordSight,
  sightSong, tuneSong, type PlacementResult,
} from '../progress/placement';
import { STATION_COUNT } from '../progress/stations';
import { LEVELS } from '../game/levels';
import { currentInstrument } from '../features';
import { fitSong } from '../song/instruments';
import { LEAD_BEATS } from '../song/constants';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { localIsoDate } from './playModel';
import { exploreHref } from './router';
import { noteStrip } from './songList';

/** Frames this long after the synth ends are ignored: the speaker tail is not the player. */
const TAIL_GUARD_MS = 400;
const STEPS = 4;

/**
 * `#/placement`: the four-step check (range, echo ladder, a known tune, a sight-read). Every step has "Skip", and a skipped or
 * silent step records and credits nothing. At the end `applyPlacement` writes the credits. Returns cleanup.
 */
export function renderPlacementScreen(root: HTMLElement, store: Store): () => void {
  const inst = currentInstrument(store);
  const result: PlacementResult = { range: null, echo: [], heard: [], sight: null };
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let onFrame: ((f: AnalysedFrame) => void) | null = null;
  let synth: { stop(): void } | null = null;
  let clicks: { stop(): void } | null = null;
  let disposed = false;

  const body = el('div', { class: 'place-body' });

  function stopAudio(): void {
    synth?.stop();
    synth = null;
    clicks?.stop();
    clicks = null;
    onFrame = null;
  }
  function stopMic(): void {
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
  }
  /** Opens the microphone once for all steps. Shows the error under `err` and returns false when it fails. */
  async function ensureMic(err: HTMLElement): Promise<boolean> {
    if (mic) return true;
    try {
      mic = await openMic(inst);
    } catch {
      err.textContent = en.placeMicError;
      err.hidden = false;
      return false;
    }
    if (disposed) {
      stopMic();
      return false;
    }
    unsub = mic.frames((f) => onFrame?.(f));
    return true;
  }

  /** The frame of every step: counter, name, help, then the step's own controls and a Skip button. */
  function frame(n: number, name: string, help: string, ...controls: (HTMLElement | null)[]): void {
    const skip = el('button', { class: 'btn ghost skip', type: 'button', testid: 'place-skip', text: en.placeSkip });
    skip.addEventListener('click', () => go(n + 1));
    body.replaceChildren(
      el('p', { class: 'place-step', testid: 'place-counter', text: en.placeStep(n, STEPS) }),
      el('h2', { class: 'place-name', testid: `place-step-${n}`, text: name }),
      el('p', { class: 'place-help', text: help }),
      ...controls.filter((c): c is HTMLElement => c !== null),
      skip,
    );
  }

  function go(n: number): void {
    stopAudio();
    if (disposed) return;
    if (n === 1) showSweep();
    else if (n === 2) showEcho();
    else if (n === 3) showTune();
    else if (n === 4) showSight();
    else showResult();
  }

  // ---- 1. range sweep
  function showSweep(): void {
    const err = el('p', { class: 'notice', testid: 'place-mic-error', hidden: true });
    const status = el('p', { class: 'place-status', testid: 'place-status', role: 'status' });
    const start = el('button', { class: 'btn primary', type: 'button', testid: 'place-start', text: en.placeStart });
    const done = el('button', { class: 'btn primary', type: 'button', testid: 'place-done', text: en.placeDone, hidden: true });
    frame(1, en.placeSweepName, en.placeSweepHelp, err, status, start, done);
    let run: SweepRun | null = null;
    const finish = (): void => {
      if (!run) return;
      result.range = run.result();
      go(2);
    };
    start.addEventListener('click', async () => {
      start.disabled = true;
      err.hidden = true;
      if (!(await ensureMic(err))) {
        start.disabled = false;
        return;
      }
      const r = new SweepRun(inst);
      run = r;
      start.hidden = true;
      done.hidden = false;
      status.textContent = en.placeSecondsLeft(SWEEP_S);
      onFrame = (f) => {
        r.push(f);
        status.textContent = en.placeSecondsLeft(Math.max(0, Math.ceil(SWEEP_S - r.elapsedS)));
        if (r.expired(f.t)) finish();
      };
    });
    done.addEventListener('click', finish);
  }

  // ---- 2. echo ladder
  function showEcho(): void {
    let rung = 0;
    let item = 0;
    let seed = Date.now() % 100000;
    let song = ECHO_RUNGS[rung]!.make(seed);
    let phase: 'idle' | 'listening' | 'playing' | 'result' = 'idle';
    let run: EchoRun | null = null;
    let guardUntil = 0;
    const err = el('p', { class: 'notice', testid: 'place-mic-error', hidden: true });
    const count = el('p', { class: 'place-step', testid: 'place-item' });
    const status = el('p', { class: 'place-status', testid: 'place-status', role: 'status' });
    const resultLine = el('p', { class: 'place-result', testid: 'place-result', role: 'status', hidden: true });
    const start = el('button', { class: 'btn primary', type: 'button', testid: 'place-start', text: en.earStart });
    const again = el('button', { class: 'btn ghost', type: 'button', testid: 'place-again', text: en.earAgain, hidden: true });
    const next = el('button', { class: 'btn primary', type: 'button', testid: 'place-next', text: en.placeNext, hidden: true });
    frame(2, en.placeEchoName, en.placeEchoHelp, err, count, status, resultLine, start, again, next);

    function paint(): void {
      count.textContent = en.placeItem(Math.min(item + 1, ECHO_ITEMS), ECHO_ITEMS);
      status.textContent = phase === 'listening' ? en.placeListening : phase === 'playing' ? en.earYourTurn : '';
      start.hidden = phase !== 'idle';
      again.hidden = phase !== 'playing' && phase !== 'listening';
      again.disabled = phase === 'listening';
      next.hidden = phase !== 'result';
      resultLine.hidden = phase !== 'result';
    }
    function play(): void {
      synth?.stop();
      run = null;
      phase = 'listening';
      paint();
      const s = playSong(song, 1, inst.writtenOffset);
      synth = s;
      void s.done.then(() => {
        if (disposed || synth !== s || phase !== 'listening') return;
        synth = null;
        guardUntil = performance.now() + TAIL_GUARD_MS;
        const fit = fitSong(song, inst);
        run = new EchoRun(fit.song, inst, fit.shift);
        phase = 'playing';
        paint();
      });
    }
    function finish(r: EchoRun): void {
      const fit = fitSong(song, inst);
      recordEchoItem(store, r, fit.shift, localIsoDate(new Date()));
      const ok = echoPassed(r);
      result.echo.push({ rung, ok });
      rung = nextRung(rung, ok);
      item += 1;
      phase = 'result';
      resultLine.textContent = ok ? en.placeItemOk : en.placeItemMiss;
      paint();
    }
    start.addEventListener('click', async () => {
      start.disabled = true;
      err.hidden = true;
      if (!(await ensureMic(err))) {
        start.disabled = false;
        return;
      }
      start.disabled = false;
      onFrame = (f) => {
        const r = run;
        if (phase !== 'playing' || !r || performance.now() < guardUntil) return;
        r.push(f);
        if (r.done || r.expired(f.t)) finish(r);
      };
      play();
    });
    again.addEventListener('click', () => {
      if (phase === 'playing') play();
    });
    next.addEventListener('click', () => {
      if (phase !== 'result') return;
      if (item >= ECHO_ITEMS) return go(3);
      seed += 1;
      song = ECHO_RUNGS[rung]!.make(seed);
      play();
    });
    paint();
  }

  // ---- 3. a tune the player knows
  function showTune(): void {
    const err = el('p', { class: 'notice', testid: 'place-mic-error', hidden: true });
    const status = el('p', { class: 'place-status', testid: 'place-status', role: 'status' });
    const start = el('button', { class: 'btn primary', type: 'button', testid: 'place-start', text: en.placeStart });
    const done = el('button', { class: 'btn primary', type: 'button', testid: 'place-done', text: en.placeDone, hidden: true });
    frame(3, en.placeTuneName, en.placeTuneHelp, err, status, start, done);
    const frames: Frame[] = [];
    let startT: number | null = null;
    let active = false;
    const finish = (): void => {
      if (!active) return;
      active = false;
      const tune = tuneSong(frames, inst.range);
      result.heard = tune ? heardNotes(tune) : [];
      go(4);
    };
    start.addEventListener('click', async () => {
      start.disabled = true;
      err.hidden = true;
      if (!(await ensureMic(err))) {
        start.disabled = false;
        return;
      }
      start.hidden = true;
      done.hidden = false;
      active = true;
      status.textContent = en.placeListening;
      onFrame = (f) => {
        startT ??= f.t;
        frames.push(f);
        if (f.t - startT >= TUNE_S) finish();
      };
    });
    done.addEventListener('click', finish);
  }

  // ---- 4. sight-read
  function showSight(): void {
    const read = sightSong(place({ ...result, sight: null }).credited);
    const fit = fitSong(read, inst);
    const err = el('p', { class: 'notice', testid: 'place-mic-error', hidden: true });
    const status = el('p', { class: 'place-status', testid: 'place-status', role: 'status' });
    const start = el('button', { class: 'btn primary', type: 'button', testid: 'place-start', text: en.placeStart });
    frame(4, en.placeSightName, en.placeSightHelp, el('p', { class: 'place-help', text: read.title }), noteStrip(read), err, status, start);
    start.addEventListener('click', async () => {
      start.disabled = true;
      err.hidden = true;
      if (!(await ensureMic(err))) {
        start.disabled = false;
        return;
      }
      start.hidden = true;
      const bpm = fit.song.bpm * LEVELS.easy.tempo;
      clicks = playClicks(LEAD_BEATS, bpm);
      status.textContent = en.placeListening;
      const t0 = performance.now() / 1000 + 0.1 + LEAD_BEATS * (60 / bpm);
      const r = new SightRun(fit.song, inst, t0, fit.shift, store.getSettings().latencyMs);
      onFrame = (f) => {
        r.push(f);
        if (!r.done(f.t)) return;
        onFrame = null;
        result.sight = recordSight(store, r, fit.shift, localIsoDate(new Date()));
        go(5);
      };
    });
  }

  // ---- result
  function showResult(): void {
    stopMic();
    const placed = applyPlacement(store, result, inst.id === 'soprano');
    const skills = placed.credited.length;
    body.replaceChildren(
      el('h2', { class: 'place-name', testid: 'place-result-title', text: en.placeResultTitle }),
      ...(skills > 0
        ? [el('p', { class: 'place-result', testid: 'place-station', text: en.placeResultStation(Math.min(placed.station, STATION_COUNT)) })]
        : []),
      el('p', { class: 'place-help', testid: 'place-skills', text: skills > 0 ? en.placeResultSkills(skills) : en.placeResultNone }),
      el('a', { class: 'btn primary', href: exploreHref(), testid: 'place-to-explore', text: en.placeToCards }),
    );
  }

  root.replaceChildren(
    el('section', { class: 'place' }, el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.placeTitle })), body),
  );
  go(1);
  return () => {
    disposed = true;
    stopAudio();
    stopMic();
  };
}
