// Spike 2 scanner: deskew -> staff detector -> per staff strip -> symbol detector -> pitch from line geometry,
// key signature and accidentals -> note type from the classifier (head class decides hollow vs filled) ->
// dots -> bar-sum repair. Output is spike 1's ScanResult so the same harness scores both engines.
import { cropGray, type Gray, type ScanNote, type ScanOptions, type ScanResult, type Staff } from '../scan/omr';
import { NOTE_TYPES, NOTE_TYPE_BEATS, SYMBOL_CLASSES } from './classes';
import { deskew, padToAspect, type Affine } from './deskew';
import { decode, letterbox, type Det, type Session } from './detect';
import { headToPos, inBarAlterations, midiOf, staffLines, type LineModel, type Sym } from './pitch';
import { repairBars } from './rhythm';
import { CROP_H, CROP_W, STRIP_H, STRIP_SPACING, STRIP_W, cropHead, cropToInput, estimateSpacing, followStrip, fromStrip, staffStrip, tiles, toStrip, type Box, type StripTf } from './strip';

export type Models = { staff: Session; symbol: Session; notetype: Session };

export const STAFF_IN = 640;
const NC = SYMBOL_CLASSES.length;
const STAFF_CONF = 0.3, SYM_CONF = 0.25, NMS_IOU = 0.45;
const SP = STRIP_SPACING;           // all symbol geometry is in strip pixels, line spacing 12
const POS_MIN = -6, POS_MAX = 16;   // heads further off the staff belong to a neighbouring staff
const REST_BEATS: Record<string, number> = { restWhole: 4, restHalf: 2, restQuarter: 1, rest8th: 0.5, rest16th: 0.25 };
const HEAD = new Set(['noteheadBlack', 'noteheadHalf', 'noteheadWhole']);
// Bar-sum repair (change note lengths until each bar sums to the time signature) is OFF: it made lengths worse.
// Dev clear pages 90.3% -> 95.1% without it (94.8% when gated on a detected time signature); CPMS note type
// 85.5% -> 93.2%. A missed or extra bar line, or a missed rest, makes it "fix" correct notes.
export const BAR_REPAIR = false;
const KEY_FIRST_GAP = 5;           // spacings from the clef centre to the first key accidental, at most

export type DetectorDebug = { skewDeg: number; staves: Det[]; symbols: { staff: number; dets: Det[] }[] };

function subImage(g: Gray, x0: number, w: number): Gray {
  const data = new Uint8Array(w * g.h);
  for (let y = 0; y < g.h; y++) data.set(g.data.subarray(y * g.w + x0, y * g.w + x0 + w), y * w);
  return { w, h: g.h, data };
}

function iou(a: Det, b: Det): number {
  const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const i = ix * iy;
  return i / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i + 1e-9);
}

/** Class-aware NMS across overlapping tiles. */
function mergeTiles(dets: Det[]): Det[] {
  const out: Det[] = [];
  for (const d of [...dets].sort((a, b) => b.score - a.score)) if (!out.some((o) => o.cls === d.cls && iou(o, d) > NMS_IOU)) out.push(d);
  return out;
}

function invert(M: Affine): Affine {
  const [a, b, tx, c, d, ty] = M;
  const det = a * d - b * c;
  return [d / det, -b / det, (b * ty - d * tx) / det, -c / det, a / det, (c * tx - a * ty) / det];
}
const apply = (M: Affine, x: number, y: number): [number, number] => [M[0] * x + M[1] * y + M[2], M[3] * x + M[4] * y + M[5]];

function softmax(v: Float32Array | number[]): number[] {
  const m = Math.max(...v);
  const e = Array.from(v, (x) => Math.exp(x - m));
  const s = e.reduce((p, q) => p + q, 0);
  return e.map((x) => x / s);
}

/**
 * Leading run of accidentals right after the clef: the key signature. The first may sit up to 5 spacings after
 * the clef's centre (printed sheets: 3.0..3.7; the first rule, 3.4, dropped it on 13 of 19 dev photos), later
 * ones within 2.2 spacings of the previous one. Without a clef, from the strip's start.
 */
