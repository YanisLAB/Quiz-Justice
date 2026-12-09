import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import { testRepos } from './test-support';

const deps = () => ({ repos: testRepos(false), hostAuth: { isHost: () => false } });

describe('HTTP app with a client build', () => {
  let root: string;
  let app: FastifyInstance;

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'quiz-app-'));
    const clientDir = join(root, 'dist/client');
    mkdirSync(join(clientDir, 'assets'), { recursive: true });
    writeFileSync(join(clientDir, 'index.html'), '<!doctype html><title>Quiz</title>');
    writeFileSync(join(clientDir, 'assets/app-123.js'), 'console.log(1)');
    app = await buildApp(loadConfig({ HOST_CODE: 'abc' }, root), deps());
  });

  afterAll(async () => {
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });

  it('serves index.html without caching', async () => {
    const res = await app.inject('/');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Quiz</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves hashed assets as immutable', async () => {
    const res = await app.inject('/assets/app-123.js');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('falls back to index.html for client routes', async () => {
    const res = await app.inject('/r/ABCD');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Quiz</title>');
  });

  it('answers 404 for missing files and unknown API routes', async () => {
    expect((await app.inject('/assets/missing.js')).statusCode).toBe(404);
    const api = await app.inject('/api/nothing');
    expect(api.statusCode).toBe(404);
    expect(api.json()).toEqual({ error: 'not_found' });
  });

  it('tells the client what is available', async () => {
    const res = await app.inject('/api/config');
    expect(res.json()).toEqual({ gemini: false, hostCodeRequired: true });
  });
});

describe('HTTP app without a client build', () => {
  it('still serves the API', async () => {
    const app = await buildApp(loadConfig({ GEMINI_API_KEY: 'key' }, '/nonexistent'), deps());
    expect((await app.inject('/api/config')).json()).toEqual({
      gemini: true,
      hostCodeRequired: false,
    });
    expect((await app.inject('/')).statusCode).toBe(404);
    await app.close();
  });
});
