import type { Store } from '../storage/store';
import type { AnalysedFrame } from '../audio/analyse';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playRef as defaultPlayRef } from '../audio/refTone';
import { createTuner, noteName, type TunerState } from '../game/tunerModel';
import { TONE } from '../game/toneConfig';
import { INSTRUMENTS } from '../song/instruments';
import { currentInstrument } from '../features';
import { en } from '../i18n/en';
import { el, backLink } from './dom';

/** The needle is green inside this many cents. */
export const IN_TUNE_CENTS = 10;
/** The mic subscription stays off this long after the reference tone ends (speaker tail). */
export const REF_TAIL_MS = 150;
/** Written G5, the note picked before anything was detected. */
const DEFAULT_WRITTEN = 79;

export const zoneOf = (cents: number): 'in' | 'out' => (Math.abs(cents) <= IN_TUNE_CENTS ? 'in' : 'out');

/** Steady meter 0..100: 100 at no wobble, 0 at `TONE.wobble` cents or more. */
export const steadyValue = (wobble: number): number => Math.round(100 - Math.min(wobble / TONE.wobble, 1) * 100);

/** The route decision of `main.ts`: the tuner renders only when its feature is on. */
export const tunerRouteOn = (featureOn: boolean): boolean => featureOn;

type FrameSource = { frames(cb: (f: AnalysedFrame) => void): () => void };

/**
 * Feeds mic frames to the tuner. While a reference tone plays, and for `REF_TAIL_MS` after it,
 * no callback is subscribed, so the speaker is never measured.
 */
export function createTunerSession(opts: {
  mic: FrameSource;
  tuner: ReturnType<typeof createTuner>;
  onState(s: TunerState): void;
  playRef(midiSounding: number): Promise<void>;
}): { playReference(midiSounding: number): Promise<void>; dispose(): void } {
  let unsub: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const attach = (): void => {
    if (disposed || unsub) return;
    opts.tuner.reset();
    unsub = opts.mic.frames((f) => opts.onState(opts.tuner.push(f)));
  };
  const detach = (): void => {
    unsub?.();
    unsub = null;
    if (timer) clearTimeout(timer);
    timer = null;
  };
  attach();
  return {
    async playReference(m) {
      detach();
      try {
        await opts.playRef(m);
      } finally {
        if (!disposed) timer = setTimeout(attach, REF_TAIL_MS);
      }
    },
    dispose() {
      disposed = true;
      detach();
    },
  };
}

