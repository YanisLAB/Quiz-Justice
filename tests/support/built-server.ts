import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface BuiltServerOptions {
  port: number;
  /** A temporary folder: the database starts empty and is seeded. */
  dir: string;
  hostCode: string;
  /** A local fake Gemini: nothing ever reaches Google. */
  geminiUrl: string;
  geminiRpm?: number;
}

/** Starts `dist/server` as in production, on its own database, and waits for « Quiz prêt ». */
export async function startBuiltServer(options: BuiltServerOptions): Promise<ChildProcess> {
  if (!existsSync('dist/server/index.js')) throw new Error("Lance d'abord npm run build.");
  const port = String(options.port);
  const server = spawn(process.execPath, ['dist/server/index.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: port,
      SERVER_PORT: port,
      DB_PATH: join(options.dir, 'quiz.db'),
      HOST_CODE: options.hostCode,
      GEMINI_API_KEY: 'fake',
      GEMINI_BASE_URL: options.geminiUrl,
      GEMINI_RPM: String(options.geminiRpm ?? 60),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    server.stdout?.on('data', (chunk: Buffer) => {
      if (String(chunk).includes('Quiz prêt')) resolve();
    });
    server.once('exit', (code) => reject(new Error(`Le serveur s'est arrêté (code ${code}).`)));
  });
  return server;
}

export async function stopServer(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once('exit', resolve));
  server.kill('SIGTERM');
  await exited;
}
