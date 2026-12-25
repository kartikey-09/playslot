/** Joins slots that follow each other without a gap, so that one block covers them. */
export function toRanges(slots) {
  const ranges = [];
  for (const { startAt, endAt } of slots.toSorted((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))) {
    const last = ranges.at(-1);
    if (last?.endAt === startAt) last.endAt = endAt;
    else ranges.push({ startAt, endAt });
  }
  return ranges;
}
