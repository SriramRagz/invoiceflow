/**
 * Tiny exact decimal helper for the COSMETIC live preview on the invoice form.
 *
 * All math is done in integer paise using BigInt, never floating point.
 * Rounding is ROUND_HALF_UP (half away from zero), matching the backend's
 * `Decimal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)`.
 *
 * The server remains the source of truth for every stored amount.
 */

/** Non-negative decimal with up to 2 fractional digits, e.g. "10", "10.5", "333.33", ".5". */
const MONEY_INPUT_RE = /^(\d+)?(?:\.(\d{0,2}))?$/;

/** True if `value` is a non-negative number with at most 2 decimal places (e.g. "1180.00"). */
export function isValidDecimalInput(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === '.') return false;
  return MONEY_INPUT_RE.test(trimmed);
}

/**
 * Parse a decimal string (up to 2dp, optional leading "-") into integer paise.
 * Returns null for anything that isn't a valid amount.
 *
 * @example parsePaise("333.33") === 33333n; parsePaise("5") === 500n; parsePaise("abc") === null
 */
export function parsePaise(value: string): bigint | null {
  let trimmed = value.trim();
  let negative = false;
  if (trimmed.startsWith('-')) {
    negative = true;
    trimmed = trimmed.slice(1);
  }
  if (!isValidDecimalInput(trimmed)) return null;
  const match = MONEY_INPUT_RE.exec(trimmed);
  if (!match) return null;
  const whole = match[1] ?? '0';
  const fraction = (match[2] ?? '').padEnd(2, '0');
  const paise = BigInt(whole) * 100n + BigInt(fraction === '' ? '0' : fraction);
  return negative ? -paise : paise;
}

/** Like `parsePaise`, but invalid input becomes 0n (handy for in-progress form fields). */
export function toPaise(value: string): bigint {
  return parsePaise(value) ?? 0n;
}

/** Format integer paise as a plain decimal string with 2dp, e.g. 33333n → "333.33". */
export function fromPaise(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Integer division rounding half away from zero (ROUND_HALF_UP). `divisor` must be > 0. */
export function divRoundHalfUp(dividend: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) throw new RangeError('divisor must be positive');
  const negative = dividend < 0n;
  const abs = negative ? -dividend : dividend;
  const quotient = (abs * 2n + divisor) / (divisor * 2n);
  return negative ? -quotient : quotient;
}

/** Line amount in paise: round_half_up(quantity × rate). Both inputs are decimal strings (≤ 2dp). */
export function lineAmountPaise(quantity: string, rate: string): bigint {
  // paise × paise has scale 10^4; divide by 100 to get back to paise.
  return divRoundHalfUp(toPaise(quantity) * toPaise(rate), 100n);
}

/** Tax in paise for a line amount: round_half_up(amount × gstRate / 100). `gstRate` like "18" or "18.00". */
export function lineTaxPaise(amountPaise: bigint, gstRate: string): bigint {
  // gstRate in hundredths (1800 for 18%), percentage → divide by 100 × 100.
  return divRoundHalfUp(amountPaise * toPaise(gstRate), 10_000n);
}

export interface PreviewLine {
  quantity: string;
  rate: string;
  gst_rate: string;
}

export interface PreviewTotals {
  /** All values are decimal strings with 2dp, e.g. "1180.00". */
  subtotal: string;
  cgst: string;
  sgst: string;
  igst: string;
  total: string;
  /** Per-line amounts (quantity × rate) in the same order as the input. */
  lineAmounts: string[];
}

/**
 * Compute the cosmetic invoice preview totals, mirroring backend `gst.compute_totals`:
 * per line amount = q(qty × rate), tax = q(amount × gst / 100);
 * intra-state: CGST = q(tax / 2), SGST = tax − CGST; inter-state: IGST = tax.
 */
export function computePreviewTotals(lines: readonly PreviewLine[], intraState: boolean): PreviewTotals {
  let subtotal = 0n;
  let cgst = 0n;
  let sgst = 0n;
  let igst = 0n;
  const lineAmounts: string[] = [];

  for (const line of lines) {
    const amount = lineAmountPaise(line.quantity, line.rate);
    const tax = lineTaxPaise(amount, line.gst_rate);
    subtotal += amount;
    lineAmounts.push(fromPaise(amount));
    if (intraState) {
      const half = divRoundHalfUp(tax, 2n);
      cgst += half;
      sgst += tax - half;
    } else {
      igst += tax;
    }
  }

  return {
    subtotal: fromPaise(subtotal),
    cgst: fromPaise(cgst),
    sgst: fromPaise(sgst),
    igst: fromPaise(igst),
    total: fromPaise(subtotal + cgst + sgst + igst),
    lineAmounts,
  };
}
