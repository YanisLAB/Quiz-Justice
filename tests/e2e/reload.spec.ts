import { expect, test } from '@playwright/test';
import {
  chooseOption,
  chooseTheme,
  createRoom,
  joinRoom,
  openPage,
  pickCard,
  pickerAmong,
  setHostPlays,
  setOptions,
  startGame,
  trueFalseOptions,
} from './support/room';

test("l'organisateur recharge la page en pleine partie sans rien perdre", async ({ browser }) => {
  const host = await openPage(browser, 'computer');
  const code = await createRoom(host);
  const alice = await openPage(browser, 'computer');
  const bob = await openPage(browser, 'phone');
  await joinRoom(alice, code, 'Alice');
  await joinRoom(bob, code, 'Bob');
  await chooseTheme(host, 'Vrai ou faux');
  await setOptions(host, { questionCount: 10, timeLimit: 0 });
  await setHostPlays(host, false);
  await startGame(host, [alice, bob]);

  await pickCard(await pickerAmong(host, { Alice: alice, Bob: bob }));
  const statement = (await alice.locator('h2.q').textContent()) ?? '';
  const options = await trueFalseOptions(alice);
  await chooseOption(alice, options.right);
  await expect(host.getByText('1 réponse sur 2')).toBeVisible();

  // During the question: same statement, same answers, and still the organizer.
  await host.reload();
  await expect(host.locator('h2.q')).toHaveText(statement);
  await expect(host.getByText('1 réponse sur 2, on attend Bob')).toBeVisible();
  await expect(host.getByRole('button', { name: 'Révéler les réponses' })).toBeVisible();

  // A player who reloads keeps the answer sent.
  await alice.reload();
  await expect(alice.getByText('Réponse envoyée')).toBeVisible();

  await chooseOption(bob, options.wrong);
  await expect(host.locator('.answer')).toHaveText(options.right);
  await host.getByRole('button', { name: /changer le verdict de Bob$/ }).click();
  await expect(host.locator('.res .row').filter({ hasText: 'Bob' })).toContainText(
    '½ point accordé',
  );

  // During the reveal: the verdict changed by hand is still there.
  await host.reload();
  await expect(host.locator('.answer')).toHaveText(options.right);
  await expect(host.locator('.res .row').filter({ hasText: 'Bob' })).toContainText(
    '½ point accordé',
  );
  await host.getByRole('button', { name: 'Question suivante' }).click();
  for (const page of [host, alice, bob]) await expect(page.locator('.pickbar')).toBeVisible();
  await expect(host.locator('.pickbar .prompt')).toContainText(/Au tour de (Alice|Bob) de choisir/);
});
