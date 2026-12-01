import type { Song } from '../song/types';

/** `concert-<title>-<date>.webm` (or .m4a for audio/mp4). */
export function concertFilename(song: Song, p: { createdAt: number; mime: string }): string {
  const slug = song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song';
  const ext = p.mime.startsWith('audio/mp4') ? 'm4a' : 'webm';
  return `concert-${slug}-${new Date(p.createdAt).toISOString().slice(0, 10)}.${ext}`;
}

/** Shares a recording through the system share sheet, else downloads it. Nothing leaves the device otherwise. */
export async function shareAudio(blob: Blob, filename: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      // The player closed the sheet: nothing more to do.
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
