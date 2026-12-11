import { expect, test, type Page } from '@playwright/test';
import { checkScreen } from './support/checks';
import {
  chooseTheme,
  createRoom,
  endGame,
  holdGemini,
  joinRoom,
  openPage,
  pickCard,
  pickerAmong,
  releaseGemini,
  revealRanking,
  setOptions,
  startGame,
} from './support/room';

test.afterEach(releaseGemini);

type QuestionKind = 'qcm' | 'num' | 'txt';

async function kindOf(page: Page): Promise<QuestionKind> {
  await expect(page.locator('h2.q')).toBeVisible();
  if (await page.locator('.opts').count()) return 'qcm';
  return (await page.getByRole('button', { name: 'Changer le signe' }).count()) ? 'num' : 'txt';
}

async function answer(page: Page, kind: QuestionKind): Promise<void> {
  if (kind === 'qcm') await page.locator('.opt').first().click();
  else await page.locator('#answer').fill(kind === 'num' ? '42' : 'Paris');
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Réponse envoyée')).toBeVisible();
}

const QUESTION_SCREENS: Record<QuestionKind, string> = {
  qcm: 'Question QCM',
  num: 'Question en chiffres',
  txt: 'Question en mots',
};

test('chaque écran tient sur un téléphone de 390 px et passe le contrôle accessibilité', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const host = await openPage(browser, 'phone');
  const alice = await openPage(browser, 'phone');
  for (const page of [host, alice]) await page.emulateMedia({ reducedMotion: 'reduce' });
  await host.goto('/');
  await checkScreen(host, 'Accueil');
  const code = await createRoom(host);
  await joinRoom(alice, code, 'Alice');
  await checkScreen(alice, "Salle d'attente, joueur");

  await host.getByRole('button', { name: /Nouveau thème/ }).click();
  await host.getByText('Ou en automatique, avec Gemini').click();
  await checkScreen(host, 'Fenêtre Nouveau thème');
  await host.keyboard.press('Escape');

  await chooseTheme(host, 'Culture G');
  await setOptions(host, { questionCount: 20, timeLimit: 90 });
  await checkScreen(host, "Salle d'attente, organisateur");
  await startGame(host, [alice]);
  const players = { Alice: alice };

  const unseen = new Set<QuestionKind>(['qcm', 'num', 'txt']);
  for (let round = 1; unseen.size; round++) {
    if (round >= 20) throw new Error(`Types jamais tirés : ${[...unseen].join(', ')}`);
    const picker = await pickerAmong(host, players);
    if (round === 1) {
      await checkScreen(picker, 'Grille, à son tour');
      await checkScreen(picker === host ? alice : host, 'Grille, en attente');
    }
    await pickCard(picker);
    const kind = await kindOf(alice);
    if (unseen.has(kind)) await checkScreen(alice, QUESTION_SCREENS[kind]);
    unseen.delete(kind);
    await answer(alice, kind);
    await answer(host, kind);
    await expect(host.locator('.answer')).toBeVisible();
    if (round === 1) {
      await checkScreen(host, 'Révélation, organisateur');
      await checkScreen(alice, 'Révélation, joueur');
    }
    if (unseen.size) await host.getByRole('button', { name: 'Question suivante' }).click();
  }

  // Gemini held: the end-of-game fill stays in progress for the « Compléter » window.
  await holdGemini();
  await endGame(host, /^Confirmer la fin de partie$/);
  await checkScreen(host, 'Bonus et malus, organisateur');
  await checkScreen(alice, 'Bonus et malus, joueur');
  await revealRanking(host);
  await checkScreen(host, 'Classement, organisateur');
  await checkScreen(alice, 'Classement, joueur');

  await host.getByRole('button', { name: 'Nouvelle partie' }).click();
  await host.getByRole('button', { name: /^Culture G/ }).click();
  await expect(host.getByRole('dialog')).toContainText('Il manque');
  await checkScreen(host, 'Fenêtre Il manque des questions');
  await host.keyboard.press('Escape');

  await host.getByRole('button', { name: 'Gérer le thème Culture G' }).click();
  await expect(host.getByRole('dialog').locator('.reserve')).toBeVisible();
  await checkScreen(host, 'Fenêtre Gérer');
  await host.getByRole('dialog').getByRole('button', { name: 'Compléter' }).click();
  const complete = host.getByRole('dialog', { name: 'Compléter : Culture G' });
  await complete.getByText('Voir la consigne').click();
  await expect(complete.getByText(/Gemini écrit/).first()).toBeVisible();
  await checkScreen(host, 'Fenêtre Compléter');
});
