import type { Persona, Store } from '../storage/store';
import { backfill } from '../progress/stations';
import { en } from '../i18n/en';
import { el } from './dom';

/**
 * `#/welcome`: pick the home screen once. Skip is the same as "Just play songs". Choosing Path runs the first-launch
 * backfill before the home screen renders. `done` renders the home screen.
 */
export function renderWelcome(root: HTMLElement, store: Store, done: () => void): void {
  function choose(persona: Persona): void {
    store.setSettings({ persona });
    store.updateProgression((p) => {
      p.welcomed = true;
    });
    if (persona === 'path') backfill(store);
    done();
  }
  const opt = (persona: Persona, id: string, label: string, help: string, primary: boolean): HTMLElement => {
    const b = el('button', { type: 'button', class: primary ? 'btn primary welcome-opt' : 'btn ghost welcome-opt', testid: id },
      el('span', { class: 'welcome-label', text: label }), el('span', { class: 'welcome-help', text: help }));
    b.addEventListener('click', () => choose(persona));
    return b;
  };
  const skip = el('button', { type: 'button', class: 'btn quiet welcome-skip', testid: 'welcome-skip', text: en.welcomeSkip });
  skip.addEventListener('click', () => choose('free'));
  root.replaceChildren(
    el('section', { class: 'welcome' },
      el('h1', { class: 'brand', text: en.appName }),
      el('h2', { class: 'welcome-title', text: en.welcomeTitle }),
      el('p', { class: 'place-help', text: en.welcomeIntro }),
      opt('path', 'welcome-path', en.welcomePath, en.welcomePathHelp, true),
      opt('explorer', 'welcome-explorer', en.welcomeExplorer, en.welcomeExplorerHelp, false),
      opt('free', 'welcome-free', en.welcomeFree, en.welcomeFreeHelp, false),
      skip),
  );
}
