import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('server process', () => {
  it('prints the ready line, serves the API and stops cleanly', async () => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      env: { ...process.env, SERVER_PORT: '', PORT: '0' },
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

    const res = await fetch(`http://127.0.0.1:${port}/api/config`);
    expect(res.status).toBe(200);

    const exitCode = await new Promise<number | null>((resolve) => {
      child.removeAllListeners('exit');
      child.on('exit', resolve);
      child.kill('SIGTERM');
    });
    expect(exitCode).toBe(0);
    expect(lines).toEqual([`Quiz prêt sur le port ${port}`]);
  }, 20_000);
});
