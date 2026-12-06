import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { comparison, money } from '../src/core/billing';
import { detect, parseCsv, proposalSchema, validGtin, verify } from '../src/core/catalogue';
import { localProposal } from '../src/server/ai';
import { recordWebhook, stripeProvider, syncUsage, webhook } from '../src/server/billing';
import { Database } from '../src/server/database';
import { Workspace } from '../src/server/workspace';

const csv = readFileSync('public/sample-catalogue.csv', 'utf8');
const settings = { provider: 'demo' as const, currency: 'inr', unitPrice: 200, openai: false, demo: true };

describe('source data and independent verification', () => {
  it('parses a valid mapped CSV and the 20-row sample', () => {
    expect(parseCsv('SKU,Name\n001,Trail Flask', { product_id: 'SKU', title: 'Name' })[0].product_id).toBe('001');
    expect(parseCsv(csv)).toHaveLength(20);
  });
  it('rejects malformed, empty, and unmapped CSVs', () => {
    expect(() => parseCsv('product_id,title\nP01,"broken')).toThrow();
    expect(() => parseCsv('product_id,title\nP01,Title,extra')).toThrow();
    expect(() => parseCsv('product_id,title\n')).toThrow();
    expect(() => parseCsv('SKU,title\nP01,Title')).toThrow('Map product_id');
    expect(() => parseCsv('product_id,product_id,title\nA,B,C')).toThrow('unique headers');
  });
  it('detects source data errors and checks GTIN checksums', () => {
    const source = parseCsv(csv);
    expect(detect(source[0], source)).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'availability_format' })]));
    expect(detect(source[1], source)[0].type).toBe('category_format');
    expect(detect(source[8], source)[0].type).toBe('nonpositive_price');
    expect(detect(source[0], [...source, source[0]])).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'duplicate_id' })]));
    expect(validGtin('4006381333931')).toBe(true);
    expect(validGtin('4006381333932')).toBe(false);
  });
  function context(index: number) {
    const source = parseCsv(csv);
    const product = source[index];
    const detected = detect(product, source)[0];
    const issue = { ...detected, id: 'issue', original: product[detected.field] };
    return { issue, product, source };
  }
  it('validates proposal schema and rejects malformed or unexpected data', () => {
    const proposal = localProposal(context(0));
    expect(proposalSchema.safeParse(proposal).success).toBe(true);
    expect(proposalSchema.safeParse({ ...proposal, confidence: 1.5 }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal, price: 1 }).success).toBe(false);
  });
  it('verifies a source-backed correction even at zero confidence', () => {
    const input = context(1);
    const proposal = { ...localProposal(input), confidence: 0 };
    expect(verify(input.product, input.source, input.issue, proposal).status).toBe('Verified');
  });
  it('rejects a plausible replacement that changes the underlying source value', () => {
    const input = context(0);
    expect(verify(input.product, input.source, input.issue, { ...localProposal(input), suggestedValue: 'out_of_stock' }).status).toBe('Rejected');
  });
  it('abstains on missing price and rejects an invented numeric price', () => {
    const input = context(2);
    const local = localProposal(input);
    expect(verify(input.product, input.source, input.issue, local).status).toBe('Manual review');
    expect(verify(input.product, input.source, input.issue, { ...local, repairPossible: true, suggestedValue: '100' }).status).toBe('Rejected');
  });
});

