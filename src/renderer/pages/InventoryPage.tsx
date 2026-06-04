import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Tags, Pencil, Trash2, Eye, PackagePlus, History } from 'lucide-react'
import { api, call } from '../lib/api'
import { useReadySettings } from '../store/SettingsContext'
import { useAuth } from '../store/AuthContext'
import { useUI } from '../store/UIContext'
import { Modal } from '../components/Modal'
import { parseMoneyMajor } from '@shared/validation'
import { formatQuantity, UNIT_LABELS } from '@shared/units'
import { imageUrl, uploadImage } from '../lib/image'
import type { Category, Item, ItemInput, StockMovement, StockReason, TaxRate, UnitOfMeasure } from '@shared/types'

const STOCK_REASONS: StockReason[] = ['receive', 'wastage', 'correction', 'stocktake']

function margin(item: Item): number | null {
  if (item.costMinor <= 0) return null
  return Math.round(((item.priceMinor - item.costMinor) / item.priceMinor) * 100)
}

/** Suggest the next sequential SKU (mirrors the server-side generator). */
function suggestSku(items: Item[]): string {
  let max = 0
  for (const it of items) {
    const m = /^SKU-(\d+)$/.exec(it.sku)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `SKU-${String(max + 1).padStart(4, '0')}`
}

export function InventoryPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { user } = useAuth()
  const { toast, confirm } = useUI()
  const isAdmin = user?.role === 'admin'
  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [taxRates, setTaxRates] = useState<TaxRate[]>([])
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [catModal, setCatModal] = useState(false)
  const [adjusting, setAdjusting] = useState<Item | null>(null)
  const [movementsOf, setMovementsOf] = useState<Item | null>(null)

  const reload = useCallback(async () => {
    try {
      setItems(await call(api.items.list()))
      setCategories(await call(api.categories.list()))
      setTaxRates(await call(api.taxRates.list()))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  useEffect(() => {
    void reload()
  }, [reload])

  const remove = async (id: number): Promise<void> => {
    if (!(await confirm({ title: t('inventory.deleteItemConfirm'), danger: true, confirmLabel: t('app.delete') }))) return
    try {
      await call(api.items.remove(id))
      toast('success', t('app.deleted'))
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const catName = (id: number | null): string => categories.find((c) => c.id === id)?.name ?? '—'
  const rateName = (id: number): string => taxRates.find((r) => r.id === id)?.name ?? '—'

  return (
    <div>
      <div className="toolbar">
        {isAdmin ? (
          <>
            <button className="primary" onClick={() => setEditing('new')}><Plus size={18} /> {t('inventory.newItem')}</button>
            <button onClick={() => setCatModal(true)}><Tags size={18} /> {t('inventory.categories')}</button>
          </>
        ) : (
          <span className="badge"><Eye size={13} /> {t('inventory.viewOnly')}</span>
        )}
        <span className="spacer" />
        <span className="muted">{items.length} {t('inventory.items').toLowerCase()}</span>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>{t('inventory.sku')}</th>
              <th>{t('inventory.name')}</th>
              <th>{t('inventory.barcode')}</th>
              <th>{t('inventory.category')}</th>
              <th className="num">{t('inventory.price')}</th>
              <th className="num">{t('inventory.margin')}</th>
              <th className="num">{t('inventory.stock')}</th>
              <th>{t('inventory.active')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>
                  {imageUrl(it.image)
                    ? <img className="thumb" src={imageUrl(it.image)!} alt={it.name} />
                    : <span className="thumb thumb-empty">{it.name.charAt(0)}</span>}
                </td>
                <td>{it.sku}</td>
                <td>{it.name}</td>
                <td className="muted">{it.barcode ?? '—'}</td>
                <td>{catName(it.categoryId)}</td>
                <td className="num">{format.money(it.priceMinor)}{it.unit !== 'each' && <span className="muted">/{it.unit}</span>}</td>
                <td className="num">{margin(it) !== null ? `${margin(it)}%` : '—'}</td>
                <td className="num">
                  <span className={it.lowStock > 0 && it.stock <= it.lowStock ? 'badge off' : ''}>{formatQuantity(it.stock, it.unit)}</span>
                </td>
                <td><span className={`badge ${it.active ? 'ok' : 'off'}`}>{it.active ? t('inventory.active') : '—'}</span></td>
                <td className="num">
                  {isAdmin && (
                    <>
                      <button className="icon-btn" onClick={() => setAdjusting(it)} title={t('stock.adjust')}><PackagePlus size={17} /></button>
                      <button className="icon-btn" onClick={() => setMovementsOf(it)} title={t('stock.movements')}><History size={17} /></button>
                      <button className="icon-btn" onClick={() => setEditing(it)} title={t('app.edit')}><Pencil size={17} /></button>
                      <button className="icon-btn" onClick={() => void remove(it.id)} title={t('app.delete')}><Trash2 size={17} /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={10} className="empty-state">{t('register.empty')}</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <ItemModal
          item={editing === 'new' ? null : editing}
          suggestedSku={suggestSku(items)}
          categories={categories}
          taxRates={taxRates}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            toast('success', t('app.saved'))
            await reload()
          }}
        />
      )}

      {catModal && <CategoryModal categories={categories} onClose={() => setCatModal(false)} onChanged={reload} />}

      {adjusting && (
        <StockAdjustModal
          item={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={async () => {
            setAdjusting(null)
            toast('success', t('app.saved'))
            await reload()
          }}
        />
      )}

      {movementsOf && <MovementsModal item={movementsOf} onClose={() => setMovementsOf(null)} />}
    </div>
  )
}

function StockAdjustModal({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => Promise<void> }): React.JSX.Element {
  const { t } = useTranslation()
  const { toast } = useUI()
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState<StockReason>('receive')
  const [note, setNote] = useState('')

  const save = async (): Promise<void> => {
    const d = Number(delta)
    if (!Number.isFinite(d) || d === 0) return toast('error', t('stock.delta'))
    try {
      await call(api.stock.adjust({ itemId: item.id, delta: d, reason, note: note.trim() || undefined }))
      await onSaved()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={`${t('stock.adjust')} — ${item.name}`} onClose={onClose} onSubmit={() => void save()}>
      <p className="muted" style={{ marginTop: 0 }}>{t('inventory.stock')}: {formatQuantity(item.stock, item.unit)}</p>
      <div className="row">
        <div className="field"><label>{t('stock.delta')}</label><input type="number" step="any" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="e.g. 10 or -2" autoFocus /></div>
        <div className="field">
          <label>{t('stock.reason')}</label>
          <select value={reason} onChange={(e) => setReason(e.target.value as StockReason)}>
            {STOCK_REASONS.map((r) => <option key={r} value={r}>{t(`stock.reasons.${r}`)}</option>)}
          </select>
        </div>
      </div>
      <div className="field"><label>{t('stock.note')}</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
    </Modal>
  )
}

function MovementsModal({ item, onClose }: { item: Item; onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const [movements, setMovements] = useState<StockMovement[]>([])

  useEffect(() => {
    void call(api.stock.movements(item.id))
      .then(setMovements)
      .catch((err) => toast('error', err instanceof Error ? err.message : String(err)))
  }, [item.id, toast])

  return (
    <Modal title={`${t('stock.movements')} — ${item.name}`} onClose={onClose} wide>
      <table>
        <thead><tr><th>{t('reports.time')}</th><th>{t('stock.reason')}</th><th className="num">{t('stock.delta')}</th><th></th></tr></thead>
        <tbody>
          {movements.map((m) => (
            <tr key={m.id}>
              <td className="muted">{format.dateTime(m.createdAt)}</td>
              <td>{t(`stock.reasons.${m.reason}`)}{m.reference ? <span className="muted"> · {m.reference}</span> : ''}{m.note ? <span className="muted"> · {m.note}</span> : ''}</td>
              <td className="num"><span className={`badge ${m.delta >= 0 ? 'ok' : 'off'}`}>{m.delta >= 0 ? '+' : ''}{Math.round(m.delta * 1000) / 1000}</span></td>
              <td className="muted num">{m.userName ?? ''}</td>
            </tr>
          ))}
          {movements.length === 0 && <tr><td colSpan={4} className="empty-state">{t('stock.noMovements')}</td></tr>}
        </tbody>
      </table>
    </Modal>
  )
}

function ItemModal({
  item,
  suggestedSku,
  categories,
  taxRates,
  onClose,
  onSaved
}: {
  item: Item | null
  suggestedSku: string
  categories: Category[]
  taxRates: TaxRate[]
  onClose: () => void
  onSaved: () => Promise<void>
}): React.JSX.Element {
  const { t } = useTranslation()
  const { format } = useReadySettings()
  const { toast } = useUI()
  const defaultRate = taxRates.find((r) => r.isDefault) ?? taxRates[0]
  const [sku, setSku] = useState(item?.sku ?? suggestedSku)
  const [name, setName] = useState(item?.name ?? '')
  const [barcode, setBarcode] = useState(item?.barcode ?? '')
  const [categoryId, setCategoryId] = useState<number | null>(item?.categoryId ?? null)
  const [price, setPrice] = useState(item ? (item.priceMinor / format.minorPerMajor).toFixed(2) : '')
  const [taxRateId, setTaxRateId] = useState<number>(item?.taxRateId ?? defaultRate?.id ?? 0)
  const [stock, setStock] = useState(String(item?.stock ?? 0))
  const [active, setActive] = useState(item?.active ?? true)
  const [image, setImage] = useState<string | null>(item?.image ?? null)
  const [uploading, setUploading] = useState(false)
  const [unit, setUnit] = useState<UnitOfMeasure>(item?.unit ?? 'each')
  const [cost, setCost] = useState(item && item.costMinor ? (item.costMinor / format.minorPerMajor).toFixed(2) : '')
  const [lowStock, setLowStock] = useState(String(item?.lowStock ?? 0))

  const onPickImage = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      setImage(await uploadImage(file))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setUploading(false)
    }
  }

  const save = async (): Promise<void> => {
    const parsedPrice = parseMoneyMajor(price)
    if (!parsedPrice.ok) return toast('error', parsedPrice.error ?? 'Invalid price')
    if (!name.trim()) return toast('error', 'Name is required')
    if (!taxRateId) return toast('error', 'A tax rate is required')
    const parsedCost = cost.trim() === '' ? { ok: true as const, value: 0 } : parseMoneyMajor(cost)
    if (!parsedCost.ok) return toast('error', parsedCost.error ?? 'Invalid cost')
    const payload: ItemInput = {
      sku: sku.trim(),
      name: name.trim(),
      barcode: barcode.trim() || null,
      categoryId,
      priceMinor: parsedPrice.value!,
      taxRateId,
      stock: Number(stock) || 0,
      active,
      image,
      unit,
      costMinor: parsedCost.value ?? 0,
      lowStock: Number(lowStock) || 0
    }
    try {
      if (item) await call(api.items.update(item.id, payload))
      else await call(api.items.create(payload))
      await onSaved()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={item ? t('app.edit') : t('inventory.newItem')} onClose={onClose} onSubmit={() => void save()} submitDisabled={uploading} wide>
      <div className="field">
        <label>{t('inventory.image')}</label>
        <div className="image-upload">
          {imageUrl(image)
            ? <img className="image-preview" src={imageUrl(image)!} alt="" />
            : <span className="image-preview image-preview-empty">{name.charAt(0) || '?'}</span>}
          <div>
            <label className="file-btn">
              {uploading ? t('app.loading') : t('inventory.uploadImage')}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void onPickImage(e)} disabled={uploading} hidden />
            </label>
            {image && <button type="button" className="ghost danger" onClick={() => setImage(null)}>{t('inventory.removeImage')}</button>}
          </div>
        </div>
      </div>
      <div className="row">
        <div className="field"><label>{t('inventory.sku')}</label><input value={sku} onChange={(e) => setSku(e.target.value)} /></div>
        <div className="field"><label>{t('inventory.barcode')}</label><input value={barcode} onChange={(e) => setBarcode(e.target.value)} /></div>
      </div>
      <div className="field"><label>{t('inventory.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="row">
        <div className="field">
          <label>{t('inventory.category')}</label>
          <select value={categoryId ?? ''} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('app.none')}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label>{t('inventory.taxRate')}</label>
          <select value={taxRateId} onChange={(e) => setTaxRateId(Number(e.target.value))}>
            {taxRates.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.rate}%)</option>)}
          </select>
        </div>
      </div>
      <div className="row">
        <div className="field">
          <label>{t('inventory.unit')}</label>
          <select value={unit} onChange={(e) => setUnit(e.target.value as UnitOfMeasure)}>
            {(Object.keys(UNIT_LABELS) as UnitOfMeasure[]).map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
          </select>
        </div>
        <div className="field"><label>{t('inventory.price')}{unit !== 'each' ? ` / ${unit}` : ''}</label><input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" /></div>
        <div className="field"><label>{t('inventory.cost')}</label><input value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" /></div>
      </div>
      <div className="row">
        <div className="field"><label>{t('inventory.stock')}</label><input type="number" step="any" value={stock} onChange={(e) => setStock(e.target.value)} /></div>
        <div className="field"><label>{t('inventory.lowStock')}</label><input type="number" step="any" value={lowStock} onChange={(e) => setLowStock(e.target.value)} /></div>
      </div>
      <label className="checkbox"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t('inventory.active')}</label>
    </Modal>
  )
}

function CategoryModal({
  categories,
  onClose,
  onChanged
}: {
  categories: Category[]
  onClose: () => void
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const { t } = useTranslation()
  const { toast, confirm } = useUI()
  const [name, setName] = useState('')

  const add = async (): Promise<void> => {
    if (!name.trim()) return
    try {
      await call(api.categories.create({ name: name.trim() }))
      setName('')
      await onChanged()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }
  const remove = async (id: number): Promise<void> => {
    if (!(await confirm({ title: t('inventory.deleteCategoryConfirm'), danger: true, confirmLabel: t('app.delete') }))) return
    try {
      await call(api.categories.remove(id))
      await onChanged()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={t('inventory.categories')} onClose={onClose}>
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('inventory.newCategory')} />
        <button className="primary" style={{ flex: '0 0 auto' }} onClick={() => void add()}><Plus size={18} /> {t('app.add')}</button>
      </div>
      <table>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td className="num"><button className="icon-btn" onClick={() => void remove(c.id)} title={t('app.delete')}><Trash2 size={17} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  )
}
