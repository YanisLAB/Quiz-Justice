import { describe, expect, it } from 'vitest';
import { CATEGORY_COLORS, PLAYER_COLORS, categoryColor, playerColor } from './palette';

const BACKGROUND = '#0b0b0d';
const SURFACE = '#17171b';
const WHITE = '#ffffff';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('palette', () => {
  it('has 12 distinct colors in each palette', () => {
    expect(new Set(CATEGORY_COLORS).size).toBe(12);
    expect(new Set(PLAYER_COLORS).size).toBe(12);
  });

  it.each(CATEGORY_COLORS)(
    'category %s passes AA with white text and shows as a band on the dark page',
    (color) => {
      expect(contrast(color, WHITE)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color, SURFACE)).toBeGreaterThanOrEqual(3);
      expect(contrast(color, BACKGROUND)).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(PLAYER_COLORS)('player %s stands out from the page as a marker', (color) => {
    expect(contrast(color, SURFACE)).toBeGreaterThanOrEqual(3);
    expect(contrast(color, BACKGROUND)).toBeGreaterThanOrEqual(3);
  });

  it('makes each player color a lighter shade of a category color', () => {
    const lighter = PLAYER_COLORS.map((color) => luminance(color));
    const base = [1, 0, ...Array.from({ length: 10 }, (_, i) => i + 2)].map((i) =>
      luminance(CATEGORY_COLORS[i]),
    );
    lighter.forEach((value, i) => expect(value).toBeGreaterThan(base[i]));
  });

  it('cycles through the colors', () => {
    expect(categoryColor(12)).toBe(CATEGORY_COLORS[0]);
    expect(categoryColor(-1)).toBe(CATEGORY_COLORS[11]);
    expect(playerColor(13)).toBe(PLAYER_COLORS[1]);
  });
});
