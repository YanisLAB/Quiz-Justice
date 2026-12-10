import { ApiError } from '../api';
import { ERRORS, LOBBY, NO_SERVER, PROMPT_STEPS } from '../labels';

const TEXTS: Record<string, string> = {
  offline: NO_SERVER,
  not_host: ERRORS.not_host,
  host_code: LOBBY.hostCodeWrong,
  host_code_unset: LOBBY.hostCodeUnset,
  rate_limited: ERRORS.rate_limited,
};

export const apiErrorText = (error: unknown, fallback = PROMPT_STEPS.unavailable): string =>
  (error instanceof ApiError && TEXTS[error.code]) || fallback;