export function keyZone(syms: Sym[]): { key: number; members: Set<Sym> } {
  const clef = syms.filter((s) => s.name === 'clefG').sort((a, b) => a.x - b.x)[0];
  let edge = clef ? clef.x : 0;
  let gap = KEY_FIRST_GAP;
  const members = new Set<Sym>();
  const accs = syms.filter((s) => (s.name === 'accidentalSharp' || s.name === 'accidentalFlat') && s.x > (clef?.x ?? -1)).sort((a, b) => a.x - b.x);
  const firstHead = Math.min(...syms.filter((s) => HEAD.has(s.name)).map((s) => s.x));
  for (const a of accs) {
    if (a.x - edge > gap * SP || a.x >= firstHead - 0.8 * SP) break;
    gap = 2.2;
    members.add(a);
    edge = a.x;
  }
  const sharps = [...members].filter((s) => s.name === 'accidentalSharp').length;
  const flats = members.size - sharps;
  return { key: sharps >= flats ? sharps : -flats, members };
}

/**
 * One key for the song: the key most staves read; a tie goes to the key with more accidentals (a key
 * accidental is missed or cropped more often than one is invented between clef and first note).
 */
export function voteKey(keys: number[]): number {
  const n = new Map<number, number>();
  for (const k of keys) n.set(k, (n.get(k) ?? 0) + 1);
  let best = 0, bestN = 0;
  for (const [k, c] of n) if (c > bestN || (c === bestN && Math.abs(k) > Math.abs(best))) { best = k; bestN = c; }
  return best;
}

function timeSigOf(syms: Sym[]): [number, number] | undefined {
  const digits = syms.filter((s) => s.name.startsWith('timeSig')).sort((a, b) => a.y - b.y);
  if (digits.length < 2) return undefined;
  const num = Number(digits[0]!.name.slice(7)), den = Number(digits[digits.length - 1]!.name.slice(7));
  return den === 4 || den === 8 || den === 2 ? [num, den] : undefined;
}

/** Strips follow the staff (followStrip); FOLLOW_STAFF = false gives the axis-aligned strip of the training data. */
export const FOLLOW_STAFF = false;
export function stripFor(img: Gray, box: Box, spacing: number): { strip: Gray; tf: StripTf; lineBox: Box } {
  if (FOLLOW_STAFF) return followStrip(img, box, spacing);
  const { strip, tf } = staffStrip(img, box, spacing);
  const [u0, v0] = toStrip(tf, box[0], box[1]);
  const [u1, v1] = toStrip(tf, box[2], box[3]);
  return { strip, tf, lineBox: [u0, v0, u1, v1] };
}

/**
 * Staves never overlap vertically, so overlapping staff boxes are one staff split in two (seen on a wide
 * one-staff page: two boxes at 0.47 and 0.42 over one staff, every note read twice). Merge them into their
 * union, keeping the higher score. Two boxes side by side on one staff line (most of their height shared, a gap
 * under one box height) are also one staff: on a whole photo (103c32be) one staff came as 439-1756 and 1762-2274,
 * and the right half was read first. Side-by-side boxes further apart stay apart (two columns), read left to right.
 * Returns boxes in reading order: rows top to bottom, a row left to right.
 */
const vShare = (a: Det, b: Det): number => (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) / Math.min(a.y1 - a.y0, b.y1 - b.y0);
const union = (a: Det, b: Det): Det => ({ ...a, x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), score: Math.max(a.score, b.score) });
export function mergeStaves(dets: Det[]): Det[] {
  const out: Det[] = [];
  for (const d of [...dets].sort((a, b) => a.y0 - b.y0)) {
    const last = out[out.length - 1];
    const xOverlap = last ? Math.min(last.x1, d.x1) - Math.max(last.x0, d.x0) : 0;
    if (last && d.y0 < last.y1 && xOverlap > 0.5 * Math.min(last.x1 - last.x0, d.x1 - d.x0)) out[out.length - 1] = union(last, d);
    else out.push(d);
  }
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const a = out[i]!, b = out[j]!;
      const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
      if (vShare(a, b) > 0.5 && gap < Math.min(a.y1 - a.y0, b.y1 - b.y0)) { out[i] = union(a, b); out.splice(j, 1); j = i; }
    }
  }
  return out.sort((a, b) => (vShare(a, b) > 0.5 ? a.x0 - b.x0 : a.y0 - b.y0));
}

