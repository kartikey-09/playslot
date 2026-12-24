const LARGEST_PAISE = 2_147_483_647;

const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const rupeesAndPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

export function formatPaise(paise: number): string {
  return (paise % 100 === 0 ? wholeRupees : rupeesAndPaise).format(paise / 100);
}

/** Reads typed rupees digit by digit, because `4.35 * 100` is not 435. Gives null when it is not a price. */
export function rupeesToPaise(text: string): number | null {
  const match = /^(\d+|\d{1,3}(?:,\d{2,3})+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const rupees = Number(match[1]!.replaceAll(',', ''));
  const paise = rupees * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise > 0 && paise <= LARGEST_PAISE ? paise : null;
}

/** The text to put in a price input. */
export function paiseToRupees(paise: number): string {
  const rest = paise % 100;
  const rupees = String((paise - rest) / 100);
  return rest === 0 ? rupees : `${rupees}.${String(rest).padStart(2, '0')}`;
}
