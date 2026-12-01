import type { Store } from '../storage/store';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playSong } from '../audio/synth';
import { ECHO_RUNGS, ECHO_RUNG_COUNT, EchoRun, nextRung } from '../progress/echo';
import { skillRunInput } from '../progress/evidence';
import { fitSong } from '../song/instruments';
import { currentInstrument } from '../features';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { localIsoDate } from './playModel';
import { statsShift } from './toneModel';

/** Frames this long after the synth ends are ignored: the speaker tail is not the player. */
const TAIL_GUARD_MS = 400;

/**
 * `#/ear`: the synth plays an echo item, the player plays it back, `EchoRun` judges it with Practice.
 * No lanes, no staff. "Listen again" replays and starts the item over without a miss. A finished or timed-out item
 * records an E1 occurrence (and its note occurrences) through recordSkillRun. Returns cleanup.
 */
export function renderEarScreen(root: HTMLElement, store: Store): () => void {
  const inst = currentInstrument(store);
  let rung = Math.min(Math.max(store.getProgression().earRung, 0), ECHO_RUNG_COUNT - 1);
  let seed = Date.now() % 100000;
  let phase: 'idle' | 'starting' | 'listening' | 'playing' | 'result' = 'idle';
  let song = ECHO_RUNGS[rung]!.make(seed);
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let synth: { stop(): void } | null = null;
  let run: EchoRun | null = null;
  let guardUntil = 0;
  let disposed = false;

  const step = el('p', { class: 'ear-step', testid: 'ear-step' });
  const status = el('p', { class: 'ear-status', testid: 'ear-status', role: 'status' });
  const result = el('p', { class: 'ear-result', testid: 'ear-result', role: 'status' });
  const micError = el('p', { class: 'notice', testid: 'ear-mic-error' });
  const start = el('button', { class: 'btn primary', type: 'button', testid: 'ear-start', text: en.earStart });
  const again = el('button', { class: 'btn ghost', type: 'button', testid: 'ear-again', text: en.earAgain });
  const next = el('button', { class: 'btn primary', type: 'button', testid: 'ear-next', text: en.earNext });
  micError.hidden = true;
  result.hidden = true;
  next.hidden = true;
  again.hidden = true;

  function paint(): void {
    step.textContent = en.earLevel(rung + 1, ECHO_RUNG_COUNT);
    status.textContent = phase === 'listening' ? en.earListening : phase === 'playing' ? en.earYourTurn : '';
    start.hidden = phase !== 'idle';
    again.hidden = phase !== 'playing' && phase !== 'listening';
    again.disabled = phase === 'listening';
    next.hidden = phase !== 'result';
    result.hidden = phase !== 'result';
  }

  function stopSynth(): void {
    synth?.stop();
    synth = null;
  }
  function stopMic(): void {
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
  }

  /** Plays the item, then listens. The same item replays on "Listen again". */
  function play(): void {
    stopSynth();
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
    const played = r.song;
    const unreached = r.ok ? undefined : r.unreachedFrom();
    const run = skillRunInput(played, r.stats(), statsShift(0, fit.shift, false), {
      mode: 'practice', level: 'medium', tempo: 0, stars: 0, listened: true, ear: true, date: localIsoDate(new Date()),
      ...(unreached === undefined ? {} : { unreachedFrom: unreached }),
    });
    store.recordSkillRun(run.song, run.stats, run.meta);
    const ok = r.ok;
    const wasFirst = rung === 0;
    rung = nextRung(rung, ok);
    store.updateProgression((p) => { p.earRung = rung; });
    phase = 'result';
    result.textContent = ok ? en.earGood : wasFirst ? en.earMissFirst : en.earMiss;
    paint();
  }

  start.addEventListener('click', async () => {
    if (phase !== 'idle') return;
    phase = 'starting';
    micError.hidden = true;
    start.disabled = true;
    try {
      mic = await openMic(inst);
    } catch (err) {
      micError.textContent = micErrorMessage(err) || en.earMicError;
      micError.hidden = false;
      phase = 'idle';
      start.disabled = false;
      return;
    }
    start.disabled = false;
    if (disposed) return stopMic();
    unsub = mic.frames((f) => {
      const r = run;
      // The microphone stays open, but only frames after the synth count.
      if (phase !== 'playing' || !r || performance.now() < guardUntil) return;
      r.push(f);
      if (r.done || r.expired(f.t)) finish(r);
    });
    play();
  });
  again.addEventListener('click', () => {
    if (phase === 'playing') play();
  });
  next.addEventListener('click', () => {
    if (phase !== 'result') return;
    seed += 1;
    song = ECHO_RUNGS[rung]!.make(seed);
    result.textContent = '';
    play();
  });

  paint();
  root.replaceChildren(
    el(
      'section',
      { class: 'ear' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.earTitle })),
      el('div', { class: 'ear-body' }, el('p', { class: 'notice', text: en.earIntro }), step, status, micError, start, again, result, next),
    ),
  );
  return () => {
    disposed = true;
    stopSynth();
    stopMic();
  };
}
