'use client';
import { useState } from 'react';
import { ArrowRight, Check, CirclePlay, Database, FileCheck2, Receipt, RotateCcw, ScanLine, ShieldCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { money } from '@/core/billing';
import { IssueTable } from './catalogues';
import { request, useAction } from './data';
import { Ledger } from './finance';
import { acceptVerified, RepairList, verifyPending } from './repairs';
import type { CatalogueDetail, Repair, UsageData } from './types';
import { Badge, Button, PageHeading } from './ui';

const stepLabels = ['Load sample catalogue', 'Scan catalogue', 'Generate proposals', 'Verify independently', 'Accept verified repairs', 'Sync usage and show receipt'];
const stepIcons = [Database, ScanLine, Sparkles, ShieldCheck, FileCheck2, Receipt];

export function Demo() {
  const [catalogue, setCatalogue] = useState<CatalogueDetail>();
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [usage, setUsage] = useState<UsageData>();
  const [status, setStatus] = useState('');
  const [syncComplete, setSyncComplete] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const { busy, run } = useAction();
  const checked = repairs.some((repair) => repair.status) && repairs.every((repair) => repair.status || repair.decision);
  const eligible = repairs.some((repair) => repair.status === 'Verified' && !repair.decision);
  const stage = !catalogue ? 0 : !catalogue.scanned_at ? 1 : !repairs.length ? 2 : !checked ? 3 : eligible && !usage?.events.length ? 4 : usage?.events.length && !syncComplete ? 5 : 6;
  async function refresh(id: string) {
    const [nextRepairs, nextUsage] = await Promise.all([request<Repair[]>('repairs?catalogue=' + id), request<UsageData>('billing/usage?catalogue=' + id)]);
    setRepairs(nextRepairs); setUsage(nextUsage);
    setSyncComplete(nextUsage.events.length > 0 && nextUsage.events.every((event) => ['Submitted', 'Confirmed'].includes(event.status)));
  }
  function advance() {
    void run(async () => {
      if (!catalogue) {
        const loaded = await request<CatalogueDetail>('demo/load', {});
        setCatalogue(loaded);
        await refresh(loaded.id);
        return;
      }
      const id = catalogue.id;
      if (stage === 1) {
        setCatalogue(await request<CatalogueDetail>('catalogues/' + id + '/scan', {})); setScanOpen(true);
      } else if (stage === 2) {
        await request('catalogues/' + id + '/repair', {}); setScanOpen(false);
      } else if (stage === 3) {
        await verifyPending(repairs);
      } else if (stage === 4) {
        const result = await acceptVerified(repairs);
        setStatus(result.accepted + ' accepted outcomes · ' + result.stale + ' stale proposals');
      } else if (stage === 5) {
        const result = await request<{ submitted: number; failed: number }>('billing/sync', { catalogueId: id });
        setStatus(result.submitted + (usage?.config.provider === 'stripe' ? ' usage events submitted to Stripe test mode' : ' usage events recorded locally') + ' · ' + result.failed + ' failed');
      }
      await refresh(id);
    });
  }
  return <><PageHeading title="Try the outcome billing demo" description="Follow a sample catalogue from validation to an evidence-backed billing receipt."><Badge label="DEMO MODE" /></PageHeading>
    <div className="notice demo-note"><CirclePlay size={17} /><p>Sample proposals use a deterministic local demo engine. Billing uses the configured provider, shown on the receipt.</p></div>
    <div className="demo-grid"><section className="panel demo-steps"><div className="panel-head"><h2>Demo workflow</h2></div><ol>{stepLabels.map((label, index) => {
      const Icon = stepIcons[index];
      return <li key={label} className={index === stage ? 'current-step' : ''}><span className="tile-icon">{index < stage ? <Check size={17} /> : <Icon size={17} />}</span><span>{label}</span>{index === stage && <ArrowRight size={15} />}</li>;
    })}</ol></section>
    <section className="panel demo-stage"><div className="panel-head"><div><h2>{stepLabels[stage] ?? (usage?.events.length ? 'Your usage receipt is ready' : 'No new billable outcomes')}</h2><p>{catalogue ? catalogue.name + ' · ' + catalogue.products.length + ' products' : 'Start with the Field Supply sample catalogue'}</p></div></div>
      <div className="demo-content">
      <p>{[
        'The sample contains 20 products with common catalogue data problems.',
        'Find missing prices, inconsistent categories, malformed availability and other data issues.',
        'Generate proposals for the five walkthrough products. Product P004 deliberately produces two identical proposals.',
        'Verify corrections independently. Missing prices require source evidence, and repeated proposals are rejected.',
        'Accept the verified proposals to create one ledger event per unique outcome.',
        'Sync eligible usage using the provider configured for this workspace.',
        usage?.events.length ? 'Inspect each accepted outcome, its evidence and its meter event status.' : 'Inspect the verification evidence to see why these proposals produced zero new billable units.',
      ][stage]}</p>
      <div className="actions">{stage === 6 ? <Badge label="Complete" /> : <Button disabled={busy} onClick={advance}>{busy ? 'Working…' : stepLabels[stage]}<ArrowRight size={16} /></Button>}
      {catalogue && <Button disabled={busy} variant="secondary" onClick={() => void run(async () => {
        await request('demo/reset', {}); setCatalogue(undefined); setRepairs([]); setUsage(undefined); setStatus('Local demo reset. External Stripe events were unaffected.'); setSyncComplete(false); setScanOpen(false);
      })}><RotateCcw size={15} /> Reset local demo</Button>}</div></div>
      {status && <div className="notice" role="status">{status}</div>}
    </section></div>
    {!!catalogue?.issues.length && <section className="panel"><div className="panel-head"><h2>{catalogue.issues.length} detected issues</h2><Button variant="secondary" onClick={() => setScanOpen((open) => !open)} aria-expanded={scanOpen}>{scanOpen ? 'Hide findings' : 'Show findings'}</Button></div>{scanOpen && <IssueTable catalogue={catalogue} />}</section>}
    {repairs.length > 0 && <section><div className="section-line"><h2>Repair proposals</h2><span>{repairs.length} attempts</span></div><RepairList readonly repairs={repairs} change={() => {}} /></section>}
    {!!usage?.events.length && <section className="panel"><div className="panel-head"><div><h2>Evidence-backed receipt</h2><p>{usage.events.length} accepted outcomes · {money(usage.events.reduce((sum, event) => sum + event.units * event.unit_price, 0), usage.config.currency)} local usage estimate</p></div>
      <Button asChild variant="ghost"><Link href="/dashboard/billing">Open billing <ArrowRight size={15} /></Link></Button></div><Ledger events={usage.events} /></section>}
  </>;
}
