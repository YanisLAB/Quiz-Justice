/**
 * Captures every screen in desktop and phone sizes, into screenshots/ (kept out of Git).
 * Starts the built server on a temporary database: run `npm run screenshots`.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  reply,
  startFakeGemini,
  wellBehaved,
  type FakeGemini,
} from '../server/generation/fake-gemini';

const PORT = Number(process.env.SCREENSHOT_PORT) || 3190;
const BASE = `http://localhost:${PORT}`;
const OUT = 'screenshots';
const HOST_CODE = 'captures';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const PLAYERS = ['Alice', 'Bob', 'Chloé'];
const taken: string[] = [];

async function startServer(dir: string, gemini: string): Promise<ChildProcess> {
  if (!existsSync('dist/server/index.js')) throw new Error("Lance d'abord npm run build.");
  const port = String(PORT);
  const server = spawn(process.execPath, ['dist/server/index.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: port,
      SERVER_PORT: port,
      DB_PATH: join(dir, 'quiz.db'),
      HOST_CODE,
      // A local fake Gemini: nothing reaches Google, and the end-of-game fill completes.
      GEMINI_API_KEY: 'captures',
      GEMINI_BASE_URL: gemini,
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

async function newPage(browser: Browser, viewport: typeof DESKTOP): Promise<Page> {
  const context = await browser.newContext({ viewport, locale: 'fr-FR' });
  return context.newPage();
}

/** One screen, as seen on a computer and on a phone. Dialogs are taken as they appear. */
async function capture(page: Page, name: string, fullPage = true) {
  const size = page.viewportSize() ?? DESKTOP;
  for (const [format, viewport] of [
    ['ordinateur', DESKTOP],
    ['telephone', PHONE],
  ] as const) {
    await page.setViewportSize(viewport);
    await page.evaluate('document.fonts.ready');
    await page.waitForTimeout(300);
    const path = `${OUT}/${name}-${format}.png`;
    await page.screenshot({ path, fullPage, animations: 'disabled' });
    taken.push(path);
  }
  await page.setViewportSize(size);
}

async function hostToken(context: BrowserContext, code: string): Promise<string> {
  const { origins } = await context.storageState();
  const stored = origins[0]?.localStorage.find((item) => item.name === 'quiz.hostTokens');
  return (JSON.parse(stored?.value ?? '{}') as Record<string, string>)[code] ?? '';
}

/** A custom theme with a few questions only: it shows « en préparation ». */
async function customThemeFile(code: string, token: string): Promise<Buffer> {
  const response = await fetch(`${BASE}/api/export`, {
    headers: { 'x-room-code': code, 'x-host-token': token, 'x-host-code': HOST_CODE },
  });
  const data = (await response.json()) as { questions: { themeId: string }[] };
  const now = Date.now();
  const theme = {
    id: 'u-cinema',
    name: 'Cinéma français',
    description: "Les films et les acteurs français des années 90 à aujourd'hui.",
    categories: ['Comédies', 'Drames', 'Acteurs', 'Réalisateurs', 'Répliques cultes'],
    base: false,
    createdAt: now,
  };
  const questions = data.questions
    .filter((question) => question.themeId === 'pop')
    .slice(0, 12)
    .map((question) => ({ ...question, themeId: theme.id, origin: 'imported', playCount: 0 }));
  const file = {
    format: 'quiz-entre-potes',
    version: 1,
    exportedAt: now,
    themes: [theme],
    questions,
    games: [],
  };
  return Buffer.from(JSON.stringify(file));
}

async function questionType(page: Page): Promise<'qcm' | 'num' | 'txt'> {
  await page.locator('h2.q').waitFor();
  if (await page.locator('.opts').count()) return 'qcm';
  // textContent, not innerText: the label is shown in capitals by CSS.
  const label = (await page.locator('label[for="answer"]').textContent()) ?? '';
  return label.toLowerCase().includes('chiffres') ? 'num' : 'txt';
}

const ANSWERS = { num: ['1500', '-12', '42'], txt: ['Paris', 'Lyon', 'Aucune idée'] };

