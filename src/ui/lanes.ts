import type { Song } from '../song/types';
import { laneLabels } from '../song/noteNames';
import type { BlockStyle } from './playModel';

export type NoteStatus = 'pending' | 'hit' | 'missed';

export type DrawState = {
  /** Beat position that sits on the hit line. */
  pos: number;
  status: NoteStatus[];
  /** Time (s) each note last changed status. */
  changedAt: number[];
  /** Note the player should play now, or -1. */
  current: number;
  /** Written MIDI note the player holds now, or null. */
  played: number | null;
  /** Soft marker for the last wrong note. */
  marker: { midi: number; at: number } | null;
  now: number;
  /** Level emphasis for pending notes. Default 'solid'. */
  blocks?: BlockStyle;
  /** Time (s) each note was found clean when it ended, 0 = not (yet). Draws a gold ring in its lane. */
  cleanAt?: number[];
  /** Pixels per beat. Default: scales with the canvas height (the play screen). */
  ppb?: number;
};

const FONT = '"Bricolage Grotesque", system-ui, sans-serif';
const MISS = '#6c7194';
const GOLD = '255, 207, 92'; // --amber
const RING_S = 0.9;
const BG = '#0f1330';

/** Lane colour per pitch class. The hue range 35–299 never reaches red. */
export function laneHue(midi: number): number {
  return 35 + (((midi % 12) + 12) % 12) * 24;
}
const col = (midi: number, a = 1, l = 64): string => `hsla(${laneHue(midi)}, 80%, ${l}%, ${a})`;

/** Note letter and accidental only, octave primes dropped (narrow together columns). */
export function compactLabels(labels: string[]): string[] {
  return labels.map((l) => l.replace(/′/g, ''));
}

export type LaneViewOpts = {
  /** Smaller label band, labels without octave primes. */
  compact?: boolean;
  /** Draw the column frame in this hue (a player's colour). */
  tintHue?: number;
};

export class LaneView {
  readonly lanes: number[];
  readonly labels: string[];
  private g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  /** y of the hit line in CSS pixels after the last draw. */
  hitY = 0;

  constructor(private canvas: HTMLCanvasElement, private song: Song, private opts: LaneViewOpts = {}) {
    this.lanes = [...new Set(song.notes.map((n) => n.midi))].sort((a, b) => a - b);
    const labels = laneLabels(this.lanes, song.keySig);
    this.labels = opts.compact ? compactLabels(labels) : labels;
    this.g = canvas.getContext('2d')!;
  }

