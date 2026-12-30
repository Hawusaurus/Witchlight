import { type Element, HIGHEST_LEVEL, type Tower } from '../sim';

/** How far a tower is upgraded, or only its parts of one element: from 0 to 1. Its attacks look bigger with it. */
export function powerOf({ parts }: Tower, element?: Element): number {
  const counted = element ? parts.filter((part) => part.element === element) : parts;
  const levels = counted.reduce((sum, { level }) => sum + level - 1, 0);
  return levels / Math.max(1, counted.length * (HIGHEST_LEVEL - 1));
}