/**
 * The front both readers share (detector arm and sequence arm): crop, deskew, pad one-line crops, staff
 * detector, and the top staff of each system. toImage maps working-image points back to the photo.
 */
export async function findStaves(full: Gray, staff: Session, opts: ScanOptions = {}) {
  const { img: cropped, ox, oy } = cropGray(full, opts.crop ?? { x0: 0, y0: 0, x1: 1, y1: 1 });
  const up = deskew(cropped);
  const { M, deg } = up;
  const { img, top, left } = padToAspect(up.img);   // tight one-line crops: give the staff detector page-like margins
  const back = invert(M);
  const toImage = (x: number, y: number): [number, number] => { const [a, b] = apply(back, x - left, y - top); return [a + ox, b + oy]; };
  const side = opts.staffIn ?? staff.side ?? STAFF_IN;
  const lb = letterbox(img, side, side);
  const sOut = await staff.run('images', lb.data, [1, 3, side, side]);
  const staffDets = mergeStaves(decode(sOut, sOut.length / 6, 1, lb.r, STAFF_CONF, NMS_IOU));
  const n = Math.max(1, opts.voicesPerSystem ?? 1);
  const used = staffDets.map((_, i) => i).filter((i) => i % n === 0);
  const staves: Staff[] = staffDets.map((d) => {
    const [x0, y0] = toImage(d.x0, d.y0), [x1] = toImage(d.x1, d.y0);
    return { pts: [{ x: x0, y: y0, d: (d.y1 - d.y0) / 4 }], x0, x1 };
  });
  return { img, deg, toImage, staffDets, used, staves };
}

