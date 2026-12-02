import type { Fingering, Hole } from '../song/fingering';

// Geometry in a 40 × 120 viewBox. The recorder stands upright, head at the top.
// Drawn as a turned baroque recorder: rounded beak, window, a ring at each joint, a tapered body and a flared foot.
// Only currentColor, at a few opacities, so the caller's text colour sets the ink.
const BODY_X = 25;
const THUMB_X = 9;
const HOLE_Y = [31, 41, 51, 64, 74, 86, 97]; // holes 1..7
const R = 3.2;
const PAIR_BIG = { dx: -2.4, r: 2.6 };
const PAIR_SMALL = { dx: 3.0, r: 1.7 };
const LINE = 'stroke="currentColor" stroke-width="0.8" stroke-linejoin="round" stroke-linecap="round"';
const WOOD = 'fill="currentColor" fill-opacity="0.14"';

type State = 'closed' | 'open' | 'half';
const state = (h: Hole): State => (h === 1 ? 'closed' : h === 0 ? 'open' : 'half');

function hole(id: string, cx: number, cy: number, r: number, s: State): string {
  // Open: a dark well with a thin rim. Closed: a solid disc. Half: the left half solid.
  const fill = s === 'closed' ? 'fill="currentColor"' : 'fill="currentColor" fill-opacity="0.06"';
  let out = `<circle class="hole ${s}" data-hole="${id}" cx="${cx}" cy="${cy}" r="${r}" ${fill} stroke="currentColor" stroke-width="0.9"/>`;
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

const ring = (y: number, w: number): string =>
  `<rect x="${BODY_X - w / 2}" y="${y}" width="${w}" height="3.2" rx="1.6" ${WOOD} fill-opacity="0.24" ${LINE}/>`;

const BODY =
  // beak: rounded tip, sides curving out into the head
  `<path d="M21.2 4.2Q25 1.6 28.8 4.2L29.6 13Q30 17.5 31.6 19.6L18.4 19.6Q20 17.5 20.4 13Z" ${WOOD} ${LINE}/>` +
  // windway mouth and the window (labium)
  `<path d="M22.6 4.4Q25 3.3 27.4 4.4" fill="none" ${LINE} stroke-opacity="0.7"/>` +
  `<rect x="22.4" y="12.4" width="5.2" height="3.4" rx="1.2" fill="currentColor" fill-opacity="0.55"/>` +
  ring(19.4, 14.4) +
  // body: a gentle taper towards the foot
  `<path d="M19.6 22.6H30.4L29.4 103.2H20.6Z" ${WOOD} ${LINE}/>` +
  ring(103, 12.6) +
  // foot: flares into a rounded bell
  `<path d="M20.6 106.2H29.4Q29.8 111 32.4 114.6Q33.4 116.4 31.6 116.9H18.4Q16.6 116.4 17.6 114.6Q20.2 111 20.6 106.2Z" ${WOOD} ${LINE}/>`;

/** SVG markup for one fingering. Drawn in currentColor only, so the caller's text colour sets the ink. */
export function fingeringSvg(f: Fingering, size: number): string {
  const bell = f.bellClosed
    ? `<rect class="bell" x="16.8" y="117.4" width="16.4" height="2.4" rx="1.2" fill="currentColor"/>`
    : '';
  // The thumb hole is on the back: drawn beside hole 1, joined to the body by a short dotted line.
  const thumbLink = `<path d="M${THUMB_X + R + 1} ${HOLE_Y[0]}H19" fill="none" stroke="currentColor" stroke-width="0.7" stroke-dasharray="0.8 1.4" stroke-linecap="round" stroke-opacity="0.6"/>`;
  const thumb = hole('thumb', THUMB_X, HOLE_Y[0]!, R, state(f.thumb));
  const front = f.holes
    .slice(0, 5)
    .map((h, i) => hole(String(i + 1), BODY_X, HOLE_Y[i]!, R, state(h)))
    .join('');
  const doubles = pair(6, HOLE_Y[5]!, f.holes[5]) + pair(7, HOLE_Y[6]!, f.holes[6]);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="fingering" viewBox="0 0 40 120" ` +
    `width="${(size / 3).toFixed(1)}" height="${size}" aria-hidden="true">` +
    BODY + bell + thumbLink + thumb + front + doubles +
    `</svg>`
  );
}

/** The fingering legend as an element. Decorative: callers give the note name as text. */
export function renderFingering(f: Fingering, size: number): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = fingeringSvg(f, size);
  return t.content.firstElementChild as SVGSVGElement;
}
