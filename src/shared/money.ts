/**
 * Money is represented everywhere as an integer number of *minor units*
 * (e.g. pence for GBP, cents for USD). This avoids binary floating-point
 * rounding errors that plague currency maths done with decimals.
 *
 * Formatting to a human-readable string is the renderer's concern and is
 * driven by user settings via Intl.NumberFormat — see renderer/lib/format.ts.
 */

/** Round half away from zero — the conventional rule for currency. */
export function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value))
}

/**
 * Convert a decimal major-unit amount (e.g. 12.34) to minor units (1234).
 * Used when parsing user input. Returns an integer.
 */
export function toMinor(major: number, fractionDigits = 2): number {
  const factor = Math.pow(10, fractionDigits)
  return roundHalfUp(major * factor)
}

/** Convert minor units (1234) back to a major-unit decimal number (12.34). */
export function toMajor(minor: number, fractionDigits = 2): number {
  return minor / Math.pow(10, fractionDigits)
}

/**
 * Distribute `total` across `weights` proportionally, as integers, such that
 * the parts sum *exactly* to `total` (largest-remainder method). Used to split
 * a cart-level discount across lines without introducing rounding drift.
 */
export function distributeProportionally(total: number, weights: number[]): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0)
  if (weightSum === 0) return weights.map(() => 0)

  const raw = weights.map((w) => (total * w) / weightSum)
  const floored = raw.map((r) => Math.floor(r))
  let remainder = total - floored.reduce((a, b) => a + b, 0)

  // Hand out the remaining units to the parts with the largest fractional loss.
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac)

  const result = [...floored]
  for (const { i } of order) {
    if (remainder <= 0) break
    result[i] = (result[i] ?? 0) + 1
    remainder -= 1
  }
  return result
}
