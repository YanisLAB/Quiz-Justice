import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startFakeGemini, wellBehaved } from '../../../server/generation/fake-gemini';
import { startBuiltServer, stopServer } from '../../support/built-server';
import { E2E_HOST_CODE, E2E_PORT, GEMINI_URL_VARIABLE } from './env';

/**
 * A fake Gemini that writes exactly what is asked. A test can hold its answers (`/e2e/hold`)
 * to see a generation in progress, then let them go (`/e2e/release`).
 */
async function startGemini() {
  let held = false;
  let waiting: (() => void)[] = [];
  const release = () => {
    held = false;
    for (const resume of waiting) resume();
    waiting = [];
  };
  const gemini = await startFakeGemini(async (request) => {
    if (request.url === '/e2e/hold') held = true;
    else if (request.url === '/e2e/release') release();
    else {
      if (held) await new Promise<void>((resume) => waiting.push(resume));
      return wellBehaved(request);
    }
    return { status: 200, body: {} };
  });
  return {
    url: gemini.url,
    close() {
      release();
      return gemini.close();
    },
  };
}

export default async function globalSetup() {
  const dir = mkdtempSync(join(tmpdir(), 'quiz-e2e-'));
  const gemini = await startGemini();
  const server = await startBuiltServer({
    port: E2E_PORT,
    dir,
    hostCode: E2E_HOST_CODE,
    geminiUrl: gemini.url,
  });
  process.env[GEMINI_URL_VARIABLE] = gemini.url;
  return async () => {
    await stopServer(server);
    await gemini.close();
    rmSync(dir, { recursive: true, force: true });
  };
}
