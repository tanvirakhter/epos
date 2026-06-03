import { Component, type ErrorInfo, type ReactNode } from 'react'
import { api } from '../lib/api'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

/**
 * Catches render-time errors anywhere in the tree so a single broken screen
 * can't blank the whole till. Forwards details to the main-process log and
 * offers a reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    void api.system.logError(`${error.stack ?? error.message}\n${info.componentStack ?? ''}`)
  }

  override render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="login-wrap">
          <div className="login-card" style={{ textAlign: 'center' }}>
            <h2>Something went wrong</h2>
            <p className="sub">The error has been logged. You can reload the app to continue.</p>
            <p className="muted" style={{ fontSize: '0.8rem', wordBreak: 'break-word' }}>{this.state.error.message}</p>
            <button className="primary lg block" style={{ marginTop: '1rem' }} onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
