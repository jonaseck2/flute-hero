import type { Song } from '../song/types';
import { parseMidi } from '../entry/midi';
import { parseMusicXml } from '../entry/musicxml';
import { unzipFirstScore } from '../entry/zip';
import { toImportedSong, type ImportLine } from '../entry/importSong';
import { playSong } from '../audio/synth';
import { en } from '../i18n/en';
import { el } from './dom';
import type { ScanToken } from '../scan2/toSong';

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
export function openImportSheet(opts: { scan: boolean; scanOnly?: boolean }, onOpen: (song: Song) => void): void {
  const scanOnly = opts.scan && opts.scanOnly === true;
  const opener = document.activeElement as HTMLElement | null;
  let player: { stop(): void } | null = null;
  let chosen: Song | null = null;

  const file = el('input', { type: 'file', id: 'import-file', testid: 'import-file', accept: '.mid,.midi,.musicxml,.xml,.mxl' });
  const status = el('p', { class: 'rec-meta', testid: 'import-status', role: 'status', text: scanOnly ? en.scanHint : en.importHint });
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
    list.setAttribute('aria-label', en.importLines);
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

  // The photo field: the scanner (src/scan2/runtime.ts) loads only when a photo is picked.
  const photo = el('input', { type: 'file', id: 'import-photo', testid: 'import-photo', accept: 'image/*' });
  photo.addEventListener('change', async () => {
    const f = photo.files?.[0];
    list.replaceChildren();
    choose(null);
    if (!f) return;
    status.textContent = en.scanReading;
    let tokens: ScanToken[];
    let toSong: typeof import('../scan2/toSong');
    try {
      const [runtime, ts] = await Promise.all([import('../scan2/runtime'), import('../scan2/toSong')]);
      toSong = ts;
      tokens = await runtime.scanPhoto(f, (p) => {
        status.textContent = p.phase === 'download'
          ? en.scanDownloading(Math.round(p.loaded / 1e6), Math.round(p.total / 1e6))
          : en.scanReading;
      });
    } catch {
      status.textContent = en.scanFailed;
      return;
    }
    const staves = toSong.scanStaves(tokens).filter((s) => s.notes > 0);
    if (!staves.length) {
      status.textContent = en.scanNothing;
      return;
    }
    const keep = new Set(staves.map((s) => s.staff));
    const rebuild = (): void => {
      const song = keep.size ? toSong.scanToSong(tokens, keep, en.scanTitle) : null;
      status.textContent = song ? en.scanPick : keep.size ? en.importNoFit : en.scanNone;
      choose(song);
    };
    list.setAttribute('aria-label', en.scanLines);
    list.replaceChildren(...staves.map((s, i) => {
      const b = el('button', { type: 'button', class: 'theme-btn', testid: `scan-line-${i}`, 'aria-pressed': 'true', text: en.scanLine(i + 1, s.notes) });
      b.addEventListener('click', () => {
        if (keep.has(s.staff)) keep.delete(s.staff); else keep.add(s.staff);
        b.setAttribute('aria-pressed', String(keep.has(s.staff)));
        rebuild();
      });
      return b;
    }));
    rebuild();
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
    el('h2', { id: 'import-title', text: scanOnly ? en.scanSheetTitle : en.importTitle }),
    ...(scanOnly ? [] : [el('label', { class: 'field', for: 'import-file' }, el('span', { text: en.importFile }), file)]),
    ...(opts.scan ? [el('label', { class: 'field', for: 'import-photo' }, el('span', { text: en.scanPhoto }), photo)] : []),
    status,
    list,
    el('div', { class: 'actions' }, listen, open),
    closeBtn);
  const backdrop = el('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(backdrop);
  (scanOnly ? photo : file).focus();
}
