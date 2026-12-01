import type { Store } from '../storage/store';
import { MAX_PLAYERS } from '../storage/store';
import type { Song } from '../song/types';
import { LEAD_BEATS, barLength } from '../song/constants';
import { fitOctaves, INSTRUMENTS } from '../song/instruments';
import { userShift } from '../song/transpose';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playMarchClick } from '../audio/synth';
import { Combo, type GradedJudgement } from '../game/grading';
import type { RunSummary } from '../game/playalong';
import { LEVELS, type Level } from '../game/levels';
import { latencyAfterRun } from '../game/progress';
import { statsOfRun, type RunJudgement } from '../game/runStats';
import { barsUntilTurn, countInBars, playerSong, turnsPlan, TurnsSession, type TurnsPlan } from '../game/turns';
import { TeamSession, teamInstrument } from '../game/team';
import { DuetSession } from '../duet/session';
import { harmonyParts } from '../duet/harmony';
import { DUET_MAX_PARTS, FRAME_N } from '../duet/duetConfig';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { LaneView, type DrawState, type LaneViewOpts } from './lanes';
import { columnLayout, type Together } from './togetherLayout';
import { renderTogetherEnd } from './togetherEnd';
import { holdWakeLock } from './wakeLock';
import { saveRunEvidence } from './runEvidence';
import { localIsoDate, PracticeClock } from './playModel';
import { statsShift } from './toneModel';

const FLUSH_S = 10;
const HUE_FALLBACK = 210;

type Col = { canvas: HTMLCanvasElement; view: LaneView; ds: DrawState; notes: Song['notes']; opts: LaneViewOpts };

const newDraw = (n: number): DrawState => ({
  pos: -LEAD_BEATS, status: new Array(n).fill('pending'), changedAt: new Array(n).fill(0),
  current: -1, played: null, marker: null, now: 0, blocks: 'solid',
});

/**
 * The together screen for Take turns and Team. The sessions judge, this module draws and records.
 * `song` is player 1's effective song (key shift applied). Returns cleanup. The screen also cleans up
 * itself when the router replaces it (it checks `isConnected` each frame and listens to `hashchange`).
 */
