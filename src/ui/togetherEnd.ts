import type { Song } from '../song/types';
import type { Player } from '../storage/store';
import type { RunSummary } from '../game/playalong';
import { en } from '../i18n/en';
import { el } from './dom';
import { starRow } from './stars';
import type { Together } from './togetherLayout';

/**
 * End screen of a together run: one block per player in list order, each with their own stars. Team: one
 * block labelled "Team". No score, no rank and no ordering by result.
 */
export function renderTogetherEnd(
  root: HTMLElement,
  o: { song: Song; together: Exclude<Together, 'solo'>; players: Player[]; summaries: RunSummary[]; onAgain(): void },
): void {
  const again = el('button', { class: 'btn primary', type: 'button', testid: 'together-again', text: en.playAgain });
  again.addEventListener('click', o.onAgain);
  const block = (label: string, hue: number | null, initial: string, stars: 1 | 2 | 3, testid: string): HTMLElement =>
    el('div', { class: 'tg-end-block', role: 'img', 'aria-label': `${label}: ${en.starsLabel(stars)}` },
      el('span', { class: 'tg-dot big', style: hue === null ? undefined : `background:hsl(${hue},75%,62%)`, text: initial }),
      el('span', { class: 'tg-end-name', text: label }),
      starRow(stars, 'stars big'),
      el('span', { class: 'visually-hidden', testid, text: String(stars) }));
  const blocks = o.together === 'team'
    ? [block(en.team, null, '', o.summaries[0]!.stars, 'team-stars')]
    : o.summaries.map((s, i) => block(o.players[i]!.initial, o.players[i]!.hue, o.players[i]!.initial, s.stars, `player-stars-${i}`));
  root.replaceChildren(
    el('section', { class: 'end together-end' },
      el('p', { class: 'end-song', text: o.song.title }),
      el('p', { class: 'end-mode', text: o.together === 'team' ? en.togetherTeam : o.together === 'duet' ? en.togetherDuet : en.togetherTurns }),
      el('div', { class: 'tg-end-blocks' }, ...blocks),
      el('div', { class: 'end-spacer' }),
      el('div', { class: 'end-actions' }, again, el('a', { class: 'btn ghost', href: '#/', text: en.toSongs }))));
}
