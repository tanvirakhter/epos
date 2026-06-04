/**
 * Pure licensing decision logic — no I/O, no crypto, fully unit-tested.
 *
 * The desktop app activates against a licence server, which returns a signed
 * token (verified in the main process). This module decides, from the verified
 * token + when it was last validated, whether the app may run right now —
 * including the offline grace window and trial/subscription expiry.
 */
export type LicenseState = 'active' | 'trial' | 'trial-expired' | 'subscription-expired' | 'deactivated' | 'not-activated' | 'revalidate'

/** The signed payload the server issues (verified before it reaches here). */
export interface LicensePayload {
  deviceId: string
  status: 'trial' | 'active' | 'deactivated'
  plan?: string | null
  /** Trial end (epoch ms) when status is 'trial'. */
  trialEndsAt?: number | null
  /** Current paid-period end (epoch ms) when status is 'active'. */
  periodEndsAt?: number | null
  issuedAt: number
}

export interface LicenseDecision {
  /** Whether the app is allowed to run. */
  allowed: boolean
  state: LicenseState
  /** Whole days remaining in the trial or paid period (null if N/A). */
  daysLeft: number | null
  /** Human-readable explanation for the gate / banner. */
  message: string
}

const DAY = 24 * 60 * 60 * 1000

function daysBetween(now: number, future: number): number {
  return Math.max(0, Math.ceil((future - now) / DAY))
}

export interface EvaluateArgs {
  now: number
  /** Verified token payload, or null if the device has never activated. */
  payload: LicensePayload | null
  /** When the server last confirmed this licence (epoch ms), or null. */
  lastValidatedAt: number | null
  /** How long the app may run offline since lastValidatedAt before locking. */
  graceMs: number
}

export function evaluateLicense({ now, payload, lastValidatedAt, graceMs }: EvaluateArgs): LicenseDecision {
  if (!payload) {
    return { allowed: false, state: 'not-activated', daysLeft: null, message: 'This copy has not been activated yet.' }
  }

  if (payload.status === 'deactivated') {
    return { allowed: false, state: 'deactivated', daysLeft: null, message: 'This licence has been deactivated. Please contact your supplier.' }
  }

  // Offline grace: a cached licence is only trusted for graceMs since the last
  // successful server validation. Beyond that the app must reconnect.
  if (lastValidatedAt == null || now - lastValidatedAt > graceMs) {
    return {
      allowed: false,
      state: 'revalidate',
      daysLeft: null,
      message: 'Could not confirm your licence. Please connect to the internet to continue.'
    }
  }

  if (payload.status === 'trial') {
    const end = payload.trialEndsAt ?? 0
    if (now > end) {
      return { allowed: false, state: 'trial-expired', daysLeft: 0, message: 'Your free trial has ended. Subscribe to continue.' }
    }
    return { allowed: true, state: 'trial', daysLeft: daysBetween(now, end), message: 'Trial active.' }
  }

  // status === 'active'
  if (payload.periodEndsAt != null && now > payload.periodEndsAt) {
    return { allowed: false, state: 'subscription-expired', daysLeft: 0, message: 'Your subscription has expired. Please renew to continue.' }
  }
  return {
    allowed: true,
    state: 'active',
    daysLeft: payload.periodEndsAt != null ? daysBetween(now, payload.periodEndsAt) : null,
    message: 'Licence active.'
  }
}
