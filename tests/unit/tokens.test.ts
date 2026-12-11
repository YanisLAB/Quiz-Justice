import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from '../../shared/contrast';

const css = readFileSync(new URL('../../client/src/styles/tokens.css', import.meta.url), 'utf8');

const token = (name: string): string => {
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1];
  if (!value) throw new Error(`Couleur --${name} introuvable`);
  return value;
};

/** The page and its panels: the textures and reflections only darken or barely lighten them. */
const BACKGROUNDS = ['bg', 'bg-2', 'surface', 'surface-2'];
/** Colors used for body text, labels, statuses and verdicts. */
const TEXTS = ['ink', 'muted', 'gold', 'gold-light', 'ok', 'half', 'ko', 'silver'];

describe('design tokens', () => {
  it.each(TEXTS.flatMap((text) => BACKGROUNDS.map((back) => [text, back])))(
    '--%s on --%s passes AA',
    (text, back) => {
      expect(contrast(token(text), token(back))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(BACKGROUNDS)('the bronze rank, large text, passes AA on --%s', (back) => {
    expect(contrast(token('bronze'), token(back))).toBeGreaterThanOrEqual(3);
  });

  it.each(['#f6e48a', '#d4af37', '#a8832a', '#f0d57a'])(
    'text on gold passes AA on the stop %s of the metal gradient',
    (stop) => {
      expect(contrast(token('on-gold'), stop)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
