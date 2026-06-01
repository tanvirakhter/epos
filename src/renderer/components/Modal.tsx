import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface ModalProps {
  title: string
  children: ReactNode
  onClose: () => void
  onSubmit?: () => void
  submitLabel?: string
  submitDisabled?: boolean
  wide?: boolean
}

export function Modal({ title, children, onClose, onSubmit, submitLabel, submitDisabled, wide }: ModalProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal${wide ? ' wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
        <div className="modal-actions">
          <button onClick={onClose}>{t('app.cancel')}</button>
          {onSubmit && (
            <button className="primary" onClick={onSubmit} disabled={submitDisabled}>
              {submitLabel ?? t('app.save')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
