import type { Store, WeeklyEntry } from '../storage/store';
import { en } from '../i18n/en';
import { el } from './dom';
import { weekStart } from '../game/progress';
import { localIsoDate } from './playModel';

export const CHART_WEEKS = 8;
const DAY_MS = 86_400_000;
export type ChartBar = { week: string; level: WeeklyEntry['level'] | null; mastery: number | null };

/** The last 8 weeks (Mondays, oldest first, the current week last). A week without play has null level and mastery. */
export function chartModel(weekly: WeeklyEntry[], todayIso: string): ChartBar[] {
  const monday = Date.parse(`${weekStart(todayIso)}T00:00:00Z`);
  const byWeek = new Map(weekly.map((w) => [w.week, w]));
  return Array.from({ length: CHART_WEEKS }, (_, i) => {
    const week = new Date(monday - (CHART_WEEKS - 1 - i) * 7 * DAY_MS).toISOString().slice(0, 10);
    const w = byWeek.get(week);
    return w ? { week, level: w.level, mastery: w.mastery } : { week, level: null, mastery: null };
  });
}

/** 8 bars of best mastery per week, level letter on top, empty weeks as gaps. Null when nothing is recorded. */
export function goalChart(store: Store, songId: string, today = localIsoDate(new Date())): HTMLElement | null {
  const bars = chartModel(store.getWeekly(songId), today);
  const played = bars.filter((b) => b.mastery !== null);
  if (played.length === 0) return null;
  const W = 280, H = 96, top = 16, base = H - 4, slot = W / CHART_WEEKS, bw = slot - 10;
  const parts = bars.map((b, i) => {
    const x = i * slot + 5;
    if (b.mastery === null || b.level === null) return `<line x1="${x}" x2="${x + bw}" y1="${base}" y2="${base}" class="gc-gap"/>`;
    const pct = Math.round(Math.min(1, b.mastery) * 100);
    const h = Math.max(3, (Math.min(1, b.mastery) * (base - top)));
    const letter = en.levelLetters[b.level] ?? '';
    const label = en.goalChartBar(b.week, en.levels[b.level] ?? letter, pct);
    return `<g><title>${label}</title><rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="3" class="gc-bar"/><text x="${x + bw / 2}" y="${base - h - 3}" text-anchor="middle" class="gc-letter">${letter}</text></g>`;
  });
  const wrap = el('div', { class: 'goal-chart', testid: 'goal-chart' }, el('h2', { text: en.goalChartTitle }));
  const svg = el('span', { class: 'gc-svg', role: 'img', 'aria-label': en.goalChartLabel(played.length) });
  svg.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" aria-hidden="true" preserveAspectRatio="xMidYMax meet">${parts.join('')}</svg>`;
  wrap.append(svg);
  return wrap;
}
