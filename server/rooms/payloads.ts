import {
  ANSWER_MAX,
  NAME_MAX,
  PID_PATTERN,
  ROOM_CODE_PATTERN,
  type RoundRef,
  type SettingsPayload,
} from '../../shared/protocol';
import { ensure } from './errors';

/** What a client sends is untrusted: each field is checked before reaching a room. */
export type Fields = Record<string, unknown>;

export const asFields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : {};

const optional = <T>(value: unknown, read: (value: unknown) => T): T | undefined =>
  value === undefined || value === null ? undefined : read(value);

function readString(value: unknown, max: number): string {
  ensure(typeof value === 'string' && value.length <= max, 'invalid');
  return value;
}

function readBoolean(value: unknown): boolean {
  ensure(typeof value === 'boolean', 'invalid');
  return value;
}

function readInteger(value: unknown): number {
  ensure(Number.isInteger(value), 'invalid');
  return value as number;
}

export const readName = (value: unknown, fallback: string): string =>
  (typeof value === 'string' ? value.trim().slice(0, NAME_MAX) : '') || fallback;

export function readPid(value: unknown): string {
  ensure(typeof value === 'string' && PID_PATTERN.test(value), 'invalid');
  return value;
}

export function readCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  ensure(ROOM_CODE_PATTERN.test(code), 'invalid');
  return code;
}

/** A host token or host code. */
export const readSecret = (value: unknown): string | undefined =>
  optional(value, (secret) => readString(secret, 200));

export const readChoice = (value: unknown): string => readString(value, 64);

/** A player's public id. */
export const readPlayer = (value: unknown): string => readString(value, 32);

export function readStep(value: unknown): 1 | -1 {
  ensure(value === 1 || value === -1, 'invalid');
  return value;
}

export function readRoundRef(fields: Fields): RoundRef {
  const round = readInteger(fields.round);
  ensure(round >= 0, 'invalid');
  return { gameId: readString(fields.gameId, 64), round };
}

export const readPosition = (value: unknown): number | undefined => optional(value, readInteger);

/** Longer answers are cut, as the legacy site did. */
export const readAnswer = (value: unknown): string => readString(value, ANSWER_MAX * 10);

export function readSettings(fields: Fields): SettingsPayload {
  const hostName = optional(fields.hostName, (value) => readString(value, 200));
  return {
    questionCount: optional(fields.questionCount, readInteger),
    timeLimit: optional(fields.timeLimit, readInteger),
    hiddenColors: optional(fields.hiddenColors, readBoolean),
    hostPlays: optional(fields.hostPlays, readBoolean),
    hostName: hostName === undefined ? undefined : hostName.trim().slice(0, NAME_MAX),
  };
}
