import type { Store } from '../storage/store';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { loopHref } from './router';
import { phrasePlan, phraseSpan, splitPhrases } from '../game/phrases';
import { renderPlaceholder } from './songList';
import { isOn } from '../features';
import { songById } from '../progress/songById';

/**
 * `#/phrases/<id>`: the song learned phrase by phrase, A, B, A+B, C, D, C+D and then the whole song.
 * Each step opens a Practice loop over its beats. Phrases come from the stored song, so a key shift
 * changes nothing here. Returns cleanup.
 */
export function renderPhraseScreen(root: HTMLElement, store: Store, songId: string): () => void {
  const song = songById(store, songId);
  if (!song || !isOn(store, 'phrases')) {
    renderPlaceholder(root, en.appName, en.songNotFound);
    return () => undefined;
  }
  const phrases = splitPhrases(song);
  const plan = phrasePlan(phrases);
  const learned = store.getPhraseProgress(song.id);
  const steps = plan.map((step, i) => {
    const [a, b] = phraseSpan(phrases, step);
    const single = a === b;
    const whole = a === 0 && b === phrases.length - 1 && !single;
    const label = whole ? en.phraseWhole : single ? en.phraseName(a) : en.phrasePair(a, b);
    const done = single && learned[a] === true;
    return el(
      'li',
      { class: 'phrase-step' },
      el('a', { class: 'btn ghost phrase-link', href: loopHref(song.id, step.fromBeat, step.toBeat), testid: `phrase-${i}` },
        el('span', { text: label }),
        done && el('span', { class: 'phrase-learned', testid: `phrase-learned-${i}`, text: en.phraseLearned }),
      ),
    );
  });
  root.replaceChildren(
    el(
      'section',
      { class: 'phrases' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: song.title })),
      el('p', { class: 'notice', text: en.phrasesIntro }),
      el('ol', { class: 'phrase-steps', testid: 'phrase-steps' }, ...steps),
    ),
  );
  return () => undefined;
}
