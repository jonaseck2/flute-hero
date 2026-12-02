import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { laneHue } from './lanes';
import { playHref, entryHref, drillHref } from './router';
import { starRow } from './stars';
import { shareSong } from './shareImport';
import { LIBRARY } from '../library/songs';
import { weekProgress } from '../game/progress';
import { bestMastery, weekRingView } from './listModel';
import { isOn } from '../features';
import { quickDrillSong } from '../game/quickDrill';
import { openSettingsSheet } from './settingsSheet';
import { localIsoDate } from './playModel';
import { MILESTONES, milestones, nextGoalStep, stepsReached } from '../game/goals';
import { MAX_GOALS } from '../storage/store';
import { homeView } from './pathModel';
import { pathBody } from './pathScreen';
import { exploreBody } from './exploreScreen';

/** The notes a song uses, as a row of lane-coloured ticks ordered by pitch. */
export function noteStrip(song: Song): HTMLElement {
  const lanes = [...new Set(song.notes.map((n) => n.midi))].sort((a, b) => a - b);
  const strip = el('span', { class: 'strip', 'aria-hidden': 'true' });
  const lo = lanes[0] ?? 60;
  const hi = lanes[lanes.length - 1] ?? 60;
  for (const m of lanes) {
    const tick = el('i');
    tick.style.background = `hsl(${laneHue(m)}, 80%, 64%)`;
    tick.style.height = `${8 + (hi > lo ? ((m - lo) / (hi - lo)) * 14 : 7)}px`;
    strip.append(tick);
  }
  return strip;
}

function shareBtn(song: Song): HTMLElement {
  const b = el('button', { type: 'button', class: 'share-btn', testid: `share-${song.id}`, 'aria-label': en.shareLabel(song.title) });
  b.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.addEventListener('click', () => void shareSong(song));
  return b;
}

/** Edit for a saved song: an icon the size of share, so the row stays one line and the title keeps its room. */
function editBtn(song: Song): HTMLElement {
  const a = el('a', { class: 'share-btn edit-btn', href: entryHref(song.id), testid: `edit-${song.id}`, 'aria-label': `${en.entryEditTitle}: ${song.title}` });
  a.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18l-4 1zM14 7l3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return a;
}

function masteryBar(song: Song, store: Store): HTMLElement | null {
  const m = bestMastery(store, song.id);
  if (!m) return null;
  const pct = Math.round(m.value * 100);
  const letter = en.levelLetters[m.level] ?? '';
  const fill = el('i');
  fill.style.width = `${pct}%`;
  return el('span', { class: 'mastery-bar', testid: `mastery-${song.id}`, role: 'img', 'aria-label': en.masteryLabel(en.levels[m.level] ?? letter, pct) },
    el('b', { text: letter, 'aria-hidden': 'true' }), el('span', { class: 'track', 'aria-hidden': 'true' }, fill));
}

function weekRing(store: Store): HTMLElement | null {
  const goal = store.getSettings().goal;
  const p = weekProgress(store.getPracticeSeconds(), goal, localIsoDate(new Date()));
  const v = weekRingView(p.daysDone, p.complete, goal.days);
  if (!v) return null;
  const r = 11, c = 2 * Math.PI * r;
  const ring = el('span', { class: 'week', testid: 'week-ring' });
  ring.innerHTML = `<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="${r}" class="ring-bg"/><circle cx="14" cy="14" r="${r}" class="ring-fg" stroke-dasharray="${(c * v.done) / v.total} ${c}" transform="rotate(-90 14 14)"/></svg>`;
  ring.append(el('span', { text: en.weekRing(v.done, v.total) }));
  return v.complete ? el('span', { class: 'week-wrap' }, ring, el('span', { class: 'week-done', testid: 'week-done', text: en.weekDone })) : ring;
}

function settingsBtn(store: Store, root: HTMLElement): HTMLElement {
  const b = el('button', { type: 'button', class: 'icon-btn', testid: 'settings', 'aria-label': en.settings });
  b.innerHTML =
    // A cog (8 teeth), not a sun: the parent read the old rays icon as dark mode.
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M20.01 10.24 L22.40 10.56 L22.40 13.44 L20.01 13.76 L18.91 16.42 L20.37 18.34 L18.34 20.37 L16.42 18.91 L13.76 20.01 L13.44 22.40 L10.56 22.40 L10.24 20.01 L7.58 18.91 L5.66 20.37 L3.63 18.34 L5.09 16.42 L3.99 13.76 L1.60 13.44 L1.60 10.56 L3.99 10.24 L5.09 7.58 L3.63 5.66 L5.66 3.63 L7.58 5.09 L10.24 3.99 L10.56 1.60 L13.44 1.60 L13.76 3.99 L16.42 5.09 L18.34 3.63 L20.37 5.66 L18.91 7.58Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  b.addEventListener('click', () => openSettingsSheet(store, () => renderSongList(root, store)));
  return b;
}

