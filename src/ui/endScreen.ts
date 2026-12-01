import type { Mode, Result, Song } from '../song/types';
import { en } from '../i18n/en';
import { el } from './dom';
import { starRow } from './stars';
import { hardestBars, type RunSummary } from '../game/grading';
import { LEVELS, type Level } from '../game/levels';
import { drawTheme, THEMES, weekStart, type Run } from '../game/progress';
import type { Store } from '../storage/store';
import { isOn, currentInstrument } from '../features';
import { totalShift } from '../song/transpose';
import { endView, themeDrawDue, endDrill } from './endModel';
import { localIsoDate } from './playModel';
import { drillHref, loopHref } from './router';
import { toneTip, type ToneSample } from '../game/tone';
import { pickWeakness } from '../game/weakness';
import { makeDrill } from '../game/drills';
import { tonePct } from './toneModel';

export function renderEndScreen(
  root: HTMLElement,
  o: {
    song: Song; mode: Mode; result: Result; improvedBy: number; onAgain(): void;
    /** Play along only. */
    summary?: RunSummary; level?: Level; tempo?: number;
    store?: Store; rand?: () => number;
    /** Tone of the notes of this run; undefined when tone feedback is off. */
    tone?: ToneSample[];
    /** Stations stamped by this run. */
    stamps?: number[];
  },
): void {
  const { result } = o;
  const again = el('button', { class: 'btn primary', type: 'button', text: en.playAgain });
  again.addEventListener('click', o.onAgain);
  const along = o.mode === 'playalong' && o.summary && o.level && o.tempo !== undefined && o.store;
  const extra = along ? alongPanel(o as Required<Pick<typeof o, 'summary' | 'level' | 'tempo' | 'store'>> & typeof o) : [];

  root.replaceChildren(
    el(
      'section',
      { class: 'end' },
      el('p', { class: 'end-song', text: o.song.title }),
      el('p', { class: 'end-mode', text: o.mode === 'practice' ? en.practice : en.playalong }),
      el(
        'div',
        { class: 'end-stars', role: 'img', 'aria-label': en.starsLabel(result.stars) },
        starRow(result.stars, 'stars big'),
        el('span', { class: 'visually-hidden', testid: 'stars', text: String(result.stars) }),
      ),
      el('h1', { class: 'end-cheer', text: en.cheer[result.stars] }),
      o.improvedBy > 0 && el('p', { class: 'end-improved', testid: 'improved', text: en.improved(o.improvedBy) }),
      // Practice: no raw score here, a lower count than last time must never appear.
      !along && result.streak > 0 &&
        el('dl', { class: 'end-facts' }, el('div', {}, el('dt', { text: en.factStreak }), el('dd', { text: en.inARow(result.streak) }))),
      ...tonePanel(o.tone),
      ...extra,
      ...stampPanel(o.stamps),
      o.store && drillOffer(o.store, o.song),
      el('div', { class: 'end-spacer' }),
      el('div', { class: 'end-actions' }, again, el('a', { class: 'btn ghost', href: '#/', text: en.toSongs })),
    ),
  );
}

