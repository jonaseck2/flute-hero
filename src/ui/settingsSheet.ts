import type { Store } from '../storage/store';
import { en } from '../i18n/en';
import { el } from './dom';
import { GOAL_MINUTES, THEMES, type Goal } from '../game/progress';

export function applyTheme(name: string): void {
  if (name === 'default') document.documentElement.removeAttribute('data-fh-theme');
  else document.documentElement.setAttribute('data-fh-theme', name);
}

/** Bottom sheet with goal, theme and staff default. Saves on every change. */
export function openSettingsSheet(store: Store, onChange: () => void): void {
  const s = store.getSettings();
  const unlocked = new Set(['default', ...store.getThemes()]);
  const opener = document.activeElement as HTMLElement | null;

  const minutes = el('select', { testid: 'goal-minutes', id: 'goal-minutes' },
    ...GOAL_MINUTES.map((m) => el('option', { value: m, text: `${m}`, selected: m === s.goal.minutes })));
  const days = el('select', { testid: 'goal-days', id: 'goal-days' },
    ...[1, 2, 3, 4, 5, 6, 7].map((d) => el('option', { value: d, text: `${d}`, selected: d === s.goal.days })));
  const saveGoal = (): void => {
    store.setSettings({ goal: { minutes: Number(minutes.value) as Goal['minutes'], days: Number(days.value) } });
    onChange();
  };
  minutes.addEventListener('change', saveGoal);
  days.addEventListener('change', saveGoal);

  const themeBtns = THEMES.filter((t) => unlocked.has(t)).map((t) => {
    const b = el('button', { type: 'button', class: 'theme-btn', testid: `theme-${t}`, 'data-theme-name': t, 'aria-pressed': String(t === store.getSettings().theme) },
      el('span', { class: 'swatch', 'data-swatch': t, 'aria-hidden': 'true' }),
      el('span', { text: en.themeNames[t] ?? t }));
    b.addEventListener('click', () => {
      store.setSettings({ theme: t });
      applyTheme(t);
      for (const o of themeBtns) o.setAttribute('aria-pressed', String(o === b));
    });
    return b;
  });

  const staff = el('input', { type: 'checkbox', testid: 'staff-default', id: 'staff-default', checked: s.staff });
  staff.addEventListener('change', () => store.setSettings({ staff: staff.checked }));

  const close = (): void => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close(); };
  const closeBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'settings-close', text: en.close });
  closeBtn.addEventListener('click', close);

  const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title', testid: 'settings-sheet' },
    el('h2', { id: 'sheet-title', text: en.settings }),
    el('label', { class: 'field', for: 'goal-minutes' }, el('span', { text: en.goalMinutes }), minutes),
    el('label', { class: 'field', for: 'goal-days' }, el('span', { text: en.goalDays }), days),
    el('div', { class: 'field' }, el('span', { text: en.themeHeading }), el('div', { class: 'themes' }, ...themeBtns)),
    el('label', { class: 'check', for: 'staff-default' }, staff, el('span', { text: en.staffDefault })),
    closeBtn);
  const backdrop = el('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(backdrop);
  minutes.focus();
}
