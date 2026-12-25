import type { Mode, Song } from '../song/types';
import type { Store } from '../storage/store';
import type { NoteTracker, TrackEvent } from '../audio/tracker';
import { createTracker } from '../audio/pianoTracker';
import { openMic, micErrorMessage, type Mic } from '../audio/mic';
import { playSong, playMarchClick, SYNTH_LEAD_S } from '../audio/synth';
import { startDrums, playRimClick, prepareRimClicks, stopRimClicks } from '../audio/drumPlayer';
import { DrumMask } from '../audio/drumMask';
import { drumsAudible } from '../audio/drumConfig';
import { Practice } from '../game/practice';
import { SILENCE_DB } from '../audio/pitch';
import { PlayAlong } from '../game/playalong';
import { SongClock } from '../game/songClock';
import { RATE_MAX, RATE_MIN, runTempo } from '../game/followConfig';
import { Combo, type GradedJudgement } from '../game/grading';
import { LEVELS, LEVEL_ORDER, type Level } from '../game/levels';
import { easyVersion } from '../game/easyVersion';
import { latencyAfterRun } from '../game/progress';
import { hintName } from '../song/noteNames';
import { fingeringFor } from '../song/fingering';
import { applyShift, fitSong } from '../song/instruments';
import { transposedLabel } from './instrumentView';
import { bestKey, effectiveSong, playableKeys, rangeOf, totalShift, userShift } from '../song/transpose';
import { keyFacts } from '../song/keyFacts';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { LaneView, laneHue, type DrawState } from './lanes';
import { StaffView } from './staff';
import { isOn, currentInstrument } from '../features';
import { renderFingering } from './fingering';
import { keyboard } from './keyboard';
import { openPianoSetup } from './pianoSetup';
import { holdWakeLock } from './wakeLock';
import { renderEndScreen } from './endScreen';
import { saveRunEvidence } from './runEvidence';
import { starRow } from './stars';
import { buildTogetherPicker, keepTogetherOnce, startTogether } from './togetherPicker';
import { bothParts, buildHarmonyPanel, renderHarmonyScreen } from './harmonySetup';
import { renderLadderScreen } from './harmonyLadder';
import { recordPhrasePass, splitPhrases, phrasePlan } from '../game/phrases';
import { goalChart } from './goalChart';
import { optionsSheet } from './optionsSheet';
import { shareSong, shareIconButton } from './shareImport';
import { playHref, loopHref, phrasesHref, concertHref, type BarRange } from './router';
import { RunToneLog, statsShift, TempoSteps } from './toneModel';
import type { ToneFrame } from '../audio/tracker';
import type { Drill } from '../game/drills';
import { legendLook, levelLook, loopSong, LoopCounter, localIsoDate, practiceFeedback, PracticeClock, waitHint, ListenFlag, type LevelLook } from './playModel';

type Phase = 'idle' | 'listening' | 'starting' | 'running' | 'done';
import { LEAD_BEATS, barLength } from '../song/constants';
const LONG_PRESS_MS = 500;
const LEGEND_S = 3;
const FLUSH_S = 10;
const CLOSE_INK = '#a6abd6';
/** Notes per unit of a transition drill (the pair four times). */
const PAIR_UNIT = 8;

/** A drill run: the drill song in Practice, no grades stored, a link back to the source song at the end. */
export type DrillRun = { kind: Drill['kind']; sourceId: string; shift: number };

/**
 * Song screen: setup (level, mode, Listen, Start, "More" with tempo), then the lanes and staff while playing.
 * With `bars`, Practice loops that beat range until two clean passes. Returns cleanup.
 */
/** Set by a key change: the screen rebuilds, and the options sheet (where the key buttons are) stays open. */
let reopenSheet = false;
/** The key list in the sheet is a collapsed row. A key change keeps it expanded across the rebuild. */
let keyOpen = false;

