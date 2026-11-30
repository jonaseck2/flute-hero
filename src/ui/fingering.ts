import type { Fingering, Hole } from '../song/fingering';

// Geometry in a 40 × 120 viewBox. The recorder stands upright, head at the top.
const BODY_X = 25;
const THUMB_X = 9;
const HOLE_Y = [30, 40, 50, 65, 75, 87, 99]; // holes 1..7
const R = 3.4;
const PAIR_BIG = { dx: -2.6, r: 2.8 };
const PAIR_SMALL = { dx: 3.2, r: 1.8 };
const STROKE = 'stroke="currentColor" stroke-width="1.2"';

type State = 'closed' | 'open' | 'half';
const state = (h: Hole): State => (h === 1 ? 'closed' : h === 0 ? 'open' : 'half');

function hole(id: string, cx: number, cy: number, r: number, s: State): string {
  const fill = s === 'closed' ? 'currentColor' : 'none';
  let out = `<circle class="hole ${s}" data-hole="${id}" cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${STROKE}/>`;
  // Half: the left half of the disc filled.
  if (s === 'half') out += `<path d="M${cx} ${cy - r}A${r} ${r} 0 0 0 ${cx} ${cy + r}Z" fill="currentColor"/>`;
  return out;
}

/** A double hole. 0.5 closes the larger hole only. */
function pair(n: 6 | 7, cy: number, h: Hole): string {
  const big: State = h === 0 ? 'open' : 'closed';
  const small: State = h === 1 ? 'closed' : 'open';
  return (
    hole(`${n}a`, BODY_X + PAIR_BIG.dx, cy, PAIR_BIG.r, big) +
    hole(`${n}b`, BODY_X + PAIR_SMALL.dx, cy, PAIR_SMALL.r, small)
  );
}

/** SVG markup for one fingering. Drawn in currentColor only, so the caller's text colour sets the ink. */
export function fingeringSvg(f: Fingering, size: number): string {
  const body =
    // head with the windway, then a slightly tapered body and the foot
    `<path d="M19 2h12l1 10-1.5 4h-9L20 12z" fill="none" ${STROKE} stroke-linejoin="round"/>` +
    `<rect x="22.5" y="7" width="5" height="2.4" rx="0.6" fill="currentColor" opacity="0.5"/>` +
    `<path d="M20.5 16h9l-0.8 90h-7.4z" fill="none" ${STROKE} stroke-linejoin="round" opacity="0.55"/>` +
    `<path d="M20.8 106h8.4l1.4 10h-11.2z" fill="none" ${STROKE} stroke-linejoin="round" opacity="0.55"/>`;
  const bell = f.bellClosed
    ? `<rect class="bell" x="17" y="117" width="16" height="2.4" rx="1.2" fill="currentColor"/>`
    : '';
  const thumb = hole('thumb', THUMB_X, HOLE_Y[0]!, R, state(f.thumb));
  const front = f.holes
    .slice(0, 5)
    .map((h, i) => hole(String(i + 1), BODY_X, HOLE_Y[i]!, R, state(h)))
    .join('');
  const doubles = pair(6, HOLE_Y[5]!, f.holes[5]) + pair(7, HOLE_Y[6]!, f.holes[6]);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="fingering" viewBox="0 0 40 120" ` +
    `width="${(size / 3).toFixed(1)}" height="${size}" aria-hidden="true">` +
    body + bell + thumb + front + doubles +
    `</svg>`
  );
}

/** The fingering legend as an element. Decorative: callers give the note name as text. */
export function renderFingering(f: Fingering, size: number): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = fingeringSvg(f, size);
  return t.content.firstElementChild as SVGSVGElement;
}
