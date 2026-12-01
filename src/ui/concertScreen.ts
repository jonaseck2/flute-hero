import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { NoteTracker } from '../audio/tracker';
import { PlayAlong } from '../game/playalong';
import { LEVELS } from '../game/levels';
import { hintName } from '../song/noteNames';
import { fitSong } from '../song/instruments';
import { effectiveSong, transposeSong, userShift } from '../song/transpose';
import { currentInstrument } from '../features';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { starRow } from './stars';
import { holdWakeLock } from './wakeLock';
import { concertHref } from './router';
import { renderConcertPlayback } from './concertPlayback';
import { deletePerformance, getAudio, getPerformance, listPerformances, savePerformance, type Performance } from '../concert/store';
import { concertFilename, shareAudio } from '../concert/share';

const LEAD_BEATS = 4;
/** A concert stops by itself here. */
export const MAX_CONCERT_S = 6 * 60;
const MIMES = ['audio/webm;codecs=opus', 'audio/mp4'];

function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return MIMES.find((m) => MediaRecorder.isTypeSupported(m));
}

/** Decoded length of a recording (s). The element's `duration` is Infinity for many webm blobs. */
async function decodedDuration(blob: Blob, fallback: number): Promise<number> {
  let ctx: AudioContext | undefined;
  try {
    ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    return buf.duration;
  } catch {
    return fallback;
  } finally {
    void ctx?.close().catch(() => undefined);
  }
}