  labelFor(midi: number): string | undefined {
    const i = this.lanes.indexOf(midi);
    return i < 0 ? undefined : this.labels[i];
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    // Cap the backing store so a tall review canvas stays under browser size limits.
    const dpr = Math.min(window.devicePixelRatio || 1, 3, 8192 / this.h);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(s: DrawState): void {
    if (this.w <= 1) this.resize();
    const { g, w, h, lanes } = this;
    if (this.w < 40 || this.h < 120) return;
    const n = Math.max(1, lanes.length);
    const pad = 10;
    const gap = n > 8 ? 4 : 6;
    const laneW = (w - pad * 2 - gap * (n - 1)) / n;
    const labelH = this.opts.compact ? Math.min(40, Math.max(32, laneW * 0.7)) : Math.min(64, Math.max(48, laneW * 0.9));
    const hitY = h - labelH - 14;
    this.hitY = hitY;
    const blocks = s.blocks ?? 'solid';
    const ppb = s.ppb ?? Math.min(120, Math.max(54, h * 0.16));
    const x = (i: number): number => pad + i * (laneW + gap);
    const r = Math.min(12, laneW / 3);

    g.clearRect(0, 0, w, h);
    g.fillStyle = BG;
    g.fillRect(0, 0, w, h);

    // Lane beds, and the glow in the lane being played.
    lanes.forEach((m, i) => {
      const lit = s.played === m;
      const grad = g.createLinearGradient(0, 0, 0, hitY);
      grad.addColorStop(0, col(m, 0));
      grad.addColorStop(1, col(m, lit ? 0.42 : 0.07));
      g.fillStyle = grad;
      roundRect(g, x(i), 0, laneW, hitY, [0, 0, r, r]);
      g.fill();
    });

    // Bar lines.
    const [num, den] = this.song.timeSig;
    const barBeats = (num * 4) / den;
    const first = this.song.pickupBeats;
    g.strokeStyle = 'rgba(200, 206, 255, 0.10)';
    g.lineWidth = 1;
    for (let b = first + Math.floor((s.pos - first) / barBeats) * barBeats; ; b += barBeats) {
      const y = hitY - (b - s.pos) * ppb;
      if (y < 0) break;
      if (y > hitY) continue;
      g.beginPath();
      g.moveTo(pad, Math.round(y) + 0.5);
      g.lineTo(w - pad, Math.round(y) + 0.5);
      g.stroke();
    }

    // Notes. Clipped at the hit line so a passed note never covers the labels.
    g.save();
    g.beginPath();
    g.rect(0, 0, w, hitY + 2);
    g.clip();
    this.song.notes.forEach((note, k) => {
      const i = lanes.indexOf(note.midi);
      const yBottom = hitY - (note.beat - s.pos) * ppb;
      const len = Math.max(14, note.beats * ppb - 6);
      const yTop = yBottom - len;
      if (yTop > h || yBottom < -10) return;
      const st = s.status[k];
      const age = s.now - (s.changedAt[k] ?? 0);
      const inset = 3;
      let fill: string;
      let alpha = 1;
      if (st === 'hit') {
        alpha = Math.max(0, 1 - age / 0.45);
        if (alpha <= 0) return;
        fill = col(note.midi, alpha, 78);
      } else if (st === 'missed') {
        alpha = Math.max(0.28, 1 - age / 0.6);
        fill = hexA(MISS, alpha);
      } else {
        if (blocks === 'none') return;
        fill = col(note.midi, blocks === 'dim' ? 0.7 : 1);
      }
      if (blocks === 'none' && st === 'missed') return;
      const bw = laneW - inset * 2;
      roundRect(g, x(i) + inset, yTop, bw, len, Math.min(10, bw / 2.5));
      if (st === 'pending' && blocks === 'outline') {
        // Hard: the staff leads, the blocks are 40% outlines.
        g.strokeStyle = col(note.midi, 0.4);
        g.lineWidth = 2;
        g.stroke();
      } else {
        g.fillStyle = fill;
        g.fill();
      }
      if (k === s.current && st === 'pending') {
        g.strokeStyle = blocks === 'outline' ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.95)';
        g.lineWidth = blocks === 'outline' ? 2 : 3;
        g.stroke();
      }
    });
    g.restore();

    // Hit line.
    g.fillStyle = 'rgba(240, 242, 255, 0.85)';
    g.fillRect(pad, hitY - 1.5, w - pad * 2, 3);

    // Clean tone: a thin gold ring that opens out from the note's lane at the hit line.
    s.cleanAt?.forEach((at, k) => {
      const age = s.now - at;
      if (!at || age < 0 || age > RING_S) return;
      const i = lanes.indexOf(this.song.notes[k]!.midi);
      if (i < 0) return;
      g.strokeStyle = `rgba(${GOLD}, ${0.95 * (1 - age / RING_S)})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(x(i) + laneW / 2, hitY, Math.min(laneW * 0.34, 22) + age * 18, 0, Math.PI * 2);
      g.stroke();
    });

    // Wrong-note marker: a soft ring in the played lane, or a chevron at the edge.
    if (s.marker) {
      const age = s.now - s.marker.at;
      const a = Math.max(0, 0.75 - age / 0.9);
      if (a > 0) {
        const i = lanes.indexOf(s.marker.midi);
        g.strokeStyle = `rgba(235, 238, 255, ${a})`;
        g.lineWidth = 3;
        if (i >= 0) {
          g.beginPath();
          g.arc(x(i) + laneW / 2, hitY, Math.min(laneW * 0.38, 26) + age * 14, 0, Math.PI * 2);
          g.stroke();
        } else {
          const left = s.marker.midi < (lanes[0] ?? 0);
          const cx = left ? pad + 4 : w - pad - 4;
          const d = left ? 1 : -1;
          g.beginPath();
          g.moveTo(cx + d * 14, hitY - 22);
          g.lineTo(cx, hitY);
          g.lineTo(cx + d * 14, hitY + 22);
          g.stroke();
        }
      }
    }

    // Labels.
    const fs = Math.round(this.opts.compact ? Math.min(22, Math.max(14, laneW * 0.4)) : Math.min(32, Math.max(20, laneW * 0.5)));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lanes.forEach((m, i) => {
      const lit = s.played === m;
      const ly = hitY + 10;
      g.fillStyle = lit ? col(m, 1) : col(m, 0.16);
      roundRect(g, x(i), ly, laneW, labelH - 4, Math.min(12, laneW / 3));
      g.fill();
      g.fillStyle = lit ? BG : col(m, 1, 76);
      g.font = `700 ${fs}px ${FONT}`;
      g.fillText(this.labels[i] ?? '', x(i) + laneW / 2, ly + (labelH - 4) / 2 + 1);
    });

    // Player colour frame.
    if (this.opts.tintHue !== undefined) {
      g.strokeStyle = `hsl(${this.opts.tintHue}, 75%, 62%)`;
      g.lineWidth = 3;
      roundRect(g, 1.5, 1.5, w - 3, h - 3, 10);
      g.stroke();
    }
  }
}

function hexA(hex: string, a: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${a})`;
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
): void {
  g.beginPath();
  if (w <= 0 || h <= 0) return;
  const rr = Array.isArray(r) ? r.map((v) => Math.max(0, Math.min(v, w / 2, h / 2))) : Math.max(0, Math.min(r, w / 2, h / 2));
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, rr);
  else g.rect(x, y, w, h);
}