export async function scanSheetDetector(full: Gray, models: Models, opts: ScanOptions = {}, debug?: DetectorDebug): Promise<ScanResult & { timeSig?: [number, number] }> {
  const { img, deg, toImage, staffDets, used, staves } = await findStaves(full, models.staff, opts);
  if (debug) { debug.skewDeg = deg; debug.staves = staffDets; debug.symbols = []; }

  const notes: ScanNote[] = [];
  let barlines = 0, keySig = 0;
  let timeSig: [number, number] | undefined;

  // pass 1: symbols on every staff, so the key can be voted before any pitch is read
  const read: { si: number; lineBox: Box; strip: Gray; tf: StripTf; dets: Det[]; syms: Sym[]; kz: ReturnType<typeof keyZone> }[] = [];
  for (const si of used) {
    const d = staffDets[si]!;
    const box: Box = [d.x0, d.y0, d.x1, d.y1];
    const spacing = estimateSpacing(img, box);
    if (!(spacing >= 4 && spacing <= 60)) continue;
    const { strip, tf, lineBox } = stripFor(img, box, spacing);
    const raw: Det[] = [];
    for (const t0 of tiles(strip.w)) {
      const tile = subImage(strip, t0, Math.min(STRIP_W, strip.w - t0));
      const lt = letterbox(tile, STRIP_H, STRIP_W);
      const out = await models.symbol.run('images', lt.data, [1, 3, STRIP_H, STRIP_W]);
      for (const q of decode(out, out.length / (5 + NC), NC, lt.r, SYM_CONF, NMS_IOU)) raw.push({ ...q, x0: q.x0 + t0, x1: q.x1 + t0 });
    }
    const dets = mergeTiles(raw);
    if (debug) debug.symbols.push({ staff: si, dets });
    const syms: Sym[] = dets.map((q) => ({ name: SYMBOL_CLASSES[q.cls]!, x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }));
    read.push({ si, lineBox, strip, tf, dets, syms, kz: keyZone(syms) });
  }
  keySig = voteKey(read.map((r) => r.kz.key));

  for (const { si, lineBox, strip, tf, dets, syms, kz } of read) {
    const lines: LineModel = staffLines(strip, lineBox, SP);
    timeSig ??= timeSigOf(syms);
    const barXs = syms.filter((s) => s.name === 'barline').map((s) => s.x).sort((a, b) => a - b);
    barlines += barXs.length;

    const heads = dets
      .filter((q) => HEAD.has(SYMBOL_CLASSES[q.cls]!))
      .map((q) => { const x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2; return { q, x, y, pos: headToPos(y, x, lines) }; })
      .filter((h) => h.pos >= POS_MIN && h.pos <= POS_MAX)
      .sort((a, b) => a.x - b.x);
    if (!heads.length) continue;
    const accs = syms.filter((s) => s.name.startsWith('accidental') && !kz.members.has(s));
    const alts = inBarAlterations(heads, accs, barXs, lines);

    // note type: classifier on the crop; the detector's head class decides hollow (whole/half) vs filled
    const batch = new Float32Array(heads.length * CROP_H * CROP_W);
    heads.forEach((h, i) => batch.set(cropToInput(cropHead(strip, h.x, h.y)), i * CROP_H * CROP_W));
    const logits = await models.notetype.run('crop', batch, [heads.length, 1, CROP_H, CROP_W]);
    const dots = syms.filter((s) => s.name === 'augmentationDot');
    const probs = heads.map((h, i) => {
      const p = softmax(logits.subarray(i * NOTE_TYPES.length, (i + 1) * NOTE_TYPES.length));
      const cls = SYMBOL_CLASSES[h.q.cls];
      const mask = cls === 'noteheadWhole' ? [1, 0, 0, 0, 0] : cls === 'noteheadHalf' ? [0, 1, 0, 0, 0] : [0, 0, 1, 1, 1];
      const m = p.map((v, k) => v * mask[k]!);
      const s = m.reduce((a, b) => a + b, 0);
      return s > 0 ? m.map((v) => v / s) : mask.map((v) => v / mask.reduce((a, b) => a + b, 0));
    });
    const dotted = heads.map((h) => dots.some((s) => s.x > h.q.x1 - 0.2 * SP && s.x < h.q.x1 + 1.6 * SP && Math.abs(s.y - h.y) <= 0.8 * SP));

    // bar-sum repair over notes and rests together; rests keep their length
    const rests = dets.filter((q) => SYMBOL_CLASSES[q.cls]! in REST_BEATS).map((q) => ({ x: (q.x0 + q.x1) / 2, beats: REST_BEATS[SYMBOL_CLASSES[q.cls]!]! }));
    const events = [
      ...heads.map((h, i) => {
        const k = probs[i]!.indexOf(Math.max(...probs[i]!));
        return { x: h.x, beats: NOTE_TYPE_BEATS[k]! * (dotted[i] ? 1.5 : 1), probs: probs[i]!, note: i };
      }),
      ...rests.map((r) => ({ x: r.x, beats: r.beats, probs: NOTE_TYPE_BEATS.map((b) => (b === r.beats ? 1 : 0)), note: -1 })),
    ].sort((a, b) => a.x - b.x);
    const ts = timeSig ?? [4, 4];
    const repaired = BAR_REPAIR
      ? repairBars(events.map((e) => ({ x: e.x, beats: e.beats })), barXs, { num: ts[0], den: ts[1] }, events.map((e) => e.probs))
      : events.map((e) => e.beats);

    events.forEach((e, j) => {
      if (e.note < 0) return;
      const h = heads[e.note]!;
      const p = probs[e.note]!;
      const exact = (lines.bottomAt(h.x) - h.y) / (lines.spacingAt(h.x) / 2);
      const midi = midiOf(h.pos, keySig, alts[e.note]);
      const [px, py] = fromStrip(tf, h.x, h.y);
      const [ix, iy] = toImage(px, py);
      const order = p.map((v, k) => [v, k] as const).sort((a, b) => b[0] - a[0]);
      notes.push({
        midi, beats: repaired[j]!, staff: si, x: ix, y: iy,
        pitchConf: Math.max(0, 1 - 2 * Math.abs(exact - h.pos)),
        durConf: order[0]![0],
        pitchAlts: [midiOf(h.pos + (exact > h.pos ? 1 : -1), keySig, undefined), midiOf(h.pos + (exact > h.pos ? -1 : 1), keySig, undefined)],
        durAlts: order.slice(1, 3).map(([, k]) => NOTE_TYPE_BEATS[k]! * (dotted[e.note] ? 1.5 : 1)),
      });
    });
  }
  return { notes, staves, used, barlines, keySig, timeSig };
}
