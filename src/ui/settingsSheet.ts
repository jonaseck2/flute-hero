import type { Store } from '../storage/store';
import { en } from '../i18n/en';
import { el } from './dom';
import { INSTRUMENTS, type InstrumentId } from '../song/instruments';
import { FEATURES, isOn, pianoChosen, RECORDER_ONLY } from '../features';
import { openPianoSetup } from './pianoSetup';
import { DRUM_VOLUME_CAP, HEADPHONES_REQUIRED } from '../audio/drumConfig';
import type { Persona } from '../storage/store';
import { tunerHref } from './router';
import { canInstall, promptInstall } from '../pwa';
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

  const instIds = (Object.keys(INSTRUMENTS) as InstrumentId[]).filter((id) => id !== 'piano' || s.features.piano);
  const instBtns = instIds.map((id) => {
    const b = el('button', { type: 'button', class: 'theme-btn', testid: `instrument-${id}`, 'aria-pressed': String(id === s.instrument), text: en.instrumentNames[id] ?? id });
    b.addEventListener('click', () => {
      const was = pianoChosen(store);
      store.setSettings({ instrument: id });
      for (const o of instBtns) o.setAttribute('aria-pressed', String(o === b));
      onChange();
      if (pianoChosen(store) === was) return;
      // The piano has its own rows and hides the recorder's, so the sheet is built again.
      close();
      openSettingsSheet(store, onChange);
      document.querySelector<HTMLElement>(`[data-testid="instrument-${id}"]`)?.focus();
      if (pianoChosen(store) && store.getSettings().pianoCents === null) openPianoSetup(store, onChange);
    });
    return b;
  });

  const personaBtns = ([['path', en.personaPath, 'persona-path'], ['explorer', en.personaExplorer, 'persona-explorer'], ['free', en.personaFree, 'persona-free']] as [Persona, string, string][]).map(([id, label, testid]) => {
    const b = el('button', { type: 'button', class: 'theme-btn', testid, 'aria-pressed': String(id === s.persona), text: label });
    b.addEventListener('click', () => {
      store.setSettings({ persona: id });
      for (const o of personaBtns) o.setAttribute('aria-pressed', String(o === b));
      onChange();
    });
    return b;
  });

  const staff = el('input', { type: 'checkbox', testid: 'staff-default', id: 'staff-default', checked: s.staff });
  staff.addEventListener('change', () => store.setSettings({ staff: staff.checked }));

  const volume = el('input', { type: 'range', testid: 'drum-volume', id: 'drum-volume', min: '0', max: String(DRUM_VOLUME_CAP), step: String(DRUM_VOLUME_CAP / 20), value: String(s.drumVolume) });
  volume.style.minHeight = '44px';
  volume.addEventListener('input', () => store.setSettings({ drumVolume: Number(volume.value) }));
  const phones = el('input', { type: 'checkbox', testid: 'drum-headphones', id: 'drum-headphones', checked: s.headphones });
  phones.addEventListener('change', () => store.setSettings({ headphones: phones.checked }));
  const drumExtras = [
    el('label', { class: 'field', for: 'drum-volume' }, el('span', { text: en.drumVolume }), volume),
    el('label', { class: 'check', for: 'drum-headphones' }, phones,
      el('span', {}, el('span', { text: en.drumHeadphones }), el('small', { class: 'help', text: ` ${en.drumHeadphonesNote}` }))),
  ];

  const piano = pianoChosen(store);
  const pianoBtn = piano ? el('button', { type: 'button', class: 'btn ghost small', testid: 'piano-setup-open', text: en.piano.setup }) : null;
  pianoBtn?.addEventListener('click', () => openPianoSetup(store, onChange));

  const featureRows = FEATURES.filter((f) => !piano || !RECORDER_ONLY.has(f.id)).flatMap((f) => {
    const box = el('input', { type: 'checkbox', testid: `feature-${f.id}`, id: `feature-${f.id}`, checked: s.features[f.id] });
    box.addEventListener('change', () => {
      store.setSettings({ features: { [f.id]: box.checked } });
      if (f.id === 'themes') applyTheme(isOn(store, 'themes') ? store.getSettings().theme : 'default');
      onChange();
      // Rebuild so dependent rows (goal, themes, staff default) appear or vanish.
      close();
      openSettingsSheet(store, onChange);
      document.querySelector<HTMLElement>(`[data-testid="feature-${f.id}"]`)?.focus();
    });
    const label = f.id === 'fifeDrum' && HEADPHONES_REQUIRED ? `${f.label} - ${en.drumHeadphonesNeed.toLowerCase()}` : f.label;
    const row = el('label', { class: 'check', for: `feature-${f.id}` }, box,
      el('span', {}, el('span', { text: label }), el('small', { class: 'help', text: ` ${f.help}` })));
    return f.id === 'fifeDrum' && s.features.fifeDrum ? [row, ...drumExtras] : [row];
  });

  const installBtn = isOn(store, 'install') && canInstall()
    ? el('button', { type: 'button', class: 'btn small', testid: 'install-app', text: en.installApp })
    : null;
  installBtn?.addEventListener('click', () => { void promptInstall().then(() => installBtn.remove()); });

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
    isOn(store, 'weeklyGoal') && el('label', { class: 'field', for: 'goal-minutes' }, el('span', { text: en.goalMinutes }), minutes),
    isOn(store, 'weeklyGoal') && el('label', { class: 'field', for: 'goal-days' }, el('span', { text: en.goalDays }), days),
    isOn(store, 'themes') && el('div', { class: 'field' }, el('span', { text: en.themeHeading }), el('div', { class: 'themes' }, ...themeBtns)),
    isOn(store, 'instruments') && el('div', { class: 'field' }, el('span', { text: en.instrumentHeading }), el('div', { class: 'themes' }, ...instBtns), pianoBtn),
    isOn(store, 'progression') && el('div', { class: 'field' }, el('span', { text: en.persona }), el('div', { class: 'themes' }, ...personaBtns), el('small', { class: 'help', text: en.personaHelp })),
    isOn(store, 'staff') && el('label', { class: 'check', for: 'staff-default' }, staff, el('span', { text: en.staffDefault })),
    installBtn,
    el('div', { class: 'sheet-actions' },
      isOn(store, 'tuner') && el('a', { class: 'btn ghost small', href: tunerHref(), testid: 'tuner-link', text: en.tunerLink }),
      el('a', { class: 'btn ghost small', href: 'pitch-test.html', testid: 'mic-test-link', text: en.micTest })),
    el('h3', { text: en.featuresHeading }),
    ...featureRows,
    closeBtn);
  const backdrop = el('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(backdrop);
  (isOn(store, 'weeklyGoal') ? minutes : closeBtn).focus();
}
