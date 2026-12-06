# FixMeter

**Don't pay for AI attempts. Pay for AI results.**

FixMeter is a local-first catalogue repair and usage-based billing prototype for Make it Count by Stripe × The Product Folks. It helps merchants find invalid product data, review source-backed corrections, and pay per accepted outcome.

Per-attempt pricing counts retries, abstentions and failures. FixMeter earns one billable unit when a deterministic verifier reproduces a correction from the source and a merchant accepts it. Acceptance atomically updates the product, records the evidence and adds one event to the billing outbox.

## Architecture

```mermaid
flowchart LR
  Merchant --> Upload[CSV upload and column mapping]
  Upload --> SQLite[(SQLite catalogue and source rows)]
  SQLite --> Scan[Deterministic issue scan]
  Scan --> Proposal[OpenAI structured proposals or local demo]
  Proposal --> Verify[Independent source-backed verification]
  SQLite --> Verify
  Verify --> Review[Merchant review]
  Review -->|Verified and accepted| Transaction[Atomic update, accepted outcome and outbox]
  Transaction --> SQLite
  Transaction --> Sync[Usage sync with stable event ID]
  Sync --> Stripe[Stripe test-mode Billing Meter]
  Sync --> Local[Local demo receipt]
  Stripe --> Invoice[Stripe subscription and invoice]
  Stripe --> Webhook[Signed webhook]
  Webhook --> SQLite
```

Next.js App Router and Route Handlers, TypeScript, Tailwind CSS, shadcn/ui with Radix, Lucide, Framer Motion, Recharts, Sonner, OpenAI SDK, Stripe SDK, SQLite, Drizzle, Zod, Papa Parse, and Vitest.

## Local setup on Windows

