import type { Song, Note, TimeSig } from '../song/types';
import { SIGS } from '../song/constants';
import type { Store } from '../storage/store';
import type { Frame } from '../audio/tracker';
import { currentInstrument } from '../features';
import { foldIntoStoreRange } from '../song/instruments';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playSong, playClicks } from '../audio/synth';
import { segment } from '../record/segment';
import { estimateBpm, quantize } from '../record/quantize';
import { matchSong, adoptLibrary, foldTranspose, type Match } from '../match/matcher';
import { deriveKeySig } from '../song/keySig';
import { LIBRARY } from '../library/songs';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { LaneView, type DrawState } from './lanes';
import { shareSong } from './shareImport';
import { holdWakeLock } from './wakeLock';

const REVIEW_PPB = 54;

/** Static lane view of a whole song: the play screen's drawing, scrolled instead of falling. */
function reviewLanes(song: Song): HTMLElement & { draw(): void } {
  const canvas = el('canvas', { class: 'rec-lanes-canvas' });
  const first = Math.min(0, ...song.notes.map((n) => n.beat));
  const end = Math.max(1, ...song.notes.map((n) => n.beat + n.beats));
  canvas.style.height = `${Math.ceil((end - first) * REVIEW_PPB) + 90}px`;
  const box = Object.assign(el('div', { class: 'rec-lanes', testid: 'rec-lanes', 'data-notes': song.notes.length }, canvas), { draw: () => {} });
  const view = new LaneView(canvas, song);
  const ds: DrawState = {
    pos: first,
    status: song.notes.map(() => 'pending'),
    changedAt: song.notes.map(() => 0),
    current: -1,
    played: null,
    marker: null,
    now: 0,
    ppb: REVIEW_PPB,
  };
  box.draw = () => {
    view.resize();
    view.draw(ds);
    // Start of the song is at the bottom, as on the play screen.
    box.scrollTop = box.scrollHeight;
  };
  void document.fonts?.ready.then(() => view.draw(ds));
  return box;
}

const COUNT_IN = 4;
const DEFAULT_COUNT_BPM = 80;

