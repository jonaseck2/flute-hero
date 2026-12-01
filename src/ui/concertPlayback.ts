import type { Song } from '../song/types';
import { fitSong, INSTRUMENTS, type Instrument } from '../song/instruments';
import { transposeSong } from '../song/transpose';
import type { Performance } from '../concert/store';
import { shareAudio, concertFilename } from '../concert/share';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { LaneView, type DrawState } from './lanes';
import { concertHref } from './router';

import { LEAD_BEATS } from '../song/constants';
/** A timeline entry belongs to a note when the pitch matches and the onset is this close (s). */
const MATCH_S = 0.45;

/** The song as the recording was played: its key and its recorder, not today's settings. Old records without an instrument use the current one. */
export function playbackSong(stored: Song, perf: Pick<Performance, 'transpose' | 'instrument'>, current: Instrument): Song {
  const inst = (perf.instrument && INSTRUMENTS[perf.instrument]) || current;
  return fitSong(transposeSong(stored, perf.transpose), inst).song;
}

/** For each note, whether the player resolved it: the graded onsets of the timeline, matched to the nearest note of the same pitch. */
export function matchNotes(song: Song, p: Pick<Performance, 'timeline' | 'tempo'>): boolean[] {
  const bps = (song.bpm * p.tempo) / 60;
  const firstBeat = song.notes[0]?.beat ?? 0;
  const offset = (firstBeat - LEAD_BEATS) / bps;
  const taken = new Array<boolean>(song.notes.length).fill(false);
  for (const e of p.timeline) {
    if (e.grade === null) continue;
    const st = e.t + offset;
    let best = -1;
    let bestD = MATCH_S;
    song.notes.forEach((n, i) => {
      if (taken[i] || n.midi !== e.midi) return;
      const d = Math.abs(st - n.beat / bps);
      if (d <= bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best >= 0) taken[best] = true;
  }
  return taken;
}

/** Listen back: the lanes replay from the audio clock, notes coloured by what was played. Returns cleanup. */
export function renderConcertPlayback(root: HTMLElement, song: Song, perf: Performance, blob: Blob): () => void {
  const bps = (song.bpm * perf.tempo) / 60;
  const firstBeat = song.notes[0]?.beat ?? 0;
  const n = song.notes.length;
  const matched = matchNotes(song, perf);
  const url = URL.createObjectURL(blob);
  const audio = el('audio', { src: url, preload: 'auto', testid: 'concert-playback', 'data-duration': String(perf.durationS) });
  const toggle = el('button', { type: 'button', class: 'btn primary', testid: 'concert-toggle', text: en.concertResume });
  const seek = el('input', { type: 'range', min: 0, max: Math.max(1, Math.round(perf.durationS * 10)), step: 1, value: 0, 'aria-label': en.concertSeek, testid: 'concert-seek' });
  const share = el('button', { type: 'button', class: 'btn ghost small', testid: 'concert-share', text: en.concertShare });
  const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true' });
  const screen = el(
    'section',
    { class: 'play' },
    el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title }), el('p', { class: 'best', text: en.concertPlayback }))),
    el('div', { class: 'stage' }, canvas),
    el('div', { class: 'concert-controls' }, toggle, seek),
    el('div', { class: 'concert-controls' }, share, el('a', { class: 'btn ghost small', href: concertHref(song.id), text: en.back })),
    audio,
  );
  audio.hidden = true;
  root.replaceChildren(screen);

  // Decoded duration, not the element's: a webm from MediaRecorder often reports Infinity.
  const dur = perf.durationS;
  const view = new LaneView(canvas, song);
  const ro = new ResizeObserver(() => view.resize());
  ro.observe(canvas);
  const ds: DrawState = {
    pos: firstBeat - LEAD_BEATS,
    status: new Array(n).fill('pending'),
    changedAt: new Array(n).fill(0),
    current: -1,
    played: null,
    marker: null,
    now: 0,
    blocks: 'solid',
  };
  const fixInfinity = (): void => {
    if (audio.duration !== Infinity) return;
    audio.currentTime = 1e101;
    audio.addEventListener('timeupdate', () => (audio.currentTime = 0), { once: true });
  };
  audio.addEventListener('loadedmetadata', fixInfinity);
  toggle.addEventListener('click', () => {
    if (audio.paused) void audio.play().catch(() => undefined);
    else audio.pause();
  });
  seek.addEventListener('input', () => {
    audio.currentTime = Number(seek.value) / 10;
  });
  const showState = (): void => {
    toggle.textContent = audio.paused ? en.concertResume : en.concertPause;
  };
  audio.addEventListener('play', showState);
  audio.addEventListener('pause', showState);
  audio.addEventListener('ended', showState);
  share.addEventListener('click', () => {
    void shareAudio(blob, concertFilename(song, perf)).then((r) => showToast(r === 'shared' ? en.concertShared : en.concertDownloaded));
  });

  let raf = 0;
  let disposed = false;
  const frame = (): void => {
    if (disposed) return;
    const t = performance.now() / 1000;
    ds.now = t;
    const a = audio.currentTime;
    ds.pos = firstBeat - LEAD_BEATS + a * bps;
    ds.current = -1;
    for (let i = 0; i < n; i++) {
      const next = ds.pos >= song.notes[i]!.beat ? (matched[i] ? 'hit' : 'missed') : 'pending';
      if (ds.status[i] !== next) ds.changedAt[i] = t;
      ds.status[i] = next;
    }
    if (document.activeElement !== seek) seek.value = String(Math.round(Math.min(a, dur) * 10));
    view.draw(ds);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    audio.pause();
    audio.removeAttribute('src');
    URL.revokeObjectURL(url);
  };
}
