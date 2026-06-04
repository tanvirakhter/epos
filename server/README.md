# Epos licence server (reference)

A minimal, deployable backend that issues and validates **signed licence tokens**
for the Epos POS app, supports **free trials**, **subscriptions**, and lets you
**deactivate a device remotely**. Treat it as a starting point — harden auth,
input validation, and the Stripe wiring before production.

## How it fits together

```
Epos app  ──POST /activate, /validate──▶  this server  ──signs token (Ed25519)──┐
   ▲                                                                            │
   └───────────────── verifies token with the public key ◀──────────────────────┘
```

- The server holds the **private** key and signs each response.
- The app holds the **public** key and verifies tokens, so it can trust a cached
  token offline within the grace window, and a forged "active" token is rejected.
- Remote **deactivation**: flip a device to `deactivated`; the next `/validate`
  (or when the app's grace window lapses) locks that till.

## Setup

```bash
cd server
npm install
npm run keygen          # prints the key pair
```

Set environment variables and start:

```bash
export LICENSE_PRIVATE_KEY=...   # from keygen (server signs with this)
export ADMIN_TOKEN=choose-a-long-secret
export TRIAL_DAYS=14
npm start                        # listens on :8787
```

## Point the app at it

Build the app with licensing enabled, providing the **public** key and server URL
(env in dev, or a `licensing.json` in the packaged app's resources):

```bash
EPOS_LICENSING=true \
EPOS_LICENSE_SERVER=https://licences.yourdomain.com \
EPOS_LICENSE_PUBKEY=<public key from keygen> \
EPOS_LICENSE_GRACE_DAYS=7 \
npm run dev
```

Or `resources/licensing.json`:

```json
{ "enabled": true, "serverUrl": "https://licences.yourdomain.com", "publicKey": "<public key>", "graceDays": 7 }
```

## Admin examples

```bash
# List licences
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:8787/admin/licenses

# Deactivate a till (remote kill switch)
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"deviceId":"<id from the app gate screen>"}' http://localhost:8787/admin/deactivate

# Grant/extend a paid plan for 30 days
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"deviceId":"<id>","plan":"monthly","days":30}' http://localhost:8787/admin/set-plan

# Extend a trial
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"deviceId":"<id>","days":7}' http://localhost:8787/admin/extend-trial
```

## Subscriptions (Stripe)

`/stripe/webhook` is scaffolded. To finish it: create products/prices in Stripe,
put the buyer's `deviceId` in the subscription metadata at checkout, verify the
webhook signature with `STRIPE_WEBHOOK_SECRET`, and on
`customer.subscription.updated` / `.deleted` call the same `save()` to set the
licence `status` + `period_ends_at`. Billing/dunning is then driven by Stripe;
this server just mirrors the resulting entitlement into the token.

> Reminder: client-side licence checks in an app whose **source is public** can
> be recompiled away. Real protection comes from distributing only **signed
> binaries** to customers and keeping this server private. For maximum control,
> move revenue-critical logic server-side.
