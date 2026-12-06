'use client';
import { useState } from 'react';
import { ArrowUpRight, ChevronDown, CreditCard, RefreshCw } from 'lucide-react';
import { comparison, money } from '@/core/billing';
import { request, useAction, useData } from './data';
import { Badge, Button, Empty, PageHeading, Skeleton } from './ui';
import type { Config, Invoice, Usage, UsageData } from './types';

export function Comparison({ config = { currency: 'inr', unitPrice: 200 } }: { config?: Pick<Config, 'currency' | 'unitPrice'> }) {
  const [attempts, setAttempts] = useState(100);
  const [accepted, setAccepted] = useState(75);
  const acceptedCount = Math.min(attempts, accepted);
  const result = comparison(attempts, acceptedCount, config.unitPrice);
  return <section className="panel comparison"><div className="panel-head"><div><h2>Compare pricing models</h2><p>Hypothetical comparison at the same unit price</p></div><span className="tile-icon"><CreditCard size={16} /></span></div>
    <div className="comparison-controls"><label>Repair attempts <strong>{attempts}</strong><input aria-label="Repair attempts" type="range" min={1} max={250} value={attempts} onChange={(event) => setAttempts(Number(event.target.value))} /></label>
    <label>Verified and accepted <strong>{Math.min(attempts, accepted)}</strong><input aria-label="Verified and accepted" type="range" min={0} max={attempts} value={Math.min(attempts, accepted)} onChange={(event) => setAccepted(Number(event.target.value))} /></label></div>
    <div className="comparison-results"><div><span>Per attempt</span><strong>{money(result.attemptCost, config.currency)}</strong></div><div><span>FixMeter</span><strong>{money(result.outcomeCost, config.currency)}</strong></div><div><span>Illustrative savings</span><strong>{money(result.savings, config.currency)}</strong></div></div>
    <div className="mx-4 mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="flex flex-wrap justify-between gap-1"><span className="font-semibold text-indigo-800">{acceptedCount} billable attempts</span><span className="text-slate-600">{attempts - acceptedCount} excluded</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true"><div className="h-full rounded-full bg-indigo-500" style={{ width: acceptedCount / attempts * 100 + '%' }} /></div>
    </div>
  </section>;
}
export function Ledger({ events }: { events: Usage[] }) {
  if (!events.length) return <Empty title="No billable outcomes yet" href="/dashboard/verification" action="Review repairs">Accept an independently verified repair to create a usage event.</Empty>;
  return <ul className="divide-y divide-slate-200 border-t border-slate-200" aria-label="Accepted outcomes">{events.map((event) => (
    <li key={event.id}>
      <details className="group">
        <summary className="grid list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_auto_auto] [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-start gap-2">
            <ChevronDown size={17} className="mt-0.5 shrink-0 text-indigo-600 transition-transform group-open:rotate-180" aria-hidden />
            <span className="min-w-0"><strong className="block break-all">{event.product_code}</strong><span className="text-xs text-slate-600">{event.field.replaceAll('_', ' ')} · {event.provider === 'stripe' ? 'Stripe test' : 'Local demo'}</span></span>
          </span>
          <strong className="text-right tabular-nums sm:col-start-3 sm:row-start-1">{money(event.unit_price * event.units, event.currency)}</strong>
          <span className="col-start-1 pl-6 sm:col-start-2 sm:row-start-1 sm:pl-0"><Badge label={event.provider === 'demo' && event.status === 'Confirmed' ? 'Recorded locally' : event.status} /></span>
        </summary>
        <div className="mx-4 mb-4 grid gap-2 rounded-lg bg-slate-50 px-3 py-3 text-xs break-all text-slate-700">
          <dl className="grid gap-2 sm:grid-cols-2">
            <div><dt className="font-semibold">Before</dt><dd>{event.before_value || 'Empty'}</dd></div>
            <div><dt className="font-semibold">After</dt><dd>{event.after_value}</dd></div>
            <div><dt className="font-semibold">Verified</dt><dd>{new Date(event.verified_at).toLocaleString()}</dd></div>
            <div><dt className="font-semibold">Accepted</dt><dd>{new Date(event.accepted_at).toLocaleString()}</dd></div>
          </dl>
          {(JSON.parse(event.evidence) as string[]).map((line) => <p key={line}>{line}</p>)}
          <span className="mono">Hash {event.outcome_hash}</span><span className="mono">Event {event.event_id}</span>
          <span>{event.units} {event.units === 1 ? 'billable unit' : 'billable units'}</span>
          {event.external_id && <span className="mono">Provider ID {event.external_id}</span>}
          {event.error && <span className="error">{event.error}</span>}
        </div>
      </details>
    </li>
  ))}</ul>;
}
export function Billing() {
  const usage = useData<UsageData>('billing/usage');
  const invoices = useData<Invoice[]>('billing/invoices');
  const { busy, run } = useAction();
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('All');
  const events = usage.data?.events ?? [];
  const visible = events.filter((event) => status === 'All' || event.status === status);
  const currency = usage.data?.config.currency;
  const total = events.filter((event) => event.currency === currency).reduce((sum, event) => sum + event.units * event.unit_price, 0);
  return <><PageHeading title="Usage and billing" description="Reconcile accepted outcomes, meter submissions and actual Stripe invoices.">
    <Button pending={busy} disabled={!events.some((event) => ['Pending', 'Failed'].includes(event.status) && event.provider === usage.data?.config.provider)} onClick={() => void run(async () => {
      const result = await request<{ submitted: number; failed: number }>('billing/sync', {});
      setMessage(result.submitted + ' submitted · ' + result.failed + ' failed'); usage.reload(); invoices.reload();
    })}>{!busy && <RefreshCw size={16} aria-hidden />} {busy ? 'Syncing…' : 'Sync usage'}</Button></PageHeading>
    {message && <p role="status" className="notice">{message}</p>}
    {usage.error ? <p role="alert">{usage.error}</p> : !usage.data ? <Skeleton /> : <>
    <div className="metric-grid compact">{[
      ['Accepted outcomes', events.length], ['Billable units', events.reduce((sum, event) => sum + event.units, 0)],
      ['Local usage estimate', money(total, currency)], ['Submitted to Stripe', events.filter((event) => event.provider === 'stripe' && event.status === 'Submitted').length],
      ['Pending events', events.filter((event) => event.status === 'Pending').length], ['Failed events', events.filter((event) => event.status === 'Failed').length],
    ].map(([label, value]) => <div className="panel metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <section className="panel">
      <div className="panel-head"><div><h2>Outcome ledger</h2><p>{usage.data.config.provider === 'stripe' ? 'Submitted Stripe events may take time to appear on invoices.' : 'Usage recorded by the local demo provider.'}</p></div><Badge label={usage.data.config.provider === 'stripe' ? 'Stripe test mode' : 'DEMO MODE'} /></div>
      {events.length > 0 && <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-semibold">Billing status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="All">All statuses</option><option>Pending</option><option>Submitted</option><option>Confirmed</option><option>Failed</option>
          </select>
        </label>
        <span className="result-count" role="status">{visible.length} of {events.length} outcomes</span>
      </div>}
      {events.length > 0 && !visible.length ? <Empty title="No outcomes match this status"><button type="button" className="font-semibold text-indigo-700 underline" onClick={() => setStatus('All')}>Show all outcomes</button></Empty> : <Ledger events={visible} />}
    </section>
    <section className="panel"><div className="panel-head"><div><h2>Stripe invoices</h2><p>Invoice totals and statuses come directly from Stripe.</p></div></div>
      {invoices.error ? <p role="alert" className="notice">{invoices.error}</p> : !invoices.data ? <Skeleton /> : !invoices.data.length ? <Empty title="No Stripe invoices available">{usage.data.config.provider === 'demo' ? 'The local billing provider creates local receipts.' : 'Stripe invoices appear after the configured subscription bills usage.'}</Empty> :
      <div className="table-scroll"><table><thead><tr><th>Invoice</th><th>Status</th><th>Total</th><th>Date</th></tr></thead><tbody>{invoices.data.map((invoice) => <tr key={invoice.id}><td>{invoice.url ? <a className="row-link" href={invoice.url} target="_blank" rel="noreferrer">{invoice.number || invoice.id}<ArrowUpRight size={14} /></a> : invoice.number || invoice.id}</td><td><Badge label={invoice.status ?? 'Unknown'} /></td><td>{money(invoice.total, invoice.currency)}</td><td>{new Date(invoice.created * 1000).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
    </section><Comparison config={usage.data.config} /></>}
  </>;
}