function alongPanel(o: {
  song: Song; summary: RunSummary; level: Level; tempo: number; store: Store; rand?: () => number; onAgain(): void;
}): (HTMLElement | false)[] {
  const { song, summary, level, tempo, store } = o;
  const today = localIsoDate(new Date());
  const run: Run = {
    score: summary.score, stars: summary.stars, date: today,
    perfect: summary.grades.filter((g) => g === 'perfect').length,
    great: summary.grades.filter((g) => g === 'great').length,
    good: summary.grades.filter((g) => g === 'good').length,
    tempo,
  };
  const { rank, masteryRose } = store.recordRun(song.id, level, run, summary.mastery, LEVELS[level].tempo);
  const v = endView({ level, tempo, stars: summary.stars, rank, masteryRose, offerShown: (l) => store.offerShown(song.id, l) });
  const runs = store.getRuns(song.id, level);
  const mastery = Math.round(store.getMastery(song.id, level) * 100);

  const facts = el(
    'dl',
    { class: 'end-facts' },
    el('div', {}, el('dt', { text: en.endScore }), el('dd', { testid: 'end-score', text: summary.score.toLocaleString('en-GB') })),
    el('div', {}, el('dt', { text: en.endCombo }), el('dd', { testid: 'end-combo', text: `×${summary.bestCombo}` })),
  );

  const board =
    isOn(store, 'leaderboard') &&
    runs.length > 0 &&
    el(
      'div',
      { class: 'end-board', testid: 'leaderboard' },
      el('h2', { text: en.leaderboard }),
      v.record && el('p', { class: 'end-record', text: en.newRecord }),
      el(
        'ol',
        {},
        ...runs.map((r, i) =>
          el(
            'li',
            { class: v.newRank === i + 1 ? 'lb-row is-new' : 'lb-row', testid: 'lb-row' },
            el('span', { class: 'lb-rank', text: String(i + 1) }),
            el('span', { class: 'lb-score', text: r.score.toLocaleString('en-GB') }),
            starRow(r.stars, 'stars'),
            el('span', { class: 'lb-date', text: r.date }),
          ),
        ),
      ),
    );

  const masteryEl = el(
    'p',
    { class: 'end-mastery', testid: 'mastery' },
    mastery > 0 && en.mastery(mastery),
    v.masteryGain !== null && el('span', { class: 'end-gain', text: ` ${en.masteryGain(v.masteryGain)}` }),
  );

  let offer: HTMLElement | false = false;
  if (v.offer) {
    const next = v.offer;
    store.markOffer(song.id, next);
    const b = el('button', { class: 'btn primary', type: 'button', testid: 'offer-next', text: en.readyFor(en.readyNames[next] ?? en.levels[next]) });
    b.addEventListener('click', () => {
      store.setLevel(song.id, next);
      o.onAgain();
    });
    offer = b;
  }

  const bars = hardestBars(song, summary.grades);
  const loop = el('a', { class: 'btn ghost', testid: 'loop-hardest', href: loopHref(song.id, bars.fromBeat, bars.toBeat), text: en.loopHardest });

  let theme: HTMLElement | false = false;
  const wk = weekStart(today);
  const secs = store.getPracticeSeconds();
  const goal = store.getSettings().goal;
  if (isOn(store, 'themes') && !v.slow && themeDrawDue(secs, goal, today)) {
    const won = drawTheme(store.getThemes(), THEMES, o.rand ?? Math.random, store.getLastThemeUnlockWeek() === wk);
    if (won) {
      store.unlockTheme(won);
      store.setLastThemeUnlockWeek(wk);
      theme = el('p', { class: 'end-theme', testid: 'theme-unlocked', text: en.themeUnlocked });
    }
  }

  return [
    facts,
    v.slow && el('p', { class: 'end-slow', testid: 'slow-tempo' }, en.slowTempo, el('span', { class: 'end-slow-note', text: ` ${en.slowTempoNote}` })),
    board,
    masteryEl,
    theme,
    offer,
    loop,
  ];
}

/** "Station N stamp" for each station this run finished. */
function stampPanel(stamps: number[] | undefined): HTMLElement[] {
  return (stamps ?? []).map((n) =>
    el('div', { class: 'end-stamp', testid: 'stamp-new' }, el('strong', { text: en.stampNew(n) }), el('span', { text: en.stampNewText })));
}

/** "Tone: N % clean" and one calm tip for the most common problem. Nothing without measured notes. */
function tonePanel(samples: ToneSample[] | undefined): (HTMLElement | false)[] {
  const pct = samples ? tonePct(samples) : null;
  if (!samples || pct === null) return [];
  const tip = toneTip(samples);
  return [
    el('p', { class: 'end-tone', testid: 'tone-line' }, el('span', { class: 'end-tone-dot', 'aria-hidden': 'true' }), en.toneLine(pct)),
    tip !== null && el('p', { class: 'end-tip', testid: 'tone-tip', text: en.toneTips[tip] }),
  ];
}

/** One drill for the weakest spot over the last runs, when there is enough evidence (drills feature on). */
function drillOffer(store: Store, song: Song): HTMLElement | false {
  const d = endDrill(store, song.id);
  if (!d) return false;
  return el('a', { class: 'btn ghost drill-offer', testid: 'drill-offer', href: drillHref(song.id), text: en.drillOffer(d.title) });
}
