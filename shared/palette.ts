/** Desaturated gemstone tones: white text on them, and them as text on the page, both pass AA. */
export const CATEGORY_COLORS = [
  '#8e2f3c', // bordeaux
  '#2c4f7c', // saphir
  '#2e5e4e', // sapin
  '#5d4b8a', // améthyste
  '#94662d', // bronze, a touch darker than specified to pass AA on the ivory background
  '#1f6b75', // pétrole
  '#4b5563', // ardoise
  '#7b3f6b', // prune
  '#66733a', // olive
  '#a9553a', // terracotta
  '#2b7a72', // sarcelle
  '#34405a', // encre
] as const;

/** The same tones 15 % lighter, for player dots and markers; saphir first, as in the legacy site. */
export const PLAYER_COLORS = [
  '#4c6990',
  '#9f4e59',
  '#4d7669',
  '#75669c',
  '#a47d4d',
  '#41818a',
  '#666f7a',
  '#8f5c81',
  '#7d8858',
  '#b66f58',
  '#4b8e87',
  '#525d73',
] as const;

const cycle = <T>(colors: readonly T[], index: number): T => {
  const n = colors.length;
  return colors[(((Number(index) || 0) % n) + n) % n];
};

export const categoryColor = (index: number): string => cycle(CATEGORY_COLORS, index);
export const playerColor = (index: number): string => cycle(PLAYER_COLORS, index);