export function renderPlayScreen(
  root: HTMLElement,
  store: Store,
  storedSong: Song,
  initialMode: Mode,
  bars?: BarRange,
  drill?: DrillRun,
  listened = false,
): () => void {
  const inst = currentInstrument(store);
  // Key shift first (stored per song id, progress is shared across keys), then the instrument octave fit.
  // A drill song is in the stored key already; its `shift` carries both parts (see `totalShift`).
  const songIn = drill ? storedSong : effectiveSong(store, storedSong);
  const keyFeature = isOn(store, 'transpose') && !drill;
  const keyShift = userShift(store, storedSong);
  const fit = drill ? { song: applyShift(songIn, drill.shift), shift: drill.shift } : fitSong(songIn, inst);
  let level: Level = store.getLevel(drill ? drill.sourceId : fit.song.id);
  // Easy folds very short notes away (a drill keeps its notes). Medium and Hard play the song whole.
  const easyFeature = isOn(store, 'easyVersion') && !drill;
  const easyAt = (song: Song) => easyVersion(song, LEVELS.easy.tempo);
  const easyFolds = easyFeature && easyAt(fit.song).folded > 0;
  const easy = easyFolds && level === 'easy' ? easyAt(fit.song) : null;
  const song = easy ? easy.song : fit.song;
  const loop = bars ? loopSong(song, bars) : null;
  const active = loop ?? song;
  let mode: Mode = loop || drill ? 'practice' : initialMode;
  const toneFeature = isOn(store, 'tone');
  let tempo = LEVELS[level].tempo;
  const staffFeature = isOn(store, 'staff');
  const legendFeature = isOn(store, 'legend');
  const waitGripFeature = isOn(store, 'waitGrip');
  let staffOn = store.getSettings().staff;
  let hardBlocks = true; // Hard only, this visit: the toggle hides the blocks instead of the staff.
  let phase: Phase = 'idle';

  // ---- DOM: setup
  const levelBtns = LEVEL_ORDER.map((l) => {
    const b = el('button', { type: 'button', class: 'seg', testid: `level-${l}`, text: en.levels[l] });
    b.addEventListener('click', () => setLevel(l));
    return b;
  });
  const chipText = transposedLabel(fit.shift, inst.id);
  const setKey = (k: number): void => {
    if (phase !== 'idle') return;
    store.setTranspose(storedSong.id, k);
    keyOpen = true;
    reopenSheet = true; // the rebuilt screen reopens the options sheet, where the key buttons are
    dispose();
    cleanupRef.current = renderPlayScreen(root, store, storedSong, mode, bars, drill);
  };
  const bestK = keyFeature ? bestKey(storedSong, rangeOf(inst)) : null;
  // Only keys whose fitted song lies inside the instrument range are offered, one button each.
  const offered = keyFeature ? playableKeys(storedSong, inst) : [0];
  const keyEntries = offered.map((k) => {
    const f = keyFacts(storedSong, k, inst);
    const b = el(
      'button',
      { type: 'button', class: 'key-pick', testid: `key-${k}`, 'aria-pressed': String(k === keyShift) },
      el('span', { class: 'key-pick-text', text: en.keyPick(f.name, f.range, f.halfThumb) }),
      k === bestK && el('span', { class: 'key-tag', text: en.keyBest, title: en.keyBestHint }),
    );
    b.addEventListener('click', () => setKey(k));
    return b;
  });
  // Collapsed to one row: the ~12 key buttons would fill the sheet. A key change reopens it expanded.
  const keyBox = keyFeature && el(
    'details',
    { class: 'key-details', testid: 'key-details', open: keyOpen },
    el('summary', {}, el('span', { class: 'tempo' },
      el('span', { text: en.keyHeading, style: 'font-weight:650' }),
      // A span, not an <output>: Chromium does not toggle a <details> when the click lands on an <output>.
      el('span', { class: 'tempo-out', testid: 'transpose-out', text: en.keyName(keyShift) }))),
    el('div', { class: 'key-list', role: 'group', 'aria-label': en.keyHeading }, ...keyEntries),
  );
  const modeBtn = (m: Mode, label: string): HTMLButtonElement => {
    const b = el('button', { type: 'button', class: 'seg', testid: `mode-${m}`, text: label });
    b.addEventListener('click', () => setMode(m));
    return b;
  };
  const bPractice = modeBtn('practice', en.practice);
  const bAlong = modeBtn('playalong', en.playalong);
  const modeInfo = el('p', { class: 'mode-info' });
  const togetherNote = el('p', { class: 'mode-info', testid: 'together-note', hidden: true });
  // March click: tagged songs only, Play along only, default off, remembered on this device.
  const clickFeature = isOn(store, 'marchDrills') && !!storedSong.tags?.includes('march') && !drill && !loop;
  let clickOn = store.getSettings().marchClick;
  const clickState = el('span', { text: clickOn ? en.marchClickOn : en.marchClickOff });
  const clickBtn = el('button', { type: 'button', class: 'march-click', testid: 'march-click', 'aria-pressed': String(clickOn) }, el('span', { text: en.marchClick }), clickState);
  clickBtn.addEventListener('click', () => {
    clickOn = !clickOn;
    store.setSettings({ marchClick: clickOn });
    clickBtn.setAttribute('aria-pressed', String(clickOn));
    clickState.textContent = clickOn ? en.marchClickOn : en.marchClickOff;
    showFollow();
  });
  const clickRow = el('div', { class: 'march-click-row', hidden: true }, clickBtn, el('p', { class: 'more-note', text: en.marchClickInfo }));
  // Follow me: Play along only. Drums and the march click are fixed in time, so they switch it off.
  const followFeature = isOn(store, 'followTempo') && !drill && !loop;
  let followOn = true;
  const followBox = el('input', { type: 'checkbox', id: 'follow-tempo', testid: 'follow-tempo', checked: true });
  followBox.checked = true;
  const followNote = el('p', { class: 'more-note' });
  const followRow = el('div', { class: 'follow-row', hidden: true }, el('label', { for: 'follow-tempo' }, followBox, el('span', { text: en.followMe })), followNote);
  const fixedTime = (): boolean => (clickFeature && clickOn) || drumsAudible(isOn(store, 'fifeDrum'), store.getSettings().drumVolume, store.getSettings().headphones);
  const showFollow = (): void => {
    const fixed = fixedTime();
    followBox.disabled = fixed;
    followBox.checked = followOn && !fixed;
    followNote.textContent = fixed ? en.followOffDrums : en.followMeInfo;
  };
  followBox.addEventListener('change', () => { followOn = followBox.checked; showFollow(); showTempo(); });
  // Play together: the picker is absent with the feature off, for drills and for loops.
  const modeRow = !loop && !drill ? el('div', { class: 'segmented', role: 'group', 'aria-label': en.mode }, bPractice, bAlong) : null;
  // Second harmony: a choice beside the modes, Play along only. Absent with the feature off, for drills and for loops.
  const harmonyFeature = isOn(store, 'secondHarmony') && !loop && !drill;
  const harmonyPanel = harmonyFeature ? buildHarmonyPanel(store) : null;
  let harmonyOn = false;
  let togetherSolo = true; // the picker calls back while it is built, before `togetherPicker` exists
  const harmonyBtn = harmonyFeature ? el('button', { type: 'button', class: 'btn ghost', testid: 'mode-harmony', 'aria-pressed': 'false', text: en.harmonyMode }) : null;
  const showHarmony = (): void => {
    if (!harmonyBtn || !harmonyPanel) return;
    const solo = togetherSolo;
    harmonyBtn.setAttribute('aria-pressed', String(harmonyOn));
    harmonyPanel.node.hidden = !harmonyOn;
    if (modeRow) modeRow.hidden = harmonyOn || !solo;
    modeInfo.hidden = harmonyOn || !solo;
    togetherNote.hidden = harmonyOn || solo;
    clickRow.hidden = harmonyOn || !solo || mode !== 'playalong';
    followRow.hidden = harmonyOn || !solo || mode !== 'playalong';
    harmonyBtn.hidden = !solo;
  };
  harmonyBtn?.addEventListener('click', () => { if (phase !== 'idle') return; harmonyOn = !harmonyOn; showHarmony(); });
  const togetherPicker = !loop && !drill
    ? buildTogetherPicker(
        store,
        (t) => {
          const solo = t === 'solo';
          if (modeRow) modeRow.hidden = !solo;
          modeInfo.hidden = !solo;
          togetherNote.textContent = en.togetherInfo[t] ?? '';
          togetherNote.hidden = solo;
          clickRow.hidden = !solo || mode !== 'playalong';
          followRow.hidden = !solo || mode !== 'playalong';
          togetherSolo = solo;
          if (!solo) harmonyOn = false;
          showHarmony();
        },
        () => {
          if (phase !== 'idle' || store.getSettings().instrument === inst.id) return;
          keepTogetherOnce();
          dispose();
          cleanupRef.current = renderPlayScreen(root, store, storedSong, mode, bars, drill);
        },
      )
    : null;
  const best = el('p', { class: 'best' });
  const tempoOut = el('output', { class: 'tempo-out' });
  const tempoIn = el('input', { type: 'range', min: RATE_MIN * 100, max: RATE_MAX * 100, step: 5, value: 100, id: 'tempo', 'aria-describedby': 'tempo-out' });
  tempoOut.id = 'tempo-out';
  /** The stored pace shows on the slider while it is untouched and Follow will start there. */
  const shownTempo = (): number => {
    const pace = mode === 'playalong' && followFeature && followOn && !fixedTime() && !tempoTouched ? store.getPace(song.id, level) : null;
    return pace ?? tempo;
  };
  const showTempo = (): void => {
    tempoIn.value = String(Math.round(shownTempo() * 100));
    tempoOut.textContent = `${tempoIn.value}%`;
  };
  let tempoTouched = false;
  tempoIn.addEventListener('input', () => {
    tempoTouched = true;
    tempo = Number(tempoIn.value) / 100;
    tempoOut.textContent = `${tempoIn.value}%`;
  });
  const latencyNote = el('p', { class: 'more-note' });
  const shareBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'song-share', text: en.shareSongRow });
  shareBtn.addEventListener('click', () => void shareSong(storedSong));
  const phrasesOn = isOn(store, 'phrases') && !drill && !loop && splitPhrases(storedSong).length >= 2;
  const optsSheet = optionsSheet(en.options, [
    togetherPicker?.node,
    harmonyBtn,
    harmonyPanel?.node,
    el('div', { class: 'tempo' }, el('label', { for: 'tempo', text: en.tempo }), tempoIn, tempoOut),
    clickFeature && clickRow,
    followFeature && followRow,
    keyBox,
    bestK === null && keyFeature && el('p', { class: 'more-note', text: en.keyNone }),
    isOn(store, 'goals') && goalChart(store, song.id),
    legendFeature && !inst.struck && el('p', { class: 'more-note', text: en.legendTip }),
    latencyNote,
    phrasesOn && el('a', { class: 'btn ghost', testid: 'song-phrases', href: phrasesHref(storedSong.id), text: en.phrasesLink }),
    !drill && !loop && shareBtn,
    isOn(store, 'concert') && !drill && !loop && el('a', { class: 'btn ghost concert-link', testid: 'concert-open', href: concertHref(storedSong.id), text: en.concertOpen }),
  ]);
  const optsBtn = el('button', { type: 'button', class: 'icon-btn song-options', testid: 'song-options', 'aria-label': en.optionsOpen, text: '\u22EF' });
  optsBtn.addEventListener('click', () => { if (phase === 'idle') optsSheet.open(); });
  const recorderChip = isOn(store, 'instruments') && inst.id !== 'soprano'
    ? el('span', { class: 'recorder-chip', testid: 'recorder-chip', text: en.instrumentNames[inst.id] ?? inst.id })
    : null;
  const listenBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'listen', text: en.listen });
  const startBtn = el('button', { type: 'button', class: 'btn primary', testid: 'start', text: en.start });
  const micError = el('p', { class: 'mic-error', testid: 'mic-error', role: 'alert', hidden: true });
  const setup = el(
    'div',
    { class: 'setup' },
    el('div', { class: 'segmented three', role: 'group', 'aria-label': en.level }, ...levelBtns),
    chipText && el('p', { class: 'transposed', testid: 'transposed', text: chipText }),
    drill
      ? el('p', { class: 'mode-info', testid: 'drill-info', text: en.drillInfo })
      : loop
        ? el('p', { class: 'mode-info', testid: 'loop-info', text: en.loopInfo })
        : modeRow,
    !loop && !drill && modeInfo,
    !loop && !drill && togetherNote,
    micError,
    el('div', { class: 'actions' }, listenBtn, startBtn),
  );

  // ---- DOM: header score, readout, stage
  const scoreOut = el('span', { class: 'hud-score', testid: 'score', 'aria-label': en.scoreLabel, text: '0' });
  const comboOut = el('span', { class: 'hud-combo', testid: 'combo', 'aria-label': en.comboLabel, text: '×1' });
  const hud = el('div', { class: 'hud', hidden: true }, scoreOut, comboOut);

  const nextName = el('span', { class: 'big-note' });
  const youName = el('span', { class: 'big-note you' });
  const hintText = el('p', { class: 'hint', 'aria-live': 'polite' });
  const waitLine = el('p', { class: 'wait-hint', testid: 'practice-wait', 'aria-live': 'polite' });
  const stopBtn = el('button', { type: 'button', class: 'btn ghost small', text: en.stop });
  const nextPair = el('div', { class: 'pair next' }, el('span', { class: 'cap', text: en.next }), nextName);
  const readout = el(
    'div',
    { class: 'readout', hidden: true },
    nextPair,
    el('div', { class: 'pair' }, el('span', { class: 'cap', text: en.you }), youName),
    stopBtn,
  );
  const canvas = el('canvas', { class: 'lanes', 'aria-hidden': 'true' });
  const staffCanvas = el('canvas', { class: 'staff', testid: 'staff', 'aria-hidden': 'true' });
  const staffBand = el('div', { class: 'staff-band' }, staffCanvas);
  const staffToggle = el('button', { type: 'button', class: 'chip', testid: 'staff-toggle' });
  const gradeLabel = el('div', { class: 'grade', testid: 'grade', 'aria-hidden': 'true', hidden: true });
  const stage = el('div', { class: 'stage' }, canvas, gradeLabel, hintText, staffFeature && staffToggle);
  // The piano's chart is a keyboard under the lanes, always there during a run: the player finds the key on it.
  const keys = inst.struck && legendFeature ? keyboard(Math.min(...active.notes.map((x) => x.midi)), Math.max(...active.notes.map((x) => x.midi))) : null;
  const fullLink = el('a', { class: 'btn primary', testid: 'loop-full', href: playHref(song.id, 'practice'), text: en.loopFull });
  // A loop over a step of the phrase plan offers the way back to that list.
  const phraseList = !!bars && !drill && isOn(store, 'phrases') ? phrasePlan(splitPhrases(storedSong)) : [];
  const inPlan = !!bars && phraseList.some((p) => Math.abs(p.fromBeat - bars.fromBeat) < 1e-9 && Math.abs(p.toBeat - bars.toBeat) < 1e-9);
  const loopDoneText = el('p', { class: 'loop-done-text', testid: 'loop-done-text', text: en.loopDone });
  const loopDone = el(
    'div',
    { class: 'loop-done', testid: 'loop-done', hidden: true },
    loopDoneText,
    inPlan && el('a', { class: 'btn primary', testid: 'loop-phrases', href: phrasesHref(song.id), text: en.phrasesBack }),
    inPlan ? el('a', { class: 'btn ghost', testid: 'loop-full', href: playHref(song.id, 'practice'), text: en.loopFull }) : fullLink,
  );
  const drillDone =
    drill &&
    el(
      'div',
      { class: 'loop-done', testid: 'drill-done', hidden: true },
      el('p', { class: 'loop-done-text', text: en.drillDone }),
      el('a', { class: 'btn primary', testid: 'drill-to-song', href: playHref(drill.sourceId, 'practice'), text: en.drillToSong }),
    );
  const screen = el(
    'section',
    { class: 'play' },
    el(
      'header',
      { class: 'topbar' },
      backLink(),
      el('div', { class: 'title-block' }, el('h1', { class: 'song-title', text: song.title }), recorderChip, best,
        easy && el('p', { class: 'transposed', testid: 'easy-version', title: en.easyVersionInfo(easy.folded), text: en.easyVersionChip })),
      hud,
      // Share sits top right, left of the options button (parent, 2026-12-02). Also in the sheet.
      !drill && !loop && shareIconButton(storedSong, 'song-share-top'),
      optsBtn,
    ),
    setup,
    loopDone,
    drillDone,
    readout,
    waitLine,
    stage,
    keys?.node,
  );
  root.replaceChildren(screen);
  /** The setup block and the options button go together: no option changes during a run. */
  function setSetupHidden(h: boolean): void {
    setup.hidden = h;
    optsBtn.disabled = h;
  }
  if (reopenSheet) {
    reopenSheet = false;
    keyOpen = false;
    optsSheet.open();
  }

  const view = new LaneView(canvas, active);
  const staffView = new StaffView(staffCanvas);
  const n = active.notes.length;
  const firstBeat = active.notes[0]?.beat ?? 0;
  const ro = new ResizeObserver(() => {
    view.resize();
    sizeLegend();
  });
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
    blocks: 'solid',
    cleanAt: toneFeature ? new Array(n).fill(0) : undefined,
  };
  let look: LevelLook = levelLook(level, staffOn, staffFeature);
  let mic: Mic | null = null;
  let unsub: (() => void) | null = null;
  let releaseWake: (() => void) | null = null;
  let synth: { stop(): void } | null = null;
  let practice: Practice | null = null;
  let along: PlayAlong | null = null;
  let songClock: SongClock | null = null;
  let followActive = false;
  let paceSum = 0;
  let paceN = 0;
  const listenFlag = new ListenFlag();
  // Listen on this song before an Easy rebuild still counts: the rebuilt screen keeps the flag.
  if (listened) listenFlag.press();
  const markListened = () => listenBtn.setAttribute('data-listened', String(listenFlag.value));
  markListened();
  let tracker: NoteTracker | null = null;
  let toneLog: RunToneLog | null = null;
  let steps: TempoSteps | null = null;
  let combo = new Combo();
  let score = 0;
  let latencyS = 0;
  const loopCount = new LoopCounter();
  let marchClick: { stop(): void } | null = null;
  let drums: { stop(): void } | null = null;
  let rimMask: DrumMask | null = null;
  let rimVolume = 0;
  /** True while the run has a drum mask. Its onsets are late, so the run does not calibrate latency. */
  let runMasked = false;
  let t0 = 0; // performance-clock seconds at beat 0 (play along / listen)
  let lastFrame = 0;
  let hintUntil = 0;
  // Practice wait hint: when the current note became current, and when the mic last heard a sound.
  let waitSince = 0;
  let waitIdx = 0;
  let lastSoundAt = 0;
  let gradeTimer = 0;
  let pressTimer = 0;
  let legendUntil = 0;
  let legendMidi: number | null = null;
  let legendEl: HTMLElement | null = null;
  const clock = new PracticeClock(FLUSH_S + 1); // practice seconds not yet added to the log
  let raf = 0;
  let finishAt = 0;
  let disposed = false;

  const now = (): number => performance.now() / 1000;
  const bps = (): number => (active.bpm * tempo) / 60;
  const label = (m: number | null): string =>
    m === null ? '–' : (view.labelFor(m) ?? hintName(m, active.keySig));

  function applyLook(): void {
    look = levelLook(level, level === 'hard' ? hardBlocks : staffOn, staffFeature);
    ds.blocks = look.blocks;
    if (look.staff > 0 && !staffBand.isConnected) stage.insertBefore(staffBand, gradeLabel);
    if (look.staff === 0 && staffBand.isConnected) staffBand.remove();
    // A backdrop so the staff reads over the blocks: none on Easy (blocks stay at 100%), most on Hard.
    staffBand.style.setProperty('--band', String(Math.max(0, (0.6 * (look.staff - 0.3)) / 0.7)));
    const pressed = level === 'hard' ? hardBlocks : staffOn;
    staffToggle.textContent = level === 'hard' ? en.blocksToggle : en.staffToggle;
    staffToggle.setAttribute('aria-pressed', String(pressed));
  }
  staffToggle.addEventListener('click', () => {
    if (level === 'hard') hardBlocks = !hardBlocks;
    else {
      staffOn = !staffOn;
      store.setSettings({ staff: staffOn });
    }
    applyLook();
  });

  function updateBest(): void {
    best.replaceChildren();
    if (mode === 'playalong') {
      const top = Math.max(0, ...store.getRuns(song.id, level).map((r) => r.stars));
      if (top > 0) best.append(en.best, starRow(top as 1 | 2 | 3, 'stars tiny'));
    } else {
      const p = store.getProgress(song.id, mode);
      if (p) best.append(en.best, starRow(p.best.stars, 'stars tiny'));
    }
    const m = Math.round(store.getMastery(song.id, level) * 100);
    if (m > 0) best.append(el('span', { class: 'mastery-tag', testid: 'song-mastery', text: en.mastery(m) }));
  }

  function setLevel(l: Level): void {
    if (phase !== 'idle') return;
    if (!drill) store.setLevel(song.id, l);
    // The notes differ between Easy and the other levels, so the screen is built again.
    if (easyFolds && (l === 'easy') !== (level === 'easy')) {
      const heard = listenFlag.value;
      dispose();
      cleanupRef.current = renderPlayScreen(root, store, storedSong, mode, bars, drill, heard);
      return;
    }
    level = l;
    tempo = LEVELS[l].tempo;
    tempoTouched = false;
    showTempo();
    levelBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(LEVEL_ORDER[i] === l)));
    applyLook();
    updateBest();
  }

  function setMode(m: Mode): void {
    if (phase !== 'idle') return;
    mode = m;
    // A drill keeps its own #/drill/ address.
    if (!drill) history.replaceState(null, '', bars && loop ? loopHref(song.id, bars.fromBeat, bars.toBeat) : playHref(song.id, m));
    bPractice.setAttribute('aria-pressed', String(m === 'practice'));
    bAlong.setAttribute('aria-pressed', String(m === 'playalong'));
    modeInfo.textContent = m === 'practice' ? en.practiceInfo : en.playalongInfo;
    const solo = (togetherPicker?.mode() ?? 'solo') === 'solo';
    clickRow.hidden = m !== 'playalong' || !solo || harmonyOn;
    followRow.hidden = m !== 'playalong' || !solo || harmonyOn;
    showFollow();
    showTempo();
    updateBest();
  }
  setLevel(level);
  setMode(mode);
  latencyNote.textContent = en.latency(Math.round(store.getSettings().latencyMs));

  // ---- fingering legend: Easy always, other levels for 3 s after a long press on "Next".
  nextPair.addEventListener('pointerdown', () => {
    clearTimeout(pressTimer);
    pressTimer = window.setTimeout(() => (legendUntil = now() + LEGEND_S), LONG_PRESS_MS);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
    nextPair.addEventListener(ev, () => clearTimeout(pressTimer));
  }
  nextPair.addEventListener('contextmenu', (e) => e.preventDefault());

  function showLegend(midi: number | null, lit = false): void {
    if (keys) return keys.show(midi, ds.played);
    legendEl?.classList.toggle('lit', lit);
    if (midi === legendMidi) return;
    legendMidi = midi;
    legendEl?.remove();
    legendEl = null;
    const f = midi === null ? null : fingeringFor(midi, inst);
    if (!f) return;
    // Drawn large and dimmed on the right of the lanes, from the top to the hit line.
    legendEl = el('span', { class: lit ? 'legend big lit' : 'legend big', testid: 'fingering', 'aria-hidden': 'true' }, renderFingering(f, legendHeight()));
    stage.append(legendEl);
  }

  /** The chart spans the lanes above the hit line; before the first draw, 80 % of the stage. */
  function legendHeight(): number {
    return Math.max(120, Math.round(view.hitY > 0 ? view.hitY : stage.clientHeight * 0.8));
  }

  let legendSized = 0;
  /** Follows the hit line: the stage grows after the run starts, and hitY is known only after a draw. */
  function sizeLegend(): void {
    const svg = legendEl?.querySelector('svg');
    if (!svg) return;
    const h = legendHeight();
    if (h === legendSized && svg.getAttribute('height') === String(h)) return;
    legendSized = h;
    svg.setAttribute('height', String(h));
    svg.setAttribute('width', (h / 3).toFixed(1));
  }

  // ---- judgement label above the hit line
  function popGrade(text: string, color: string): void {
    gradeLabel.textContent = text;
    gradeLabel.style.color = color;
    gradeLabel.style.top = `${Math.max(40, view.hitY - 64)}px`;
    gradeLabel.hidden = false;
    gradeLabel.classList.remove('pop');
    void gradeLabel.offsetWidth; // restart the animation
    gradeLabel.classList.add('pop');
    clearTimeout(gradeTimer);
    gradeTimer = window.setTimeout(() => (gradeLabel.hidden = true), 650);
  }

  function showScore(): void {
    scoreOut.textContent = score.toLocaleString('en-GB');
    comboOut.textContent = `×${combo.multiplier}`;
  }

  // ---- practice seconds (wall clock while a run listens)
  function flushSeconds(stop: boolean): void {
    const s = clock.take(now(), !stop);
    if (s > 0) store.addPracticeSeconds(localIsoDate(new Date()), s);
  }

  function resetNotes(): void {
    ds.status.fill('pending');
    ds.changedAt.fill(0);
    if (ds.cleanAt) {
      ds.cleanAt.fill(0);
      canvas.dataset.cleanCount = '0';
    }
    ds.current = 0;
    ds.marker = null;
    ds.played = null;
  }

  /** The click runs in the song's time: click beat i is song beat (firstBeat - LEAD_BEATS + i), the accent on each bar's beat 1. */
  function startClick(): void {
    const perBar = barLength(song.timeSig);
    const lead = t0 + (firstBeat - LEAD_BEATS) / bps() - now(); // seconds until click beat 0, the first lead-in beat
    const beats = Math.ceil(active.notes.reduce((m, x) => Math.max(m, x.beat + x.beats), 0) - firstBeat) + LEAD_BEATS + 1;
    const phase = (((firstBeat - LEAD_BEATS - song.pickupBeats) % perBar) + perBar) % perBar;
    marchClick = playMarchClick(active.bpm * tempo, beats, perBar, undefined, Math.max(0, lead), phase);
  }

  function stopMic(): void {
    unsub?.();
    unsub = null;
    mic?.close();
    mic = null;
  }

  function stopAll(): void {
    flushSeconds(true);
    stopMic();
    synth?.stop();
    synth = null;
    marchClick?.stop();
    marchClick = null;
    drums?.stop();
    drums = null;
    rimMask = null;
    rimVolume = 0;
    stopRimClicks();
    releaseWake?.();
    releaseWake = null;
    clearTimeout(pressTimer);
  }

  function toIdle(): void {
    stopAll();
    finishAt = 0;
    hintUntil = 0;
    phase = 'idle';
    practice = null;
    along = null;
    followActive = false;
    paceSum = 0;
    paceN = 0;
    loopCount.reset();
    resetNotes();
    ds.pos = firstBeat - 1;
    setSetupHidden(false);
    readout.hidden = true;
    hud.hidden = true;
    gradeLabel.hidden = true;
    hintText.textContent = '';
    listenBtn.textContent = en.listen;
    startBtn.disabled = false;
    screen.classList.remove('running');
    showLegend(null);
  }

  // ---- Listen: the microphone is never open while the synth plays.
  listenBtn.addEventListener('click', () => {
    if (phase === 'listening') return toIdle();
    if (phase !== 'idle') return;
    stopMic();
    resetNotes();
    phase = 'listening';
    listenFlag.press();
    markListened();
    listenBtn.textContent = en.stopListen;
    startBtn.disabled = true;
    const s = playSong(harmonyOn ? bothParts(fit.song, inst) : active, tempo, inst.writtenOffset);
    synth = s;
    t0 = now() + SYNTH_LEAD_S;
    void s.done.then(() => {
      if (synth === s && phase === 'listening') toIdle();
    });
  });

  // ---- Start
  startBtn.addEventListener('click', async () => {
    if (phase !== 'idle') return;
    const together = togetherPicker?.mode() ?? 'solo';
    if (together !== 'solo') return startTogether(root, store, fit.song, together, level, tempo, fit.shift);
    if (harmonyOn && harmonyPanel) {
      dispose();
      cleanupRef.current = harmonyPanel.step() > 0
        ? renderLadderScreen(root, store, fit.song, inst, level, tempo, harmonyPanel.output(), harmonyPanel.step())
        : renderHarmonyScreen(root, store, fit.song, inst, level, tempo, harmonyPanel.output());
      return;
    }
    // An untuned piano may read as the key beside the right one, so the four-key setup comes before the first run.
    if (inst.struck && store.getSettings().pianoCents === null) {
      return openPianoSetup(store, () => {
        dispose();
        cleanupRef.current = renderPlayScreen(root, store, storedSong, mode, bars, drill);
      });
    }
    phase = 'starting';
    startBtn.disabled = true;
    micError.hidden = true;
    try {
      mic = await openMic(inst);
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
    const tr = createTracker(inst);
    tracker = tr;
    toneLog = new RunToneLog(active.notes, statsShift(keyShift, fit.shift, !!drill));
    steps = drill?.kind === 'transition' ? new TempoSteps(PAIR_UNIT, tempo) : null;
    combo = new Combo();
    score = 0;
    const st = store.getSettings();
    const drumsOn = drumsAudible(isOn(store, 'fifeDrum'), st.drumVolume, st.headphones);
    const drumMask = drumsOn && !st.headphones ? new DrumMask() : null;
    runMasked = drumMask !== null;
    if (drumMask) mic.setMask(drumMask);
    if (mode === 'practice') {
      practice = new Practice(active);
      ds.pos = firstBeat - LEAD_BEATS;
      if (drumsOn) { rimMask = drumMask; rimVolume = st.drumVolume; prepareRimClicks(); }
    } else {
      const latencyMs = store.getSettings().latencyMs;
      latencyS = latencyMs / 1000;
      // The microphone delay is a wall-clock delay: it is removed from the wall time before the clock turns it into song time.
      along = new PlayAlong(active, tempo, { perfectMs: LEVELS[level].perfectMs, latencyMs: 0 });
      // Follow starts at the last average tempo on this song and level (the slider, once touched, overrides it).
      followActive = followFeature && followOn && !fixedTime();
      const startRate = followActive ? (tempoTouched ? tempo : store.getPace(song.id, level) ?? tempo) : tempo;
      songClock = new SongClock(active, tempo, startRate, followActive);
      paceSum = 0;
      paceN = 0;
      stage.dataset.tempo = String(Math.round(songClock.rate() * 100));
      t0 = now() + ((LEAD_BEATS - firstBeat) * 60) / (active.bpm * songClock.rate());
      if (clickFeature && clickOn) startClick();
      if (drumsOn) drums = startDrums({ song: active, tempo, startPerfS: t0, tier: () => combo.multiplier, volume: st.drumVolume, mask: drumMask });
      showScore();
    }
    phase = 'running';
    setSetupHidden(true);
    readout.hidden = false;
    hud.hidden = mode !== 'playalong';
    screen.classList.add('running');
    hintText.textContent = en.getReady;
    hintUntil = now() + 1.5;
    lastFrame = now();
    clock.start(now());
    waitSince = lastSoundAt = now();
    waitIdx = 0;
    unsub = mic.frames((f) => {
      if (!f.masked && f.db >= SILENCE_DB) lastSoundAt = now();
      const evs = tr.push(f);
      // The ended frames belong to the note before these events.
      noteEnded(tr.endedFrames());
      ds.played = tr.current();
      for (const e of evs) onEvent(e);
    });
  });

  stopBtn.addEventListener('click', toIdle);

  /** Tone of a note that just ended. A clean note gets a gold ring (tone feature on). */
  function noteEnded(frames: ToneFrame[]): void {
    if (frames.length === 0) return;
    const r = toneLog?.onEnded(frames);
    if (r?.clean && ds.cleanAt) {
      ds.cleanAt[r.index] = now();
      // DOM hook for e2e: the rings are canvas pixels.
      canvas.dataset.cleanCount = String(ds.cleanAt.filter((t) => t > 0).length);
    }
  }

  function onEvent(e: TrackEvent): void {
    let j: GradedJudgement | null = null;
    let st = 0;
    if (practice) j = practice.onEvent(e);
    else if (along && songClock) {
      // Judge before pulling: the clock moves toward the note only after the onset is graded.
      st = songClock.songTime(e.t - t0 - latencyS);
      j = along.onEvent(e, st);
      if (e.type === 'onset') {
        songClock.onOnset(e.midi, e.t - t0 - latencyS);
        paceSum += songClock.rate();
        paceN++;
      }
    }
    if (e.type === 'release') toneLog?.onRelease();
    if (!j) {
      if (e.type === 'onset') toneLog?.onWrong();
      return;
    }
    const t = now();
    // A hit, or (Play along) the right pitch 250–400 ms off, resolves the note.
    const resolved = j.kind === 'hit' || (!!along && j.kind === 'close' && j.played === j.expected);
    if (resolved) {
      const dtMs = along ? Math.round((st - along.noteTime(j.index)) * 1000) : null;
      toneLog?.onHit(j.index, j.grade, dtMs, j.firstTry, e.type === 'onset' && e.slur === true);
      const faster = steps?.onHit(j.index, j.firstTry) ?? null;
      if (faster !== null) {
        tempo = faster;
        hintText.textContent = en.drillFaster;
        hintUntil = t + 1.5;
      }
    } else toneLog?.onWrong();
    if (along) {
      score += j.points;
      if (resolved && j.grade) combo.hit(j.grade);
      showScore();
      // Misses and wrong notes get no label.
      if (j.grade) popGrade(en.grades[j.grade], j.grade === 'close' ? CLOSE_INK : `hsl(${laneHue(j.expected)}, 95%, 88%)`);
    }
    if (resolved) {
      if (practice && rimVolume > 0) playRimClick(rimVolume, rimMask);
      ds.status[j.index] = 'hit';
      ds.changedAt[j.index] = t;
      if (hintText.textContent !== en.drillFaster) {
        hintText.textContent = '';
        hintUntil = 0;
      }
    } else {
      const fb = practiceFeedback(j.kind === 'close' ? 'close' : 'wrong', j.expected, j.played);
      if (practice && fb.label) popGrade(fb.label, CLOSE_INK);
      ds.marker = { midi: j.played, at: t };
      hintText.textContent = inst.struck && j.played === j.expected + 12 ? en.hintOctaveHigh : inst.struck && j.played === j.expected - 12 ? en.hintOctaveLow : fb.hint;
      hintUntil = t + 1.8;
    }
  }

  /** Bar loop: a pass ended. Two clean passes in a row finish the loop, else it starts over. */
  function loopPass(): void {
    if (!practice) return;
    const r = practice.result();
    // A pass over exactly one phrase counts toward "phrase learned" (two clean passes in a row, kept across visits).
    const learnedNow = !!bars && !drill && isOn(store, 'phrases') && recordPhrasePass(store, storedSong, bars, r.firstTry === r.total);
    if (loopCount.pass(r.firstTry === r.total) === 'done') {
      stopAll();
      phase = 'done';
      readout.hidden = true;
      setSetupHidden(true);
      if (learnedNow) loopDoneText.textContent = en.phraseLearnedNow;
      loopDone.hidden = false;
      screen.classList.remove('running');
      showLegend(null);
      ds.current = -1;
      return;
    }
    practice = new Practice(active);
    waitSince = now();
    waitIdx = 0;
    resetNotes();
    ds.pos = firstBeat - LEAD_BEATS;
    hintText.textContent = r.firstTry === r.total ? en.loopClean : en.loopAgain;
    hintUntil = now() + 1.5;
  }

  function finish(): void {
    if (loop) return loopPass();
    const engine = practice ?? along;
    if (!engine) return;
    // The last note is still held: its frames so far are its tone.
    if (tracker) noteEnded(tracker.heldFrames());
    if (drill && drillDone) {
      stopAll();
      phase = 'done';
      readout.hidden = true;
      setSetupHidden(true);
      drillDone.hidden = false;
      screen.classList.remove('running');
      showLegend(null);
      ds.current = -1;
      return;
    }
    const result = engine.result();
    const rawSummary = along?.summary();
    // PlayAlong judged latency-corrected time. Learning needs the dts before that correction.
    const summary = rawSummary && { ...rawSummary, dts: rawSummary.dts.map((d) => d + latencyS * 1000) };
    const followed = mode === 'playalong' && followActive;
    const runT = runTempo(tempo, followed, paceSum, paceN);
    stopAll();
    // Evidence reads the song as played (key shift, fit, Easy fold), so `song`, never `fit.song` or `storedSong`.
    // A bar loop has fewer notes than the song and records nothing. The end screen shows a stamp only on the Path.
    // A piano run says nothing about breath or fingering, so it writes no note stats and no skill evidence.
    const stamps = toneLog && !inst.struck
      ? saveRunEvidence(store, {
        song, folded: !!easy, stats: toneLog.stats(mode), shift: statsShift(keyShift, fit.shift, !!drill),
        meta: { mode, level, tempo: runT, stars: result.stars, listened: listenFlag.value, date: localIsoDate(new Date()) },
      })
      : [];
    const tone = toneFeature && toneLog ? toneLog.samples() : undefined;
    const { improvedBy } = store.recordResult(song.id, mode, result);
    if (followed && paceN > 0 && !drill && !loop) store.setPace(song.id, level, paceSum / paceN);
    if (summary) store.setSettings({ latencyMs: latencyAfterRun(store.getSettings().latencyMs, summary.dts, runMasked || followed) });
    phase = 'idle';
    cancelAnimationFrame(raf);
    ro.disconnect();
    renderEndScreen(root, {
      song,
      mode,
      result,
      improvedBy,
      summary,
      level,
      tempo: runT,
      store,
      tone,
      stamps,
      onAgain: () => {
        dispose();
        cleanupRef.current = renderPlayScreen(root, store, storedSong, mode);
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
      const target = practice.done ? (active.notes[n - 1]?.beat ?? 0) + 2 : active.notes[practice.index]!.beat;
      ds.pos = Math.min(target, ds.pos + dt * bps());
      ds.current = practice.done ? -1 : practice.index;
      nextName.textContent = practice.done ? '✓' : label(active.notes[practice.index]!.midi);
      if (practice.done && !finishAt) finishAt = t + 0.9;
      if (practice.index !== waitIdx) {
        waitIdx = practice.index;
        waitSince = t;
      }
    } else if (phase === 'running' && along && songClock) {
      const wt = t - t0;
      songClock.tick(wt);
      const st = songClock.songTime(wt - latencyS);
      ds.pos = songClock.beats(wt);
      const tempoPct = String(Math.round(songClock.rate() * 100));
      if (stage.dataset.tempo !== tempoPct) stage.dataset.tempo = tempoPct;
      const missed = along.tick(st - 0.1);
      for (const i of missed) {
        ds.status[i] = 'missed';
        ds.changedAt[i] = t;
        combo.miss();
      }
      if (missed.length) showScore();
      let next = -1;
      for (let i = 0; i < n; i++) {
        if (ds.status[i] === 'pending' && along.noteTime(i) >= st - 0.35) {
          next = i;
          break;
        }
      }
      ds.current = next;
      nextName.textContent = next < 0 ? '✓' : label(active.notes[next]!.midi);
      if (along.done(st - 0.1) && !finishAt) finishAt = t + 0.9;
    } else if (phase === 'listening') {
      ds.pos = (t - t0) * bps();
      const sounding = active.notes.find((nt) => ds.pos >= nt.beat && ds.pos < nt.beat + nt.beats * 0.9);
      ds.played = sounding ? sounding.midi : null;
      ds.current = -1;
    }

    const waitMsg =
      phase === 'running' && practice && !practice.done
        ? waitHint(t - waitSince, t - lastSoundAt, label(active.notes[practice.index]!.midi))
        : null;
    if (waitLine.textContent !== (waitMsg ?? '')) waitLine.textContent = waitMsg ?? '';

    if (phase === 'running') {
      youName.textContent = label(ds.played);
      youName.style.color = ds.played === null ? '' : `hsl(${laneHue(ds.played)}, 80%, 68%)`;
      if (hintUntil && t > hintUntil) {
        hintText.textContent = '';
        hintUntil = 0;
      }
      const grip = legendLook({
        legend: legendFeature, waitGrip: waitGripFeature, practice: !!practice && !practice.done,
        levelLegend: LEVELS[level].legend, pressed: t < legendUntil,
      });
      showLegend(grip !== 'off' && ds.current >= 0 ? active.notes[ds.current]!.midi : null, grip === 'lit');
      sizeLegend();
      if (clock.elapsed(t) > FLUSH_S) flushSeconds(false);
    }

    view.draw(ds);
    if (staffBand.isConnected) staffView.draw(active, ds.pos, ds.current, look.staff, t);
    if (finishAt && t >= finishAt) {
      finishAt = 0;
      finish();
      if (phase !== 'running') return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // A hidden tab pauses the practice clock, so time in another app is not practice.
  function onVisibility(): void {
    if (phase !== 'running') return;
    if (document.hidden) flushSeconds(true);
    else clock.start(now());
  }
  document.addEventListener('visibilitychange', onVisibility);

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    listenFlag.reset();
    cancelAnimationFrame(raf);
    ro.disconnect();
    stopAll();
    clearTimeout(gradeTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    optsSheet.close();
  }
  const cleanupRef = { current: dispose as () => void };
  return () => cleanupRef.current();
}
