import { readFileSync } from 'node:fs';
import { expect, type Browser, type Page } from '@playwright/test';
import { E2E_HOST_CODE, E2E_URL, GEMINI_URL_VARIABLE } from './env';

export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
};

/** A new browser of its own: a computer, or a phone 390 px wide. */
export async function openPage(browser: Browser, device: 'computer' | 'phone'): Promise<Page> {
  const context = await browser.newContext({
    baseURL: E2E_URL,
    locale: 'fr-FR',
    ...(device === 'phone' ? PHONE : { viewport: { width: 1280, height: 800 } }),
  });
  return context.newPage();
}

export async function createRoom(page: Page, name = 'Camille'): Promise<string> {
  await page.goto('/');
  await page.locator('#name').fill(name);
  await page.getByRole('button', { name: 'Créer une room' }).click();
  await page.getByRole('textbox', { name: "Code d'organisateur" }).fill(E2E_HOST_CODE);
  await page.getByRole('button', { name: 'Valider' }).click();
  await page.waitForURL(/\/room\/[A-Z0-9]{4}$/);
  return page.url().slice(-4);
}

export async function joinRoom(page: Page, code: string, name: string): Promise<void> {
  await page.goto(`/r/${code}`);
  await page.locator('#name').fill(name);
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(page.getByText('Tu es dans la room')).toBeVisible();
}

export async function chooseTheme(host: Page, name: string): Promise<void> {
  const card = host.getByRole('button', { name: new RegExp(`^${name}`) });
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
}

export async function setOptions(
  host: Page,
  options: { questionCount?: number; timeLimit?: number },
): Promise<void> {
  if (options.questionCount !== undefined) {
    await host.getByLabel('Nombre de questions').selectOption(String(options.questionCount));
  }
  if (options.timeLimit !== undefined) {
    await host.getByLabel('Temps par question').selectOption(String(options.timeLimit));
  }
}

/** « Je joue aussi » is checked by default, as on the legacy site. */
export async function setHostPlays(host: Page, plays: boolean): Promise<void> {
  const box = host.getByRole('checkbox', { name: 'Je joue aussi' });
  await box.setChecked(plays);
  await expect(box).toBeChecked({ checked: plays });
}

export async function startGame(host: Page, players: Page[]): Promise<void> {
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  for (const page of [host, ...players]) await expect(page.locator('.pickbar')).toBeVisible();
}

/** Whose turn it is to pick a card, as the organizer's screen says: maybe the organizer. */
export async function pickerAmong(host: Page, players: Record<string, Page>): Promise<Page> {
  const prompt = host.locator('.pickbar .prompt');
  await expect(prompt).toContainText(/À toi de choisir|Au tour de .+ de choisir/);
  const name = /Au tour de (.+) de choisir/.exec((await prompt.textContent()) ?? '')?.[1];
  if (name === undefined) return host;
  const picker = players[name];
  if (!picker) throw new Error(`Joueur inconnu : ${name}`);
  await expect(picker.getByText('À toi de choisir une carte')).toBeVisible();
  return picker;
}

export async function pickCard(page: Page): Promise<void> {
  await page
    .getByRole('button', { name: /^Carte \d+$/ })
    .first()
    .click();
  await expect(page.locator('h2.q')).toBeVisible();
}

export async function chooseOption(page: Page, option: string): Promise<void> {
  await page.getByRole('button', { name: option, exact: true }).click();
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Réponse envoyée')).toBeVisible();
}

export async function skipQuestion(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Je passe' }).click();
  await expect(page.getByText('Réponse envoyée')).toBeVisible();
}

interface SeedQuestion {
  text: string;
  options?: string[];
  answerIndex?: number;
}

const trueFalse = new Map(
  (
    JSON.parse(readFileSync('data/seed/vf.json', 'utf8')) as { questions: SeedQuestion[] }
  ).questions.map((question) => [question.text, question.options?.[question.answerIndex ?? -1]]),
);

/** The right and the wrong option of the « Vrai ou faux » statement shown on the page. */
export async function trueFalseOptions(page: Page): Promise<{ right: string; wrong: string }> {
  const text = (await page.locator('h2.q').textContent())?.trim() ?? '';
  const right = trueFalse.get(text);
  if (!right) throw new Error(`Affirmation inconnue : ${text}`);
  return { right, wrong: right === 'Vrai' ? 'Faux' : 'Vrai' };
}

/** Ends the game from a pick, a question or a reveal: two clicks, as on the real button. */
export async function endGame(host: Page, confirm: RegExp): Promise<void> {
  await host.getByRole('button', { name: 'Terminer la partie' }).click();
  await host.getByRole('button', { name: confirm }).click();
  await expect(host.getByText('Bonus et malus de fin de partie')).toBeVisible();
}

/** Reveals the ranking place by place, from the last one; tied players come out together. */
export async function revealRanking(host: Page): Promise<void> {
  await host.getByRole('button', { name: 'Révéler le classement' }).click();
  const next = host.getByRole('button', { name: /^Révéler la .+ place$/ });
  const done = host.getByRole('button', { name: 'Nouvelle partie' });
  const shown = host.locator('.rk:not(.shut)');
  await expect(next.or(done)).toBeVisible();
  while (await next.isVisible()) {
    const before = await shown.count();
    await next.click();
    await expect.poll(() => shown.count()).toBeGreaterThan(before);
  }
  await expect(done).toBeVisible();
}

/** Holds the fake Gemini's answers until `releaseGemini`, to see a generation in progress. */
export async function holdGemini(): Promise<void> {
  await fetch(`${process.env[GEMINI_URL_VARIABLE]}/e2e/hold`);
}

export async function releaseGemini(): Promise<void> {
  await fetch(`${process.env[GEMINI_URL_VARIABLE]}/e2e/release`);
}

export interface ReserveCategory {
  name: string;
  total: number;
  fresh: number;
}

export async function reserveOf(themeId: string): Promise<ReserveCategory[]> {
  const response = await fetch(`${E2E_URL}/api/themes/${themeId}/reserve`);
  return ((await response.json()) as { categories: ReserveCategory[] }).categories;
}

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
