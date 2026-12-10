import { createHash } from 'node:crypto';
import type { Member, RoomState } from './types';

const cache = new Map<string, string>();

/**
 * What the others see of a player: everyone knows it, so it must not let anyone come back as
 * that player, which the private id does.
 */
export function publicId(code: string, pid: string): string {
  const key = `${code}:${pid}`;
  let id = cache.get(key);
  if (!id) {
    id = createHash('sha256').update(key).digest('base64url').slice(0, 12);
    if (cache.size > 10_000) cache.clear();
    cache.set(key, id);
  }
  return id;
}

/** The game's player behind a public id, for the organizer's actions. */
export function memberByPublicId(state: RoomState, id: string): Member | undefined {
  return state.game?.players.find((player) => publicId(state.code, player.pid) === id);
}
