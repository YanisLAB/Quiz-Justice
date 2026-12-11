/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import { createRoom, openPage } from './support/room';

const CATEGORIES = ['Comédies', 'Drames', 'Acteurs', 'Réalisateurs', 'Répliques cultes'];

/** What Claude answers to the copy-paste prompt: some text around the JSON, as it often does. */
function claudeAnswer(valid: number, invalid: number): string {
  const questions: unknown[] = [];
  for (let index = 0; index < valid; index++) {
    questions.push({
      c: index % 5,
      t: 'q',
      l: (index % 3) + 1,
      q: `Question de cinéma numéro ${index + 1} ?`,
      o: ['Bonne réponse', 'Leurre un', 'Leurre deux', 'Leurre trois'],
      a: 0,
      x: 'Une explication.',
    });
  }
  for (let index = 0; index < invalid; index++) {
    questions.push({ c: 0, t: 'q', l: 1, q: `Sans options ${index} ?`, o: [], a: 0 });
  }
  const json = JSON.stringify({ cats: CATEGORIES, questions }, null, 2);
  return `Voici les questions demandées :\n\n\`\`\`json\n${json}\n\`\`\`\n\nBon quiz !`;
}

test('créer un nouveau thème en collant la réponse de Claude', async ({ browser }) => {
  const host = await openPage(browser, 'computer');
  await createRoom(host);
  await host.getByRole('button', { name: /Nouveau thème/ }).click();
  const dialog = host.getByRole('dialog', { name: 'Nouveau thème' });
  await dialog.getByLabel('Nom du thème').fill('Cinéma des années 90');
  await dialog
    .getByLabel('En une ou deux phrases')
    .fill('Les grands films et les répliques cultes.');

  await dialog.getByText('Voir la consigne').click();
  await expect(dialog.getByLabel('Consigne pour Claude')).toHaveValue(/Cinéma des années 90/);

  // Too few valid questions: nothing is created, the message says how many were kept.
  await dialog.getByLabel('Réponse de Claude').fill(claudeAnswer(32, 3));
  await dialog.getByRole('button', { name: 'Créer le thème' }).click();
  await expect(dialog.getByText('Seulement 32 questions valides sur 35')).toBeVisible();

  await dialog.getByLabel('Réponse de Claude').fill(claudeAnswer(50, 2));
  await dialog.getByRole('button', { name: 'Créer le thème' }).click();
  await expect(dialog).toBeHidden();

  const card = host.getByRole('button', { name: /^Cinéma des années 90/ });
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toContainText('perso');
  await expect(card).toContainText('50 / 50 nouvelles');

  await host.getByRole('button', { name: 'Gérer le thème Cinéma des années 90' }).click();
  const reserve = host.getByRole('dialog').locator('.reserve');
  for (const category of CATEGORIES) {
    await expect(reserve).toContainText(`${category}10 / 10 nouvelles, 10 en tout`);
  }
});

test('la fenêtre garde le focus au clavier et le rend en se fermant', async ({ browser }) => {
  const host = await openPage(browser, 'computer');
  await createRoom(host);
  const opener = host.getByRole('button', { name: /Nouveau thème/ });
  await opener.click();
  const dialog = host.getByRole('dialog', { name: 'Nouveau thème' });
  await expect(dialog.getByLabel('Nom du thème')).toBeFocused();
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let press = 0; press < 25; press++) {
      await host.keyboard.press(key);
      expect(await dialog.evaluate((box) => box.contains(document.activeElement))).toBe(true);
    }
  }
  await host.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