/** `#/tuner`: note name, cents needle, steady meter and a reference tone. Returns cleanup. */
export function renderTunerScreen(root: HTMLElement, store: Store): () => void {
  const inst = currentInstrument(store);
  const [lo, hi] = inst.range;
  const offset = -INSTRUMENTS[inst.id].writtenOffset;
  let mic: Mic | null = null;
  let session: ReturnType<typeof createTunerSession> | null = null;
  let selected = Math.min(Math.max(DEFAULT_WRITTEN, lo), hi);
  let disposed = false;
  let playing = false;
  const stopRef = new AbortController();
  const play = (m: number): Promise<void> => defaultPlayRef(m, undefined, stopRef.signal);

  const note = el('div', { class: 'tuner-note', testid: 'tuner-note', text: '–', 'aria-live': 'polite' });
  const hz = el('div', { class: 'tuner-hz', testid: 'tuner-hz', text: '' });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-100 -10 200 110');
  svg.setAttribute('class', 'tuner-dial');
  svg.setAttribute('aria-hidden', 'true');
  const band = document.createElementNS(NS, 'path');
  // Green band: ±10 cents of a ±50 cent, ±45 degree arc of radius 80.
  const arc = (c: number): string => {
    const a = (c / 50) * (Math.PI / 4);
    return `${(80 * Math.sin(a)).toFixed(2)} ${(90 - 80 * Math.cos(a)).toFixed(2)}`;
  };
  band.setAttribute('d', `M ${arc(-IN_TUNE_CENTS)} A 80 80 0 0 1 ${arc(IN_TUNE_CENTS)}`);
  band.setAttribute('class', 'tuner-band');
  const needle = document.createElementNS(NS, 'line');
  needle.setAttribute('x1', '0');
  needle.setAttribute('y1', '90');
  needle.setAttribute('x2', '0');
  needle.setAttribute('y2', '16');
  needle.setAttribute('class', 'tuner-needle');
  needle.setAttribute('data-testid', 'tuner-needle');
  needle.setAttribute('data-zone', 'out');
  svg.append(band, needle);
  const cents = el('div', { class: 'tuner-cents', text: '' });
  const steady = el('div', { class: 'tuner-steady', testid: 'tuner-steady', role: 'meter', 'aria-label': en.tunerSteady, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
  const steadyFill = el('div', { class: 'tuner-steady-fill' });
  steady.append(steadyFill);
  const err = el('p', { class: 'notice', testid: 'tuner-mic-error' });
  err.hidden = true;
  const start = el('button', { class: 'btn primary', type: 'button', testid: 'tuner-start', text: en.tunerStart });
  const refName = el('div', { class: 'tuner-refname', testid: 'tuner-refname' });
  const ref = el('button', { class: 'btn ghost', type: 'button', testid: 'tuner-ref', text: en.tunerPlayRef });
  const up = el('button', { class: 'btn ghost small', type: 'button', testid: 'tuner-up', 'aria-label': en.tunerUp, text: '+' });
  const down = el('button', { class: 'btn ghost small', type: 'button', testid: 'tuner-down', 'aria-label': en.tunerDown, text: '−' });

  function paintRef(): void {
    refName.textContent = noteName(selected);
    up.disabled = selected >= hi;
    down.disabled = selected <= lo;
  }
  function paint(s: TunerState): void {
    if (s.midi === null) {
      note.textContent = '–';
      hz.textContent = '';
      cents.textContent = '';
      needle.setAttribute('transform', 'rotate(0 0 90)');
      needle.setAttribute('data-zone', 'out');
      steady.setAttribute('aria-valuenow', '0');
      steadyFill.style.width = '0%';
      return;
    }
    selected = Math.min(Math.max(s.midi, lo), hi);
    paintRef();
    note.textContent = noteName(s.midi);
    hz.textContent = `${s.hz.toFixed(1)} Hz`;
    cents.textContent = `${s.cents >= 0 ? '+' : '−'}${Math.abs(Math.round(s.cents))} ${en.tunerCents}`;
    const c = Math.max(-50, Math.min(50, s.cents));
    needle.setAttribute('transform', `rotate(${((c / 50) * 45).toFixed(1)} 0 90)`);
    needle.setAttribute('data-zone', zoneOf(s.cents));
    const v = steadyValue(s.wobble);
    steady.setAttribute('aria-valuenow', String(v));
    steadyFill.style.width = `${v}%`;
  }

  start.addEventListener('click', async () => {
    // Starting during a reference tone would attach the mic to the speaker's note.
    if (playing) return;
    start.disabled = true;
    ref.disabled = true; // visible: no reference tone while the mic opens
    err.hidden = true;
    try {
      mic = await openMic(inst);
    } catch (e) {
      err.textContent = micErrorMessage(e) || en.earMicError;
      err.hidden = false;
      start.disabled = false;
      ref.disabled = false;
      return;
    } finally {
      if (!playing) ref.disabled = false;
    }
    if (disposed) return mic.close();
    start.hidden = true;
    session = createTunerSession({ mic, tuner: createTuner({ writtenOffset: offset }), onState: paint, playRef: play });
  });
  ref.addEventListener('click', async () => {
    // Also refused while the mic is still opening: it would attach in the middle of the tone.
    if (playing || (start.disabled && !session)) return;
    playing = true;
    ref.disabled = true;
    start.disabled = true;
    paint({ midi: null, cents: 0, hz: 0, wobble: 0, steady: false, level: 'idle' });
    try {
      if (session) await session.playReference(selected + offset);
      else await play(selected + offset);
    } finally {
      playing = false;
      ref.disabled = false;
      start.disabled = false;
    }
  });
  up.addEventListener('click', () => {
    selected = Math.min(selected + 1, hi);
    paintRef();
  });
  down.addEventListener('click', () => {
    selected = Math.max(selected - 1, lo);
    paintRef();
  });

  const back = backLink();
  back.dataset.testid = 'tuner-back';
  paintRef();
  root.replaceChildren(
    el('section', { class: 'tuner' },
      el('header', { class: 'topbar' }, back, el('h1', { class: 'song-title', text: en.tunerTitle })),
      el('div', { class: 'tuner-body' }, note, svg, cents, hz,
        el('div', { class: 'tuner-steady-label', text: en.tunerSteady }), steady, err, start,
        el('div', { class: 'tuner-ref' }, down, refName, up), ref)),
  );
  return () => {
    disposed = true;
    stopRef.abort();
    session?.dispose();
    mic?.close();
  };
}
