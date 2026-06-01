import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Pencil, Trash2, ShieldCheck, User as UserIcon } from 'lucide-react'
import { api, call } from '../lib/api'
import { useUI } from '../store/UIContext'
import { Modal } from '../components/Modal'
import type { User, UserInput, UserRole } from '@shared/types'

export function UsersPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { toast, confirm } = useUI()
  const [users, setUsers] = useState<User[]>([])
  const [editing, setEditing] = useState<User | 'new' | null>(null)

  const reload = useCallback(async () => {
    try {
      setUsers(await call(api.users.list()))
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  useEffect(() => {
    void reload()
  }, [reload])

  const remove = async (id: number): Promise<void> => {
    if (!(await confirm({ title: t('users.deleteConfirm'), danger: true, confirmLabel: t('app.delete') }))) return
    try {
      await call(api.users.remove(id))
      toast('success', t('app.deleted'))
      await reload()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div>
      <p className="muted" style={{ marginTop: 0 }}>{t('users.adminOnly')}</p>
      <div className="toolbar">
        <button className="primary" onClick={() => setEditing('new')}><Plus size={18} /> {t('users.newUser')}</button>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('users.name')}</th>
              <th>{t('users.role')}</th>
              <th>{t('users.active')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span className="avatar" style={{ width: 32, height: 32, fontSize: '0.85rem' }}>{u.name.charAt(0).toUpperCase()}</span>
                  {u.name}
                </td>
                <td>
                  <span className={`badge ${u.role === 'admin' ? 'accent' : ''}`}>
                    {u.role === 'admin' ? <ShieldCheck size={13} /> : <UserIcon size={13} />} {t(`users.${u.role}`)}
                  </span>
                </td>
                <td><span className={`badge ${u.active ? 'ok' : 'off'}`}>{u.active ? t('users.active') : '—'}</span></td>
                <td className="num">
                  <button className="icon-btn" onClick={() => setEditing(u)} title={t('app.edit')}><Pencil size={17} /></button>
                  <button className="icon-btn" onClick={() => void remove(u.id)} title={t('app.delete')}><Trash2 size={17} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <UserModal
          user={editing === 'new' ? null : editing}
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

function UserModal({
  user,
  onClose,
  onSaved
}: {
  user: User | null
  onClose: () => void
  onSaved: () => Promise<void>
}): React.JSX.Element {
  const { t } = useTranslation()
  const { toast } = useUI()
  const [name, setName] = useState(user?.name ?? '')
  const [role, setRole] = useState<UserRole>(user?.role ?? 'cashier')
  const [active, setActive] = useState(user?.active ?? true)
  const [pin, setPin] = useState('')

  const save = async (): Promise<void> => {
    if (!name.trim()) return toast('error', 'Name is required')
    try {
      if (user) {
        await call(api.users.update(user.id, { name: name.trim(), role, active, pin: pin || undefined } as Partial<UserInput>))
      } else {
        if (!/^\d{4,8}$/.test(pin)) return toast('error', t('users.pinHint'))
        await call(api.users.create({ name: name.trim(), role, active, pin }))
      }
      await onSaved()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Modal title={user ? t('app.edit') : t('users.newUser')} onClose={onClose} onSubmit={() => void save()}>
      <div className="field"><label>{t('users.name')}</label><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field">
        <label>{t('users.role')}</label>
        <div className="seg" style={{ width: '100%' }}>
          <button className={role === 'cashier' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setRole('cashier')}>{t('users.cashier')}</button>
          <button className={role === 'admin' ? 'active' : ''} style={{ flex: 1 }} onClick={() => setRole('admin')}>{t('users.admin')}</button>
        </div>
      </div>
      <div className="field">
        <label>{t('users.pin')}</label>
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" />
        <small className="muted">{t('users.pinHint')}</small>
      </div>
      <label className="checkbox"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{t('users.active')}</label>
    </Modal>
  )
}
