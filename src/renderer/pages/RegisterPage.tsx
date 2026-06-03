import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Search, Plus, Minus, Trash2, Percent, CreditCard, Banknote, CheckCircle2, Printer, ShoppingBag, X,
  PauseCircle, ListTodo, RotateCcw, Scale, Wallet
} from 'lucide-react'
import { api, call } from '../lib/api'
import { useReadySettings } from '../store/SettingsContext'
import { useAuth } from '../store/AuthContext'
import { useUI } from '../store/UIContext'
import { useCart, type CartLine } from '../store/useCart'
import { Modal } from '../components/Modal'
import { parseMoneyMajor } from '@shared/validation'
import { parseBarcode } from '@shared/barcode'
import { isWeighed, formatQuantity } from '@shared/units'
import { imageUrl } from '../lib/image'
import type {
  CartTotals, Category, Customer, Item, ParkedSale, PaymentMethod, Sale, SalePaymentInput, Discount
} from '@shared/types'

type DiscountTarget = { kind: 'cart' } | { kind: 'line'; itemId: number } | null

export function RegisterPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { user } = useAuth()
  const { toast } = useUI()
  const cart = useCart()

  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [activeCat, setActiveCat] = useState<number | 'all'>('all')
  const [customerId, setCustomerId] = useState<number | null>(null)
  const [totals, setTotals] = useState<CartTotals | null>(null)
  const [tillOpen, setTillOpen] = useState(true)
  const [checkout, setCheckout] = useState(false)
  const [completed, setCompleted] = useState<Sale | null>(null)
  const [discountTarget, setDiscountTarget] = useState<DiscountTarget>(null)
  const [weighing, setWeighing] = useState<{ item: Item; unitPriceMinor?: number } | null>(null)
  const [parkOpen, setParkOpen] = useState(false)
  const [heldOpen, setHeldOpen] = useState(false)
  const [held, setHeld] = useState<ParkedSale[]>([])
  const [refundOpen, setRefundOpen] = useState(false)

  const reload = useCallback(async () => {
    try {
      setItems(await call(api.items.list()))
      setCategories(await call(api.categories.list()))
      setCustomers(await call(api.customers.list()))
      setHeld(await call(api.parked.list()))
      setTillOpen((await call(api.cash.current())) !== null)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    let cancelled = false
    if (cart.lines.length === 0) {
      setTotals(null)
      return
    }
    void call(api.sales.quote(cart.toInput(), cart.cartDiscount))
      .then((res) => !cancelled && setTotals(res))
      .catch((err) => toast('error', err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [cart.lines, cart.cartDiscount, cart.toInput, toast])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (it) =>
        it.active &&
        (activeCat === 'all' || it.categoryId === activeCat) &&
        (q === '' || it.name.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q))
    )
  }, [items, search, activeCat])

  /** Add an item, prompting for weight if it's a weighed/measured product. */
  const addItem = (item: Item, unitPriceMinor?: number): void => {
    if (isWeighed(item.unit)) setWeighing({ item, unitPriceMinor })
    else if (unitPriceMinor !== undefined) cart.addQty(item, 1, unitPriceMinor)
    else cart.add(item)
  }

  const onScan = async (): Promise<void> => {
    const raw = search.trim()
    if (!raw) return
    const parsed = parseBarcode(raw)
    try {
      if (parsed.kind === 'plain') {
        const found = await call(api.items.findByBarcode(parsed.code))
        if (found) {
          addItem(found)
          setSearch('')
        } else if (filtered.length === 1) {
          addItem(filtered[0]!)
          setSearch('')
        }
        return
      }
      // Variable-measure (scale) barcode — resolve the embedded item code.
      const found = await call(api.items.findByBarcode(parsed.itemCode))
      if (!found) {
        toast('error', `${t('register.noItems')}: ${parsed.itemCode}`)
        return
      }
      if (parsed.kind === 'weight') {
        cart.addQty(found, parsed.quantityKg)
      } else {
        // Price-embedded: one unit at the embedded price.
        cart.addQty(found, 1, parsed.priceMinor)
      }
      setSearch('')
    } catch {
      /* ignore lookup errors, leave the text for manual search */
    }
  }

  const finishSale = (sale: Sale): void => {
    setCompleted(sale)
    setCheckout(false)
    cart.clear()
    setCustomerId(null)
    toast('success', t('register.saleComplete'))
    void reload()
  }

  const park = async (label: string): Promise<void> => {
    try {
      await call(api.parked.park(label, { lines: cart.toInput(), cartDiscount: cart.cartDiscount, customerId }, user!.id))
      cart.clear()
      setCustomerId(null)
      setParkOpen(false)
      toast('success', t('register.hold'))
      void reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const resume = async (p: ParkedSale): Promise<void> => {
    const lines: CartLine[] = []
    for (const l of p.payload.lines) {
      const item = items.find((i) => i.id === l.itemId)
      if (item) lines.push({ item, quantity: l.quantity, discount: l.discount, unitPriceMinor: l.unitPriceMinor })
    }
    cart.replace(lines, p.payload.cartDiscount)
    setCustomerId(p.payload.customerId ?? null)
    await call(api.parked.remove(p.id)).catch(() => undefined)
    setHeldOpen(false)
    void reload()
  }

  const lineTotal = (idx: number): number | undefined => totals?.lines[idx]?.gross

  return (
    <div className="register-grid">
      <div className="reg-main">
        <div className="toolbar" style={{ margin: 0 }}>
          <div className="search" style={{ flex: 1 }}>
            <Search className="ico" size={18} />
            <input
              placeholder={t('register.scanOrSearch')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void onScan()}
              autoFocus
            />
          </div>
          <button onClick={() => setHeldOpen(true)}>
            <ListTodo size={18} /> {t('register.held')}{held.length > 0 ? ` (${held.length})` : ''}
          </button>
          <button onClick={() => setRefundOpen(true)}><RotateCcw size={18} /> {t('register.refund')}</button>
        </div>

        {!tillOpen && (
          <div className="error-banner" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Wallet size={15} style={{ verticalAlign: '-2px' }} /> {t('register.noOpenTill')}
          </div>
        )}

        <div className="chips">
          <button className={`chip${activeCat === 'all' ? ' active' : ''}`} onClick={() => setActiveCat('all')}>{t('register.all')}</button>
          {categories.map((c) => (
            <button key={c.id} className={`chip${activeCat === c.id ? ' active' : ''}`} onClick={() => setActiveCat(c.id)}>{c.name}</button>
          ))}
        </div>

        <div className="item-grid">
          {filtered.map((it) => {
            const url = imageUrl(it.image)
            const disabled = it.unit === 'each' && it.stock <= 0
            return (
              <button key={it.id} className={`item-tile${disabled ? ' disabled' : ''}`} onClick={() => addItem(it)}>
                {url ? <img className="tile-img" src={url} alt="" /> : <span className="tile-img tile-img-empty">{it.name.charAt(0)}</span>}
                <span className="body">
                  <span className="nm">{it.name}{isWeighed(it.unit) && <Scale size={13} style={{ marginLeft: 4, verticalAlign: '-1px', opacity: 0.6 }} />}</span>
                  <span className="pr">{format.money(it.priceMinor)}{it.unit !== 'each' ? `/${it.unit}` : ''}</span>
                  <span className="stk">{disabled ? t('register.outOfStock') : `${t('inventory.stock')}: ${formatQuantity(it.stock, it.unit)}`}</span>
                </span>
              </button>
            )
          })}
          {filtered.length === 0 && (
            <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
              <ShoppingBag className="ico" size={40} />
              <div>{t('register.noItems')}</div>
            </div>
          )}
        </div>
      </div>

      {/* Cart */}
      <div className="card cart-panel">
        <div className="cart-head">
          <ShoppingBag size={20} />
          <strong>{t('register.cart')}</strong>
          {cart.itemCount > 0 && <span className="badge accent cart-count">{cart.itemCount}</span>}
          <span className="spacer" style={{ flex: 1 }} />
          {cart.lines.length > 0 && (
            <>
              <button className="icon-btn" onClick={() => setParkOpen(true)} title={t('register.hold')}><PauseCircle size={18} /></button>
              <button className="icon-btn" onClick={() => cart.clear()} title={t('register.clearCart')}><Trash2 size={18} /></button>
            </>
          )}
        </div>

        <div className="field" style={{ marginBottom: '0.6rem' }}>
          <select value={customerId ?? ''} onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('register.noCustomer')}</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div className="cart-lines">
          {cart.lines.length === 0 && (
            <div className="empty-state"><ShoppingBag className="ico" size={36} /><div>{t('register.empty')}</div></div>
          )}
          {cart.lines.map((l, idx) => {
            const url = imageUrl(l.item.image)
            const weighed = isWeighed(l.item.unit)
            return (
              <div className="cart-line" key={l.item.id}>
                {url ? <img className="ln-img" src={url} alt="" /> : <span className="ln-img ln-img-empty">{l.item.name.charAt(0)}</span>}
                <div className="info">
                  <div className="nm">{l.item.name}</div>
                  <div className="pr">
                    {weighed ? `${formatQuantity(l.quantity, l.item.unit)} × ` : ''}{format.money(l.unitPriceMinor ?? l.item.priceMinor)}{weighed ? `/${l.item.unit}` : ''}
                    {l.discount && <span className="badge accent" style={{ marginLeft: 6 }}>−{l.discount.type === 'percent' ? `${l.discount.value}%` : format.money(l.discount.value)}</span>}
                  </div>
                </div>
                {weighed ? (
                  <button className="badge" onClick={() => cart.setQty(l.item.id, l.quantity)} title={l.item.unit}>{formatQuantity(l.quantity, l.item.unit)}</button>
                ) : (
                  <div className="qty-stepper">
                    <button onClick={() => cart.setQty(l.item.id, l.quantity - 1)}><Minus size={16} /></button>
                    <span className="val">{l.quantity}</span>
                    <button onClick={() => cart.setQty(l.item.id, l.quantity + 1)}><Plus size={16} /></button>
                  </div>
                )}
                <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setDiscountTarget({ kind: 'line', itemId: l.item.id })} title={t('register.lineDiscount')}>
                  <Percent size={16} />
                </button>
                <span className="ln-total">{format.money(lineTotal(idx) ?? (l.unitPriceMinor ?? l.item.priceMinor) * l.quantity)}</span>
              </div>
            )
          })}
        </div>

        <div className="totals">
          <button className="block" style={{ marginBottom: '0.6rem' }} onClick={() => setDiscountTarget({ kind: 'cart' })} disabled={cart.lines.length === 0}>
            <Percent size={16} /> {t('register.cartDiscount')}{cart.cartDiscount ? ' ✓' : ''}
          </button>
          <div className="line"><span>{t('register.subtotal')}</span><span>{format.money(totals?.subtotalNet ?? 0)}</span></div>
          {totals && totals.totalDiscount > 0 && (
            <div className="line"><span>{t('register.discount')}</span><span>−{format.money(totals.totalDiscount)}</span></div>
          )}
          <div className="line"><span>{t('register.tax')}</span><span>{format.money(totals?.taxTotal ?? 0)}</span></div>
          <div className="line grand"><span>{t('register.total')}</span><span>{format.money(totals?.total ?? 0)}</span></div>
          <button className="primary lg block" style={{ marginTop: '0.8rem' }} onClick={() => setCheckout(true)} disabled={cart.lines.length === 0}>
            {t('register.checkout')}
          </button>
        </div>
      </div>

      {weighing && (
        <WeightModal
          item={weighing.item}
          unitPriceMinor={weighing.unitPriceMinor}
          onClose={() => setWeighing(null)}
          onAdd={(qty) => {
            cart.addQty(weighing.item, qty, weighing.unitPriceMinor)
            setWeighing(null)
          }}
        />
      )}

      {discountTarget && (
        <DiscountModal
          current={discountTarget.kind === 'cart' ? cart.cartDiscount : cart.lines.find((l) => l.item.id === (discountTarget as { itemId: number }).itemId)?.discount}
          title={discountTarget.kind === 'cart' ? t('register.cartDiscount') : t('register.lineDiscount')}
          onClose={() => setDiscountTarget(null)}
          onApply={(d) => {
            if (discountTarget.kind === 'cart') cart.setCartDiscount(d)
            else cart.setLineDiscount(discountTarget.itemId, d)
            setDiscountTarget(null)
          }}
        />
      )}

      {parkOpen && <ParkModal onClose={() => setParkOpen(false)} onPark={park} />}
      {heldOpen && <HeldModal held={held} onClose={() => setHeldOpen(false)} onResume={resume} onReload={reload} />}
      {refundOpen && user && <RefundModal userId={user.id} onClose={() => setRefundOpen(false)} onDone={() => { setRefundOpen(false); void reload() }} />}

      {checkout && totals && user && (
        <CheckoutModal
          totals={totals}
          customerId={customerId}
          lines={cart.toInput()}
          cartDiscount={cart.cartDiscount}
          userId={user.id}
          onClose={() => setCheckout(false)}
          onComplete={finishSale}
        />
      )}

      {completed && <CompleteModal sale={completed} onClose={() => setCompleted(null)} />}
    </div>
  )
}

