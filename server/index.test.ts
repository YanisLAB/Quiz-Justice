import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dataDir = mkdtempSync(join(tmpdir(), 'quiz-server-'));
afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('server process', () => {
  it('prints the ready line, seeds the database, backs it up and stops cleanly', async () => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      env: { ...process.env, SERVER_PORT: '', PORT: '0', DB_PATH: join(dataDir, 'quiz.db') },
      stdio: ['ignore', 'pipe', 'inherit'],
    });

    const lines: string[] = [];
    const port = await new Promise<number>((resolve, reject) => {
      child.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        lines.push(...chunk.split('\n').filter(Boolean));
        const match = /^Quiz prêt sur le port (\d+)$/.exec(lines[0] ?? '');
        if (match) resolve(Number(match[1]));
      });
    });

    const res = await fetch(`http://127.0.0.1:${port}/api/themes`);
    const { themes } = (await res.json()) as { themes: { ready: boolean }[] };
    expect(themes).toHaveLength(10);
    expect(themes.every((theme) => theme.ready)).toBe(true);
    expect(existsSync(join(dataDir, 'quiz.db'))).toBe(true);
    expect(readdirSync(join(dataDir, 'backups'))).toHaveLength(1);

    const exitCode = await new Promise<number | null>((resolve) => {
      child.removeAllListeners('exit');
      child.on('exit', resolve);
      child.kill('SIGTERM');
    });
    expect(exitCode).toBe(0);
    expect(lines).toEqual([`Quiz prêt sur le port ${port}`]);
  }, 20_000);
});
