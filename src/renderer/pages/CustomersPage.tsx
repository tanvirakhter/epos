import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Pencil, Trash2, Star } from 'lucide-react'
import { api, call } from '../lib/api'
import { useUI } from '../store/UIContext'
import { Modal } from '../components/Modal'
import type { Customer, CustomerInput } from '@shared/types'

export function CustomersPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { toast, confirm } = useUI()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)

  const reload = useCallback(async () => {
    try {
      setCustomers(await call(api.customers.list()))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  useEffect(() => {
    void reload()
  }, [reload])

  const remove = async (id: number): Promise<void> => {
    if (!(await confirm({ title: t('customers.deleteConfirm'), danger: true, confirmLabel: t('app.delete') }))) return
    try {
      await call(api.customers.remove(id))
      toast('success', t('app.deleted'))
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <div className="toolbar">
        <button className="primary" onClick={() => setEditing('new')}><Plus size={18} /> {t('customers.newCustomer')}</button>
        <span className="spacer" />
        <span className="muted">{customers.length}</span>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('customers.name')}</th>
              <th>{t('customers.email')}</th>
              <th>{t('customers.phone')}</th>
              <th className="num">{t('customers.loyaltyPoints')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="muted">{c.email ?? '—'}</td>
                <td className="muted">{c.phone ?? '—'}</td>
                <td className="num"><span className="badge accent"><Star size={13} /> {c.loyaltyPoints}</span></td>
                <td className="num">
                  <button className="icon-btn" onClick={() => setEditing(c)} title={t('app.edit')}><Pencil size={17} /></button>
                  <button className="icon-btn" onClick={() => void remove(c.id)} title={t('app.delete')}><Trash2 size={17} /></button>
                </td>
              </tr>
            ))}
            {customers.length === 0 && <tr><td colSpan={5} className="empty-state">{t('register.empty')}</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <CustomerModal
          customer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            toast('success', t('app.saved'))
            await reload()
          }}
        />
      )}
    </div>
  )
}

function CustomerModal({
  customer,
  onClose,
  onSaved
}: {
  customer: Customer | null
  onClose: () => void
  onSaved: () => Promise<void>
}): React.JSX.Element {
  const { t } = useTranslation()
  const { toast } = useUI()
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')

  const save = async (): Promise<void> => {
    if (!name.trim()) return toast('error', 'Name is required')
    const payload: CustomerInput = { name: name.trim(), email: email.trim() || null, phone: phone.trim() || null }
    try {
      if (customer) await call(api.customers.update(customer.id, payload))
      else await call(api.customers.create(payload))
      await onSaved()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={customer ? t('app.edit') : t('customers.newCustomer')} onClose={onClose} onSubmit={() => void save()}>
      <div className="field"><label>{t('customers.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field"><label>{t('customers.email')}</label><input value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="field"><label>{t('customers.phone')}</label><input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
    </Modal>
  )
}
