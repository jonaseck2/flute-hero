import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import type { Drill } from '../game/drills';
import { currentInstrument } from '../features';
import { totalShift } from '../song/transpose';
import { shiftKeySig } from '../song/instruments';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { hintName } from '../song/noteNames';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { holdWakeLock } from './wakeLock';
import { playHref } from './router';
import { AirHold, needleCents } from './toneModel';
import { localIsoDate, PracticeClock } from './playModel';

/** Cents from the centre to either end of the gauge. */
const RANGE = 50;
/** Weight of the newest frame in the needle position (the raw YIN cents jitter). */
const SMOOTH = 0.3;

/**
 * Air drill: hold one note with a live cents needle. A green band of ±bandCents; holdS seconds inside
 * it finishes the drill. Outside the band the needle is neutral grey, never red. Returns cleanup.
 */
export function renderAirNeedle(root: HTMLElement, store: Store, song: Song, drill: Drill): () => void {
  const air = drill.air!;
  const inst = currentInstrument(store);
  const shift = totalShift(store, song, inst);
  const airMidi = air.midi + shift;
  const name = hintName(airMidi, shiftKeySig(song.keySig, shift));
  const bandPct = (air.bandCents / RANGE) * 50;

  const needle = el('div', { class: 'air-needle-pin', 'aria-hidden': 'true' });
  const gauge = el(
    'div',
    { class: 'air-gauge', testid: 'air-needle', role: 'img', 'aria-label': en.airInfo(name, air.holdS) },
    el('div', { class: 'air-band', style: `left:${50 - bandPct}%;width:${2 * bandPct}%` }),
    el('div', { class: 'air-centre' }),
    needle,
  );
  const ends = el('div', { class: 'air-ends', 'aria-hidden': 'true' }, el('span', { text: '♭' }), el('span', { text: '♯' }));
  const status = el('p', { class: 'air-status', testid: 'air-status', 'aria-live': 'polite', text: en.airPlay(name) });
  const fill = el('div', { class: 'air-fill' });
  const heldOut = el('span', { class: 'air-held', text: en.airHeld(0, air.holdS) });
  const progress = el('div', { class: 'air-progress', testid: 'air-progress' }, el('div', { class: 'air-track' }, fill), heldOut);
  const startBtn = el('button', { type: 'button', class: 'btn primary', testid: 'start', text: en.start });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const done = el(
    'div',
    { class: 'loop-done', testid: 'drill-done', hidden: true },
    el('p', { class: 'loop-done-text', text: en.drillDone }),
    el('a', { class: 'btn primary', testid: 'drill-to-song', href: playHref(song.id, 'practice'), text: en.drillToSong }),
  );
  root.replaceChildren(
    el(
      'section',
      { class: 'air' },
      el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: drill.title }))),
      el(
        'div',
        { class: 'air-body' },
        el('p', { class: 'mode-info', text: en.airInfo(name, air.holdS) }),
        el('p', { class: 'air-note', text: name }),
        gauge,
        ends,
        status,
        progress,
        micError,
        startBtn,
        done,
      ),
    ),
  );

  const hold = new AirHold(air.holdS, air.bandCents);
  const clock = new PracticeClock(60);
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let release: (() => void) | null = null;
  let shown: number | null = null;
  let disposed = false;

  function show(c: number | null, dir: string, heldS: number): void {
    if (c === null) shown = null;
    else shown = shown === null ? c : shown + SMOOTH * (c - shown);
    const pos = shown === null ? 0 : Math.max(-RANGE, Math.min(RANGE, shown));
    needle.style.left = `${50 + (pos / RANGE) * 50}%`;
    needle.classList.toggle('in', dir === 'in');
    needle.classList.toggle('idle', dir === 'none');
    status.textContent =
      dir === 'in' ? en.airIn : dir === 'sharp' ? en.airSharp : dir === 'flat' ? en.airFlat : en.airPlay(name);
    const s = Math.min(heldS, air.holdS);
    fill.style.width = `${(100 * s) / air.holdS}%`;
    heldOut.textContent = en.airHeld(s, air.holdS);
  }
  show(null, 'none', 0);

  function stop(): void {
    const s = clock.take(performance.now() / 1000, false);
    if (s > 0) store.addPracticeSeconds(localIsoDate(new Date()), s);
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
    release?.();
    release = null;
  }

  startBtn.addEventListener('click', async () => {
    if (mic) return;
    startBtn.disabled = true;
    micError.hidden = true;
    let m: Mic;
    try {
      m = await openMic(inst);
    } catch (err) {
      micError.textContent = micErrorMessage(err);
      micError.hidden = false;
      startBtn.disabled = false;
      return;
    }
    if (disposed) return m.close();
    mic = m;
    startBtn.hidden = true;
    release = holdWakeLock();
    clock.start(performance.now() / 1000);
    unsub = m.frames((f) => {
      const c = needleCents(f, airMidi);
      const h = hold.push(f.t, c);
      show(c, h.dir, h.heldS);
      if (h.done) {
        stop();
        status.textContent = en.airIn;
        done.hidden = false;
      }
    });
  });

  return () => {
    disposed = true;
    stop();
  };
}
