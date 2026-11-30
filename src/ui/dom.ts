import { en } from '../i18n/en';
type Attrs = Record<string, string | number | boolean | undefined>;

/** Small element builder. `testid` maps to data-testid. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'testid') e.dataset.testid = String(v);
    else if (k === 'class') e.className = String(v);
    else if (k === 'text') e.textContent = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) e.append(c);
  return e;
}

/** Back to the song list. */
export function backLink(): HTMLAnchorElement {
  const a = el('a', { class: 'back', href: '#/', 'aria-label': en.back });
  a.innerHTML =
    '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return a;
}

let toastTimer = 0;
/** One short message at the bottom of the screen. */
export function showToast(text: string, ms = 2600): void {
  let t = document.querySelector<HTMLElement>('[data-testid="toast"]');
  if (!t) {
    t = el('div', { class: 'toast', testid: 'toast', role: 'status' });
    document.body.append(t);
  }
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t!.classList.remove('show'), ms);
}