/* ---------------- Weight entry ---------------- */

function WeightModal({ item, unitPriceMinor, onClose, onAdd }: { item: Item; unitPriceMinor?: number; onClose: () => void; onAdd: (qty: number) => void }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const [qty, setQty] = useState('')
  const price = unitPriceMinor ?? item.priceMinor
  const n = Number(qty)
  const valid = Number.isFinite(n) && n > 0

  return (
    <Modal title={t('register.weightFor', { name: item.name })} onClose={onClose} onSubmit={() => valid && onAdd(n)} submitLabel={t('register.addToCart')} submitDisabled={!valid}>
      <div className="field">
        <label>{t('register.enterWeight')} ({item.unit})</label>
        <input type="number" step="any" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={`0.000 ${item.unit}`} autoFocus />
      </div>
      <p className="muted">{format.money(price)} {t('register.perUnit', { unit: item.unit })}{valid ? ` · ${format.money(Math.round(price * n))}` : ''}</p>
    </Modal>
  )
}

/* ---------------- Park / Held ---------------- */

function ParkModal({ onClose, onPark }: { onClose: () => void; onPark: (label: string) => Promise<void> }): React.JSX.Element {
  const { t } = useTranslation()
  const [label, setLabel] = useState('')
  return (
    <Modal title={t('register.holdSale')} onClose={onClose} onSubmit={() => void onPark(label.trim() || new Date().toLocaleTimeString())} submitLabel={t('register.hold')}>
      <div className="field"><label>{t('register.holdLabel')}</label><input value={label} onChange={(e) => setLabel(e.target.value)} autoFocus /></div>
    </Modal>
  )
}

