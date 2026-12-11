/**
 * Bright gemstones for a dark page: white text on them passes AA. Six of the brief's tones are a
 * touch darker for that, and indigo a touch lighter, to show on a card.
 */
export const CATEGORY_COLORS = [
  '#b33a4c', // rubis
  '#3a6fc0', // saphir
  '#2b845e', // émeraude
  '#7d5cc4', // améthyste
  '#1f818b', // pétrole
  '#b06135', // cuivre
  '#6b7586', // ardoise
  '#9c4485', // prune
  '#6e7c32', // olive
  '#b45c4a', // corail
  '#268376', // sarcelle
  '#515fbb', // indigo
] as const;

/** The same tones lighter, for player dots and markers; saphir first, as in the legacy site. */
export const PLAYER_COLORS = [
  '#6690d1',
  '#cb5f6f',
  '#3ab27f',
  '#a189d4',
  '#2aafbd',
  '#cc8056',
  '#8b94a3',
  '#bb62a4',
  '#95a844',
  '#c68375',
  '#34b2a1',
  '#7d87cc',
] as const;

const cycle = <T>(colors: readonly T[], index: number): T => {
  const n = colors.length;
  return colors[(((Number(index) || 0) % n) + n) % n];
};

export const categoryColor = (index: number): string => cycle(CATEGORY_COLORS, index);
export const playerColor = (index: number): string => cycle(PLAYER_COLORS, index);
