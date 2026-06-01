import { useCallback, useMemo, useReducer } from 'react'
import type { CartLineInput, Discount, Item } from '@shared/types'

export interface CartLine {
  item: Item
  quantity: number
  discount?: Discount
  /** Unit-price override (scale price-embedded barcode / manual price). */
  unitPriceMinor?: number
}

interface CartState {
  lines: CartLine[]
  cartDiscount?: Discount
}

type Action =
  | { type: 'add'; item: Item }
  | { type: 'addQty'; item: Item; quantity: number; unitPriceMinor?: number }
  | { type: 'setQty'; itemId: number; quantity: number }
  | { type: 'remove'; itemId: number }
  | { type: 'lineDiscount'; itemId: number; discount?: Discount }
  | { type: 'cartDiscount'; discount?: Discount }
  | { type: 'replace'; lines: CartLine[]; cartDiscount?: Discount }
  | { type: 'clear' }

function reducer(state: CartState, action: Action): CartState {
  switch (action.type) {
    case 'add': {
      const existing = state.lines.find((l) => l.item.id === action.item.id)
      if (existing) {
        return {
          ...state,
          lines: state.lines.map((l) =>
            l.item.id === action.item.id ? { ...l, quantity: l.quantity + 1 } : l
          )
        }
      }
      return { ...state, lines: [...state.lines, { item: action.item, quantity: 1 }] }
    }
    case 'addQty': {
      const existing = state.lines.find((l) => l.item.id === action.item.id)
      if (existing) {
        return {
          ...state,
          lines: state.lines.map((l) =>
            l.item.id === action.item.id
              ? { ...l, quantity: l.quantity + action.quantity, unitPriceMinor: action.unitPriceMinor ?? l.unitPriceMinor }
              : l
          )
        }
      }
      return {
        ...state,
        lines: [...state.lines, { item: action.item, quantity: action.quantity, unitPriceMinor: action.unitPriceMinor }]
      }
    }
    case 'setQty':
      return {
        ...state,
        lines: state.lines
          .map((l) => (l.item.id === action.itemId ? { ...l, quantity: action.quantity } : l))
          .filter((l) => l.quantity > 0)
      }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => l.item.id !== action.itemId) }
    case 'lineDiscount':
      return {
        ...state,
        lines: state.lines.map((l) => (l.item.id === action.itemId ? { ...l, discount: action.discount } : l))
      }
    case 'cartDiscount':
      return { ...state, cartDiscount: action.discount }
    case 'replace':
      return { lines: action.lines, cartDiscount: action.cartDiscount }
    case 'clear':
      return { lines: [] }
    default:
      return state
  }
}

export function useCart() {
  const [state, dispatch] = useReducer(reducer, { lines: [] })

  const toInput = useCallback((): CartLineInput[] => {
    return state.lines.map((l) => ({
      itemId: l.item.id,
      quantity: l.quantity,
      discount: l.discount,
      unitPriceMinor: l.unitPriceMinor
    }))
  }, [state.lines])

  const itemCount = useMemo(
    () => state.lines.reduce((a, l) => a + (l.item.unit === 'each' ? l.quantity : 1), 0),
    [state.lines]
  )

  return {
    lines: state.lines,
    cartDiscount: state.cartDiscount,
    itemCount,
    add: (item: Item) => dispatch({ type: 'add', item }),
    addQty: (item: Item, quantity: number, unitPriceMinor?: number) =>
      dispatch({ type: 'addQty', item, quantity, unitPriceMinor }),
    setQty: (itemId: number, quantity: number) => dispatch({ type: 'setQty', itemId, quantity }),
    remove: (itemId: number) => dispatch({ type: 'remove', itemId }),
    setLineDiscount: (itemId: number, discount?: Discount) => dispatch({ type: 'lineDiscount', itemId, discount }),
    setCartDiscount: (discount?: Discount) => dispatch({ type: 'cartDiscount', discount }),
    replace: (lines: CartLine[], cartDiscount?: Discount) => dispatch({ type: 'replace', lines, cartDiscount }),
    clear: () => dispatch({ type: 'clear' }),
    toInput
  }
}
