import type { Song } from '../song/types';
import { laneHue } from './lanes';
import { staffY, ledgerLines, barBeats, headKind, visibleRange, SHARP_ORDER, FLAT_ORDER } from './staffLayout';

const INK = '240, 242, 255';
const FONT = '"Bricolage Grotesque", system-ui, sans-serif';
const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4]; // F C G D A E B on the treble staff
const FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1]; // B E A D G C F

/** Scrolling treble staff. The playhead sits at 30% of the width. */
export class StaffView {
  private g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private cw = -1;
  private ch = -1;
  private cdpr = -1;
  private cache = new WeakMap<Song, { bars: number[]; beats: number[] }>();

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.cw = this.canvas.clientWidth;
    this.ch = this.canvas.clientHeight;
    this.cdpr = dpr;
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** `pos` = beat at the playhead, `current` = index of the note to play (or -1). */
  draw(song: Song, pos: number, current: number, opacity: number, _now: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (this.w <= 1 || this.canvas.clientWidth !== this.cw || this.canvas.clientHeight !== this.ch || dpr !== this.cdpr) {
      this.resize();
    }
    let c = this.cache.get(song);
    if (!c) {
      c = { bars: barBeats(song), beats: song.notes.map((n) => n.beat) };
      this.cache.set(song, c);
    }
    const { g, w, h } = this;
    g.clearRect(0, 0, w, h);
    if (w < 40 || h < 40 || opacity <= 0) return;
    const gap = Math.min(h / 12, 14); // distance between staff lines
    const half = gap / 2; // distance per step
    const y0 = h / 2 + gap * 2; // y of step 0 (bottom line)
    const yOf = (step: number): number => y0 - step * half;
    const playX = w * 0.3;
    const ppb = Math.min(110, Math.max(56, w * 0.14));
    const xOf = (beat: number): number => playX + (beat - pos) * ppb;

    g.save();
    g.globalAlpha = Math.min(1, opacity);
    g.lineCap = 'round';

    // Scrolling content, clipped to the right of the clef/key area.
    const nSig = Math.abs(song.keySig);
    const left = 12 + gap * 3.2 + nSig * gap * 0.9 + 8;
    g.save();
    g.beginPath();
    g.rect(left, 0, w - left, h);
    g.clip();

    g.strokeStyle = `rgba(${INK}, 0.55)`;
    g.lineWidth = 1.5;
    const beatAt = (x: number): number => pos + (x - playX) / ppb;
    const [b0, b1] = visibleRange(c.bars, beatAt(left), beatAt(w));
    for (let bi = b0; bi < b1; bi++) {
      const x = xOf(c.bars[bi]!);
      g.beginPath(); g.moveTo(x, yOf(0)); g.lineTo(x, yOf(8)); g.stroke();
    }

    const noteR = gap * 0.62;
    const [n0, n1] = visibleRange(c.beats, beatAt(left - 30), beatAt(w + 30));
    for (let i = n0; i < n1; i++) {
      const n = song.notes[i]!;
      const x = xOf(n.beat);
      const { step, accidental } = staffY(n.midi, song.keySig);
      const y = yOf(step);
      const isCur = i === current;
      const color = isCur ? `hsl(${laneHue(n.midi)}, 80%, 64%)` : `rgba(${INK}, 0.9)`;
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = 1.5;
      for (const ls of ledgerLines(step)) {
        const ly = yOf(ls);
        g.beginPath(); g.moveTo(x - noteR * 1.7, ly); g.lineTo(x + noteR * 1.7, ly); g.stroke();
      }
      if (accidental) {
        g.font = `700 ${gap * 1.9}px ${FONT}`;
        g.textAlign = 'right'; g.textBaseline = 'middle';
        g.fillText(accidental, x - noteR * 1.2, y);
      }
      g.beginPath();
      g.ellipse(x, y, noteR * 1.15, noteR * 0.85, -0.35, 0, Math.PI * 2);
      if (headKind(n.beats) === 'filled' || isCur) g.fill();
      else { g.lineWidth = 2; g.stroke(); }
      // Stem: down for notes on or above the middle line, up below it.
      const down = step >= 4;
      const sx = down ? x - noteR * 1.05 : x + noteR * 1.05;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(sx, y); g.lineTo(sx, down ? y + gap * 3.3 : y - gap * 3.3); g.stroke();
    }
    g.restore();

    // Staff lines.
    g.strokeStyle = `rgba(${INK}, 0.7)`;
    g.lineWidth = 1.2;
    for (let l = 0; l < 5; l++) {
      g.beginPath(); g.moveTo(8, yOf(l * 2)); g.lineTo(w - 8, yOf(l * 2)); g.stroke();
    }

    // Fixed clef and key signature (drawn after the clipped scroll area).
    g.fillStyle = `rgba(${INK}, 0.9)`;
    g.font = `${gap * 6.4}px ${FONT}`;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText('\u{1D11E}', 10, yOf(-1.2));
    const steps = song.keySig > 0 ? SHARP_STEPS : FLAT_STEPS;
    const letters = song.keySig > 0 ? SHARP_ORDER : FLAT_ORDER;
    g.font = `700 ${gap * 1.9}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < nSig; k++) {
      g.fillText(song.keySig > 0 ? '♯' : '♭', 12 + gap * 3.2 + k * gap * 0.9, yOf(steps[k]!));
    }

    // Playhead.
    g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(playX, yOf(11)); g.lineTo(playX, yOf(-3)); g.stroke();
    g.restore();
  }
}
