import { describe, it, expect } from 'vitest'
import { toCsv } from '@shared/csv'

describe('toCsv', () => {
  it('joins headers and rows with CRLF', () => {
    expect(toCsv(['a', 'b'], [[1, 2], [3, 4]])).toBe('a,b\r\n1,2\r\n3,4')
  })

  it('quotes values containing commas, quotes, or newlines', () => {
    expect(toCsv(['name'], [['Smith, John']])).toBe('name\r\n"Smith, John"')
    expect(toCsv(['q'], [['a "quote"']])).toBe('q\r\n"a ""quote"""')
    expect(toCsv(['m'], [['line1\nline2']])).toBe('m\r\n"line1\nline2"')
  })

  it('renders null/undefined as empty', () => {
    expect(toCsv(['x', 'y'], [[null, undefined]])).toBe('x,y\r\n,')
  })
})
