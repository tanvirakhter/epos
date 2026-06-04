# 🛒 Epos — an open-source supermarket POS

A cross-platform, **offline-first** Electronic Point of Sale (EPOS) desktop app.
UK-first out of the box (GBP, VAT 20/5/0, `en-GB`, `Europe/London`) but every
locale-, tax-, and currency-specific value is configurable at runtime — nothing
is hard-coded.

Built with **Electron + React + TypeScript + Vite**, with **SQLite**
(`better-sqlite3`) for local data and **electron-builder** for installers.

![Electron](https://img.shields.io/badge/Electron-41-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![Tests](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)
![CI](https://github.com/tanvirakhter/epos/actions/workflows/ci.yml/badge.svg)

> ### 🎓 Free for students — learn by reading real code
> This is a **complete, working desktop application** released under the MIT
> licence for **computer-science students and anyone learning to build software**.
> Clone it, run it, read it, break it, and extend it. It's deliberately written
> to be a teaching example of how a real-world app is structured: typed
> end-to-end, secure by default, tested, and honest about what is *not*
> production-ready (see the bottom of this file).

## Contents

- [What you'll learn](#-what-youll-learn)
- [Features](#features)
- [Architecture](#architecture)
- [Quick start](#setup) · [Default logins](#default-logins-change-these)
- [A guided tour of the code](#-a-guided-tour-of-the-code)
- [Ideas to extend it (exercises)](#-ideas-to-extend-it-exercises)
- [Region / localisation](#region--localisation-configuration)
- [Tests](#running-the-tests) · [Build](#type-checking-and-building) · [Installers](#producing-installers-per-platform)
- [Contributing](#-contributing)
- [What is NOT production-ready](#what-is-not-yet-production-ready)
- [License](#license)

---

## 🎯 What you'll learn

Reading and running this project is a tour through skills used in professional
software engineering:

- **Desktop apps with web tech** — the Electron *main* (Node) / *preload* /
  *renderer* (browser) process model, and how to bridge them **securely**.
- **Type safety end-to-end** — one set of TypeScript types shared by the
  database, the IPC layer, and the React UI, so a wrong shape won't compile.
- **Working with a real database** — schema design, **versioned migrations**,
  the repository pattern, and **parameterised SQL** (how to avoid SQL injection).
- **Getting money right** — why you store currency as **integer minor units**,
  and how a pure, **unit-tested** tax engine handles inclusive/exclusive VAT,
  discounts, and rounding that always reconciles.
- **App security basics** — context isolation, a strict Content-Security-Policy,
  hashing secrets (PIN login with `scrypt`), and **server-side authorisation**
  (role checks that can't be bypassed from the UI).
- **Internationalisation** — `Intl` for currency/dates and `i18next` for strings,
  driven entirely by user settings.
- **Product thinking** — inventory, weighed goods, a cash-drawer/shift workflow,
  refunds, reporting, and a dashboard — i.e. how features compose into a system.

If you're taking a databases, software-engineering, HCI, or full-stack course,
this repo touches most of it in one place.

---

## Features

- **Inventory** — items, categories, barcodes, stock levels, **product image
  upload** (stored on disk under `<userData>/item-images/`, served via a
  sandboxed `epos-img://` protocol), plus **units of measure** (each/kg/g/
  litre/ml), **cost price & margin**, **low-stock alerts**, manual **stock
  adjustments** (receive/wastage/correction/stocktake) and a full
  **stock-movement ledger** auto-logged on every sale and refund.
- **Weighed goods & scale barcodes** — sell by weight, and scan in-store
  variable-measure EAN-13 (`prefix 2`) labels that embed item + weight, or
  item + price (see `src/shared/barcode.ts` for the layout convention).
- **Dashboard** — today's takings, transactions, average basket, items sold,
  top sellers, low-stock list, and till status.
- **Cash drawer & shifts** — open a till with a float, record cash in/out
  (paid-in/paid-out), and close with a counted-cash declaration + variance
  (end-of-day reconciliation). Sales/refunds link to the open session.
- **Refunds & held sales** — refund whole or partial quantities against a past
  sale (restocks + records a negative sale), and park/resume multiple carts.
- **Register** — cart with quantities, per-line and whole-cart discounts
  (percentage or fixed), live tax calculation, and cash / card / split payments
  with change due.
- **Tax engine** — arbitrary named rates per region, **inclusive or exclusive**
  modes, per-item rate assignment. UK VAT (20% / 5% / 0%) is seeded as an
  example, not baked in. Fully unit-tested.
- **Internationalisation** — currency via `Intl.NumberFormat`, dates/times via
  `Intl.DateTimeFormat` with a configurable IANA timezone, and UI strings via
  `i18next` (English bundled; add more languages as JSON).
- **Receipts** — ESC/POS thermal printing with a configurable header, footer
  (e.g. a VAT registration number), and width. Network (`host:port`), file, or
  disabled.
- **Customers + loyalty** — basic customer records with points earned per sale.
- **Users + roles** — `admin` / `cashier` with PIN login (PINs hashed with
  scrypt, never stored in plain text).
- **Reporting** — end-of-day **Z-report** (totals, by payment method, by tax
  rate) and **sales history** with date filters.
- **Settings** — a single screen exposing all i18n / tax / currency / receipt /
  printer configuration, persisted in SQLite.
- **Security & operations** — the SQLite database is **encrypted at rest**
  (SQLCipher via `better-sqlite3-multiple-ciphers`; key held in the OS keychain
  through Electron `safeStorage`), PIN login has **lockout/rate-limiting**,
  configurable **auto-logout**, a **hash-chained audit log** of key actions,
  **automatic rotating backups** + restore, **CSV export**, and central
  file logging with a renderer error boundary.

## Architecture

```
src/
├── main/        Electron main process (trusted): SQLite, migrations,
│                repositories (parameterised SQL only), services, ESC/POS, IPC.
├── preload/     contextBridge — the only renderer↔main surface (window.api).
├── shared/      Domain types, the pure tax engine, money + validation helpers,
│                IPC channel names. Imported by both sides.
└── renderer/    React UI: i18n, Intl formatters, contexts, and pages.
```

Security posture: `contextIsolation` on, `nodeIntegration` off, a strict CSP,
and a narrow typed IPC bridge. All database access uses prepared statements with
bound parameters — there is no string-built SQL anywhere.

Money is stored and computed as **integer minor units** (e.g. pence) to avoid
floating-point rounding errors; display formatting happens only at the edge via
`Intl`.

---

## 🧭 A guided tour of the code

New here? Read the files in this order — it goes from "pure and simple" to
"wired together", so each step builds on the last:

1. **`src/shared/money.ts`** — why money is integer minor units, and safe rounding.
2. **`src/shared/tax.ts`** — the **pure** tax engine (no I/O, no framework). The
   heart of the app's correctness.
3. **`tests/tax.test.ts`** — read the tests alongside #2 to see the rules as
   examples. Run `npm test` and watch them pass.
4. **`src/shared/types.ts`** — the single source of truth for domain types *and*
   the `window.api` contract shared across processes.
5. **`src/main/db/migrations/index.ts`** — the database schema as versioned,
   forward-only migrations (`user_version` tracks where you are).
6. **`src/main/db/repositories/`** — every query, all parameterised. Start with
   `items.ts`, then `sales.ts` (transactions + the sale write path).
7. **`src/main/services/`** — business logic: `sales.ts` (sell/refund), `cash.ts`
   (shift reconciliation), `stock.ts` (ledger).
8. **`src/main/ipc/handlers.ts`** + **`src/preload/index.ts`** — how the trusted
   main process exposes a *narrow, validated* API to the UI, with role guards.
9. **`src/renderer/`** — the React UI. `App.tsx` (shell + routing), `store/`
   (contexts + cart reducer), then `pages/RegisterPage.tsx` (the busiest screen).

A one-line mental model: **renderer (UI) → preload (typed bridge) → main
(database + rules)**. The UI can *never* touch Node or SQLite directly.

---

## Prerequisites

- **Node.js 20+** (developed against Node 24).
- macOS, Windows, or Linux.
- `better-sqlite3-multiple-ciphers` (the encrypted SQLite driver) is a native
  module. On `npm install` it is automatically rebuilt against Electron's ABI
  via `electron-builder install-app-deps` (a `postinstall` hook). A prebuilt
  binary is downloaded when available, so a C/C++ toolchain is usually **not**
  required.

## Setup

```bash
npm install      # installs deps and rebuilds the native SQLite driver for Electron
npm run dev      # launch the app in development (hot reload)
```

On first launch the database is created under the OS app-data directory and
seeded with UK VAT rates, sample items, and two demo users.

### Default logins (CHANGE THESE)

| User          | Role    | PIN  |
| ------------- | ------- | ---- |
| Administrator | admin   | 1234 |
| Cashier       | cashier | 0000 |

> ⚠️ These demo PINs exist only for first run. Change them (or delete the users)
> in **Settings → Users** before any real use.

The SQLite database lives at `<userData>/epos.sqlite`:

- macOS: `~/Library/Application Support/Epos/epos.sqlite`
- Windows: `%APPDATA%\Epos\epos.sqlite`
- Linux: `~/.config/Epos/epos.sqlite`

---

## Region / localisation configuration

Everything below is set in **Settings** and stored in SQLite — no code changes:

- **Currency** — ISO 4217 code (e.g. `GBP`, `EUR`, `USD`). Drives
  `Intl.NumberFormat`, including the correct number of decimal places.
- **Locale** — BCP-47 (e.g. `en-GB`, `de-DE`). Drives number/date formatting.
- **Timezone** — IANA name (e.g. `Europe/London`, `America/New_York`).
- **Date / time style** — short / medium / long / full.
- **Language** — i18next code (`en` bundled). To add a language, drop a JSON
  resource alongside `src/renderer/i18n/en.json`, register it in
  `src/renderer/i18n/index.ts`, and set the language in Settings.
- **Tax rates** — add/edit/delete named rates, set each as inclusive or
  exclusive, tag a region, and mark one default. Assign a rate per item in
  Inventory.
- **Receipt** — header text and a multi-line footer (put your VAT number or
  legal text here) plus printer width.

### Example: switch to a EUR / German configuration

In Settings: currency `EUR`, locale `de-DE`, timezone `Europe/Berlin`, then add
tax rates `19%` and `7%` (inclusive), mark `19%` default, and set the receipt
footer to your local registration details.

---

## Running the tests

The tax calculation engine is covered by unit tests (exclusive/inclusive modes,
mixed rates, line and cart discounts, rounding reconciliation, edge cases).

```bash
npm test          # run once
npm run test:watch
```

## Type-checking and building

```bash
npm run typecheck   # tsc for both the node side and the web side
npm run build       # typecheck + electron-vite production build into out/
```

## Producing installers per platform

`electron-builder` is configured in `electron-builder.yml`. Build on the target
OS (cross-building is not configured):

```bash
# macOS  → release/Epos-<version>-<arch>.dmg
npm run dist:mac

# Windows → release/Epos-<version>-<arch>.exe   (NSIS installer)
npm run dist:win

# Current platform / all (where supported)
npm run dist
```

The native `better-sqlite3-multiple-ciphers` binary is kept unpacked from the
asar archive (`asarUnpack`) so it loads correctly at runtime.

## Licensing & subscriptions (optional)

The app ships with an **optional** licensing layer for selling it as a
subscription product. It is **off by default** (the open-source build runs
unrestricted) and enabled only in commercial builds.

- **Model** — online activation with an **offline grace window**. Each install
  has a device ID; it activates against your licence server, which returns an
  **Ed25519-signed token** the app verifies and caches. It keeps working offline
  until the grace window lapses, then asks to reconnect.
- **Free trials** — length is controlled by *your server* (`TRIAL_DAYS`), per
  device, so you can change it without shipping an app update.
- **Remote deactivation** — flip a device to `deactivated` on the server; the
  next validation (or once its grace lapses) locks that till.
- **Subscriptions** — Stripe webhook scaffold maps subscription status to the
  licence (see `server/`).

A complete, deployable **reference server** lives in [`server/`](server/) with
its own README (keygen, activate/validate, admin deactivate, Stripe scaffold).
Enable licensing in a build via env (dev) or a `resources/licensing.json`
(packaged) — see `server/README.md`.

> ⚠️ Because this repository is public, client-side licence checks can be
> recompiled away. Real protection comes from distributing only **signed
> binaries** to customers and keeping the licence server private; the in-app
> layer is a control/contractual mechanism, not unbreakable DRM.

## Continuous integration & release engineering

- **CI** — `.github/workflows/ci.yml` runs **typecheck + tests + build** on every
  push and PR to `main` (Ubuntu, native install scripts skipped since CI doesn't
  run the Electron binary).
- **Code-signing (when you have certificates):**
  - *macOS* — set `notarize: true` in `electron-builder.yml`, have a "Developer
    ID Application" identity in your keychain, and export
    `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` before `npm run dist:mac`.
  - *Windows* — export `CSC_LINK` (path/URL to your `.pfx`) and
    `CSC_KEY_PASSWORD`; electron-builder signs automatically.
- **Auto-update** — `electron-updater` reads the GitHub `publish` feed in
  `electron-builder.yml`. Publish a release with
  `npm run dist -- --publish always` (with a `GH_TOKEN`); installed apps then
  update themselves. It's a safe no-op in dev/unsigned builds.

---

## What is NOT yet production-ready

This is a solid, working foundation, but the following must be addressed before
real-world deployment:

- **Payment provider integration** — "card" and "split" payments only *record*
  a tender amount; there is **no** integration with any payment terminal or
  gateway (Stripe Terminal, Adyen, Worldpay, etc.). No card data is captured or
  processed, and there is no **PCI-DSS** compliance.
- **Code-signing & notarisation** — the build *config* is in place
  (`hardenedRuntime`, entitlements, `notarize` flag, GitHub publish feed), but
  installers are still **unsigned** until you provide an Apple Developer ID +
  notarisation credentials and a Windows code-signing certificate (see "Release
  engineering" below). Until then macOS shows Gatekeeper and Windows SmartScreen
  warnings.
- **Security** — implemented: encryption at rest, PIN lockout/rate-limiting,
  auto-logout, and a hash-chained audit log. Still outstanding: a formal
  **penetration test** and dependency-CVE audit, and note that short numeric
  PINs are inherently low-entropy (fine for till operators, not for protecting
  highly sensitive data).
- **Auto-update** — `electron-updater` is wired up and reads a GitHub release
  feed, but it only activates once you publish signed releases to that feed.
- **Multi-terminal sync** — data is local per terminal (with automatic
  encrypted backups + restore); there is no cloud sync or central back-office.
- **Hardware** — only network/file ESC/POS output is implemented; USB/serial
  printers, cash drawers, customer-facing displays, and barcode-scanner device
  integration (beyond keyboard-wedge input into the search box) are not
  included. Printing has not been validated against physical hardware.
- **Fiscal/legal compliance** — country-specific fiscalisation (e.g. Germany
  KassenSichV/TSE, Italy RT, France NF525) and Making Tax Digital reporting are
  not implemented.
- **Multi-currency tendering** and promotions/multi-buy pricing (3-for-2,
  mix-and-match) are not yet implemented.
- **Suppliers & purchase orders** — stock can be received via adjustments, but
  there is no supplier/PO management yet.
- **Accessibility & broad device/locale QA** have not been done.

## 💡 Ideas to extend it (exercises)

Great ways to learn this codebase is to add to it. Roughly easy → hard:

1. **Add a language** — copy `src/renderer/i18n/en.json`, translate the values,
   register it in `src/renderer/i18n/index.ts`, set it in Settings. (Touches: i18n only.)
2. **Gift receipt** — a "print without prices" option. (Touches: printing + a UI button.)
3. **Receipt reprint** — reprint any past sale from sales history. (Touches: UI + existing IPC.)
4. **Barcode label printing** — generate shelf-edge labels for items. (Touches: a new service + UI.)
5. **Cumulative refund tracking** — stop an item being over-refunded across
   multiple refunds (see the limitation noted below). (Touches: DB query + sales service.)
6. **Multi-buy promotions** — "3 for 2" / mix-and-match pricing in the tax
   engine. (Touches: `src/shared/tax.ts` + tests + UI — the deep end.)
7. **Suppliers & purchase orders** — a new entity, repo, service, IPC, and screen
   end-to-end. (Touches: everything — the full vertical slice.)

Each follows the same pattern: **type → migration (if data) → repository →
service → IPC channel → preload → UI**. Add a test when the logic is pure.

## 🤝 Contributing

Contributions and learning PRs are welcome.

1. Fork the repo and create a branch: `git checkout -b my-feature`.
2. `npm install`, then `npm run dev` to run it.
3. Before committing, make sure it's green:
   ```bash
   npm run typecheck   # types must pass
   npm test            # unit tests must pass
   npm run build       # production build must succeed
   ```
4. Keep the conventions you see in the code: **parameterised SQL only**, money in
   **integer minor units**, types shared via `src/shared`, and role checks in the
   **main process** (never trust the UI alone).
5. Open a pull request describing what you changed and why. Screenshots help for UI.

New to open source? Issues labelled “good first issue” (and the exercises above)
are a friendly place to start. Be kind in reviews — everyone is learning.

## Tech / version notes

Dependency versions are **pinned** in `package.json`. Electron is pinned to
`41.7.1` specifically because `better-sqlite3-multiple-ciphers` 12.10.0
publishes a prebuilt binary for that Electron ABI (145), allowing installation
without a local compiler. If you bump Electron, ensure a matching prebuild
exists or have build tools available to compile from source.

## License

Released under the **MIT License** — see [`LICENSE`](LICENSE). In short: you can
use, copy, modify, and distribute this freely (including for coursework and your
own projects); just keep the copyright/licence notice. No warranty.

Happy hacking — and if this helped you learn something, a ⭐ on the repo is
appreciated.
