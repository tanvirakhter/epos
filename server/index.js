/**
 * Reference licensing + subscription server for the Epos POS app.
 *
 * Endpoints the app calls (signed Ed25519 token returned as { token }):
 *   POST /activate  { deviceId, key? }   -> create/find a licence
 *   POST /validate  { deviceId }         -> current status (reflects deactivation)
 *
 * Vendor admin (Authorization: Bearer ADMIN_TOKEN):
 *   GET  /admin/licenses
 *   POST /admin/deactivate     { deviceId }
 *   POST /admin/reactivate     { deviceId }
 *   POST /admin/set-plan       { deviceId, plan, days }     -> active for N days
 *   POST /admin/extend-trial   { deviceId, days }
 *
 *   POST /stripe/webhook   -> subscription lifecycle (scaffold; see TODO)
 *
 * Env: PORT, LICENSE_PRIVATE_KEY (base64 PKCS8 Ed25519), ADMIN_TOKEN,
 *      TRIAL_DAYS (default 14), DB_PATH, STRIPE_SECRET_KEY?, STRIPE_WEBHOOK_SECRET?
 *
 * This is a starting point — harden auth, validation, and Stripe wiring before
 * production use.
 */
import express from 'express'
import Database from 'better-sqlite3'
import { createPrivateKey, sign as edSign } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 8787)
const TRIAL_DAYS = Number(process.env.TRIAL_DAYS ?? 14)
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? ''
const DAY = 24 * 60 * 60 * 1000

if (!process.env.LICENSE_PRIVATE_KEY) {
  console.error('LICENSE_PRIVATE_KEY is required (run `npm run keygen`).')
  process.exit(1)
}
const privateKey = createPrivateKey({
  key: Buffer.from(process.env.LICENSE_PRIVATE_KEY, 'base64'),
  format: 'der',
  type: 'pkcs8'
})

const db = new Database(process.env.DB_PATH ?? 'licenses.db')
db.pragma('journal_mode = WAL')
db.exec(`
  CREATE TABLE IF NOT EXISTS licenses (
    device_id     TEXT PRIMARY KEY,
    status        TEXT NOT NULL DEFAULT 'trial',   -- trial | active | deactivated
    plan          TEXT,
    license_key   TEXT,
    trial_ends_at INTEGER,
    period_ends_at INTEGER,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
  );
`)

const getLicense = db.prepare('SELECT * FROM licenses WHERE device_id = ?')
const upsert = db.prepare(`
  INSERT INTO licenses (device_id, status, plan, license_key, trial_ends_at, period_ends_at, created_at, updated_at)
  VALUES (@device_id, @status, @plan, @license_key, @trial_ends_at, @period_ends_at, @created_at, @updated_at)
  ON CONFLICT(device_id) DO UPDATE SET status=@status, plan=@plan, license_key=@license_key,
    trial_ends_at=@trial_ends_at, period_ends_at=@period_ends_at, updated_at=@updated_at
`)

function b64url(buf) {
  return Buffer.from(buf).toString('base64url')
}

/** Build the signed token the app verifies. */
function tokenFor(row) {
  const payload = {
    deviceId: row.device_id,
    status: row.status,
    plan: row.plan ?? null,
    trialEndsAt: row.trial_ends_at ?? null,
    periodEndsAt: row.period_ends_at ?? null,
    issuedAt: Date.now()
  }
  const payloadBytes = Buffer.from(JSON.stringify(payload), 'utf8')
  const signature = edSign(null, payloadBytes, privateKey)
  return `${b64url(payloadBytes)}.${b64url(signature)}`
}

function save(row) {
  row.updated_at = Date.now()
  upsert.run(row)
  return getLicense.get(row.device_id)
}

const app = express()
app.use(express.json())

app.post('/activate', (req, res) => {
  const { deviceId, key } = req.body ?? {}
  if (!deviceId) return res.status(400).json({ error: 'deviceId required' })
  let row = getLicense.get(deviceId)
  if (!row) {
    const now = Date.now()
    row = save({
      device_id: deviceId,
      status: key ? 'active' : 'trial',
      plan: key ? 'keyed' : null,
      license_key: key ?? null,
      trial_ends_at: key ? null : now + TRIAL_DAYS * DAY,
      period_ends_at: key ? now + 30 * DAY : null, // TODO: derive from Stripe subscription
      created_at: now,
      updated_at: now
    })
  }
  res.json({ token: tokenFor(row) })
})

app.post('/validate', (req, res) => {
  const { deviceId } = req.body ?? {}
  if (!deviceId) return res.status(400).json({ error: 'deviceId required' })
  const row = getLicense.get(deviceId)
  if (!row) return res.status(404).json({ error: 'not activated' })
  res.json({ token: tokenFor(row) })
})

// --- Admin ---
function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN || req.get('authorization') !== `Bearer ${ADMIN_TOKEN}`) {
    return res.status(401).json({ error: 'unauthorized' })
  }
  next()
}

app.get('/admin/licenses', requireAdmin, (_req, res) => {
  res.json(db.prepare('SELECT * FROM licenses ORDER BY updated_at DESC').all())
})
app.post('/admin/deactivate', requireAdmin, (req, res) => {
  const row = getLicense.get(req.body?.deviceId)
  if (!row) return res.status(404).json({ error: 'not found' })
  res.json(save({ ...row, status: 'deactivated' }))
})
app.post('/admin/reactivate', requireAdmin, (req, res) => {
  const row = getLicense.get(req.body?.deviceId)
  if (!row) return res.status(404).json({ error: 'not found' })
  res.json(save({ ...row, status: row.period_ends_at ? 'active' : 'trial' }))
})
app.post('/admin/set-plan', requireAdmin, (req, res) => {
  const { deviceId, plan, days } = req.body ?? {}
  const row = getLicense.get(deviceId)
  if (!row) return res.status(404).json({ error: 'not found' })
  res.json(save({ ...row, status: 'active', plan: plan ?? 'monthly', period_ends_at: Date.now() + Number(days ?? 30) * DAY }))
})
app.post('/admin/extend-trial', requireAdmin, (req, res) => {
  const { deviceId, days } = req.body ?? {}
  const row = getLicense.get(deviceId)
  if (!row) return res.status(404).json({ error: 'not found' })
  res.json(save({ ...row, status: 'trial', trial_ends_at: Date.now() + Number(days ?? TRIAL_DAYS) * DAY }))
})

// --- Stripe (scaffold) ---
// TODO: with STRIPE_WEBHOOK_SECRET, verify the signature and map subscription
// events (checkout.session.completed, customer.subscription.updated/deleted)
// to a deviceId stored in the subscription metadata, then save() the licence
// status + period_ends_at accordingly.
app.post('/stripe/webhook', express.raw({ type: 'application/json' }), (_req, res) => {
  res.json({ received: true, note: 'Stripe webhook scaffold — implement signature verification + mapping.' })
})

app.get('/health', (_req, res) => res.json({ ok: true }))

app.listen(PORT, () => console.log(`Epos licence server listening on :${PORT}`))