function pinBtn(song: Song, store: Store, root: HTMLElement): HTMLElement {
  const goals = store.getGoals();
  const pinned = goals.includes(song.id);
  const b = el('button', {
    type: 'button', class: pinned ? 'pin-btn is-pinned' : 'pin-btn', testid: `goal-pin-${song.id}`,
    'aria-pressed': pinned ? 'true' : 'false', 'aria-label': pinned ? en.goalUnpin(song.title) : en.goalPin(song.title),
    disabled: !pinned && goals.length >= MAX_GOALS,
  });
  b.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" fill="' + (pinned ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  b.addEventListener('click', () => {
    store.setGoals(pinned ? goals.filter((g) => g !== song.id) : [...goals, song.id]);
    renderSongList(root, store);
  });
  return b;
}

/** Five dots, one per step of the goal ladder. Filled dots are steps reached. */
function goalLadder(song: Song, store: Store): HTMLElement {
  const m = milestones(store, song.id);
  const n = stepsReached(m);
  const dots = MILESTONES.map((k) => el('i', { class: m[k] ? 'dot on' : 'dot', title: en.milestoneNames[k] ?? k }));
  return el('span', { class: 'goal-ladder', testid: `goal-ladder-${song.id}`, role: 'img', 'aria-label': en.goalLadderLabel(song.title, n) }, ...dots);
}

function nextStepLine(store: Store, songs: Song[]): HTMLElement | null {
  const next = nextGoalStep(store);
  const song = next && songs.find((s) => s.id === next.songId);
  if (!next || !song) return null;
  return el('p', { class: 'next-goal', testid: 'next-goal-step', text: en.nextGoalStep(en.milestoneNames[next.milestone] ?? next.milestone, song.title) });
}

/** Quick drill: the first row of the list, shaped like a song row. Its subtitle names the song it drills. */
function quickDrillRow(store: Store): HTMLElement | null {
  const id = quickDrillSong(store);
  const song = id === null ? undefined : store.listSongs().find((s) => s.id === id);
  if (id === null || !song) return null;
  return el('ul', { class: 'songs quick-drill-list' }, el('li', { class: 'song-row' },
    el('a', { class: 'song', href: drillHref(id), testid: 'quick-drill' },
      el('span', { class: 'song-main' },
        el('span', { class: 'song-name', text: en.quickDrill }),
        el('span', { class: 'song-meta', text: en.quickDrillFrom(song.title) })))));
}

function row(song: Song, store: Store, root: HTMLElement, editable = false): HTMLElement {
  const goalsOn = isOn(store, 'goals');
  const isGoal = goalsOn && store.getGoals().includes(song.id);
  const bestStars = Math.max(
    store.getProgress(song.id, 'practice')?.best.stars ?? 0,
    store.getProgress(song.id, 'playalong')?.best.stars ?? 0,
  );
  const [num, den] = song.timeSig;
  return el(
    'li',
    { class: 'song-row' },
    el(
      'a',
      { class: 'song', href: playHref(song.id), testid: `song-${song.id}` },
      el(
        'span',
        { class: 'song-main' },
        el('span', { class: 'song-name', text: song.title }),
        // The note strip sits on the meta line, so a row stays one title line tall on a phone.
        el('span', { class: 'song-sub' }, el('span', { class: 'song-meta', text: `${num}/${den}   ${en.notes(song.notes.length)}` }), noteStrip(song),
          starRow(bestStars, 'stars tiny')), // 3 outline stars until the first run (parent, 2026-12-02)
        masteryBar(song, store),
        isGoal && goalLadder(song, store),
      ),
    ),
    editable && editBtn(song),
    shareBtn(song),
    goalsOn && pinBtn(song, store, root),
  );
}

/** Which home tab a persona device shows. Reset by a reload; the persona view is the default. */
let homeTab: 'persona' | 'songs' = 'persona';

