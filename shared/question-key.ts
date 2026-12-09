import { normalize } from './grading/normalize';

/** 32-bit FNV-1a, as in the legacy site. */
export function hash32(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Same key as the legacy `qkey`, so the « qz-pq » list of played questions can be matched. */
export const questionKey = (text: string): string => hash32(normalize(text)).toString(36);
