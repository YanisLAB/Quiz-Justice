import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadLegacyData } from './legacy/load';
import { buildSeed } from './legacy/seed';

const SEED_DIR = join(import.meta.dirname, '../data/seed');

mkdirSync(SEED_DIR, { recursive: true });
const themes = buildSeed(loadLegacyData());
for (const theme of themes) {
  writeFileSync(join(SEED_DIR, `${theme.id}.json`), `${JSON.stringify(theme, null, 2)}\n`);
}
console.log(`${themes.length} thèmes écrits dans data/seed/`);
