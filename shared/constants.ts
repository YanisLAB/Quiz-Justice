/** Categories per theme. */
export const CATEGORY_COUNT = 5;

/** Never-played questions a theme keeps in each category. */
export const RESERVE_PER_CATEGORY = 10;

/** The base theme made of true-or-false statements only. */
export const TRUE_FALSE_THEME_ID = 'vf';

/** Base themes whose prompts ask to check every calculation. */
export const CALCULATION_THEME_IDS: readonly string[] = ['math', 'logic'];

/** The pseudo-theme drawing questions from every playable theme. */
export const MIX_THEME_ID = 'mix';
