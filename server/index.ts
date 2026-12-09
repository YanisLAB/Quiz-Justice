import type { AddressInfo } from 'node:net';
import { buildApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const app = await buildApp(config);
await app.listen({ host: config.host, port: config.port });

const { port } = app.server.address() as AddressInfo;
console.log(`Quiz prêt sur le port ${port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
