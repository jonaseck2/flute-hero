import type { Song } from '../song/types';
import { parseMidi } from '../entry/midi';
import { parseMusicXml } from '../entry/musicxml';
import { unzipFirstScore } from '../entry/zip';
import { toImportedSong, type ImportLine } from '../entry/importSong';
import { playSong } from '../audio/synth';
import { en } from '../i18n/en';
import { el } from './dom';

/** Largest file the sheet reads; a bigger one gets the calm "nothing found" message. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

type Parsed = { lines: ImportLine[]; origin: 'midi' | 'musicxml' };

/** Reads a .mid, .midi, .musicxml, .xml or .mxl file by its first bytes, not its name. */
export async function readScoreFile(bytes: Uint8Array): Promise<Parsed> {
  const head = String.fromCharCode(...bytes.subarray(0, 4));
  if (head === 'MThd') return { lines: parseMidi(bytes), origin: 'midi' };
  if (head === 'PK\x03\x04') {
    const xml = await unzipFirstScore(bytes);
    return { lines: xml ? parseMusicXml(xml) : [], origin: 'musicxml' };
  }
  return { lines: parseMusicXml(new TextDecoder().decode(bytes)), origin: 'musicxml' };
}

/**
 * Bottom sheet: pick a file, pick one of its lines, listen, then open it in the editor.
 * The file stays on the device: nothing is uploaded.
 */
export function openImportSheet(onOpen: (song: Song) => void): void {
  const opener = document.activeElement as HTMLElement | null;
  let player: { stop(): void } | null = null;
  let chosen: Song | null = null;

  const file = el('input', { type: 'file', id: 'import-file', testid: 'import-file', accept: '.mid,.midi,.musicxml,.xml,.mxl' });
  const status = el('p', { class: 'rec-meta', testid: 'import-status', role: 'status', text: en.importHint });
  const list = el('div', { class: 'field', role: 'group', 'aria-label': en.importLines });
  const listen = el('button', { type: 'button', class: 'btn ghost', testid: 'import-listen', text: en.listen, disabled: true });
  const open = el('button', { type: 'button', class: 'btn primary', testid: 'import-open', text: en.importOpen, disabled: true });
  const closeBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'import-close', text: en.close });

  const stop = (): void => {
    player?.stop();
    player = null;
  };
  const choose = (song: Song | null): void => {
    stop();
    chosen = song;
    listen.disabled = !song;
    open.disabled = !song;
  };

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    list.replaceChildren();
    choose(null);
    if (!f) return;
    status.textContent = en.importReading;
    let read: Awaited<ReturnType<typeof readScoreFile>> = { lines: [], origin: 'midi' };
    if (f.size <= MAX_IMPORT_BYTES) {
      try {
        read = await readScoreFile(new Uint8Array(await f.arrayBuffer()));
      } catch {
        // Unreadable file: the calm message below.
      }
    }
    const { lines, origin } = read;
    if (!lines.length) {
      status.textContent = en.importNothing;
      return;
    }
    const title = f.name.replace(/\.[^.]+$/, '').trim();
    status.textContent = en.importPick;
    const btns = lines.map((line, i) => {
      const b = el('button', { type: 'button', class: 'theme-btn', testid: `import-line-${i}`, 'aria-pressed': 'false', text: en.importLine(line.label, line.noteCount) });
      b.addEventListener('click', () => {
        for (const o of btns) o.setAttribute('aria-pressed', String(o === b));
        let song: Song | null = null;
        try {
          song = toImportedSong(line, title || line.label, origin);
        } catch {
          // Anything unexpected in a hostile file: the calm message below.
        }
        status.textContent = song ? en.importPick : en.importNoFit;
        choose(song);
      });
      return b;
    });
    list.replaceChildren(...btns);
    // One line: choose it straight away.
    if (btns.length === 1) btns[0]!.click();
  });

  listen.addEventListener('click', () => {
    if (!chosen) return;
    stop();
    player = playSong(chosen, 1);
  });
  open.addEventListener('click', () => {
    if (!chosen) return;
    const song = chosen;
    close();
    onOpen(song);
  });

  const close = (): void => {
    stop();
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close(); };
  closeBtn.addEventListener('click', close);

  const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'import-title', testid: 'import-sheet' },
    el('h2', { id: 'import-title', text: en.importTitle }),
    el('label', { class: 'field', for: 'import-file' }, el('span', { text: en.importFile }), file),
    status,
    list,
    el('div', { class: 'actions' }, listen, open),
    closeBtn);
  const backdrop = el('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(backdrop);
  file.focus();
}