Use Node.js 22.13+ or Node.js 24 LTS. The package lock is committed. Run from the repository root in PowerShell.

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run db:migrate
npm.cmd run dev
```

Open http://127.0.0.1:3000/demo for the guided sample. The server binds to loopback. Run `npm.cmd run db:seed` to preload the 20-product sample into the workspace. Upload your own CSV from the dashboard to use column mapping, then scan, generate proposals, verify and accept. Export downloads a CSV with current product values. The included sample can also be downloaded on the upload page.

### Environment variables

| Variables | Purpose |
| --- | --- |
| DATABASE_URL | Local SQLite file path. Defaults to ./fixmeter.db. |
| DEMO_MODE | Set to false to disable the local proposal engine and demo routes. |
| OPENAI_API_KEY, OPENAI_MODEL | Set both for OpenAI proposals on ordinary catalogues. Choose a model that supports structured Chat Completions responses. The guided sample uses deterministic demo proposals. |
| BILLING_PROVIDER | demo for local receipts or stripe for Stripe test-mode submissions. |
| BILLING_CURRENCY, BILLING_UNIT_PRICE_MINOR | Defaults to inr and 200. Configure both to match the Stripe metered price. |
| STRIPE_SECRET_KEY | Required for Stripe. Use an sk_test_ or suitably scoped rk_test_ key. Live keys are rejected. |
| STRIPE_METER_ID, STRIPE_METERED_PRICE_ID | Required for Stripe setup. Configure a sum meter and its recurring metered price. |
| STRIPE_METER_EVENT_NAME, STRIPE_PRODUCT_ID | Event name defaults to verified_catalogue_repair. Setup verifies that the price belongs to the optional product ID when provided. |
| STRIPE_CUSTOMER_ID | Optional existing test customer. Setup otherwise creates or reuses the locally stored association. |
| STRIPE_WEBHOOK_SECRET | Required for signed Stripe webhook delivery. |
| STRIPE_PUBLISHABLE_KEY, NEXT_PUBLIC_APP_URL | Reserved for future Checkout or hosted app configuration. |
| METRONOME_API_KEY, METRONOME_CUSTOMER_ID | Reserved for an optional provider extension. |

Store secrets in .env.local. A restart applies environment changes.

## Stripe test-mode setup

1. In a Stripe sandbox, create a Billing Meter with event name **verified_catalogue_repair**, **Sum** aggregation, **raw** ingestion, customer mapping key **stripe_customer_id**, and value key **value**.
2. Create a product and a **recurring, per-unit metered price** linked to that meter. Use ₹2 or another sandbox-supported amount and currency. Set the meter and price IDs, test secret, currency and unit price in .env.local.
3. Set BILLING_PROVIDER=stripe before accepting outcomes intended for Stripe. Run `npm.cmd run stripe:setup` to link the local customer to an active test subscription for that price. Existing local demo events stay with their original provider.
4. Accept a verified repair and click **Sync usage**. The receipt shows **Submitted** when the meter event request returns successfully. Compare actual invoice records in **Usage and billing** after Stripe aggregates usage and creates the subscription invoice. A submitted meter event can exist before the related invoice.
5. For local webhook delivery, run the Stripe CLI command below and copy its signing secret into .env.local. Restart the app, then use the Stripe sandbox or CLI to emit an event. Supported invoice and Checkout events are recorded in the audit log.

```powershell
stripe listen --events checkout.session.completed,invoice.paid,invoice.payment_failed --forward-to http://127.0.0.1:3000/api/billing/webhook
```

Create the meter and subscription using Stripe's [Billing Meters setup guide](https://docs.stripe.com/billing/subscriptions/usage-based/implementation-guide). Stripe documents asynchronous aggregation and the meter identifier deduplication window in [Record usage for billing](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api) and [Create a billing meter event](https://docs.stripe.com/api/billing/meter-event/create).

### Billing lifecycle

- **Pending** means the local transaction committed and the event awaits a sync.
- **Submitted** means Stripe acknowledged the request. Aggregation and invoice creation happen asynchronously. The application has no per-event Stripe invoice reconciliation.
- **Confirmed** with the local demo provider means a local receipt was stored. Stripe invoices have their own provider-reported status.
- **Failed** means a provider request failed or FixMeter detected a billing mismatch. Sync retries reuse the same event identifier, Stripe idempotency key and delivery destination. An ambiguous Stripe submission older than the prototype's 20-hour retry window requires manual reconciliation.
- Accepted outcomes are immutable. SHA-256 gives FixMeter a stable integrity and deduplication key. The verifier supplies the evidence behind each correction.
- Local demo reset archives demo catalogue data. Accepted audit history and external Stripe usage are preserved. Duplicate sample outcomes remain blocked across resets when using Stripe.

### Verification

A proposal must refer to an existing issue and match its stored product, field and before value. The independent verifier reproduces a safe transformation from the source, runs validation on the updated record, confirms the original finding is gone and checks for new findings. Acceptance reruns these checks within an immediate SQLite transaction. A valid category normalization requires an exact canonical spelling in another uploaded row. Missing prices, invalid GTINs, missing titles and invalid URLs typically require merchant-supplied evidence. Confidence is displayed for review and plays no role in eligibility.

## API

Successful JSON responses use { data }. Failures use { error } with an appropriate status. Export returns CSV. The workspace is single-user and loopback-only.

| Method | Path | Request or result |
| --- | --- | --- |
| POST | /api/catalogues/upload | Multipart file and optional JSON mapping from product fields to CSV headers |
| GET | /api/catalogues | Catalogue summaries |
| GET | /api/catalogues/[id] | Products and issue findings |
| POST | /api/catalogues/[id]/scan | Store deterministic findings |
| POST | /api/catalogues/[id]/repair | JSON {} for the next batch, or { issueId } for a retry |
| GET | /api/catalogues/[id]/export | Current catalogue CSV, with spreadsheet formula escaping |
| GET | /api/repairs | Proposals and verification, optional catalogue query parameter |
| POST | /api/repairs/[id]/verify | Run independent verification |
| POST | /api/repairs/[id]/accept | Atomically accept and queue usage |
| POST | /api/repairs/[id]/reject | Reject the proposal |
| GET | /api/billing/usage | Accepted outcomes and outbox status, optional catalogue query parameter |
| POST | /api/billing/sync | JSON {} for all active usage, or { catalogueId } for one catalogue |
| POST | /api/billing/webhook | Raw signed test-mode Stripe event |
| GET | /api/billing/invoices | Invoice data fetched from the configured Stripe test customer |
| GET | /api/analytics | Data-backed workspace metrics |
| GET | /api/activity | Recent append-only audit entries |
| POST | /api/demo/load | Load the sample catalogue |
| POST | /api/demo/reset | Archive active sample catalogue data |
| POST | /api/billing/checkout | Returns 501 because prepaid credits are outside this prototype |

## Testing and deployment

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

To run the HTTP smoke test, start the production build with a disposable SQLite database and the local provider. Use a second PowerShell window for the smoke command. It uploads data, creates usage, and resets active demo catalogues in the configured test database.

```powershell
$env:DATABASE_URL = './smoke-test.db'
$env:BILLING_PROVIDER = 'demo'
$env:DEMO_MODE = 'true'
npm.cmd run start -- --port 3467
```

```powershell
node scripts/smoke.mjs
```

Production-mode packaging is suitable for a private, single-user Node host with a persistent SQLite volume. The prototype’s local API denies non-loopback hostnames. Before shared deployment, implement authentication and resource ownership, replace the local host restriction with that authorization boundary, and use persistent storage. Supabase Postgres migrations and distributed outbox coordination are future work.

## Scope and limitations

- Metronome and prepaid credits are optional enhancements. This prototype uses Stripe Billing Meters and has no Metronome ingestion adapter or credit-grant flow.
- The verifier handles reproducible source-backed transformations. Merchant-supplied external evidence and URL reachability checks are outside this prototype.
- Displayed savings use hypothetical per-attempt pricing at the same unit price. They are independent of provider costs and profit. FixMeter does not estimate AI operating costs without actual usage data.
- Usage is synced on demand. Run periodic sync and reconcile ambiguous provider responses before operating a hosted billing service.
- Automated provider tests use mocks or locally signed fixtures. Run Stripe and OpenAI sandbox checks after configuring credentials.

## Hackathon pitch

Most AI pricing meters the attempt. FixMeter meters the correction that independently passed verification and earned merchant approval. Upload the sample, watch a missing price abstain and a repeated repair fail deduplication, then inspect the four accepted outcomes behind the ₹8 receipt. See DEMO_SCRIPT.md for the two-minute walkthrough.
