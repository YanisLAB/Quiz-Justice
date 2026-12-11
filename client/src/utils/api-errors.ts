import { ApiError } from '../api';
import { ERRORS, LOBBY, NEW_THEME, NO_SERVER, PROMPT_STEPS, THEME_ERRORS } from '../labels';

const TEXTS: Record<string, string> = {
  ...THEME_ERRORS,
  offline: NO_SERVER,
  not_host: ERRORS.not_host,
  host_code: LOBBY.hostCodeWrong,
  host_code_unset: LOBBY.hostCodeUnset,
  rate_limited: ERRORS.rate_limited,
};

export function apiErrorText(error: unknown, fallback = PROMPT_STEPS.unavailable): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === 'too_few') {
    return NEW_THEME.tooFew(Number(error.details.valid), Number(error.details.total));
  }
  return TEXTS[error.code] ?? fallback;
}
