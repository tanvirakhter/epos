import type { UnitOfMeasure } from './types'

/** Whether a unit allows fractional quantities (weighed/measured goods). */
export function isWeighed(unit: UnitOfMeasure): boolean {
  return unit !== 'each'
}

/** Short suffix for displaying a quantity, e.g. "1.25 kg" or "3". */
export function formatQuantity(quantity: number, unit: UnitOfMeasure): string {
  if (unit === 'each') return String(quantity)
  return `${quantity} ${unit}`
}

export const UNIT_LABELS: Record<UnitOfMeasure, string> = {
  each: 'Each',
  kg: 'Kilogram (kg)',
  g: 'Gram (g)',
  litre: 'Litre (L)',
  ml: 'Millilitre (ml)'
}
