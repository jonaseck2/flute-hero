const PATH = 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z';

/** A row of three stars, `n` of them filled. Decorative: callers give the text equivalent. */
export function starRow(n: number, cls = 'stars'): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = cls;
  wrap.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) {
    wrap.insertAdjacentHTML(
      'beforeend',
      `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : 'off'}" style="--i:${i}"><path d="${PATH}"/></svg>`,
    );
  }
  return wrap;
}
