export const SLOT_LENGTHS = [30, 45, 60, 90, 120, 180];

/** `45 minute` or `3 hour`, to put before "slots" or to follow with an "s". */
export function slotLength(minutes: number): string {
  return minutes < 120 ? `${minutes} minute` : `${minutes / 60} hour`;
}