function HeldModal({ held, onClose, onResume, onReload }: { held: ParkedSale[]; onClose: () => void; onResume: (p: ParkedSale) => Promise<void>; onReload: () => Promise<void> }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  return (
    <Modal title={t('register.held')} onClose={onClose}>
      <table>
        <tbody>
          {held.map((p) => (
            <tr key={p.id}>
              <td>{p.label}<br /><span className="muted" style={{ fontSize: '0.78rem' }}>{format.dateTime(p.createdAt)} · {p.payload.lines.length} items</span></td>
              <td className="num">
                <button className="primary" onClick={() => void onResume(p)}>{t('register.resume')}</button>
                <button className="icon-btn" onClick={async () => { await call(api.parked.remove(p.id)).catch(() => undefined); await onReload() }}><X size={16} /></button>
              </td>
            </tr>
          ))}
          {held.length === 0 && <tr><td className="empty-state">{t('register.noHeld')}</td></tr>}
        </tbody>
      </table>
    </Modal>
  )
}

/* ---------------- Refund ---------------- */

function RefundModal({ userId, onClose, onDone }: { userId: number; onClose: () => void; onDone: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [saleNo, setSaleNo] = useState('')
  const [sale, setSale] = useState<Sale | null>(null)
  const [refunded, setRefunded] = useState<Record<number, number>>({})
  const [qtys, setQtys] = useState<Record<number, number>>({})
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [busy, setBusy] = useState(false)

  const remainingFor = (lineId: number, sold: number): number => sold - (refunded[lineId] ?? 0)

  const load = async (): Promise<void> => {
    const id = Number(saleNo)
    if (!Number.isInteger(id) || id <= 0) return
    try {
      const s = await call(api.sales.get(id))
      if (s.type !== 'sale') return toast('error', 'Only sales can be refunded')
      setSale(s)
      setRefunded(await call(api.sales.refunded(id)))
      setQtys(Object.fromEntries(s.lines.map((l) => [l.id, 0])))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const refundTotal = sale
    ? sale.lines.reduce((a, l) => a + (qtys[l.id] ?? 0) / l.quantity * l.grossMinor, 0)
    : 0

  const process = async (): Promise<void> => {
    if (!sale) return
    const lines = sale.lines
      .filter((l) => (qtys[l.id] ?? 0) > 0)
      .map((l) => ({ saleLineId: l.id, quantity: qtys[l.id]! }))
    if (lines.length === 0) return toast('error', t('register.refundQty'))
    setBusy(true)
    try {
      await call(api.sales.refund({ originalSaleId: sale.id, lines, method, userId }))
      toast('success', t('register.refundComplete'))
      onDone()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('register.refundTitle')} onClose={onClose} wide>
      <div className="row" style={{ marginBottom: '0.8rem' }}>
        <div className="field" style={{ marginBottom: 0 }}><label>{t('register.findSale')}</label><input value={saleNo} onChange={(e) => setSaleNo(e.target.value)} placeholder="#" autoFocus /></div>
        <div style={{ flex: '0 0 auto', alignSelf: 'flex-end' }}><button onClick={() => void load()}>{t('register.load')}</button></div>
      </div>

      {sale && (
        <>
          <table>
            <thead><tr><th>{t('inventory.name')}</th><th className="num">{t('register.sold')}</th><th className="num">{t('register.refundQty')}</th></tr></thead>
            <tbody>
              {sale.lines.map((l) => {
                const remaining = remainingFor(l.id, l.quantity)
                return (
                  <tr key={l.id}>
                    <td>{l.name}</td>
                    <td className="num">{Math.round(l.quantity * 1000) / 1000}{remaining < l.quantity ? <span className="muted"> ({Math.round(remaining * 1000) / 1000} left)</span> : ''}</td>
                    <td className="num" style={{ width: 120 }}>
                      <input type="number" step="any" min={0} max={remaining} disabled={remaining <= 0} value={qtys[l.id] ?? 0}
                        onChange={(e) => setQtys({ ...qtys, [l.id]: Math.min(remaining, Math.max(0, Number(e.target.value) || 0)) })} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <div className="seg" style={{ width: '100%', margin: '0.9rem 0' }}>
            <button className={method === 'cash' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setMethod('cash')}><Banknote size={18} /> {t('register.cash')}</button>
            <button className={method === 'card' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setMethod('card')}><CreditCard size={18} /> {t('register.card')}</button>
          </div>

          <div className="totals"><div className="line grand"><span>{t('register.refund')}</span><span>{format.money(Math.round(refundTotal))}</span></div></div>
          <button className="primary lg block danger" style={{ marginTop: '0.8rem' }} onClick={() => void process()} disabled={busy || refundTotal <= 0}>
            <RotateCcw size={18} /> {t('register.processRefund')}
          </button>
        </>
      )}
    </Modal>
  )
}

/* ---------------- Discount modal ---------------- */

function DiscountModal({ current, title, onClose, onApply }: { current?: Discount; title: string; onClose: () => void; onApply: (d?: Discount) => void }): React.JSX.Element {
  const { t } = useTranslation()
  const [type, setType] = useState<'percent' | 'fixed'>(current?.type ?? 'percent')
  const [value, setValue] = useState(current ? (current.type === 'percent' ? String(current.value) : (current.value / 100).toFixed(2)) : '')

  const apply = (): void => {
    if (value.trim() === '') return onApply(undefined)
    if (type === 'percent') {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0 || n > 100) return
      onApply({ type: 'percent', value: n })
    } else {
      const parsed = parseMoneyMajor(value)
      if (!parsed.ok) return
      onApply({ type: 'fixed', value: parsed.value! })
    }
  }

  return (
    <Modal title={title} onClose={onClose} onSubmit={apply} submitLabel={t('register.apply')}>
      <div className="field">
        <label>{t('register.discount')}</label>
        <div className="seg" style={{ width: '100%' }}>
          <button className={type === 'percent' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setType('percent')}>{t('register.percent')}</button>
          <button className={type === 'fixed' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setType('fixed')}>{t('register.fixed')}</button>
        </div>
      </div>
      <div className="field"><input value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === 'percent' ? '10' : '5.00'} autoFocus /></div>
      {current && <button className="ghost danger" onClick={() => onApply(undefined)}>{t('app.remove')}</button>}
    </Modal>
  )
}

/* ---------------- Checkout modal ---------------- */

function CheckoutModal({ totals, customerId, lines, cartDiscount, userId, onClose, onComplete }: {
  totals: CartTotals
  customerId: number | null
  lines: ReturnType<ReturnType<typeof useCart>['toInput']>
  cartDiscount?: Discount
  userId: number
  onClose: () => void
  onComplete: (sale: Sale) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [payments, setPayments] = useState<SalePaymentInput[]>([])
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [busy, setBusy] = useState(false)

  const paid = payments.reduce((a, p) => a + p.amountMinor, 0)
  const remaining = Math.max(0, totals.total - paid)
  const change = Math.max(0, paid - totals.total)

  const quick = useMemo(() => {
    const per = format.minorPerMajor
    const major = remaining / per
    const ups = [5, 10, 20, 50].map((n) => Math.ceil(major / n) * n * per).filter((v) => v > remaining)
    return [remaining, ...Array.from(new Set(ups))].slice(0, 4)
  }, [remaining, format.minorPerMajor])

  const addPayment = (amountMinor: number): void => {
    if (amountMinor <= 0) return
    setPayments((p) => [...p, { method, amountMinor }])
  }

  const complete = async (): Promise<void> => {
    setBusy(true)
    try {
      const sale = await call(api.sales.create({ lines, cartDiscount, payments, customerId, userId }))
      onComplete(sale)
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('register.payment')} onClose={onClose} wide>
      <div className="pay-due">
        <div className="label">{t('register.due')}</div>
        <div className="amt">{format.money(remaining)}</div>
      </div>
      <div className="seg" style={{ width: '100%', marginBottom: '0.9rem' }}>
        <button className={method === 'cash' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setMethod('cash')}><Banknote size={18} /> {t('register.cash')}</button>
        <button className={method === 'card' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setMethod('card')}><CreditCard size={18} /> {t('register.card')}</button>
      </div>
      <div className="quick-cash">
        {quick.map((amt, i) => <button key={i} onClick={() => addPayment(amt)}>{format.money(amt)}</button>)}
      </div>
      {payments.length > 0 && (
        <table>
          <tbody>
            {payments.map((p, i) => (
              <tr key={i}>
                <td>{t(`register.${p.method}`)}</td>
                <td className="num">{format.money(p.amountMinor)}</td>
                <td className="num" style={{ width: 44 }}><button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setPayments(payments.filter((_, j) => j !== i))}><X size={16} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="totals" style={{ marginTop: '0.6rem' }}>
        <div className="line"><span>{t('register.paid')}</span><span>{format.money(paid)}</span></div>
        {change > 0 && <div className="line grand"><span>{t('register.change')}</span><span>{format.money(change)}</span></div>}
      </div>
      <button className="primary lg block" style={{ marginTop: '1rem' }} onClick={() => void complete()} disabled={busy || paid < totals.total}>
        <CheckCircle2 size={20} /> {t('register.complete')}
      </button>
    </Modal>
  )
}

/* ---------------- Sale complete ---------------- */

function CompleteModal({ sale, onClose }: { sale: Sale; onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [printing, setPrinting] = useState(false)

  const print = async (): Promise<void> => {
    setPrinting(true)
    try {
      await call(api.printer.printReceipt(sale.id))
      toast('success', t('register.printReceipt'))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : t('errors.printFailed'))
    } finally {
      setPrinting(false)
    }
  }

  return (
    <Modal title="" onClose={onClose}>
      <div className="confirm">
        <div className="success-ring"><CheckCircle2 size={44} /></div>
        <h3>{t('register.saleComplete')}</h3>
        <div className="pay-due" style={{ paddingTop: 0 }}>
          <div className="amt" style={{ fontSize: '2rem' }}>{format.money(sale.totalMinor)}</div>
          {sale.changeMinor > 0 && <div className="label">{t('register.change')}: {format.money(sale.changeMinor)}</div>}
        </div>
        <div className="row" style={{ marginTop: '0.5rem' }}>
          <button onClick={() => void print()} disabled={printing}><Printer size={18} /> {t('register.printReceipt')}</button>
          <button className="primary" onClick={onClose}>{t('register.newSale')}</button>
        </div>
      </div>
    </Modal>
  )
}
