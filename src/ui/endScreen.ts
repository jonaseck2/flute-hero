import type { Mode, Result, Song } from '../song/types';
import { sv } from '../i18n/sv';
import { el } from './dom';
import { starRow } from './stars';
import type { RunSummary } from '../game/grading';
import type { Level } from '../game/levels';

export function renderEndScreen(
  root: HTMLElement,
  o: {
    song: Song; mode: Mode; result: Result; improvedBy: number; onAgain(): void;
    /** Play along only. Task 8 shows the score, leaderboard and mastery from these. */
    summary?: RunSummary; level?: Level; tempo?: number;
  },
): void {
  const { result } = o;
  const again = el('button', { class: 'btn primary', type: 'button', text: sv.playAgain });
  again.addEventListener('click', o.onAgain);
  root.replaceChildren(
    el(
      'section',
      { class: 'end' },
      el('p', { class: 'end-song', text: o.song.title }),
      el('p', { class: 'end-mode', text: o.mode === 'practice' ? sv.practice : sv.playalong }),
      el(
        'div',
        { class: 'end-stars', role: 'img', 'aria-label': sv.starsLabel(result.stars) },
        starRow(result.stars, 'stars big'),
        el('span', { class: 'visually-hidden', testid: 'stars', text: String(result.stars) }),
      ),
      el('h1', { class: 'end-cheer', text: sv.cheer[result.stars] }),
      o.improvedBy > 0 && el('p', { class: 'end-improved', testid: 'improved', text: sv.improved(o.improvedBy) }),
      // The spec shows no raw score here: a lower count than last time must never appear.
      result.streak > 0 &&
        el('dl', { class: 'end-facts' }, el('div', {}, el('dt', { text: sv.factStreak }), el('dd', { text: sv.inARow(result.streak) }))),
      el('div', { class: 'end-spacer' }),
      el('div', { class: 'end-actions' }, again, el('a', { class: 'btn ghost', href: '#/', text: sv.toSongs })),
    ),
  );
}
