/** Points rounded to the half: « −1 », « ½ », « 2,5 ». */
export function formatPoints(value: number): string {
  const rounded = Math.round((Number(value) || 0) * 2) / 2;
  const absolute = Math.abs(rounded);
  const text = absolute === 0.5 ? '½' : String(absolute).replace('.5', ',5');
  return (rounded < 0 ? '−' : '') + text;
}

/** French number formatting, except years which keep « 1998 » without a separator. */
export function formatNumber(value: number, options: { year?: boolean } = {}): string {
  if (options.year) return String(value);
  return Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 3 }).replace('-', '−');
}

export const ordinal = (position: number): string => (position === 1 ? '1re' : `${position}e`);
