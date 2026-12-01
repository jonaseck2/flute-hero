import type { Store } from '../storage/store';
import { pickCards, type Card } from '../progress/cards';
import { SKILLS } from '../progress/skills';
import { LIBRARY } from '../library/songs';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { earHref, placementHref, playHref } from './router';

/**
 * `#/explore` (and the Explorer home): the placement check (until it has run) and up to three challenge cards. "Not now" adds the card's node to
 * `ignored` and the next gap takes its place. The Ear button is always there. Returns cleanup.
 */
export function exploreBody(store: Store): HTMLElement {
  const list = el('div', { class: 'explore-body' });

  function cardEl(c: Card): HTMLElement {
    const label = SKILLS.find((s) => s.id === c.node)?.label ?? c.node;
    const isEar = c.node === 'E1';
    const isSight = c.node === 'E2';
    const buttons: HTMLElement[] = [];
    if (isSight && c.drill.song) {
      buttons.push(el('a', { class: 'btn primary link-btn', href: playHref(c.drill.song.id, 'playalong'), testid: `card-play-${c.node}`, text: en.cardSight }));
    } else if (!isEar && c.drill.song) {
      buttons.push(el('a', { class: 'btn primary link-btn', href: playHref(c.drill.song.id, 'practice'), testid: `card-play-${c.node}`, text: en.cardDrill }));
    }
    if (c.song) {
      buttons.push(el('a', { class: 'btn ghost link-btn', href: playHref(c.song.id, 'playalong'), testid: `card-song-${c.node}`, text: en.cardSong(c.song.title) }));
    }
    if (isEar) buttons.push(el('a', { class: 'btn primary link-btn', href: earHref(), testid: 'card-ear', text: en.cardEar }));
    else {
      const ignore = el('button', { class: 'btn quiet', type: 'button', testid: `card-ignore-${c.node}`, text: en.cardIgnore });
      ignore.addEventListener('click', () => {
        store.updateProgression((p) => {
          if (!p.ignored.includes(c.node)) p.ignored.push(c.node);
        });
        paint();
      });
      buttons.push(ignore);
    }
    return el(
      'article',
      { class: 'xcard', testid: `card-${c.node}` },
      el('h2', { text: isEar ? en.cardEarTitle : isSight ? en.cardSight : c.drill.title }),
      el('p', { text: isEar ? en.cardEarText : isSight ? en.cardSightText : en.cardSkill(label) }),
      ...buttons,
    );
  }

  function paint(): void {
    const p = store.getProgression();
    const place = p.placed
      ? null
      : el('a', { class: 'btn primary link-btn', href: placementHref(), testid: 'explore-place', text: en.explorePlace });
    const cards = pickCards(p, LIBRARY).map(cardEl);
    const ear = cards.length === 1 && cards[0]!.dataset.testid === 'card-E1'
      ? null
      : el('a', { class: 'btn ghost', href: earHref(), testid: 'explore-ear', text: en.cardEar });
    list.replaceChildren(el('p', { class: 'place-help', text: en.exploreIntro }), ...(place ? [place] : []), ...cards, ...(ear ? [ear] : []));
  }

  paint();
  return list;
}

export function renderExploreScreen(root: HTMLElement, store: Store): () => void {
  root.replaceChildren(
    el('section', { class: 'explore' }, el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.exploreTitle })), exploreBody(store)),
  );
  return () => undefined;
}
