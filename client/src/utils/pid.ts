import { CODE_ALPHABET } from '../../../shared/protocol';

/** `crypto.getRandomValues` works over plain HTTP, unlike `crypto.randomUUID`. */
export function newPid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return 'p' + Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}
