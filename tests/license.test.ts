import { describe, it, expect } from 'vitest'
import { evaluateLicense, type LicensePayload } from '@shared/license'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000
const GRACE = 7 * DAY
const fresh = NOW - 1000 // last validated just now

const trial = (over: Partial<LicensePayload> = {}): LicensePayload => ({
  deviceId: 'd1',
  status: 'trial',
  trialEndsAt: NOW + 5 * DAY,
  issuedAt: NOW,
  ...over
})
const active = (over: Partial<LicensePayload> = {}): LicensePayload => ({
  deviceId: 'd1',
  status: 'active',
  plan: 'monthly',
  periodEndsAt: NOW + 20 * DAY,
  issuedAt: NOW,
  ...over
})

describe('evaluateLicense', () => {
  it('blocks when never activated', () => {
    expect(evaluateLicense({ now: NOW, payload: null, lastValidatedAt: null, graceMs: GRACE }))
      .toMatchObject({ allowed: false, state: 'not-activated' })
  })

  it('allows an in-date trial and reports days left', () => {
    const d = evaluateLicense({ now: NOW, payload: trial(), lastValidatedAt: fresh, graceMs: GRACE })
    expect(d.allowed).toBe(true)
    expect(d.state).toBe('trial')
    expect(d.daysLeft).toBe(5)
  })

  it('blocks an expired trial', () => {
    expect(evaluateLicense({ now: NOW, payload: trial({ trialEndsAt: NOW - DAY }), lastValidatedAt: fresh, graceMs: GRACE }))
      .toMatchObject({ allowed: false, state: 'trial-expired' })
  })

  it('allows an active subscription', () => {
    expect(evaluateLicense({ now: NOW, payload: active(), lastValidatedAt: fresh, graceMs: GRACE }))
      .toMatchObject({ allowed: true, state: 'active', daysLeft: 20 })
  })

  it('blocks an expired subscription', () => {
    expect(evaluateLicense({ now: NOW, payload: active({ periodEndsAt: NOW - DAY }), lastValidatedAt: fresh, graceMs: GRACE }))
      .toMatchObject({ allowed: false, state: 'subscription-expired' })
  })

  it('blocks a deactivated licence even if otherwise in date', () => {
    expect(evaluateLicense({ now: NOW, payload: active({ status: 'deactivated' }), lastValidatedAt: fresh, graceMs: GRACE }))
      .toMatchObject({ allowed: false, state: 'deactivated' })
  })

  it('allows offline within the grace window', () => {
    expect(evaluateLicense({ now: NOW, payload: active(), lastValidatedAt: NOW - 3 * DAY, graceMs: GRACE }).allowed).toBe(true)
  })

  it('blocks (revalidate) once the offline grace window is exceeded', () => {
    expect(evaluateLicense({ now: NOW, payload: active(), lastValidatedAt: NOW - 8 * DAY, graceMs: GRACE }))
      .toMatchObject({ allowed: false, state: 'revalidate' })
  })
})