/** Record screen: setup, capture, then a preview with Save. Returns cleanup. */
export function renderRecordScreen(root: HTMLElement, store: Store): () => void {
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let frames: Frame[] = [];
  let capturing = false;
  let busy = false;
  let wake: (() => void) | null = null;
  let player: { stop(): void } | null = null;
  let clicks: { stop(): void } | null = null;
  let disposed = false;

  const sigSel = el('select', { id: 'rec-sig', testid: 'rec-timesig' },
    ...SIGS.map(([a, b], i) => el('option', { value: i, selected: i === 2, text: `${a}/${b}` })));
  const countIn = el('input', { type: 'checkbox', id: 'rec-count', testid: 'rec-countin' });
  const bpmIn = el('input', { type: 'range', id: 'rec-bpm', min: 50, max: 140, step: 5, value: DEFAULT_COUNT_BPM });
  const bpmOut = el('output', { text: `${DEFAULT_COUNT_BPM}` });
  const bpmRow = el('label', { for: 'rec-bpm', hidden: true }, el('span', { text: en.tempo }), bpmIn, bpmOut);
  bpmIn.addEventListener('input', () => (bpmOut.textContent = bpmIn.value));
  countIn.addEventListener('change', () => (bpmRow.hidden = !countIn.checked));
  const err = el('p', { class: 'mic-error', role: 'alert', testid: 'mic-error', hidden: true });
  const startBtn = el('button', { type: 'button', class: 'btn primary', testid: 'rec-start', text: en.recStart });
  const stopBtn = el('button', { type: 'button', class: 'btn primary', testid: 'rec-stop', text: en.recStop });
  const status = el('p', { class: 'rec-status', role: 'status', testid: 'rec-status' });

  const body = el('div', { class: 'rec-body' });
  const screen = el(
    'section',
    { class: 'rec' },
    el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.recordTitle })),
    body,
  );
  root.replaceChildren(screen);

  function showSetup(message?: string): void {
    body.replaceChildren(
      el('label', { for: 'rec-sig' }, el('span', { text: en.timeSig }), sigSel),
      el('label', { class: 'check', for: 'rec-count' }, countIn, el('span', { text: en.countIn })),
      bpmRow,
      err,
      ...(message ? [el('p', { class: 'notice', testid: 'rec-empty', role: 'status', text: message })] : []),
      startBtn,
    );
    startBtn.disabled = false;
  }

  function stopCapture(): void {
    clicks?.stop();
    clicks = null;
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
    wake?.();
    wake = null;
  }

  startBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    startBtn.disabled = true;
    err.hidden = true;
    try {
      mic = await openMic(currentInstrument(store));
    } catch (e) {
      err.textContent = micErrorMessage(e);
      err.hidden = false;
      startBtn.disabled = false;
      busy = false;
      return;
    }
    if (disposed) return stopCapture();
    wake = holdWakeLock();
    const bpmHint = countIn.checked ? Number(bpmIn.value) : undefined;
    body.replaceChildren(status, el('div', { class: 'actions' }, stopBtn));
    stopBtn.disabled = true;
    frames = [];
    if (bpmHint !== undefined) {
      status.textContent = en.recCounting;
      const c = playClicks(COUNT_IN, bpmHint);
      clicks = c;
      await c.done;
      if (disposed || !mic) return;
    }
    status.textContent = en.recListening;
    stopBtn.disabled = false;
    capturing = true;
    unsub = mic.frames((f) => {
      if (capturing) frames.push(f);
    });
  });

  stopBtn.addEventListener('click', () => {
    if (!capturing) return;
    capturing = false;
    const hint = countIn.checked ? Number(bpmIn.value) : undefined;
    stopCapture();
    busy = false;
    analyse(frames, hint);
  });

  function analyse(fr: Frame[], hint: number | undefined): void {
    const raws = segment(fr, currentInstrument(store).range);
    if (raws.length < 2) return showSetup(en.recEmpty);
    const origin = hint !== undefined ? (fr[0]?.t ?? 0) : (raws[0]?.t ?? 0);
    const shifted = raws.map((r) => ({ ...r, t: r.t - origin }));
    const bpm = estimateBpm(shifted, hint);
    const notes = quantize(shifted, bpm);
    const [num, den] = SIGS[Number(sigSel.value)] ?? [4, 4];
    const recorded: Song = {
      id: crypto.randomUUID(),
      title: en.untitled,
      bpm,
      notes,
      timeSig: [num, den] as TimeSig,
      pickupBeats: 0,
      keySig: deriveKeySig(notes),
      source: 'recorded',
      createdAt: Date.now(),
    };
    // Stored songs stay in 60-86 whatever recorder played them.
    const song = foldIntoStoreRange(recorded);
    showReview(song, matchSong(song.notes, LIBRARY));
  }

  function showReview(song: Song, match: Match | null): void {
    let tempo = 1;
    const title = el('input', { type: 'text', id: 'rec-title', testid: 'rec-title', value: song.title, maxlength: 60 });
    const tempoIn = el('input', { type: 'range', id: 'rec-tempo', min: 50, max: 120, step: 5, value: 100 });
    const tempoOut = el('output', { text: '100 %' });
    tempoIn.addEventListener('input', () => {
      tempo = Number(tempoIn.value) / 100;
      tempoOut.textContent = `${tempoIn.value}%`;
    });
    const listen = el('button', { type: 'button', class: 'btn ghost', testid: 'listen', text: en.listen });
    listen.addEventListener('click', () => {
      player?.stop();
      player = playSong(song, tempo);
    });
    const finish = (s: Song): void => {
      if (!store.saveSong(s)) return void showToast(en.saveFailed);
      showToast(en.saved);
      location.hash = '#/';
    };
    const save = el('button', { type: 'button', class: 'btn primary', testid: 'rec-save', text: en.save });
    save.addEventListener('click', () => {
      const saved = { ...song, title: title.value.trim() || en.untitled };
      finish(saved);
    });
    const again = el('button', { type: 'button', class: 'btn ghost', testid: 'rec-again', text: en.recAgain });
    again.addEventListener('click', () => {
      player?.stop();
      showSetup();
    });
    const share = el('button', { type: 'button', class: 'btn ghost', testid: 'share', text: en.share });
    share.addEventListener('click', () => void shareSong({ ...song, title: title.value.trim() || en.untitled }));

    const lib = match ? LIBRARY.find((s) => s.id === match.libraryId) : undefined;
    let box: HTMLElement | undefined;
    if (match && lib) {
      const yes = el('button', { type: 'button', class: 'btn primary', testid: 'match-yes', text: en.matchYes });
      yes.addEventListener('click', () => finish(adoptLibrary(lib, foldTranspose(lib, match.transpose))));
      const no = el('button', { type: 'button', class: 'btn ghost', testid: 'match-no', text: en.matchNo });
      no.addEventListener('click', () => box?.remove());
      box = el(
        'div',
        { class: 'match-box' },
        el('p', { testid: 'match-prompt', text: en.matchPrompt(lib.title) }),
        el('div', { class: 'actions' }, yes, no),
      );
    }

    const lanesBox = reviewLanes(song);
    body.replaceChildren(
      el(
        'div',
        { class: 'rec-preview' },
        lanesBox,
        el('p', { class: 'rec-meta', text: `${song.timeSig[0]}/${song.timeSig[1]}   ${en.notes(song.notes.length)}   ${Math.round(song.bpm)} bpm` }),
      ),
      ...(box ? [box] : []),
      el('label', { for: 'rec-title' }, el('span', { text: en.songTitle }), title),
      el('label', { for: 'rec-tempo' }, el('span', { text: en.tempo }), tempoIn, tempoOut),
      el('div', { class: 'actions' }, listen, save),
      el('div', { class: 'actions' }, again, share),
    );
    lanesBox.draw();
  }

  showSetup();
  return () => {
    disposed = true;
    capturing = false;
    player?.stop();
    stopCapture();
  };
}
