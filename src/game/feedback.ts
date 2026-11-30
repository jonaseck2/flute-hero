export function hint(target: number, played: number): 'ok' | 'higher' | 'lower' | 'squeak' {
  if (played === target) return 'ok';
  if (played - target === 12) return 'squeak';
  return played < target ? 'higher' : 'lower';
}
