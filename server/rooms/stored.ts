import { createHash, randomInt } from 'node:crypto';
import { CODE_ALPHABET } from '../../shared/protocol';
import { ROOM_STATE_VERSION, type RoomState } from './types';

/** Only this hash of the organizer's token is kept. */
export const tokenHash = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export const randomCode = (): string =>
  Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

/** A room saved before a restart, unless it was written by another version. */
export function readState(json: string, code: string): RoomState | null {
  try {
    const state = JSON.parse(json) as RoomState;
    return state.version === ROOM_STATE_VERSION && state.code === code ? state : null;
  } catch {
    return null;
  }
}
