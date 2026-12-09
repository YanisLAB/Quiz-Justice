import type { AddressInfo } from 'node:net';
import { buildApp } from './app';
import { scheduleBackups } from './backup';
import { loadConfig } from './config';
import { openDatabase } from './db/connection';
import { createRepositories } from './db/repositories';
import type { HostAuth } from './http/auth';
import { readSeedDir, seedDatabase } from './seed';

const config = loadConfig();
const db = openDatabase(config.dbPath);
const repos = createRepositories(db);
seedDatabase(repos, readSeedDir(config.seedDir));
const stopBackups = scheduleBackups(db, config.backupDir);

// No room exists yet, so no organizer either: the room registry takes over at step 4.
const hostAuth: HostAuth = { isHost: () => false };
const app = await buildApp(config, { repos, hostAuth });
await app.listen({ host: config.host, port: config.port });

const { port } = app.server.address() as AddressInfo;
console.log(`Quiz prêt sur le port ${port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stopBackups();
    void app.close().then(() => {
      db.close();
      process.exit(0);
    });
  });
}
