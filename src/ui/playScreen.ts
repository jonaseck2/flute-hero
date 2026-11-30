import type { Mode, Song } from '../song/types';
import type { Store } from '../storage/store';
import type { Judgement } from '../game/score';
import { NoteTracker, type TrackEvent } from '../audio/tracker';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playSong, SYNTH_LEAD_S } from '../audio/synth';
import { Practice } from '../game/practice';
import { PlayAlong } from '../game/playalong';
import { hint } from '../game/feedback';
import { hintName } from '../song/noteNames';
import { sv } from '../i18n/sv';
import { el, backLink } from './dom';
import { LaneView, laneHue, type DrawState } from './lanes';
import { holdWakeLock } from './wakeLock';
import { renderEndScreen } from './endScreen';
import { starRow } from './stars';
import { playHref } from './router';

type Phase = 'idle' | 'listening' | 'starting' | 'running';
const LEAD_BEATS = 4;

/** Song screen: setup (mode, tempo, Listen, Start), then the lanes while playing. Returns cleanup. */
export function renderPlayScreen(root: HTMLElement, store: Store, song: Song, initialMode: Mode): () => void {
  let mode = initialMode;
  let tempo = 1;
  let phase: Phase = 'idle';

  // ---- DOM
  const modeBtn = (m: Mode, label: string): HTMLButtonElement => {
    const b = el('button', { type: 'button', class: 'seg', testid: `mode-${m}`, text: label });
    b.addEventListener('click', () => setMode(m));
    return b;
  };
  const bPractice = modeBtn('practice', sv.practice);
  const bAlong = modeBtn('playalong', sv.playalong);
  const modeInfo = el('p', { class: 'mode-info' });
  const best = el('p', { class: 'best' });
  const tempoOut = el('output', { class: 'tempo-out' });
  const tempoIn = el('input', { type: 'range', min: 50, max: 120, step: 5, value: 100, id: 'tempo', 'aria-describedby': 'tempo-out' });
  tempoOut.id = 'tempo-out';
  tempoIn.addEventListener('input', () => {
    tempo = Number(tempoIn.value) / 100;
    tempoOut.textContent = `${tempoIn.value} %`;
  });
  tempoOut.textContent = '100 %';
  const listenBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'listen', text: sv.listen });
  const startBtn = el('button', { type: 'button', class: 'btn primary', testid: 'start', text: sv.start });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const setup = el(
    'div',
    { class: 'setup' },
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Läge' }, bPractice, bAlong),
    modeInfo,
    el('div', { class: 'tempo' }, el('label', { for: 'tempo', text: sv.tempo }), tempoIn, tempoOut),
    micError,
    el('div', { class: 'actions' }, listenBtn, startBtn),
  );

  const nextName = el('span', { class: 'big-note' });
  const youName = el('span', { class: 'big-note you' });
  const hintText = el('p', { class: 'hint', 'aria-live': 'polite' });
  const stopBtn = el('button', { type: 'button', class: 'btn ghost small', text: sv.stop });
  const readout = el(
    'div',
    { class: 'readout', hidden: true },
    el('div', { class: 'pair' }, el('span', { class: 'cap', text: sv.next }), nextName),
    el('div', { class: 'pair' }, el('span', { class: 'cap', text: sv.you }), youName),
    stopBtn,
  );
  const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true' });
  const stage = el('div', { class: 'stage' }, canvas, hintText);
  const screen = el(
    'section',
    { class: 'play' },
    el(
      'header',
      { class: 'topbar' },
      backLink(),
      el('div', {}, el('h1', { class: 'song-title', text: song.title }), best),
    ),
    setup,
    readout,
    stage,
  );
  root.replaceChildren(screen);

  const view = new LaneView(canvas, song);
  const n = song.notes.length;
  const firstBeat = song.notes[0]?.beat ?? 0;
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(canvas);

  // ---- state
  const ds: DrawState = {
    pos: firstBeat - 1,
    status: new Array(n).fill('pending'),
    changedAt: new Array(n).fill(0),
    current: 0,
    played: null,
    marker: null,
    now: 0,
  };
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let releaseWake: (() => void) | null = null;
  let synth: { stop(): void } | null = null;
  let practice: Practice | null = null;
  let along: PlayAlong | null = null;
  let t0 = 0; // performance-clock seconds at beat 0 (play along / listen)
  let lastFrame = 0;
  let hintUntil = 0;
  let raf = 0;
  let finishAt = 0;
  let disposed = false;

  const now = (): number => performance.now() / 1000;
  const bps = (): number => (song.bpm * tempo) / 60;
  const label = (m: number | null): string =>
    m === null ? '–' : (view.labelFor(m) ?? hintName(m, song.keySig));

  function setMode(m: Mode): void {
    if (phase !== 'idle') return;
    mode = m;
    history.replaceState(null, '', playHref(song.id, m));
    bPractice.setAttribute('aria-pressed', String(m === 'practice'));
    bAlong.setAttribute('aria-pressed', String(m === 'playalong'));
    modeInfo.textContent = m === 'practice' ? sv.practiceInfo : sv.playalongInfo;
    const p = store.getProgress(song.id, m);
    best.replaceChildren();
    if (p) best.append(sv.best, starRow(p.best.stars, 'stars tiny'));
  }
  setMode(mode);

  function resetNotes(): void {
    ds.status.fill('pending');
    ds.changedAt.fill(0);
    ds.current = 0;
    ds.marker = null;
    ds.played = null;
  }

  function stopMic(): void {
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
  }

  function stopAll(): void {
    stopMic();
    synth?.stop();
    synth = null;
    releaseWake?.();
    releaseWake = null;
  }

  function toIdle(): void {
    stopAll();
    finishAt = 0;
    hintUntil = 0;
    phase = 'idle';
    practice = null;
    along = null;
    resetNotes();
    ds.pos = firstBeat - 1;
    setup.hidden = false;
    readout.hidden = true;
    hintText.textContent = '';
    listenBtn.textContent = sv.listen;
    startBtn.disabled = false;
    screen.classList.remove('running');
  }

  // ---- Listen: the microphone is never open while the synth plays.
  listenBtn.addEventListener('click', () => {
    if (phase === 'listening') return toIdle();
    if (phase !== 'idle') return;
    stopMic();
    resetNotes();
    phase = 'listening';
    listenBtn.textContent = sv.stopListen;
    startBtn.disabled = true;
    const s = playSong(song, tempo);
    synth = s;
    t0 = now() + SYNTH_LEAD_S;
    void s.done.then(() => {
      if (synth === s && phase === 'listening') toIdle();
    });
  });

  // ---- Start
  startBtn.addEventListener('click', async () => {
    if (phase !== 'idle') return;
    phase = 'starting';
    startBtn.disabled = true;
    micError.hidden = true;
    try {
      mic = await openMic();
    } catch (err) {
      micError.textContent = micErrorMessage(err);
      micError.hidden = false;
      phase = 'idle';
      startBtn.disabled = false;
      return;
    }
    if (disposed) return stopMic();
    releaseWake = holdWakeLock();
    resetNotes();
    const tracker = new NoteTracker();
    if (mode === 'practice') {
      practice = new Practice(song);
      ds.pos = firstBeat - LEAD_BEATS;
    } else {
      along = new PlayAlong(song, tempo);
      t0 = now() + LEAD_BEATS / bps() - firstBeat / bps();
    }
    phase = 'running';
    setup.hidden = true;
    readout.hidden = false;
    screen.classList.add('running');
    hintText.textContent = sv.getReady;
    hintUntil = now() + 1.5;
    lastFrame = now();
    unsub = mic.frames((f) => {
      const evs = tracker.push(f);
      ds.played = tracker.current();
      for (const e of evs) onEvent(e);
    });
  });

  stopBtn.addEventListener('click', toIdle);

  function onEvent(e: TrackEvent): void {
    let j: Judgement | null = null;
    if (practice) j = practice.onEvent(e);
    else if (along) j = along.onEvent(e, e.t - t0);
    if (!j) return;
    const t = now();
    if (j.kind === 'hit') {
      ds.status[j.index] = 'hit';
      ds.changedAt[j.index] = t;
      hintText.textContent = '';
      hintUntil = 0;
    } else {
      const h = hint(j.expected, j.played);
      ds.marker = { midi: j.played, at: t };
      hintText.textContent = h === 'squeak' ? sv.hintSqueak : h === 'higher' ? sv.hintHigher : h === 'lower' ? sv.hintLower : '';
      hintUntil = t + 1.8;
    }
  }

  function finish(): void {
    const engine = practice ?? along;
    if (!engine) return;
    const result = engine.result();
    stopAll();
    const { improvedBy } = store.recordResult(song.id, mode, result);
    phase = 'idle';
    cancelAnimationFrame(raf);
    ro.disconnect();
    renderEndScreen(root, {
      song,
      mode,
      result,
      improvedBy,
      onAgain: () => {
        dispose();
        cleanupRef.current = renderPlayScreen(root, store, song, mode);
      },
    });
  }

  function frame(): void {
    if (disposed) return;
    const t = now();
    const dt = Math.min(0.1, t - lastFrame);
    lastFrame = t;
    ds.now = t;

    if (phase === 'running' && practice) {
      const target = practice.done ? (song.notes[n - 1]?.beat ?? 0) + 2 : song.notes[practice.index]!.beat;
      ds.pos = Math.min(target, ds.pos + dt * bps());
      ds.current = practice.done ? -1 : practice.index;
      nextName.textContent = practice.done ? '✓' : label(song.notes[practice.index]!.midi);
      if (practice.done && !finishAt) finishAt = t + 0.9;
    } else if (phase === 'running' && along) {
      const st = t - t0;
      ds.pos = st * bps();
      for (const i of along.tick(st - 0.1)) {
        ds.status[i] = 'missed';
        ds.changedAt[i] = t;
      }
      let next = -1;
      for (let i = 0; i < n; i++) {
        if (ds.status[i] === 'pending' && along.noteTime(i) >= st - 0.35) {
          next = i;
          break;
        }
      }
      ds.current = next;
      nextName.textContent = next < 0 ? '✓' : label(song.notes[next]!.midi);
      if (along.done(st - 0.1) && !finishAt) finishAt = t + 0.9;
    } else if (phase === 'listening') {
      ds.pos = (t - t0) * bps();
      const sounding = song.notes.find((nt) => ds.pos >= nt.beat && ds.pos < nt.beat + nt.beats * 0.9);
      ds.played = sounding ? sounding.midi : null;
      ds.current = -1;
    }

    if (phase === 'running') {
      youName.textContent = label(ds.played);
      youName.style.color = ds.played === null ? '' : `hsl(${laneHue(ds.played)}, 80%, 68%)`;
      if (hintUntil && t > hintUntil) {
        hintText.textContent = '';
        hintUntil = 0;
      }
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

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    stopAll();
  }
  const cleanupRef = { current: dispose as () => void };
  return () => cleanupRef.current();
}
