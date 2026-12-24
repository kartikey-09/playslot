import type { Slot } from '../api/types';

export type Range = { startAt: string; endAt: string };

/** Joins slots that follow each other without a gap, so that one block covers them. */
export function toRanges(slots: Slot[]): Range[] {
  const ranges: Range[] = [];
  for (const { startAt, endAt } of slots.toSorted((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))) {
    const last = ranges.at(-1);
    if (last?.endAt === startAt) last.endAt = endAt;
    else ranges.push({ startAt, endAt });
  }
  return ranges;
}
