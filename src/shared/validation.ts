/**
 * Input validation for money and quantity fields. All POS input that becomes
 * a monetary or quantity value must pass through here before reaching the tax
 * engine or the database.
 */

export interface ValidationResult<T> {
  ok: boolean
  value?: T
  error?: string
}

const MONEY_RE = /^-?\d+(\.\d{1,4})?$/

/**
 * Parse a user-entered money string in *major units* (e.g. "12.34") into an
 * integer number of minor units. Rejects NaN, infinities, and over-precise or
 * malformed input.
 */
export function parseMoneyMajor(
  input: string,
  fractionDigits = 2
): ValidationResult<number> {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: false, error: 'Amount is required' }
  if (!MONEY_RE.test(trimmed)) return { ok: false, error: 'Invalid amount' }

  const major = Number(trimmed)
  if (!Number.isFinite(major)) return { ok: false, error: 'Invalid amount' }

  const factor = Math.pow(10, fractionDigits)
  const minor = Math.sign(major) * Math.round(Math.abs(major) * factor)
  return { ok: true, value: minor }
}

/** Validate a non-negative integer minor-unit money value. */
export function validateMinorAmount(
  minor: number,
  { allowZero = true } = {}
): ValidationResult<number> {
  if (!Number.isInteger(minor)) return { ok: false, error: 'Amount must be a whole number of minor units' }
  if (minor < 0) return { ok: false, error: 'Amount cannot be negative' }
  if (!allowZero && minor === 0) return { ok: false, error: 'Amount must be greater than zero' }
  return { ok: true, value: minor }
}

/** Validate a quantity. Supports fractional quantities (e.g. weighed goods). */
export function validateQuantity(
  qty: number,
  { allowFractional = true, max = 1_000_000 } = {}
): ValidationResult<number> {
  if (!Number.isFinite(qty)) return { ok: false, error: 'Quantity is invalid' }
  if (qty <= 0) return { ok: false, error: 'Quantity must be greater than zero' }
  if (qty > max) return { ok: false, error: `Quantity cannot exceed ${max}` }
  if (!allowFractional && !Number.isInteger(qty)) return { ok: false, error: 'Quantity must be a whole number' }
  return { ok: true, value: qty }
}

/** Validate a percentage value (0–100). */
export function validatePercent(pct: number): ValidationResult<number> {
  if (!Number.isFinite(pct)) return { ok: false, error: 'Percentage is invalid' }
  if (pct < 0 || pct > 100) return { ok: false, error: 'Percentage must be between 0 and 100' }
  return { ok: true, value: pct }
}

/** Validate a PIN: 4–8 digits. */
export function validatePin(pin: string): ValidationResult<string> {
  if (!/^\d{4,8}$/.test(pin)) return { ok: false, error: 'PIN must be 4 to 8 digits' }
  return { ok: true, value: pin }
}
