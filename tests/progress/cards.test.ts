import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { cardDrillById, pickCards } from '../../src/progress/cards';
import { isSkillId, SKILL_IDS, type SkillId } from '../../src/progress/skills';
import { createStore, type Progression } from '../../src/storage/store';

const fresh = (): Progression => createStore(null).getProgression();
const credit = (p: Progression, ids: SkillId[]): Progression => {
  for (const id of ids) p.credited[id] = 'placement';
  return p;
};

describe('pickCards', () => {
  it('takes the gaps with the shallowest prerequisites first', () => {
    // N1 and R1 are the only gaps with a drill and nothing before them; N2, T1 and E2 wait for N1
    expect(pickCards(fresh(), LIBRARY).map((c) => c.node)).toEqual(['N1', 'R1']);
    expect(pickCards(credit(fresh(), ['N1']), LIBRARY).map((c) => c.node)).toEqual(['R1', 'N2', 'N4']);
  });
  it('orders equal depth by occurrence count', () => {
    const p = credit(fresh(), ['N1']);
    p.evidence.N2 = { recent: '0000', n: 4, days: ['2026-12-01'] };
    // R1 (depth 0), then depth 1: N2 has 4 occurrences and goes before N4 and T1 with none
    expect(pickCards(p, LIBRARY).map((c) => c.node)).toEqual(['R1', 'N2', 'N4']);
  });
  it('skips ignored gaps and a gap already hit at the mastery rate', () => {
    const p = credit(fresh(), ['N1']);
    p.ignored.push('R1');
    p.evidence.T1 = { recent: '1111', n: 4, days: ['2026-12-01'] };
    expect(pickCards(p, LIBRARY).map((c) => c.node)).not.toContain('R1');
    expect(pickCards(p, LIBRARY).map((c) => c.node)).not.toContain('T1');
  });
  it('gives each card a playable drill and a song whose other requirements are known', () => {
    const p = credit(fresh(), ['N1', 'R1', 'T1']);
    const cards = pickCards(p, LIBRARY);
    for (const c of cards) if (c.node !== 'E2') expect(c.drill.song?.id).toBe(`card-${c.node}`);
    const n2 = cards.find((c) => c.node === 'N2');
    expect(n2).toBeDefined();
    expect(cardDrillById('card-N2')?.notes.length).toBeGreaterThan(0);
    // jingle-bells also needs N3, which is unknown, so it is no card song
    expect(n2!.song?.id).not.toBe('jingle-bells');
  });
  it('gives the Ear card when no gap has a drill', () => {
    const p = fresh();
    for (const id of SKILL_IDS) p.credited[id] = 'placement';
    const cards = pickCards(p, LIBRARY);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.node).toBe('E1');
    expect(cards[0]!.drill.song).toBeNull();
  });
  it('card drill ids resolve only for nodes with a drill', () => {
    expect(cardDrillById('card-N8')).not.toBeNull();
    expect(cardDrillById('card-E1')).toBeNull();
    expect(cardDrillById('card-X9')).toBeNull();
    expect(isSkillId('N8')).toBe(true);
  });
});
