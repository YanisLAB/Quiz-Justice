import { hash32 } from '../../../shared/question-key';

/** A fixed shuffle of decorative cards, the same at each visit. */
export function previewCategories(count: number, categories: number, seed: string): number[] {
  const list = Array.from({ length: count }, (_, i) => i % Math.max(1, categories));
  let state = hash32(seed) || 1;
  for (let i = list.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    const j = state % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
