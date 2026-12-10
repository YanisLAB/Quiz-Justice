import type { ErrorCode } from '../../shared/protocol';

/** An action refused for a reason the player can be told. */
export class RoomError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export function ensure(condition: unknown, code: ErrorCode): asserts condition {
  if (!condition) throw new RoomError(code);
}
