import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { AppError, now } from './config';
import type { Workspace } from './workspace';

type MeterEvent = { id: string; customer_id: string; units: number; unit_price: number; currency: string; accepted_at: string; first_sent_at: number | null; stripe_customer_id: string | null; delivery_target: string | null };
export interface BillingProvider {
  submit(event: MeterEvent): Promise<{ externalId: string; status: 'Submitted' | 'Confirmed' }>;
}
export const eventName = () => process.env.STRIPE_METER_EVENT_NAME || 'verified_catalogue_repair';
export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !/^(sk|rk)_test_/.test(key)) throw new AppError('Configure a Stripe test-mode secret key.', 503);
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 });
}
export function stripeProvider(stripe: Stripe, meterEventName = eventName()): BillingProvider {
  return {
    async submit(event) {
      if (!event.stripe_customer_id) throw new AppError('Run Stripe setup to associate a test customer and metered subscription.');
      const result = await stripe.billing.meterEvents.create({
        event_name: meterEventName,
        identifier: event.id,
        timestamp: Math.floor(Date.parse(event.accepted_at) / 1000),
        payload: { stripe_customer_id: event.stripe_customer_id, value: String(event.units) },
      }, { idempotencyKey: event.id });
      return { externalId: result.identifier, status: 'Submitted' };
    },
  };
}
const local: BillingProvider = {
  async submit(event) {
    return { externalId: 'local_' + event.id, status: 'Confirmed' };
  },
};
const safeRetryMs = 20 * 60 * 60 * 1000;
export async function syncUsage(workspace: Workspace, catalogueId?: string, override?: BillingProvider) {
  const { db, config } = workspace;
  if (catalogueId) workspace.catalogue(catalogueId);
  let provider = override;
  let target: string = config.provider;
  if (!provider && config.provider === 'stripe') {
    const stripe = stripeClient();
    const account = db.get<{ stripe_customer_id: string; stripe_price_id: string; stripe_subscription_id: string }>('SELECT * FROM billing_account WHERE customer_id=?', 'merchant');
    if (!account) throw new AppError('Run npm run stripe:setup before syncing usage.', 503);
    const [price, subscription, meter] = await Promise.all([
      stripe.prices.retrieve(account.stripe_price_id),
      stripe.subscriptions.retrieve(account.stripe_subscription_id),
      stripe.billing.meters.retrieve(required('STRIPE_METER_ID')),
    ]);
    if (!price.active || price.currency !== config.currency || price.unit_amount !== config.unitPrice ||
        price.recurring?.meter !== meter.id || price.recurring?.usage_type !== 'metered' ||
        meter.event_name !== eventName() || meter.status !== 'active' || meter.default_aggregation.formula !== 'sum' ||
        meter.customer_mapping.event_payload_key !== 'stripe_customer_id' || meter.value_settings.event_payload_key !== 'value' ||
        !['active', 'trialing'].includes(subscription.status) || subscription.customer !== account.stripe_customer_id ||
        subscription.items.has_more || subscription.items.data.length !== 1 || subscription.items.data[0].price.id !== price.id) {
      throw new AppError('Stripe meter, customer, subscription and price must match the configured billing terms.', 409);
    }
    provider = stripeProvider(stripe, meter.event_name);
    target = JSON.stringify([meter.id, meter.event_name, price.id, account.stripe_customer_id, subscription.id]);
  }
  provider ??= local;
  const time = Date.now();
  const candidates = db.all<MeterEvent>(String.raw`
    SELECT u.id, u.units, u.unit_price, u.currency, u.first_sent_at, u.delivery_target, o.customer_id, o.accepted_at, b.stripe_customer_id
    FROM usage_event u JOIN accepted_outcome o ON o.id=u.outcome_id JOIN catalogue c ON c.id=o.catalogue_id
    LEFT JOIN billing_account b ON b.customer_id=o.customer_id
    WHERE c.archived=0 AND (? IS NULL OR c.id=?) AND u.provider=? AND u.status IN ('Pending','Failed')
      AND (u.lease_until IS NULL OR u.lease_until<?) ORDER BY o.accepted_at LIMIT 100
  `, catalogueId ?? null, catalogueId ?? null, config.provider, time);
  let submitted = 0;
  let failed = 0;
  for (const event of candidates) {
    const started = Date.now();
    const lease = randomUUID();
    const claim = db.get<Pick<MeterEvent, 'first_sent_at' | 'delivery_target'>>(String.raw`
      UPDATE usage_event SET lease_until=?, lease_token=?
      WHERE id=? AND status IN ('Pending','Failed') AND (lease_until IS NULL OR lease_until<?)
      RETURNING first_sent_at, delivery_target
    `, started + 90000, lease, event.id, started);
    if (!claim) continue;
    try {
      if (config.provider === 'stripe' && claim.first_sent_at !== null && started - claim.first_sent_at >= safeRetryMs) throw new AppError('Retry window expired. Reconcile this event in Stripe before taking further action.');
      if (config.provider === 'stripe' && (event.unit_price !== config.unitPrice || event.currency !== config.currency)) throw new AppError('Stored pricing differs from the active Stripe configuration.');
      if (claim.delivery_target !== null && claim.delivery_target !== target) throw new AppError('The billing destination changed. Restore its original configuration or reconcile this event.');
      db.run('UPDATE usage_event SET first_sent_at=COALESCE(first_sent_at, ?), delivery_target=COALESCE(delivery_target, ?) WHERE id=? AND lease_token=?',
        started, target, event.id, lease);
      const result = await provider.submit(event);
      const updated = db.transaction(() => {
        const update = db.run('UPDATE usage_event SET status=?, external_id=?, submitted_at=?, error=NULL, lease_until=NULL, lease_token=NULL WHERE id=? AND lease_token=?',
          result.status, result.externalId, now(), event.id, lease);
        if (!update.changes) return false;
        workspace.log('Usage ' + result.status.toLowerCase(), config.provider + ' · ' + event.id, catalogueId ?? null);
        return true;
      });
      if (updated) submitted++;
    } catch (error) {
      const message = error instanceof AppError ? error.message : 'The billing provider did not confirm receipt. Retry with the same event ID.';
      db.transaction(() => {
        db.run('UPDATE usage_event SET status=?, error=?, lease_until=NULL, lease_token=NULL WHERE id=? AND lease_token=?', 'Failed', message, event.id, lease);
        workspace.log('Usage submission failed', event.id + ' · ' + message, catalogueId ?? null);
      });
      failed++;
    }
  }
  return { submitted, failed };
}
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new AppError('Configure ' + name + '.', 503);
  return value;
}
export async function setupStripe(workspace: Workspace) {
  const stripe = stripeClient();
  const config = workspace.config;
  const meter = await stripe.billing.meters.retrieve(required('STRIPE_METER_ID'));
  const price = await stripe.prices.retrieve(required('STRIPE_METERED_PRICE_ID'));
  const productId = process.env.STRIPE_PRODUCT_ID;
  if (price.currency !== config.currency || price.unit_amount !== config.unitPrice || price.recurring?.meter !== meter.id ||
      meter.event_name !== eventName() || (productId && price.product !== productId)) {
    throw new AppError('Configured price, meter event, currency or unit amount does not match.');
  }
  const previous = workspace.db.get<{ stripe_customer_id: string }>('SELECT stripe_customer_id FROM billing_account WHERE customer_id=?', 'merchant');
  const id = process.env.STRIPE_CUSTOMER_ID || previous?.stripe_customer_id ||
    (await stripe.customers.create({ name: 'FixMeter sandbox merchant', metadata: { app: 'FixMeter' } })).id;
  if (previous && previous.stripe_customer_id !== id) throw new AppError('This SQLite database is already bound to another Stripe customer.');
  const customer = await stripe.customers.retrieve(id);
  if (customer.deleted) throw new AppError('The configured Stripe customer has been deleted.');
  const subscriptions = await stripe.subscriptions.list({ customer: id, status: 'active', limit: 100 });
  const matching = subscriptions.data.filter((item) => item.items.data.some((line) => line.price.id === price.id));
  if (matching.length > 1 || matching.some((item) => item.items.has_more || item.items.data.length !== 1)) {
    throw new AppError('Use a single dedicated subscription with only the FixMeter metered price.');
  }
  const subscription = matching[0] ??
    await stripe.subscriptions.create({ customer: id, items: [{ price: price.id }], collection_method: 'send_invoice', days_until_due: 30 }, { idempotencyKey: 'fixmeter_subscription_' + id + '_' + price.id });
  workspace.db.run('INSERT INTO billing_account VALUES (?, ?, ?, ?) ON CONFLICT(customer_id) DO UPDATE SET stripe_price_id=excluded.stripe_price_id, stripe_subscription_id=excluded.stripe_subscription_id',
    'merchant', id, price.id, subscription.id);
  return { customer: id, subscription: subscription.id };
}
export async function invoices(workspace: Workspace) {
  if (workspace.config.provider !== 'stripe') return [];
  const customer = workspace.db.get<{ stripe_customer_id: string }>('SELECT stripe_customer_id FROM billing_account WHERE customer_id=?', 'merchant');
  if (!customer) return [];
  const items = await stripeClient().invoices.list({ customer: customer.stripe_customer_id, limit: 12 });
  return items.data.map((invoice) => ({ id: invoice.id, number: invoice.number, status: invoice.status, total: invoice.total, currency: invoice.currency, url: invoice.hosted_invoice_url, created: invoice.created }));
}
export function recordWebhook(workspace: Workspace, event: Pick<Stripe.Event, 'id' | 'type' | 'livemode'>) {
  if (event.livemode) throw new AppError('Live-mode webhooks are disabled.');
  return workspace.db.transaction(() => {
    const inserted = workspace.db.run('INSERT OR IGNORE INTO processed_webhook VALUES (?, ?, ?)', event.id, event.type, now());
    if (!inserted.changes) return { duplicate: true };
    workspace.log('Stripe webhook', event.type + ' · ' + event.id);
    return { duplicate: false };
  });
}
export function webhook(workspace: Workspace, body: string, signature: string | null) {
  if (!signature) throw new AppError('Missing Stripe signature.');
  const secret = required('STRIPE_WEBHOOK_SECRET');
  const stripe = stripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    throw new AppError('Invalid Stripe webhook signature.');
  }
  return recordWebhook(workspace, event);
}
