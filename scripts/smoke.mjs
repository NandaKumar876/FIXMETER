import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.FIXMETER_SMOKE_URL || 'http://127.0.0.1:3467';
const origin = new URL(base);
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname), 'Run this script only against a local disposable demo database.');

async function api(path, body, status = 200) {
  const form = body instanceof FormData;
  const response = await fetch(base + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body && !form ? { 'content-type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  assert.equal(response.status, status, path + ' · ' + JSON.stringify(result));
  return result.data;
}

const settings = await api('billing/usage');
assert.equal(settings.config.provider, 'demo', 'Use a local-only billing provider for smoke tests.');
assert.equal(settings.config.demo, true);
const pages = ['/', '/dashboard', '/dashboard/catalogues', '/dashboard/upload', '/dashboard/repairs', '/dashboard/verification', '/dashboard/billing', '/dashboard/analytics', '/dashboard/activity', '/dashboard/settings', '/demo'];
for (const path of pages) {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, path);
  assert.match(await response.text(), /FixMeter/);
}

const form = new FormData();
const name = 'Smoke-' + randomUUID();
form.set('file', new File(['product_id,title,description,price,currency,availability\n' + name + ',Mug,Glazed stoneware,100,INR,In Stock'], name + '.csv'));
const uploaded = await api('catalogues/upload', form);
assert.equal(uploaded.products.length, 1);
assert.equal((await fetch(base + '/dashboard/catalogues/' + uploaded.id)).status, 200);
const invalid = new FormData();
invalid.set('file', new File(['sku,description\n01,Invalid'], 'invalid.csv'));
await api('catalogues/upload', invalid, 400);
const scanned = await api('catalogues/' + uploaded.id + '/scan', {});
assert.equal(scanned.issues.length, 1);
const [proposal] = await api('catalogues/' + uploaded.id + '/repair', {});
await api('repairs/' + proposal.id + '/accept', {}, 409);
assert.equal((await api('repairs/' + proposal.id + '/verify', {})).status, 'Verified');
const accepts = await Promise.all(Array.from({ length: 8 }, () => api('repairs/' + proposal.id + '/accept', {})));
assert.equal(accepts.filter((result) => !result.idempotent).length, 1);
const exported = await fetch(base + '/api/catalogues/' + uploaded.id + '/export');
assert.match(await exported.text(), /in_stock/);
assert.equal((await api('billing/usage?catalogue=' + uploaded.id)).events.length, 1);

await api('demo/reset', {});
const demo = await api('demo/load', {});
assert.equal(demo.products.length, 20);
const findings = await api('catalogues/' + demo.id + '/scan', {});
assert.equal(findings.issues.length, 11);
const repairs = await api('catalogues/' + demo.id + '/repair', {});
assert.equal(repairs.length, 6);
for (const repair of repairs.reverse()) await api('repairs/' + repair.id + '/verify', {});
const decisions = await api('repairs?catalogue=' + demo.id);
assert.equal(decisions.filter((result) => result.status === 'Manual review').length, 1);
assert.equal(decisions.filter((result) => result.status === 'Rejected' && result.evidence.join().includes('Duplicate')).length, 1);
const verified = decisions.filter((result) => result.status === 'Verified');
assert.equal(verified.length, 4);
for (const repair of verified) await api('repairs/' + repair.id + '/accept', {});
const { events, config } = await api('billing/usage?catalogue=' + demo.id);
assert.equal(events.length, 4);
assert.equal(events.reduce((sum, event) => sum + event.units * event.unit_price, 0), config.unitPrice * 4);
assert.deepEqual(await api('billing/sync', { catalogueId: demo.id }), { submitted: 4, failed: 0 });
assert.deepEqual(await api('billing/sync', { catalogueId: demo.id }), { submitted: 0, failed: 0 });
const synced = await api('billing/usage?catalogue=' + demo.id);
assert.ok(synced.events.every((event) => event.status === 'Confirmed' && event.external_id.startsWith('local_')));
assert.deepEqual(await api('billing/invoices'), []);
await api('demo/reset', {});
assert.equal((await api('billing/usage?catalogue=' + demo.id)).events.length, 0);
assert.equal((await api('billing/usage?catalogue=' + uploaded.id)).events.length, 1);
console.log('Smoke passed · 12 pages, valid and invalid uploads, scan, proposals, verification, eight overlapping accepts, export, four unique local events, and demo reset.');
