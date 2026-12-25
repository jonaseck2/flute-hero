import { micErrorMessage, openMic, type Mic } from '../audio/mic';
import { en } from '../i18n/en';
import { PianoTuner, TUNE_KEYS } from '../piano/tune';
import { INSTRUMENTS } from '../song/instruments';
import type { Store } from '../storage/store';
import { el } from './dom';
import { keyboard } from './keyboard';
import { holdWakeLock } from './wakeLock';

/** Reaches an octave below the asked keys, so a hand one octave down is heard as that and can be told. */
const LISTEN = { ...INSTRUMENTS.piano, fmin: 100 };
const NAMES: Record<number, string> = { 60: en.piano.middleC, 64: 'E4', 67: 'G4', 72: 'C5' };

/** Bottom sheet that reads the piano's tuning from four keys. `onDone` runs when a tuning is stored (0 cents after Skip). */
export function openPianoSetup(store: Store, onDone: () => void): void {
  const opener = document.activeElement as HTMLElement | null;
  const line = el('p', { class: 'piano-line', testid: 'piano-line', 'aria-live': 'polite', text: en.piano.intro });
  const hint = el('p', { class: 'piano-hint', testid: 'piano-hint', 'aria-live': 'polite' });
  const board = keyboard(60, 72);
  board.node.hidden = true;
  const start = el('button', { type: 'button', class: 'btn primary', testid: 'piano-start', text: en.piano.start });
  const skip = el('button', { type: 'button', class: 'btn ghost small', testid: 'piano-skip', text: en.piano.skip });
  const done = el('button', { type: 'button', class: 'btn primary', testid: 'piano-done', text: en.piano.ready, hidden: true });
  const node = el('div', { class: 'sheet-backdrop' },
    el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'piano-title', testid: 'piano-setup' },
      el('h2', { id: 'piano-title', text: en.piano.setup }), line, board.node, hint, start, done, skip));

  let mic: Mic | null = null;
  let wake: (() => void) | null = null;
  let closed = false;
  const stop = (): void => { mic?.close(); mic = null; wake?.(); wake = null; };
  const close = (): void => {
    closed = true;
    stop();
    node.remove();
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('hashchange', close);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const finish = (): void => { close(); onDone(); };

  start.addEventListener('click', async () => {
    start.disabled = true;
    hint.textContent = '';
    try {
      mic = await openMic(LISTEN);
    } catch (err) {
      hint.textContent = micErrorMessage(err);
      start.disabled = false;
      return;
    }
    if (closed) return stop();
    wake = holdWakeLock();
    start.hidden = true;
    board.node.hidden = false;
    const tuner = new PianoTuner();
    const show = (step: number): void => {
      line.textContent = en.piano.step(step + 1, TUNE_KEYS.length, NAMES[TUNE_KEYS[step]!]!);
      board.show(TUNE_KEYS[step]!);
    };
    show(0);
    mic.frames((f) => {
      const s = tuner.push(f.midi === null ? null : f.midi + f.cents / 100);
      if (s.cents !== null) {
        stop();
        store.setSettings({ pianoCents: s.cents });
        board.show(null);
        line.textContent = en.piano.done(s.cents);
        hint.textContent = '';
        done.hidden = false;
        skip.hidden = true;
        done.focus();
        return;
      }
      show(s.step);
      hint.textContent = s.hint ? en.piano[s.hint] : '';
    });
  });
  done.addEventListener('click', finish);
  skip.addEventListener('click', () => {
    if (store.getSettings().pianoCents === null) store.setSettings({ pianoCents: 0 });
    finish();
  });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('hashchange', close);
  document.body.append(node);
  start.focus({ preventScroll: true });
}
