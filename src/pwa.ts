import type { Store } from './storage/store';
import { en } from './i18n/en';
import { el } from './ui/dom';
import { isOn } from './features';

type InstallEvent = Event & { prompt(): Promise<unknown> };
let deferred: InstallEvent | null = null;

/** Keeps the browser's install prompt for the settings button. Call once at start. */
export function installPrompt(on: () => boolean = () => true): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Switched off: leave the browser's own install banner alone.
    if (!on()) return;
    e.preventDefault();
    deferred = e as InstallEvent;
  });
  window.addEventListener('appinstalled', () => { deferred = null; });
}

export const canInstall = (): boolean => deferred !== null;

export async function promptInstall(): Promise<void> {
  const e = deferred;
  deferred = null;
  await e?.prompt();
}

// Set by the Reload button. The first install also fires `controllerchange` (clients.claim), and a
// reload then would wipe whatever the child is doing (it emptied a half-typed song in e2e).
let reloadAsked = false;

function showUpdateToast(worker: ServiceWorker): void {
  if (document.querySelector('[data-testid="update-toast"]')) return;
  const reload = el('button', { type: 'button', class: 'btn small', testid: 'update-reload', text: en.updateReload });
  reload.addEventListener('click', () => {
    reloadAsked = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
  document.body.append(el('div', { class: 'update-toast', testid: 'update-toast', role: 'status' },
    el('span', { text: en.updateAvailable }), reload));
}

/** Registers `./sw.js` in production. A new worker waits until the child presses Reload. */
export function registerSw(store: Store): void {
  installPrompt(() => isOn(store, 'install'));
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadAsked) return;
    reloadAsked = false;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
    const watch = (w: ServiceWorker | null): void => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateToast(w);
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateToast(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
  }).catch(() => { /* offline support is optional */ });
}