async function answer(page: Page, type: 'qcm' | 'num' | 'txt', index: number) {
  if (type === 'qcm')
    await page
      .locator('.opt')
      .nth(index % 2)
      .click();
  else await page.locator('#answer').fill(ANSWERS[type][index]);
  await page.getByRole('button', { name: 'Valider' }).click();
  await page.getByText('Réponse envoyée').waitFor();
}

async function lobby(host: Page, players: Page[]) {
  await host.goto(BASE);
  await capture(host, '01-accueil');
  await host.locator('#name').fill('Camille');
  await host.getByRole('button', { name: 'Créer une room' }).click();
  await host.locator('#host-code').fill(HOST_CODE);
  await host.getByRole('button', { name: 'Valider' }).click();
  await host.waitForURL(/\/room\/[A-Z0-9]{4}$/);
  const code = host.url().slice(-4);

  for (const [index, page] of players.entries()) {
    await page.goto(`${BASE}/r/${code}`);
    await page.locator('#name').fill(PLAYERS[index]);
    await page.getByRole('button', { name: 'Rejoindre' }).click();
    await page.getByText('Tu es dans la room').waitFor();
  }

  const token = await hostToken(host.context(), code);
  await host.locator('input[type="file"]').setInputFiles({
    name: 'export.json',
    mimeType: 'application/json',
    buffer: await customThemeFile(code, token),
  });
  await host.getByText('Import terminé').waitFor();
  await host.getByRole('button', { name: /^Pop culture/ }).click();
  await players[0].locator('.tcard').getByText('Pop culture').waitFor();
  await capture(host, '02-salle-attente-organisateur');
  await capture(players[0], '03-salle-attente-joueur');
}

async function play(host: Page, players: Page[]) {
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await host.locator('.pickbar').waitFor();
  await players[0].locator('.pickbar').waitFor();
  let picker = players[0];
  for (const page of players) {
    if (await page.getByText('À toi de choisir').count()) picker = page;
  }
  await capture(picker, '04-choix-carte-joueur');
  await capture(host, '05-choix-carte-organisateur');

  const wanted = new Map([
    ['qcm', '06-question-qcm'],
    ['num', '07-question-chiffres'],
    ['txt', '08-question-mots'],
  ]);
  let first = true;
  for (let round = 0; wanted.size && round < 19; round++) {
    await host.getByRole('button', { name: /^(Au hasard pour|Carte au hasard)/ }).click();
    const type = await questionType(players[0]);
    const name = wanted.get(type);
    if (name) await capture(players[0], name);
    wanted.delete(type);
    await answer(players[0], type, 0);
    await answer(players[1], type, 1);
    if (first) {
      await host.getByText(/2 réponses sur 4/).waitFor();
      await capture(host, '09-question-organisateur');
    }
    await answer(host, type, 1);
    await answer(players[2], type, 2);
    await host.locator('.answer').waitFor();
    if (first) {
      await host.getByRole('button', { name: 'Ajouter un point à Bob' }).click();
      await host.getByText('Organisateur +1').waitFor();
      await capture(host, '10-revelation-organisateur');
      await capture(players[0], '11-revelation-joueur');
      first = false;
    }
    if (wanted.size) {
      await host.getByRole('button', { name: 'Question suivante' }).click();
      await host.locator('.pickbar').waitFor();
    }
  }
  if (wanted.size) throw new Error(`Écrans jamais rencontrés : ${[...wanted.values()].join(', ')}`);
}

async function finish(host: Page, players: Page[]) {
  await host.getByRole('button', { name: 'Terminer la partie' }).click();
  await host.getByRole('button', { name: 'Confirmer la fin de partie' }).click();
  await host.getByText('Bonus et malus de fin de partie').waitFor();
  await host.getByRole('button', { name: 'Ajouter un point à Alice' }).click();
  await host.getByRole('button', { name: 'Retirer un point à Bob' }).click();
  await host.getByText('−1').waitFor();
  await capture(host, '12-bonus-malus-organisateur');
  await capture(players[0], '13-bonus-malus-joueur');

  await host.getByRole('button', { name: 'Révéler le classement' }).click();
  await host.getByRole('button', { name: /^Révéler la/ }).click();
  await players[0].getByText('se dévoile').waitFor();
  await capture(players[0], '14-classement-en-cours');
  while (await host.getByRole('button', { name: /^Révéler la/ }).count()) {
    await host.getByRole('button', { name: /^Révéler la/ }).click();
    await host.waitForTimeout(150);
  }
  await host.getByRole('button', { name: 'Nouvelle partie' }).waitFor();
  await capture(host, '15-classement-organisateur');
  await capture(players[0], '16-classement-joueur');
}

