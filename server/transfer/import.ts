import type { ImportReport } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import { transaction } from '../db/transaction';
import { EXPORT_FORMAT } from './export';
import { isFields } from './format';
import { importLegacy, isLegacyData } from './import-legacy';
import { importOwnFormat } from './import-own';

/**
 * Imports our export or the old site's localStorage, all or nothing. Returns null when the
 * content is neither.
 */
export function importData(repos: Repositories, input: unknown, now: number): ImportReport | null {
  if (isFields(input) && input.format === EXPORT_FORMAT) {
    return transaction(repos.db, () => importOwnFormat(repos, input, now));
  }
  if (isLegacyData(input)) return transaction(repos.db, () => importLegacy(repos, input, now));
  return null;
}
