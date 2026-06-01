import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, XCircle, Info, AlertTriangle } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info'
interface Toast {
  id: number
  type: ToastType
  msg: string
}

interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

interface UIContextValue {
  toast: (type: ToastType, msg: string) => void
  confirm: (opts: ConfirmOptions) => Promise<boolean>
}

const UIContext = createContext<UIContextValue | null>(null)

const ICONS = { success: CheckCircle2, error: XCircle, info: Info }

export function UIProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const nextId = useRef(1)

  const toast = useCallback((type: ToastType, msg: string) => {
    const id = nextId.current++
    setToasts((t) => [...t, { id, type, msg }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800)
  }, [])

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => setConfirmState({ ...opts, resolve }))
  }, [])

  const closeConfirm = (result: boolean): void => {
    confirmState?.resolve(result)
    setConfirmState(null)
  }

  const value = useMemo<UIContextValue>(() => ({ toast, confirm }), [toast, confirm])

  return (
    <UIContext.Provider value={value}>
      {children}

      <div className="toast-stack">
        {toasts.map((tst) => {
          const Icon = ICONS[tst.type]
          return (
            <div key={tst.id} className={`toast ${tst.type}`}>
              <Icon className="ico" size={20} />
              <span className="msg">{tst.msg}</span>
            </div>
          )
        })}
      </div>

      {confirmState && (
        <div className="modal-backdrop" onMouseDown={() => closeConfirm(false)}>
          <div className="modal confirm" style={{ width: 400 }} onMouseDown={(e) => e.stopPropagation()}>
            <div className="ico"><AlertTriangle size={28} /></div>
            <h3 style={{ marginBottom: '0.4rem' }}>{confirmState.title}</h3>
            {confirmState.message && <p>{confirmState.message}</p>}
            <div className="modal-actions" style={{ justifyContent: 'center', marginTop: '1.2rem' }}>
              <button onClick={() => closeConfirm(false)}>{confirmState.cancelLabel ?? 'Cancel'}</button>
              <button className={confirmState.danger ? 'danger' : 'primary'} onClick={() => closeConfirm(true)}>
                {confirmState.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UIContext.Provider>
  )
}

export function useUI(): UIContextValue {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI must be used within UIProvider')
  return ctx
}
