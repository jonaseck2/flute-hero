import { en } from '../i18n/en';
import { el } from './dom';

export type OptionsSheet = { node: HTMLElement; open(): void; close(): void };

/**
 * Bottom sheet for the song screen's rare controls. Same look as the settings sheet. The rows stay alive while the
 * sheet is closed (the screen's logic keeps working on them), but the sheet is in the document only while open.
 */
export function optionsSheet(title: string, rows: (HTMLElement | false | null | undefined)[]): OptionsSheet {
  const opener = (): HTMLElement | null => document.activeElement as HTMLElement | null;
  let from: HTMLElement | null = null;
  const closeBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'options-close', text: en.close });
  const node = el('div', { class: 'sheet-backdrop' },
    el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, testid: 'song-options-sheet' },
      el('h2', { text: title }),
      ...rows.filter((r): r is HTMLElement => !!r),
      closeBtn));
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close(); };
  function close(): void {
    node.remove();
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    from?.focus();
  }
  function open(): void {
    if (node.isConnected) return;
    from = opener();
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', close);
    document.body.append(node);
    closeBtn.focus({ preventScroll: true });
  }
  closeBtn.addEventListener('click', close);
  node.addEventListener('click', (e) => { if (e.target === node) close(); });
  return { node, open, close };
}
