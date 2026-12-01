import type { Song } from '../../src/song/types';
import { pickupOffset } from './writeMidi';

const STEPS: [string, number][] = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Ev = { midi: number | null; start: number; len: number; tieStart: boolean; tieStop: boolean };

function pitch(midi: number): string {
  const [step, alter] = STEPS[midi % 12] ?? ['C', 0];
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${Math.floor(midi / 12) - 1}</octave></pitch>`;
}

/**
 * A song as one-part MusicXML (score-partwise). Durations in divisions of 12 per quarter.
 * A pickup becomes a short first measure. Notes that cross a bar line are split and tied.
 */
export function writeMusicXml(song: Song, divisions = 12): string {
  const bar = Math.round(((song.timeSig[0] * 4) / song.timeSig[1]) * divisions);
  const off = Math.round(pickupOffset(song) * divisions);
  const evs: Ev[] = [];
  let pos = off;
  for (const n of song.notes) {
    const start = Math.round(n.beat * divisions) + off;
    if (start > pos) evs.push({ midi: null, start: pos, len: start - pos, tieStart: false, tieStop: false });
    evs.push({ midi: n.midi, start, len: Math.round(n.beats * divisions), tieStart: false, tieStop: false });
    pos = start + Math.round(n.beats * divisions);
  }
  // Fill the last bar with a rest, then split everything at bar lines.
  if (pos % bar) evs.push({ midi: null, start: pos, len: bar - (pos % bar), tieStart: false, tieStop: false });
  const measures: Ev[][] = [];
  for (const e of evs) {
    let { start, len } = e;
    let first = true;
    while (len > 0) {
      const m = Math.floor(start / bar);
      const piece = Math.min(len, (m + 1) * bar - start);
      const last = piece === len;
      (measures[m] ??= []).push({ midi: e.midi, start, len: piece, tieStop: e.midi !== null && !first, tieStart: e.midi !== null && !last });
      start += piece;
      len -= piece;
      first = false;
    }
  }
  const firstIdx = off > 0 ? 0 : measures.findIndex((m) => m !== undefined);
  const body: string[] = [];
  for (let i = firstIdx; i < measures.length; i++) {
    const evsIn = (measures[i] ?? []).filter((e) => i > 0 || off === 0 || e.start >= off);
    const pickup = i === 0 && off > 0;
    const attrs = i === firstIdx
      ? `<attributes><divisions>${divisions}</divisions><key><fifths>${song.keySig}</fifths></key>` +
        `<time><beats>${song.timeSig[0]}</beats><beat-type>${song.timeSig[1]}</beat-type></time></attributes>` +
        `<direction placement="above"><direction-type><words>Tempo</words></direction-type><sound tempo="${song.bpm}"/></direction>`
      : '';
    const notes = evsIn.map((e) => {
      if (e.midi === null) return `<note><rest/><duration>${e.len}</duration><voice>1</voice></note>`;
      const ties = (e.tieStop ? '<tie type="stop"/>' : '') + (e.tieStart ? '<tie type="start"/>' : '');
      const tied = (e.tieStop ? '<tied type="stop"/>' : '') + (e.tieStart ? '<tied type="start"/>' : '');
      return `<note>${pitch(e.midi)}<duration>${e.len}</duration>${ties}<voice>1</voice>${tied ? `<notations>${tied}</notations>` : ''}</note>`;
    });
    body.push(`<measure number="${pickup ? 0 : i}"${pickup ? ' implicit="yes"' : ''}>${attrs}${notes.join('')}</measure>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${esc(song.title)}</work-title></work>
  <part-list><score-part id="P1"><part-name>${esc(song.title)}</part-name></score-part></part-list>
  <part id="P1">
${body.join('\n')}
  </part>
</score-partwise>`;
}
