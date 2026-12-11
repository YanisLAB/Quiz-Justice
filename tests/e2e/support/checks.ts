/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

export const MIN_TARGET = 44;

/** Buttons, links and fields smaller than a finger: a checkbox counts with its label. */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const selector = 'button, a[href], input, select, textarea, summary, [role="button"]';
    return [...document.querySelectorAll<HTMLElement>(selector)].flatMap((element) => {
      const target = element.closest('label') ?? element;
      const box = target.getBoundingClientRect();
      const hidden = !box.width || !box.height || getComputedStyle(element).visibility === 'hidden';
      if (hidden || element.closest('[aria-hidden="true"]')) return [];
      if (box.width >= min && box.height >= min) return [];
      const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
      return [
        `${element.tagName.toLowerCase()} « ${name.slice(0, 30)} » ${Math.round(box.width)}×${Math.round(box.height)}`,
      ];
    });
  }, MIN_TARGET);
}

async function keep(page: Page, name: string, fullPage: boolean): Promise<void> {
  const path = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage, animations: 'disabled' });
  await test.info().attach(name, { path, contentType: 'image/png' });
}

/** The screen in the report, to look at; an open window, scrolled down part by part. */
async function capture(page: Page, screen: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  if (!(await dialog.count())) return keep(page, screen, true);
  const { clientHeight, scrollHeight } = await dialog.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  const parts = Math.ceil(scrollHeight / clientHeight);
  for (let part = 0; part < parts; part++) {
    await dialog.evaluate((element, top) => element.scrollTo(0, top), part * clientHeight);
    await keep(page, `${screen} (${part + 1} sur ${parts})`, false);
  }
  await dialog.evaluate((element) => element.scrollTo(0, 0));
}

/**
 * What every screen must hold on a 390 px phone: nothing wider than the screen, targets of
 * 44 px at least, and no WCAG A or AA fault found by axe (contrast, names, labels…).
 */
export async function checkScreen(page: Page, screen: string): Promise<void> {
  // A window fading in would lower every contrast: wait for the end of finite animations.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const finite = document
      .getAnimations()
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    await Promise.all(finite.map((animation) => animation.finished));
  });
  await capture(page, screen);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(overflow, `${screen} : la page déborde en largeur`).toBeLessThanOrEqual(0);
  expect.soft(await smallTargets(page), `${screen} : cibles trop petites`).toEqual([]);
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const faults = audit.violations.map(
    (violation) =>
      `${violation.id} : ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
  );
  expect.soft(faults, `${screen} : accessibilité`).toEqual([]);
}
