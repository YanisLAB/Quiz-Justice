import { expect, test } from '@playwright/test';
import {
  chooseTheme,
  createRoom,
  endGame,
  holdGemini,
  openPage,
  pickCard,
  releaseGemini,
  reserveOf,
  revealRanking,
  setOptions,
  skipQuestion,
  startGame,
  sum,
} from './support/room';

test.afterEach(releaseGemini);

test('la réserve se remplit toute seule après la partie, avec le faux Gemini', async ({
  browser,
}) => {
  const host = await openPage(browser, 'computer');
  await createRoom(host);
  await chooseTheme(host, 'Sciences');
  await setOptions(host, { questionCount: 10, timeLimit: 0 });
  await startGame(host, []);

  // The organizer plays alone: two questions, passed.
  for (let round = 1; round <= 2; round++) {
    await pickCard(host);
    await skipQuestion(host);
    await expect(host.locator('.answer')).toBeVisible();
    if (round < 2) await host.getByRole('button', { name: 'Question suivante' }).click();
  }

  await holdGemini();
  await endGame(host, /^Confirmer la fin de partie$/);
  await revealRanking(host);
  await host.getByRole('button', { name: 'Nouvelle partie' }).click();

  const card = host.getByRole('button', { name: /^Sciences/ });
  await expect(card).toContainText('48 / 50 nouvelles');
  await expect(card).toContainText('2 en cours de génération');

  await host.getByRole('button', { name: 'Gérer le thème Sciences' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'Compléter' }).click();
  const dialog = host.getByRole('dialog', { name: 'Compléter : Sciences' });
  await expect(dialog.getByText(/Gemini écrit/).first()).toBeVisible();

  await releaseGemini();
  await expect(dialog.getByText('Génération terminée : la réserve est complète.')).toBeVisible();
  await host.keyboard.press('Escape');
  await expect(card).toContainText('50 / 50 nouvelles');
  await expect(card).not.toContainText('en cours de génération');

  const categories = await reserveOf('sci');
  expect(sum(categories.map((category) => category.total))).toBe(52);
  expect(categories.every((category) => category.fresh === 10)).toBe(true);
});