describe('accepted outcomes, usage and signed webhooks', () => {
  let folder: string;
  let path: string;
  let db: Database;
  let workspace: Workspace;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fixmeter-'));
    path = join(folder, 'test.db');
    db = new Database(path);
    workspace = new Workspace(db, settings);
  });
  afterEach(() => {
    db.close();
    rmSync(folder, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });
  async function prepare() {
    const catalogue = workspace.upload('Sample', csv, {}, true);
    workspace.scan(catalogue.id);
    const attempts = await workspace.propose(catalogue.id);
    const first = attempts.find((row) => row.proposal.productId === 'P001')!;
    return { catalogue, attempts, first };
  }
  it('creates no event for a merchant rejection', async () => {
    const { first } = await prepare();
    workspace.verify(first.id);
    workspace.reject(first.id);
    expect(() => workspace.accept(first.id)).toThrow('verified');
    expect(workspace.usage()).toHaveLength(0);
  });
  it('prevents acceptance before verification', async () => {
    const { first } = await prepare();
    expect(() => workspace.accept(first.id)).toThrow('verified');
    expect(workspace.usage()).toHaveLength(0);
  });
  it('accepts, updates the product and records exactly one immutable outcome and usage event', async () => {
    const { first, catalogue } = await prepare();
    workspace.verify(first.id);
    workspace.accept(first.id);
    const [event] = workspace.usage();
    expect(event).toMatchObject({ units: 1, unit_price: 200, status: 'Pending', after_value: 'in_stock' });
    expect(event.outcome_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(workspace.details(catalogue.id).products[0].availability).toBe('in_stock');
    expect(workspace.details(catalogue.id).issues.find((issue) => issue.id === first.issue_id)?.resolved).toBe(true);
    expect(() => db.run("UPDATE accepted_outcome SET after_value='bad'")).toThrow('immutable');
    expect(() => db.run('UPDATE usage_event SET unit_price=1')).toThrow('immutable');
  });
  it('makes repeated acceptance idempotent and rejects duplicate proposals', async () => {
    const { first, attempts } = await prepare();
    [...attempts].reverse().forEach((proposal) => workspace.verify(proposal.id));
    expect(workspace.accept(first.id).idempotent).toBe(false);
    expect(workspace.accept(first.id).idempotent).toBe(true);
    const repeated = workspace.repairs().filter((row) => row.proposal.productId === 'P004');
    expect(repeated.map((row) => row.status).sort()).toEqual(['Rejected', 'Verified']);
    expect(workspace.usage()).toHaveLength(1);
  });
  it('allows one outcome across overlapping acceptance requests on separate SQLite connections', async () => {
    const { first } = await prepare();
    workspace.verify(first.id);
    const second = new Database(path);
    try {
      const other = new Workspace(second, settings);
      const results = await Promise.all([Promise.resolve().then(() => workspace.accept(first.id)), Promise.resolve().then(() => other.accept(first.id))]);
      expect(results.map((result) => result.idempotent)).toEqual([false, true]);
      expect(workspace.usage()).toHaveLength(1);
    } finally { second.close(); }
  });
  it('retries a provider timeout with exactly the same Stripe event ID and idempotency key', async () => {
    const { first } = await prepare();
    const stripe = new Workspace(db, { ...settings, provider: 'stripe' });
    stripe.verify(first.id);
    stripe.accept(first.id);
    db.run("INSERT INTO billing_account VALUES ('merchant', 'cus_test', 'price_test', 'sub_test')");
    const create = vi.fn().mockRejectedValueOnce(new Error('Timeout')).mockImplementation(async (data: { identifier: string }) => ({ identifier: data.identifier }));
    const provider = stripeProvider({ billing: { meterEvents: { create } } } as unknown as Stripe);
    expect(await syncUsage(stripe, undefined, provider)).toEqual({ submitted: 0, failed: 1 });
    expect(stripe.usage()[0].status).toBe('Failed');
    expect(await syncUsage(stripe, undefined, provider)).toEqual({ submitted: 1, failed: 0 });
    expect(create.mock.calls[0]).toEqual(create.mock.calls[1]);
    expect(create.mock.calls[0][1]).toMatchObject({ idempotencyKey: stripe.usage()[0].event_id });
    expect(await syncUsage(stripe, undefined, provider)).toEqual({ submitted: 0, failed: 0 });
  });
  it('uses one provider submission when sync requests overlap', async () => {
    const { first } = await prepare();
    workspace.verify(first.id);
    workspace.accept(first.id);
    const submit = vi.fn(async () => {
      await Promise.resolve();
      return { externalId: 'local_test', status: 'Confirmed' as const };
    });
    const [firstSync, overlapping] = await Promise.all([syncUsage(workspace, undefined, { submit }), syncUsage(workspace, undefined, { submit })]);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(firstSync.submitted + overlapping.submitted).toBe(1);
  });
  it('holds expired Stripe retries for reconciliation', async () => {
    const { first } = await prepare();
    const stripe = new Workspace(db, { ...settings, provider: 'stripe' });
    stripe.verify(first.id);
    stripe.accept(first.id);
    db.run("UPDATE usage_event SET first_sent_at=?, status='Failed'", Date.now() - 21 * 60 * 60 * 1000);
    const submit = vi.fn();
    expect(await syncUsage(stripe, undefined, { submit })).toEqual({ submitted: 0, failed: 1 });
    expect(stripe.usage()[0].error).toMatch(/Reconcile/);
    expect(submit).not.toHaveBeenCalled();
  });
  it('calculates costs and savings in minor units', () => {
    expect(comparison(100, 75, 200)).toEqual({ attemptCost: 20000, outcomeCost: 15000, savings: 5000 });
    expect(money(200, 'inr')).toBe('₹2.00');
    expect(money(200, 'jpy')).toBe('JP¥200');
  });
  it('verifies the raw webhook signature, records it once, and grants zero credits', () => {
    const payload = JSON.stringify({ id: 'evt_test_1', type: 'checkout.session.completed', livemode: false });
    const secret = 'whsec_local_test';
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', secret);
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_local_test');
    const stripe = new Stripe('sk_test_local_test');
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(() => webhook(workspace, payload + ' ', signature)).toThrow('Invalid Stripe');
    expect(webhook(workspace, payload, signature)).toEqual({ duplicate: false });
    expect(webhook(workspace, payload, signature)).toEqual({ duplicate: true });
    expect(db.all('SELECT * FROM processed_webhook')).toHaveLength(1);
    expect(workspace.activity()).toHaveLength(1);
    expect(workspace.usage()).toHaveLength(0);
    expect(() => recordWebhook(workspace, { id: 'evt_live', type: 'invoice.paid', livemode: true })).toThrow('Live-mode');
  });
});
