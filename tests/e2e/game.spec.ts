import { expect, test, type Page } from '@playwright/test';
import { formatPoints } from '../../shared/format';
import {
  chooseOption,
  chooseTheme,
  createRoom,
  endGame,
  joinRoom,
  openPage,
  pickCard,
  pickerAmong,
  reserveOf,
  revealRanking,
  setHostPlays,
  setOptions,
  startGame,
  sum,
  trueFalseOptions,
} from './support/room';

const row = (page: Page, name: string) => page.locator('.res .row').filter({ hasText: name });

/** « +2 pt », « ½ pt », « −1 pt » as a number. */
function points(text: string): number {
  const sign = text.includes('−') ? -1 : 1;
  const value = text.replace(/[+−\s]|pts?/g, '');
  return sign * (value === '½' ? 0.5 : Number(value.replace(',', '.')));
}

async function pointsOf(host: Page, name: string): Promise<number> {
  return points((await row(host, name).locator('.pts b').textContent()) ?? '');
}

const scoreText = (total: number) => `${formatPoints(total)} pt${Math.abs(total) > 1 ? 's' : ''}`;

test('un organisateur et deux joueurs, dont un sur téléphone, font une partie Vrai ou faux', async ({
  browser,
}) => {
  const host = await openPage(browser, 'computer');
  const code = await createRoom(host);
  const alice = await openPage(browser, 'computer');
  const bob = await openPage(browser, 'phone');
  await joinRoom(alice, code, 'Alice');
  await joinRoom(bob, code, 'Bob');
  await expect(host.locator('.plist')).toContainText('Alice');
  await expect(host.locator('.plist')).toContainText('Bob');

  await chooseTheme(host, 'Vrai ou faux');
  await setOptions(host, { questionCount: 10, timeLimit: 0 });
  await setHostPlays(host, false);
  await expect(bob.getByRole('main').getByText('Vrai ou faux')).toBeVisible();
  await startGame(host, [alice, bob]);
  const players = [alice, bob];
  const totals = { Alice: 0, Bob: 0 };
  const keep = async () => {
    totals.Alice += await pointsOf(host, 'Alice');
    totals.Bob += await pointsOf(host, 'Bob');
  };
  const nextQuestion = async () => {
    await host.getByRole('button', { name: 'Question suivante' }).click();
    for (const page of [host, ...players]) await expect(page.locator('.pickbar')).toBeVisible();
  };

  // 1: Alice right, Bob wrong; the reveal comes once both answered. Bob's verdict goes to ½.
  await pickCard(await pickerAmong(host, { Alice: alice, Bob: bob }));
  let options = await trueFalseOptions(alice);
  await expect(host.getByText('Tu ne joues pas cette partie')).toBeVisible();
  await chooseOption(alice, options.right);
  await chooseOption(bob, options.wrong);
  await expect(host.locator('.answer')).toHaveText(options.right);
  await expect(row(host, 'Alice')).toContainText('Bonne réponse');
  await expect(row(host, 'Alice')).toContainText('Seul à trouver +1');
  await expect(row(host, 'Bob')).toContainText('Raté');
  await host.getByRole('button', { name: /changer le verdict de Bob$/ }).click();
  await expect(row(host, 'Bob')).toContainText('½ point accordé');
  await expect(row(bob, 'Bob')).toContainText('½ point accordé');
  await keep();
  await nextQuestion();

  // 2: only Alice answers, the organizer reveals, then gives Bob a point.
  await pickCard(await pickerAmong(host, { Alice: alice, Bob: bob }));
  options = await trueFalseOptions(alice);
  await chooseOption(alice, options.right);
  await expect(host.getByText('1 réponse sur 2')).toBeVisible();
  await host.getByRole('button', { name: 'Révéler les réponses' }).click();
  await expect(row(host, 'Bob')).toContainText('Pas de réponse');
  await host.getByRole('button', { name: 'Ajouter un point à Bob' }).click();
  await expect(row(host, 'Bob')).toContainText('Organisateur +1');
  await expect(row(bob, 'Bob')).toContainText('Organisateur +1');
  await keep();
  await nextQuestion();

  // 3: both right, nobody alone.
  await pickCard(await pickerAmong(host, { Alice: alice, Bob: bob }));
  options = await trueFalseOptions(bob);
  await chooseOption(alice, options.right);
  await chooseOption(bob, options.right);
  await expect(row(host, 'Alice')).toContainText('Bonne réponse');
  await expect(row(host, 'Bob')).toContainText('Bonne réponse');
  await expect(row(host, 'Alice')).not.toContainText('Seul à trouver');
  await keep();
  await nextQuestion();

  // 4: the organizer ends the game during the question, which does not count.
  await pickCard(await pickerAmong(host, { Alice: alice, Bob: bob }));
  await chooseOption(alice, (await trueFalseOptions(alice)).right);
  await endGame(host, /^Confirmer \(la question en cours ne compte pas\)/);
  await expect(bob.getByText('Bonus et malus de fin de partie')).toBeVisible();

  await host.getByRole('button', { name: 'Ajouter un point à Alice' }).click();
  await host.getByRole('button', { name: 'Retirer un point à Bob' }).click();
  await expect(host.locator('.adjrow').filter({ hasText: 'Bob' })).toContainText('−1');
  totals.Alice += 1;
  totals.Bob -= 1;

  await revealRanking(host);
  await expect(host.getByText('Alice remporte la partie !')).toBeVisible();
  await expect(bob.getByText('Alice remporte la partie !')).toBeVisible();
  const ranking = host.locator('.rk');
  await expect(ranking.nth(0)).toContainText('Alice');
  await expect(ranking.nth(0)).toContainText(scoreText(totals.Alice));
  await expect(ranking.nth(1)).toContainText('Bob');
  await expect(ranking.nth(1)).toContainText(scoreText(totals.Bob));

  // 3 questions played, not 4: the fake Gemini writes 3 and the reserve is back to 50 new.
  await expect
    .poll(async () => {
      const categories = await reserveOf('vf');
      return [sum(categories.map((c) => c.total)), sum(categories.map((c) => c.fresh))];
    })
    .toEqual([53, 50]);
});
