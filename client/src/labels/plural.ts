export const plural = (count: number, one: string, many: string): string =>
  count > 1 ? many : one;
