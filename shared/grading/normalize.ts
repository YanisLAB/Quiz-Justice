const SUBSCRIPT_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
const LEADING_ARTICLE = /^(c est|le|la|les|l|un|une|du|des|de|d|the|a)\s+/;

/** Lowercase, no accents, no punctuation, no leading articles: « L'Œuvre » → « oeuvre ». */
export function normalize(value: unknown): string {
  let text = String(value ?? '')
    .toLowerCase()
    .replace(/[₀-₉]/g, (digit) => String(SUBSCRIPT_DIGITS.indexOf(digit)))
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  let previous;
  do {
    previous = text;
    text = text.replace(LEADING_ARTICLE, '');
  } while (text !== previous);
  return text;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** Number of typos tolerated for an expected answer of this length. */
export function typoThreshold(length: number): number {
  return length <= 3 ? 0 : length <= 6 ? 1 : length <= 12 ? 2 : 3;
}
