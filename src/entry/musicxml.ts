import type { TimeSig } from '../song/types';
import { supportedSig, topLine, type ImportLine, type RawNote } from './importSong';

/** A parsed XML element. Text is the concatenated direct text content. */
export type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (Object.hasOwn(ENT, e) ? ENT[e]! : m));

/** A small XML reader: elements, attributes, text, CDATA. Throws on unbalanced tags. */
export function parseXml(src: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|(<)/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const top = stack[stack.length - 1]!;
    const [, cdata, close, name, attrSrc, selfClose, text, stray] = m;
    if (stray) throw new Error('bad markup');
    if (cdata !== undefined) top.text += cdata;
    else if (text !== undefined) top.text += decode(text);
    else if (name) {
      if (close) {
        if (top.name !== name) throw new Error(`unbalanced </${name}>`);
        stack.pop();
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const a of (attrSrc ?? '').matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]!] = decode(a[2] ?? a[3] ?? '');
      const node: XmlNode = { name, attrs, children: [], text: '' };
      top.children.push(node);
      if (!selfClose) stack.push(node);
    }
  }
  if (stack.length !== 1) throw new Error('unclosed element');
  return root;
}

const child = (n: XmlNode | undefined, name: string): XmlNode | undefined => n?.children.find((c) => c.name === name);
const kids = (n: XmlNode | undefined, name: string): XmlNode[] => n?.children.filter((c) => c.name === name) ?? [];
const num = (n: XmlNode | undefined): number => (n ? Number(n.text.trim()) : Number.NaN);
function find(n: XmlNode, pred: (x: XmlNode) => boolean): XmlNode | undefined {
  if (pred(n)) return n;
  for (const c of n.children) {
    const hit = find(c, pred);
    if (hit) return hit;
  }
  return undefined;
}

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * MusicXML (score-partwise): one line per part and voice. Chord notes compete with their main
 * note for the top line. Tied notes merge. A short first measure is a pickup, so position 0
 * stays a bar line. A corrupt file gives [].
 */
export function parseMusicXml(xml: string): ImportLine[] {
  try {
    return read(parseXml(xml));
  } catch {
    return [];
  }
}

function read(doc: XmlNode): ImportLine[] {
  const score = child(doc, 'score-partwise');
  if (!score) return [];
  const tempoNode = find(score, (x) => x.name === 'sound' && x.attrs.tempo !== undefined);
  const tempo = Number(tempoNode?.attrs.tempo);
  const bpm = Number.isFinite(tempo) && tempo > 0 ? tempo : 100;
  const fifths = num(child(find(score, (x) => x.name === 'key' && !!child(x, 'fifths')), 'fifths'));
  const keySig = Number.isFinite(fifths) ? fifths : 0;
  const time = find(score, (x) => x.name === 'time' && !!child(x, 'beats'));
  const timeSig: TimeSig = time ? supportedSig(num(child(time, 'beats')), num(child(time, 'beat-type'))) : [4, 4];
  const bar = (timeSig[0] * 4) / timeSig[1];

  const names = new Map<string, string>();
  for (const sp of kids(child(score, 'part-list'), 'score-part')) {
    names.set(sp.attrs.id ?? '', child(sp, 'part-name')?.text.trim() || child(sp, 'part-abbreviation')?.text.trim() || '');
  }

  const lines: ImportLine[] = [];
  kids(score, 'part').forEach((part, pi) => {
    const voices = new Map<string, RawNote[]>();
    const lastByPitch = new Map<string, Map<number, RawNote>>(); // voice -> pitch -> latest note
    let divisions = 1;
    let start = 0; // measure start, quarters
    let firstMeasure = true;
    for (const measure of kids(part, 'measure')) {
      let pos = 0;
      let len = 0;
      let lastStart = 0;
      for (const el of measure.children) {
        if (el.name === 'attributes') {
          const d = num(child(el, 'divisions'));
          if (Number.isFinite(d) && d > 0) divisions = d;
        } else if (el.name === 'backup' || el.name === 'forward') {
          const d = num(child(el, 'duration'));
          if (!Number.isFinite(d)) throw new Error('bad duration');
          pos += (el.name === 'backup' ? -d : d) / divisions;
        } else if (el.name === 'note') {
          if (child(el, 'grace')) continue;
          const d = num(child(el, 'duration'));
          if (!Number.isFinite(d) || d < 0) throw new Error('bad duration');
          const dur = d / divisions;
          const chord = !!child(el, 'chord');
          const at = chord ? lastStart : pos;
          if (!chord) {
            lastStart = pos;
            pos += dur;
          }
          const p = child(el, 'pitch');
          if (p && !child(el, 'rest') && !child(el, 'cue')) {
            const step = child(p, 'step')?.text.trim() ?? '';
            const semi = Object.hasOwn(SEMI, step) ? SEMI[step] : undefined;
            const alter = child(p, 'alter') ? Math.round(num(child(p, 'alter'))) : 0;
            const oct = num(child(p, 'octave'));
            if (semi === undefined || !Number.isFinite(oct) || !Number.isFinite(alter)) throw new Error('bad pitch');
            const midi = 12 * (oct + 1) + semi + alter;
            const voice = child(el, 'voice')?.text.trim() || '1';
            const list = voices.get(voice) ?? [];
            voices.set(voice, list);
            const tieStop = kids(el, 'tie').some((t) => t.attrs.type === 'stop') ||
              kids(child(el, 'notations'), 'tied').some((t) => t.attrs.type === 'stop');
            const startQ = start + at;
            const open = lastByPitch.get(voice);
            const prev = tieStop ? open?.get(midi) : undefined;
            const joins = prev !== undefined && Math.abs(prev.startQ + prev.lenQ - startQ) < 1e-6;
            if (joins) prev.lenQ += dur;
            else {
              const note = { midi, startQ, lenQ: dur };
              list.push(note);
              const m = open ?? new Map<number, RawNote>();
              m.set(midi, note);
              lastByPitch.set(voice, m);
            }
          }
        }
        len = Math.max(len, pos);
      }
      // A short first measure is a pickup: shift so the next bar line falls on a whole bar.
      if (firstMeasure && len > 0 && len < bar - 1e-9) {
        for (const l of voices.values()) for (const n of l) n.startQ += bar - len;
        start = bar;
      } else start += len;
      if (len > 0) firstMeasure = false;
    }
    const label = names.get(part.attrs.id ?? '') || `Part ${pi + 1}`;
    const ids = [...voices.keys()].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    ids.forEach((v, vi) => {
      const notes = topLine(voices.get(v)!);
      if (!notes.length) return;
      lines.push({ label: vi === 0 ? label : `${label} · voice ${v}`, noteCount: notes.length, notes, bpm, timeSig, keySig });
    });
  });
  return lines;
}