/** #/concert/<id>: setup and list of recordings, the concert itself, and (with ?play=) the playback. Returns cleanup. */
export function renderConcertScreen(root: HTMLElement, store: Store, storedSong: Song, playId?: string): () => void {
  let cleanup: () => void = () => undefined;
  let disposed = false;
  const self = {
    current: (): void => {
      disposed = true;
      cleanup();
    },
  };

  const inst = currentInstrument(store);
  const song = fitSong(effectiveSong(store, storedSong), inst).song;
  const level = store.getLevel(storedSong.id);
  const tempo = LEVELS[level].tempo;
  const bps = (song.bpm * tempo) / 60;
  const firstBeat = song.notes[0]?.beat ?? 0;
  const n = song.notes.length;
  const perBar = song.timeSig[0] * (song.timeSig[1] === 8 ? 0.5 : 1);
  const endBeat = song.notes.reduce((m, x) => Math.max(m, x.beat + x.beats), 0);
  const totalBars = Math.max(1, Math.ceil((endBeat - song.pickupBeats) / perBar));

  // ---- playback of one recording
  async function showPlayback(id: string): Promise<void> {
    let perf: Performance | null | undefined;
    let blob: Blob | null | undefined;
    try {
      [perf, blob] = await Promise.all([getPerformance(id), getAudio(id)]);
    } catch {
      perf = undefined;
    }
    if (disposed) return;
    if (!perf || !blob) {
      showToast(en.concertMissing);
      location.hash = concertHref(storedSong.id);
      return;
    }
    cleanup = renderConcertPlayback(root, fitSong(playedSong(perf), inst).song, perf, blob);
  }
  function playedSong(perf: Performance): Song {
    // The key the recording was played in, not today's setting.
    return transposeSong(storedSong, perf.transpose);
  }

  if (playId) {
    void showPlayback(playId);
    return () => self.current();
  }

  // ---- setup view
  const startBtn = el('button', { type: 'button', class: 'btn primary', testid: 'concert-start', text: en.concertStart });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const list = el('ul', { class: 'concert-list', testid: 'concert-list' });
  const setup = el(
    'section',
    { class: 'concert' },
    el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title }), el('p', { class: 'best', text: en.concertOpen }))),
    el(
      'div',
      { class: 'concert-body' },
      el('p', { class: 'mode-info', text: en.concertIntro }),
      micError,
      startBtn,
      el('h2', { class: 'concert-note', text: en.concertListHeading }),
      list,
      el('p', { class: 'concert-note', text: en.concertPrivate }),
    ),
  );
  root.replaceChildren(setup);

  async function refreshList(): Promise<void> {
    const all = await listPerformances(storedSong.id).catch(() => [] as Performance[]);
    if (disposed) return;
    list.replaceChildren();
    if (all.length === 0) list.append(el('li', { class: 'concert-note', text: en.concertEmpty }));
    for (const p of all) {
      const when = new Date(p.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const what = `${song.title}, ${when}`;
      const play = el('a', { class: 'btn ghost', testid: `concert-play-${p.id}`, href: concertHref(storedSong.id, p.id), 'aria-label': en.concertPlayAria(what), text: en.concertPlay });
      const share = el('button', { type: 'button', class: 'btn ghost', testid: `concert-share-${p.id}`, 'aria-label': en.concertShareAria(what), text: en.concertShare });
      const del = el('button', { type: 'button', class: 'btn ghost', testid: `concert-delete-${p.id}`, 'aria-label': en.concertDeleteAria(what), text: en.concertDelete });
      share.addEventListener('click', async () => {
        try {
          const blob = await getAudio(p.id);
          if (!blob) return showToast(en.concertMissing);
          showToast((await shareAudio(blob, concertFilename(storedSong, p))) === 'shared' ? en.concertShared : en.concertDownloaded);
        } catch {
          showToast(en.concertMissing);
        }
      });
      del.addEventListener('click', async () => {
        try {
          await deletePerformance(p.id);
        } catch {
          showToast(en.concertMissing);
        }
        void refreshList();
      });
      list.append(
        el(
          'li',
          { class: 'concert-item' },
          el('p', { class: 'concert-item-text', text: en.concertRow(when, p.durationS, en.levels[p.level]) }),
          el('div', { class: 'concert-item-actions' }, play, share, del),
        ),
      );
    }
  }
  void refreshList();

  // ---- the concert
  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    micError.hidden = true;
    if (typeof MediaRecorder === 'undefined') {
      micError.textContent = en.concertNoRecorder;
      micError.hidden = false;
      startBtn.disabled = false;
      return;
    }
    let mic: Mic;
    try {
      mic = await openMic(inst);
    } catch (err) {
      micError.textContent = micErrorMessage(err);
      micError.hidden = false;
      startBtn.disabled = false;
      return;
    }
    if (disposed) return mic.close();
    runConcert(mic);
  });

  function runConcert(mic: Mic): void {
    const releaseWake = holdWakeLock();
    const barOut = el('p', { class: 'concert-bar', testid: 'concert-bar', text: en.concertGetReady });
    const nextOut = el('span', { class: 'concert-next', testid: 'concert-next-note', 'aria-live': 'polite', text: '–' });
    const stopBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'concert-stop', text: en.concertStop });
    root.replaceChildren(
      el(
        'section',
        { class: 'concert' },
        el('header', { class: 'topbar' }, el('h1', { class: 'song-title', text: song.title })),
        el('div', { class: 'concert-live' }, barOut, el('p', { class: 'concert-note', text: en.concertNext }), nextOut, stopBtn),
      ),
    );

    const mime = pickMime();
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    let stopped: Promise<void>;
    // Audio time 0 is recStart. Song time at recStart is (firstBeat - LEAD_BEATS) / bps, as in Play along.
    const recStart = performance.now() / 1000;
    try {
      rec = new MediaRecorder(mic.stream, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const r = rec;
      stopped = new Promise<void>((resolve) => {
        r.onstop = () => resolve();
        r.onerror = () => resolve();
      });
      rec.start(1000);
    } catch {
      mic.close();
      releaseWake();
      showEnd(null, null, en.concertNoRecorder);
      return;
    }

    const latencyMs = store.getSettings().latencyMs;
    const along = new PlayAlong(song, tempo, { perfectMs: LEVELS[level].perfectMs, latencyMs });
    const tracker = new NoteTracker({ range: inst.range });
    const timeline: Performance['timeline'] = [];
    const handled = new Array<boolean>(n).fill(false);
    const t0 = recStart + LEAD_BEATS / bps - firstBeat / bps;
    const unsub = mic.frames((f) => {
      for (const e of tracker.push(f)) {
        if (e.type !== 'onset') continue;
        const j = along.onEvent(e, e.t - t0);
        const resolved = !!j && (j.kind === 'hit' || (j.kind === 'close' && j.played === j.expected));
        if (j && resolved) handled[j.index] = true;
        timeline.push({ t: Math.max(0, e.t - recStart), midi: e.midi, grade: resolved ? j!.grade : null });
      }
    });

    let finished = false;
    let raf = 0;
    let finishAt = 0;
    // The cap and a hidden page do not depend on requestAnimationFrame, which a hidden page pauses.
    const capTimer = setTimeout(() => void finish(), MAX_CONCERT_S * 1000);
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden') void finish();
    };
    document.addEventListener('visibilitychange', onHidden);
    /** Idempotent: stops everything that is live. */
    const release = (): void => {
      cancelAnimationFrame(raf);
      clearTimeout(capTimer);
      document.removeEventListener('visibilitychange', onHidden);
      try {
        unsub();
      } catch {
        /* already gone */
      }
      try {
        if (rec.state !== 'inactive') rec.stop();
      } catch {
        /* already stopped */
      }
      mic.close();
      releaseWake();
    };
    const tick = (): void => {
      if (finished) return;
      const now = performance.now() / 1000;
      const st = now - t0;
      for (const i of along.tick(st - 0.1)) handled[i] = true;
      const pos = st * bps;
      const bar = Math.min(totalBars, Math.max(1, Math.floor((pos - song.pickupBeats) / perBar) + 1));
      barOut.textContent = pos < firstBeat ? en.concertGetReady : en.concertBar(bar, totalBars);
      let next = -1;
      for (let i = 0; i < n; i++) {
        if (!handled[i] && along.noteTime(i) >= st - latencyMs / 1000 - 0.35) {
          next = i;
          break;
        }
      }
      nextOut.textContent = next < 0 ? '✓' : hintName(song.notes[next]!.midi, song.keySig);
      if (!finishAt && (along.done(st - 0.1) || now - recStart >= MAX_CONCERT_S)) finishAt = now + 0.9;
      if (finishAt && now >= finishAt) {
        void finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    async function finish(): Promise<void> {
      if (finished) return;
      finished = true;
      let stars: 1 | 2 | 3 = 1;
      let perfId: string | null = null;
      try {
        stars = along.result().stars;
        const elapsed = performance.now() / 1000 - recStart;
        clearTimeout(capTimer);
        document.removeEventListener('visibilitychange', onHidden);
        cancelAnimationFrame(raf);
        unsub();
        if (rec.state !== 'inactive') rec.stop();
        await stopped;
        release();
        if (disposed) return;
        stopBtn.disabled = true;
        barOut.textContent = en.concertSaving;
        const type = rec.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks, { type });
        const durationS = await decodedDuration(blob, elapsed);
        const perf: Performance = {
          id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          songId: storedSong.id,
          createdAt: Date.now(),
          durationS,
          mime: type,
          bytes: blob.size,
          level,
          tempo,
          transpose: userShift(store, storedSong),
          timeline,
        };
        await savePerformance(perf, blob);
        perfId = perf.id;
      } catch {
        perfId = null;
      } finally {
        release();
      }
      if (!disposed) showEnd(stars, perfId);
    }
    stopBtn.addEventListener('click', () => void finish());
    cleanup = () => {
      finished = true;
      release();
    };
  }

  function showEnd(stars: 1 | 2 | 3 | null, perfId: string | null, failMessage: string = en.concertSaveFailed): void {
    // The hash is already #/concert/<id>, so a link would not re-render.
    const againBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'concert-again', text: en.concertAgain });
    againBtn.addEventListener('click', () => {
      disposed = true;
      cleanup();
      self.current = renderConcertScreen(root, store, storedSong);
    });
    root.replaceChildren(
      el(
        'section',
        { class: 'concert' },
        el(
          'div',
          { class: 'concert-end' },
          el('h1', { class: 'song-title', text: en.concertDone }),
          stars
            ? el('div', { role: 'img', 'aria-label': en.starsLabel(stars) }, starRow(stars, 'stars big'), el('span', { class: 'visually-hidden', testid: 'concert-stars', text: String(stars) }))
            : null,
          perfId
            ? el('a', { class: 'btn primary', testid: 'concert-listen', href: concertHref(storedSong.id, perfId), text: en.concertListen })
            : el('p', { class: 'mic-error', role: 'alert', testid: 'concert-failed', text: failMessage }),
          againBtn,
          backLink(),
        ),
      ),
    );
  }

  return () => self.current();
}