export function renderTogetherScreen(
  root: HTMLElement, store: Store, song: Song, together: Exclude<Together, 'solo'>, level: Level, tempo: number,
  /** The solo fit's shift already in `song` (playScreen's fit.shift); stats subtract it too. */
  songFitShift = 0,
): () => void {
  const isTurns = together === 'turns';
  const isDuet = together === 'duet';
  /** Turns and Duet show one coloured column per player, with that player's initial. */
  const perPlayer = isTurns || isDuet;
  const all = store.getPlayers();
  const players = isDuet ? all.slice(0, DUET_MAX_PARTS) : isTurns ? all.slice(0, MAX_PLAYERS) : all;
  const insts = players.map((p) => INSTRUMENTS[p.instrument]);
  const spec = LEVELS[level];
  const bpb = (song.timeSig[0] * 4) / song.timeSig[1];
  const bps = (song.bpm * tempo) / 60;
  const plan: TurnsPlan | null = isTurns ? turnsPlan(song, players.length, tempo) : null;
  // Parts are made for the players' instruments, so no two collide in sounding pitch as DuetJudge hears them.
  const duetParts = isDuet ? harmonyParts(song, players.length, insts).slice(0, players.length) : null;
  const duetFitted = duetParts ? duetParts.map((p, i) => fitOctaves(p, insts[i]!).song) : null;
  const teamSong = isTurns || isDuet ? null : fitOctaves(song, insts[0]!).song;
  const playSongOf = plan?.song ?? duetFitted?.[0] ?? teamSong!;
  const firstBeat = playSongOf.notes[0]?.beat ?? 0;
  const width = root.getBoundingClientRect().width || window.innerWidth;
  const layout = isTurns ? columnLayout(players.length, width) : ({ kind: 'badges' } as const);
  // Duet keeps columns at any count: every player plays at once, so every player needs a column.
  const columns = isDuet || (isTurns && layout.kind === 'columns');
  const compact = players.length >= 3;

  // ---- DOM
  const cols: Col[] = [];
  const colEls: HTMLElement[] = [];
  const combos: Combo[] = [];
  const comboOuts: HTMLElement[] = [];
  const countdowns: HTMLElement[] = [];
  const mkCol = (notes: Song['notes'], songForView: Song, hue: number | undefined, i: number): void => {
    const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true' });
    const opts: LaneViewOpts = { compact, tintHue: hue };
    cols.push({ canvas, view: new LaneView(canvas, songForView, opts), ds: newDraw(notes.length), notes, opts });
    const combo = el('span', { class: 'tg-combo', testid: `combo-${i}`, text: '×1' });
    comboOuts.push(combo);
    combos.push(new Combo());
    const head = el('div', { class: 'tg-head' },
      el('span', { class: 'tg-dot', style: `background:hsl(${hue ?? HUE_FALLBACK},75%,62%)`, text: perPlayer ? players[i]!.initial : '' }),
      el('span', { class: 'tg-name', text: perPlayer ? '' : en.team }), combo);
    const cd = el('div', { class: 'turn-countdown', testid: `turn-countdown-${i}`, hidden: true });
    countdowns.push(cd);
    const stage = el('div', { class: 'tg-stage' }, canvas, cd);
    const col = el('div', { class: 'tg-col', style: hue === undefined ? undefined : `--hue:${hue}` }, head, stage);
    colEls.push(col);
  };
  if (isDuet) players.forEach((p, i) => mkCol(duetFitted![i]!.notes, duetFitted![i]!, p.hue, i));
  else if (columns) players.forEach((p, i) => { const ps = playerSong(plan!, i, insts[i]!); mkCol(ps.song.notes, ps.song, p.hue, i); });
  else if (isTurns) mkCol(plan!.song.notes, plan!.song, players[0]!.hue, 0);
  else mkCol(teamSong!.notes, teamSong!, undefined, 0);
  // Badge layout: one column, a strip of player badges (the next one pulses during a count-in).
  const badges = isTurns && !columns
    ? players.map((p, i) => el('span', { class: 'tg-badge', testid: `player-badge-${i}`, style: `background:hsl(${p.hue},75%,62%)`, text: p.initial }))
    : [];
  if (isTurns && !columns) cols[0]!.opts.tintHue = players[0]!.hue;
  for (const [i, cd] of countdowns.entries()) if (!columns && i > 0) cd.remove();

  const hint = el('p', { class: 'hint tg-hint', 'aria-live': 'polite', text: en.getReady });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const stopBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'together-stop', text: en.stop });
  const grid = el('div', { class: `tg-cols ${columns ? 'cols' : 'single'}`, style: `--n:${colEls.length}` }, ...colEls);
  const screen = el('section', { class: 'play together-screen' },
    el('header', { class: 'topbar' }, backLink(), el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title })), stopBtn),
    badges.length > 0 && el('div', { class: 'tg-badges', role: 'group' }, ...badges),
    hint, micError, grid);
  root.replaceChildren(screen);

  const ro = new ResizeObserver(() => cols.forEach((c) => c.view.resize()));
  cols.forEach((c) => ro.observe(c.canvas));

  // ---- run state
  const now = (): number => performance.now() / 1000;
  const clock = new PracticeClock(FLUSH_S + 1);
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let releaseWake: (() => void) | null = null;
  let turns: TurnsSession | null = null;
  let team: TeamSession | null = null;
  let duet: DuetSession | null = null;
  let t0 = 0;
  let raf = 0;
  let finishAt = 0;
  let disposed = false;
  let running = false;
  const clicks: { stop(): void }[] = [];
  let clicked = 0;
  const judged0: RunJudgement[] = [];

  /** Where a judgement of `player`'s note `index` is drawn. */
  const slot = (player: number, index: number): { c: Col; i: number } =>
    columns ? { c: cols[player]!, i: index } : { c: cols[0]!, i: isTurns ? turns!.indicesOf(player)[index]! : index };
  // One combo per player even in the badge layout (one shared column): a guest's miss never resets player 1's combo.
  while (combos.length < players.length) combos.push(new Combo());
  const comboOf = (player: number): Combo => combos[Math.min(player, combos.length - 1)]!;
  const showCombo = (player: number): void => { comboOuts[columns ? player : 0]!.textContent = `×${comboOf(player).multiplier}`; };

  function onJudgement(player: number, j: GradedJudgement): void {
    const t = now();
    const resolved = j.kind === 'hit' || (j.kind === 'close' && j.played === j.expected);
    const { c, i } = slot(player, j.index);
    if (isTurns && player === 0) judged0.push(j);
    if (resolved) {
      if (j.grade) comboOf(player).hit(j.grade);
      c.ds.status[i] = 'hit';
      c.ds.changedAt[i] = t;
    } else c.ds.marker = { midi: j.played, at: t };
    showCombo(player);
  }

  function onMissed(player: number, missed: number[]): void {
    const t = now();
    for (const idx of missed) {
      const { c, i } = slot(player, idx);
      c.ds.status[i] = 'missed';
      c.ds.changedAt[i] = t;
      comboOf(player).miss();
    }
    showCombo(player);
  }

  function flushSeconds(stop: boolean): void {
    const s = clock.take(now(), !stop);
    if (s > 0) store.addPracticeSeconds(localIsoDate(new Date()), s);
  }

  function stopAudio(): void {
    flushSeconds(true);
    unsub?.(); unsub = null;
    mic?.close(); mic = null;
    releaseWake?.(); releaseWake = null;
    clicks.forEach((c) => c.stop());
    clicks.length = 0;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    running = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    stopAudio();
    window.removeEventListener('hashchange', dispose);
    document.removeEventListener('visibilitychange', onVisibility);
  }
  function onVisibility(): void {
    if (!running) return;
    if (document.hidden) flushSeconds(true);
    else clock.start(now());
  }
  window.addEventListener('hashchange', dispose);
  document.addEventListener('visibilitychange', onVisibility);
  stopBtn.addEventListener('click', () => {
    dispose();
    location.hash = '#/';
  });

  // ---- finish: records per player (Team under 'team'), then the end screen
  function finish(): void {
    running = false;
    const summaries: RunSummary[] = turns ? turns.summaries() : duet ? duet.summaries() : [team!.summary()];
    stopAudio();
    const date = localIsoDate(new Date());
    summaries.forEach((s, p) => {
      store.recordTogetherRun(song.id, level, perPlayer ? players[p]!.id : 'team', {
        score: s.score, stars: s.stars, date,
        perfect: s.grades.filter((g) => g === 'perfect').length,
        great: s.grades.filter((g) => g === 'great').length,
        good: s.grades.filter((g) => g === 'good').length,
        tempo,
      });
    });
    if (isTurns) {
      // Only player 1's phrases write run stats and skill evidence. A guest never touches solo data.
      const ps = playerSong(plan!, 0, insts[0]!);
      if (ps.indices.length > 0) {
        const fitShift = songFitShift + ps.song.notes[0]!.midi - plan!.song.notes[ps.indices[0]!]!.midi;
        const shift = statsShift(userShift(store, song), fitShift, false);
        const stats = statsOfRun(ps.song, judged0, ps.song.notes.map(() => null), 'playalong', shift)
          .map((s, i) => (i > 0 && ps.indices[i] !== ps.indices[i - 1]! + 1 ? { ...s, prevMidi: null } : s));
        saveRunEvidence(store, {
          song: ps.song, folded: false, stats, shift,
          meta: { mode: 'playalong', level, tempo, stars: summaries[0]!.stars, listened: false, date },
        });
      }
      store.setSettings({ latencyMs: latencyAfterRun(store.getSettings().latencyMs, summaries.flatMap((s) => s.dts), false) });
    }
    window.removeEventListener('hashchange', dispose);
    document.removeEventListener('visibilitychange', onVisibility);
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    renderTogetherEnd(root, {
      song, together, players, summaries,
      onAgain: () => { cleanupRef.current = renderTogetherScreen(root, store, song, together, level, tempo, songFitShift); },
    });
  }

  // ---- frame loop
  function frame(): void {
    if (disposed) return;
    if (!screen.isConnected) return dispose();
    const t = now();
    if (running) {
      const st = t - t0;
      const pos = st * bps;
      const missed = turns ? turns.tick(t - 0.1) : duet ? duet.tick(t - 0.1).map((m) => ({ player: m.part, missed: m.missed })) : team ? [{ player: 0, missed: team.tick(t - 0.1) }] : [];
      for (const m of missed) if (m.missed.length > 0) onMissed(m.player, m.missed);
      const active = turns ? turns.activePlayer(t) : 0;
      const countInBeats = plan ? countInBars(song, tempo) * bpb : 0;
      // The next player's badge pulses during a count-in.
      let next = -1;
      if (plan) plan.handovers.forEach((h, j) => { if (pos >= h && pos < h + countInBeats) next = (j + 1) % players.length; });
      const lead = pos < firstBeat;
      cols.forEach((c, k) => {
        const mine = !columns || isDuet || k === active;
        c.ds.pos = pos;
        c.ds.now = t;
        c.ds.current = -1;
        if (mine) {
          const lim = pos - 0.35 * bps;
          const idx = c.ds.status.findIndex((s, i) => s === 'pending' && c.notes[i]!.beat >= lim);
          c.ds.current = idx;
        }
      });
      colEls.forEach((ce, k) => {
        ce.classList.toggle('tg-idle', columns && !isDuet && k !== active);
        ce.classList.toggle('tg-next', columns && k === next);
      });
      if (columns && plan) {
        countdowns.forEach((cd, k) => {
          const bars = k === active ? null : barsUntilTurn(plan!, k, pos);
          cd.hidden = bars === null;
          if (bars !== null) cd.textContent = en.yourTurnIn(bars);
        });
      }
      badges.forEach((b, k) => {
        b.classList.toggle('tg-active', k === active);
        b.classList.toggle('tg-pulse', k === next);
      });
      if (!columns && isTurns) cols[0]!.opts.tintHue = players[active]!.hue;
      hint.hidden = !lead && next < 0;
      hint.textContent = next >= 0 ? en.nextUp(players[next]!.initial) : en.getReady;
      const done = turns ? turns.done(t - 0.1) : duet ? duet.done(t - 0.1) : team!.done(t - 0.1);
      if (done && !finishAt) finishAt = t + 0.9;
      // Count-in clicks for the next handover start a second ahead (one audio context at a time).
      if (plan && clicked < plan.handovers.length) {
        const at = t0 + plan.handovers[clicked]! / bps;
        if (at - t < 1) {
          clicks.push(playMarchClick(song.bpm * tempo, countInBars(song, tempo) * barLength(song.timeSig), barLength(song.timeSig), undefined, Math.max(0, at - t)));
          clicked++;
        }
      }
      if (clock.elapsed(t) > FLUSH_S) flushSeconds(false);
    }
    cols.forEach((c) => c.view.draw(c.ds));
    if (finishAt && t >= finishAt) {
      finishAt = 0;
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ---- start: open the microphone, then run
  void (async () => {
    try {
      const sessionRef: { cur: TurnsSession | null } = { cur: null };
      mic = await openMic(isDuet ? insts[0]! : isTurns ? (t) => (sessionRef.cur ? sessionRef.cur.instrumentAt(t) : insts[0]!) : teamInstrument(insts));
      if (disposed) return stopAudio();
      releaseWake = holdWakeLock();
      const opts = { perfectMs: spec.perfectMs, latencyMs: store.getSettings().latencyMs };
      t0 = now() + (LEAD_BEATS - firstBeat) / bps;
      if (isTurns) turns = sessionRef.cur = new TurnsSession(plan!, insts, tempo, opts, t0);
      else if (isDuet) duet = new DuetSession(duetParts!, insts, tempo, opts, t0);
      else team = new TeamSession(song, insts, tempo, opts, t0);
      clicks.push(playMarchClick(song.bpm * tempo, LEAD_BEATS, barLength(song.timeSig), undefined, 0));
      running = true;
      clock.start(now());
      if (duet) {
        unsub = mic.buffers(FRAME_N, (buf, rate, ft) => { for (const r of duet!.push(buf, rate, ft)) onJudgement(r.part, r.j); });
      } else {
        unsub = mic.frames((f) => {
          if (turns) for (const r of turns.push(f)) onJudgement(r.player, r.j);
          else if (team) for (const j of team.push(f)) onJudgement(0, j);
        });
      }
    } catch (err) {
      micError.textContent = micErrorMessage(err);
      micError.hidden = false;
      hint.hidden = true;
    }
  })();

  const cleanupRef = { current: dispose as () => void };
  return () => cleanupRef.current();
}