async function themeWindows(host: Page) {
  await host.getByRole('button', { name: 'Nouvelle partie' }).click();
  await host
    .getByText(/nouvelles$/)
    .first()
    .waitFor();

  await host.getByRole('button', { name: /^Pop culture/ }).click();
  await host.getByRole('dialog').waitFor();
  await capture(host, '17-fenetre-theme-incomplet', false);
  await host.keyboard.press('Escape');

  await host.getByRole('button', { name: 'Gérer le thème Pop culture' }).click();
  await host.getByRole('dialog').locator('.reserve').waitFor();
  await capture(host, '18-fenetre-gerer-theme', false);
  await host.keyboard.press('Escape');

  await host.getByRole('button', { name: /^Cinéma français/ }).click();
  await host.getByRole('dialog').locator('.reserve').waitFor();
  await capture(host, '19-fenetre-theme-en-preparation', false);
  await host.keyboard.press('Escape');

  await host.getByRole('button', { name: /Nouveau thème/ }).click();
  await host.locator('#theme-name').fill('Cinéma des années 90');
  await host.locator('#theme-description').fill('Les grands films et les répliques cultes.');
  await capture(host, '20-fenetre-nouveau-theme', false);
  await host.getByText('Ou en automatique, avec Gemini').click();
  await host.getByText('Gratuit, quota limité').scrollIntoViewIfNeeded();
  await capture(host, '21-fenetre-nouveau-theme-gemini', false);
  await host.keyboard.press('Escape');
}

/** The end-of-game fill failed (the fake answered nothing): « Compléter », then « Relancer ». */
async function completeWindows(host: Page, gemini: FakeGemini) {
  await host.getByRole('button', { name: 'Gérer le thème Pop culture' }).click();
  await host.getByRole('button', { name: 'Compléter' }).click();
  await host.getByText('Voir la consigne').click();
  await host.getByText('Certaines catégories ont échoué').waitFor();
  await capture(host, '22-fenetre-completer', false);

  gemini.answerWith(async (request) => ({ ...wellBehaved(request), delayMs: 5000 }));
  await host.getByRole('button', { name: 'Relancer' }).click();
  await host
    .getByText(/Gemini écrit/)
    .first()
    .waitFor();
  await host.getByText('Tu peux fermer cette fenêtre').scrollIntoViewIfNeeded();
  await capture(host, '23-generation-en-cours', false);
  await host.getByText('Génération terminée').waitFor({ timeout: 30_000 });
}

const dir = mkdtempSync(join(tmpdir(), 'quiz-captures-'));
mkdirSync(OUT, { recursive: true });
// Answers nothing at first: the fill after the game fails, as when Gemini is saturated.
const gemini = await startFakeGemini(() => reply.text('[]'));
const server = await startServer(dir, gemini.url);
const browser = await chromium.launch();
const host = await newPage(browser, DESKTOP);
const players = await Promise.all(PLAYERS.map(() => newPage(browser, PHONE)));
try {
  await lobby(host, players);
  await play(host, players);
  await finish(host, players);
  await themeWindows(host);
  await completeWindows(host, gemini);
  console.log(taken.join('\n'));
} catch (error) {
  // What each page showed when it went wrong.
  for (const [index, page] of [host, ...players].entries()) {
    await page.screenshot({ path: `${OUT}/erreur-${index}.png`, fullPage: true });
  }
  throw error;
} finally {
  await browser.close();
  server.kill('SIGTERM');
  await gemini.close();
  rmSync(dir, { recursive: true, force: true });
}
