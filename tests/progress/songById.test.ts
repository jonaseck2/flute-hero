import { describe, expect, it } from 'vitest';
import { songById } from '../../src/progress/songById';
import { createStore } from '../../src/storage/store';
import { LIBRARY } from '../../src/library/songs';
import { exerciseById } from '../../src/progress/stations';
import { cardDrillById } from '../../src/progress/cards';

describe('songById', () => {
  const store = createStore(null);
  it('finds a stored song, an exercise and a card drill', () => {
    expect(songById(store, LIBRARY[0]!.id)?.id).toBe(LIBRARY[0]!.id);
    expect(songById(store, 'ex-1-1')).toEqual(exerciseById('ex-1-1'));
    expect(songById(store, 'ex-1-1')).not.toBeNull();
    expect(songById(store, 'card-N8')).toEqual(cardDrillById('card-N8'));
    expect(songById(store, 'card-N8')).not.toBeNull();
  });
  it('an unknown id gives null', () => {
    expect(songById(store, 'nope')).toBeNull();
    expect(songById(store, 'ex-99-1')).toBeNull();
  });
});
