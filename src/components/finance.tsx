'use client';
import { useState } from 'react';
import { ArrowUpRight, CreditCard, RefreshCw } from 'lucide-react';
import { comparison, money } from '@/core/billing';
import { request, useAction, useData } from './data';
import { Badge, Button, Empty, PageHeading, Skeleton } from './ui';
import type { Config, Invoice, Usage, UsageData } from './types';

export function Comparison({ config = { currency: 'inr', unitPrice: 200 } }: { config?: Pick<Config, 'currency' | 'unitPrice'> }) {
  const [attempts, setAttempts] = useState(100);
  const [accepted, setAccepted] = useState(75);
  const result = comparison(attempts, Math.min(attempts, accepted), config.unitPrice);
  return <section className="panel comparison"><div className="panel-head"><div><h2>Compare pricing models</h2><p>Hypothetical comparison at the same unit price</p></div><span className="tile-icon"><CreditCard size={16} /></span></div>
    <div className="comparison-controls"><label>Repair attempts <strong>{attempts}</strong><input aria-label="Repair attempts" type="range" min={1} max={250} value={attempts} onChange={(event) => setAttempts(Number(event.target.value))} /></label>
    <label>Verified and accepted <strong>{Math.min(attempts, accepted)}</strong><input aria-label="Verified and accepted" type="range" min={0} max={attempts} value={Math.min(attempts, accepted)} onChange={(event) => setAccepted(Number(event.target.value))} /></label></div>
    <div className="comparison-results"><div><span>Per attempt</span><strong>{money(result.attemptCost, config.currency)}</strong></div><div><span>FixMeter</span><strong>{money(result.outcomeCost, config.currency)}</strong></div><div><span>Illustrative savings</span><strong>{money(result.savings, config.currency)}</strong></div></div>
  </section>;
}
export function Ledger({ events }: { events: Usage[] }) {
  if (!events.length) return <Empty title="No billable outcomes yet" href="/dashboard/verification" action="Review repairs">Accept an independently verified repair to create a usage event.</Empty>;
  return <div className="table-scroll"><table><thead><tr><th>Accepted outcome</th><th>Billing status</th><th>Provider</th><th>Units</th><th>Estimate</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td>
    <details><summary><strong>{event.product_code}</strong> <span className="muted">· {event.field.replaceAll('_', ' ')}</span></summary>
    <div className="ledger-details"><span>Before: {event.before_value || 'Empty'}</span><span>After: {event.after_value}</span>
    <span>Verified: {new Date(event.verified_at).toLocaleString()}</span><span>Accepted: {new Date(event.accepted_at).toLocaleString()}</span>
    {(JSON.parse(event.evidence) as string[]).map((line) => <span key={line}>{line}</span>)}
    <span className="mono">Hash {event.outcome_hash}</span><span className="mono">Event {event.event_id}</span>
    {event.external_id && <span className="mono">Provider ID {event.external_id}</span>}{event.error && <span className="error">{event.error}</span>}</div></details>
    </td><td><Badge label={event.provider === 'demo' && event.status === 'Confirmed' ? 'Recorded locally' : event.status} /></td><td>{event.provider === 'stripe' ? 'Stripe test' : 'Local demo'}</td><td>{event.units}</td><td>{money(event.unit_price * event.units, event.currency)}</td></tr>)}</tbody></table></div>;
}
export function Billing() {
  const usage = useData<UsageData>('billing/usage');
  const invoices = useData<Invoice[]>('billing/invoices');
  const { busy, run } = useAction();
  const [message, setMessage] = useState('');
  const events = usage.data?.events ?? [];
  const currency = usage.data?.config.currency;
  const total = events.filter((event) => event.currency === currency).reduce((sum, event) => sum + event.units * event.unit_price, 0);
  return <><PageHeading title="Usage and billing" description="Reconcile accepted outcomes, meter submissions and actual Stripe invoices.">
    <Button disabled={busy || !events.some((event) => ['Pending', 'Failed'].includes(event.status) && event.provider === usage.data?.config.provider)} onClick={() => void run(async () => {
      const result = await request<{ submitted: number; failed: number }>('billing/sync', {});
      setMessage(result.submitted + ' submitted · ' + result.failed + ' failed'); usage.reload(); invoices.reload();
    })}><RefreshCw size={16} /> {busy ? 'Syncing…' : 'Sync usage'}</Button></PageHeading>
    {message && <p role="status" className="notice">{message}</p>}
    {usage.error ? <p role="alert">{usage.error}</p> : !usage.data ? <Skeleton /> : <>
    <div className="metric-grid compact">{[
      ['Accepted outcomes', events.length], ['Billable units', events.reduce((sum, event) => sum + event.units, 0)],
      ['Local usage estimate', money(total, currency)], ['Submitted to Stripe', events.filter((event) => event.provider === 'stripe' && event.status === 'Submitted').length],
      ['Pending events', events.filter((event) => event.status === 'Pending').length], ['Failed events', events.filter((event) => event.status === 'Failed').length],
    ].map(([label, value]) => <div className="panel metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <section className="panel"><div className="panel-head"><div><h2>Outcome ledger</h2><p>Submitted Stripe events may take time to appear on invoices.</p></div><Badge label={usage.data.config.provider === 'stripe' ? 'Stripe test mode' : 'DEMO MODE'} /></div><Ledger events={events} /></section>
    <section className="panel"><div className="panel-head"><div><h2>Stripe invoices</h2><p>Invoice totals and statuses come directly from Stripe.</p></div></div>
      {invoices.error ? <p role="alert" className="notice">{invoices.error}</p> : !invoices.data ? <Skeleton /> : !invoices.data.length ? <Empty title="No Stripe invoices available">{usage.data.config.provider === 'demo' ? 'The local billing provider creates local receipts.' : 'Stripe invoices appear after the configured subscription bills usage.'}</Empty> :
      <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Status</th><th>Total</th><th>Date</th></tr></thead><tbody>{invoices.data.map((invoice) => <tr key={invoice.id}><td>{invoice.url ? <a className="row-link" href={invoice.url} target="_blank" rel="noreferrer">{invoice.number || invoice.id}<ArrowUpRight size={14} /></a> : invoice.number || invoice.id}</td><td><Badge label={invoice.status ?? 'Unknown'} /></td><td>{money(invoice.total, invoice.currency)}</td><td>{new Date(invoice.created * 1000).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
    </section><Comparison config={usage.data.config} /></>}
  </>;
}