/** Home: the plain list, or for Path and Explorer a tab row with that view or the song list below it. */
export function renderSongList(root: HTMLElement, store: Store): void {
  const view = homeView(isOn(store, 'progression'), store.getSettings().persona);
  if (view === 'plain') return renderPlainList(root, store);
  const tab = (id: 'persona' | 'songs', label: string, testid: string): HTMLElement => {
    const b = el('button', { type: 'button', role: 'tab', class: 'home-tab', testid, 'aria-selected': String(homeTab === id), text: label });
    b.addEventListener('click', () => {
      homeTab = id;
      renderSongList(root, store);
    });
    return b;
  };
  const tabs = el('div', { class: 'home-tabs', role: 'tablist' },
    tab('persona', view === 'path' ? en.tabPath : en.tabExplorer, 'tab-home'), tab('songs', en.tabSongs, 'tab-songs'));
  if (homeTab === 'songs') return renderPlainList(root, store, tabs);
  root.replaceChildren(
    el('section', { class: 'list' },
      el('header', { class: 'list-head' },
        el('h1', { class: 'brand', text: en.appName }),
        settingsBtn(store, root)),
      el('div', { class: 'head-actions' }, scanBtn(store), el('a', { class: 'btn primary small', href: '#/record', testid: 'record', text: en.record })),
      tabs,
      view === 'path' ? pathBody(store) : exploreBody(store)),
  );
}

/** Scanning a sheet is common, so it sits on the home screen (it opens the editor's scan-only sheet). */
const scanBtn = (store: Store): HTMLElement | false =>
  isOn(store, 'songEntry') && isOn(store, 'sheetScan') && el('a', { class: 'btn ghost small', href: '#/scan', testid: 'home-scan', text: en.scan });

function renderPlainList(root: HTMLElement, store: Store, tabs?: HTMLElement): void {
  const songs = store.listSongs();
  // "My songs" holds every saved song, including recordings adopted from the library.
  const builtIn = new Set(LIBRARY.map((s) => s.id));
  // Goal songs come first and only there, so each song shows once.
  const goalIds = isOn(store, 'goals') ? store.getGoals() : [];
  const goalSongs = goalIds.map((id) => songs.find((s) => s.id === id)).filter((s): s is Song => !!s);
  const rest = songs.filter((s) => !goalIds.includes(s.id));
  const mine = rest.filter((s) => !builtIn.has(s.id));
  const lib = rest.filter((s) => builtIn.has(s.id));
  root.replaceChildren(
    el(
      'section',
      { class: 'list' },
      el(
        'header',
        { class: 'list-head' },
        el('h1', { class: 'brand', text: en.appName }),
        settingsBtn(store, root),
      ),
      // Actions on their own row, left-aligned; the settings wheel stays at the right of the title (parent, 2026-12-02).
      el('div', { class: 'head-actions' },
        isOn(store, 'songEntry') && el('a', { class: 'btn ghost small', href: entryHref(), testid: 'new-song', text: en.newSong }),
        scanBtn(store),
        el('a', { class: 'btn primary small', href: '#/record', testid: 'record', text: en.record })),
      tabs,
      isOn(store, 'weeklyGoal') && weekRing(store),
      goalSongs.length > 0 && nextStepLine(store, songs),
      quickDrillRow(store),
      !store.persistent && el('p', { class: 'notice', role: 'status', text: en.notPersistent }),
      goalSongs.length > 0 && el('h2', { text: en.goalsHeading }),
      goalSongs.length > 0 && el('ul', { class: 'songs goal-songs' }, ...goalSongs.map((s) => row(s, store, root, isOn(store, 'songEntry') && !builtIn.has(s.id)))),
      goalSongs.length >= MAX_GOALS && el('p', { class: 'notice', text: en.goalsFull }),
      mine.length > 0 && el('h2', { text: en.mySongs }),
      mine.length > 0 && el('ul', { class: 'songs' }, ...mine.map((s) => row(s, store, root, isOn(store, 'songEntry')))),
      el('h2', { text: en.library }),
      el('ul', { class: 'songs' }, ...lib.map((s) => row(s, store, root))),
    ),
  );
}

export function renderPlaceholder(root: HTMLElement, title: string, text: string): void {
  root.replaceChildren(
    el(
      'section',
      { class: 'placeholder' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: title })),
      el('p', { class: 'notice', text }),
    ),
  );
}
