import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { exerciseById } from './stations';
import { cardDrillById } from './cards';

/** A stored song, then a station exercise (`ex-*`), then a card drill (`card-*`). Every song route resolves ids here. */
export function songById(store: Store, id: string): Song | null {
  return store.listSongs().find((s) => s.id === id) ?? exerciseById(id) ?? cardDrillById(id);
}
