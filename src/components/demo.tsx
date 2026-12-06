'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, CirclePlay, Database, FileCheck2, Receipt, RotateCcw, ScanLine, ShieldCheck, Sparkles } from 'lucide-react';
import { money } from '@/core/billing';
import { IssueTable } from './catalogues';
import { request } from './data';
import { Ledger } from './finance';
import { acceptVerified, RepairList, verifyPending } from './repairs';
import type { CatalogueDetail, CatalogueSummary, Repair, UsageData } from './types';
import { Badge, Button, Skeleton } from './ui';
import styles from './demo.module.css';

const steps = [
  { label: 'Load sample catalogue', detail: 'Start with 20 products from the Field Supply sample catalogue.', Icon: Database },
  { label: 'Scan catalogue', detail: 'Find missing prices, inconsistent category names and malformed availability values.', Icon: ScanLine },
  { label: 'Generate proposals', detail: 'Generate local proposals for five walkthrough products. P004 produces two identical proposals to demonstrate deduplication.', Icon: Sparkles },
  { label: 'Verify independently', detail: 'Reproduce each correction from the source data. A missing price needs reliable evidence and a repeated repair is rejected.', Icon: ShieldCheck },
  { label: 'Accept verified repairs', detail: 'Record your approval. Each accepted, unique correction creates one billable unit.', Icon: FileCheck2 },
  { label: 'Sync usage and show receipt', detail: 'Send eligible usage to the configured billing provider and inspect the receipt.', Icon: Receipt },
];

type Snapshot = { catalogue?: CatalogueDetail; repairs: Repair[]; usage: UsageData };

async function readSnapshot(id?: string): Promise<Snapshot> {
  const catalogueId = id ?? (await request<CatalogueSummary[]>('catalogues')).find((row) => row.is_demo)?.id;
  if (!catalogueId) {
    const usage = await request<UsageData>('billing/usage');
    return { repairs: [], usage: { ...usage, events: [] } };
  }
  const query = '?catalogue=' + encodeURIComponent(catalogueId);
  const [catalogue, repairs, usage] = await Promise.all([
    request<CatalogueDetail>('catalogues/' + catalogueId),
    request<Repair[]>('repairs' + query),
    request<UsageData>('billing/usage' + query),
  ]);
  return { catalogue, repairs, usage };
}

function currentStep(snapshot: Snapshot) {
  if (!snapshot.catalogue) return 0;
  if (!snapshot.catalogue.scanned_at) return 1;
  if (!snapshot.repairs.length) return 2;
  if (snapshot.repairs.some((repair) => !repair.status && !repair.decision)) return 3;
  if (snapshot.repairs.some((repair) => repair.status === 'Verified' && !repair.decision)) return 4;
  if (snapshot.usage.events.some((event) => ['Pending', 'Failed'].includes(event.status))) return 5;
  return steps.length;
}

async function advance(snapshot: Snapshot) {
  const id = snapshot.catalogue?.id;
  if (!id) {
    const catalogue = await request<CatalogueDetail>('demo/load', {});
    return readSnapshot(catalogue.id);
  }

  switch (currentStep(snapshot)) {
    case 1: await request('catalogues/' + id + '/scan', {}); break;
    case 2: await request('catalogues/' + id + '/repair', {}); break;
    case 3: await verifyPending(snapshot.repairs); break;
    case 4: await acceptVerified(snapshot.repairs); break;
    case 5: await request('billing/sync', { catalogueId: id }); break;
  }
  return readSnapshot(id);
}

function estimate(events: UsageData['events'], currency: string) {
  if (!events.length) return money(0, currency);
  const totals = new Map<string, number>();
  for (const event of events) {
    totals.set(event.currency, (totals.get(event.currency) ?? 0) + event.units * event.unit_price);
  }
  return [...totals].map(([code, total]) => money(total, code)).join(' + ');
}

export function Demo() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [action, setAction] = useState<'step' | 'full' | 'reset' | 'reload'>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const active = useRef(false);

  useEffect(() => {
    let mounted = true;
    readSnapshot()
      .then((result) => { if (mounted) setSnapshot(result); })
      .catch((failure: Error) => { if (mounted) setError(failure.message); });
    return () => { mounted = false; };
  }, []);

  async function run(mode: NonNullable<typeof action>, restart = false) {
    if (active.current) return;
    active.current = true;
    setAction(mode);
    setError('');
    setMessage('');
    try {
      if (restart || mode === 'reset') {
        await request('demo/reset', {});
        setMessage('Local demo data reset. Existing Stripe events are preserved.');
      }
      let next = restart || mode === 'reset' || !snapshot ? await readSnapshot() : snapshot;
      setSnapshot(next);
      if (mode === 'reset' || mode === 'reload') return;

      for (let index = 0; index < steps.length; index++) {
        const stage = currentStep(next);
        if (stage === steps.length) break;
        if (stage === 5 && next.usage.events.some((event) =>
          ['Pending', 'Failed'].includes(event.status) && event.provider !== next.usage.config.provider)) {
          throw new Error('Restore the billing provider used when these outcomes were accepted, or reset the local demo to start over.');
        }
        if (mode === 'full' && stage === 5 && next.usage.config.provider === 'stripe') break;

        const updated = await advance(next);
        setSnapshot(updated);
        if (currentStep(updated) <= stage) {
          const failedEvent = updated.usage.events.find((event) => event.status === 'Failed');
          throw new Error(failedEvent?.error || 'This step did not finish. Review the saved results and retry.');
        }
        next = updated;
        if (mode === 'step') break;
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The demo could not continue.');
      try {
        setSnapshot(await readSnapshot());
      } catch {
        // Keep the last visible snapshot and the original failure message.
      }
    } finally {
      active.current = false;
      setAction(undefined);
    }
  }

  const config = snapshot?.usage.config;
  const events = snapshot?.usage.events ?? [];
  const stage = snapshot ? currentStep(snapshot) : 0;
  const complete = stage === steps.length;
  const local = config?.provider === 'demo';
  const total = estimate(events, config?.currency ?? 'inr');
  const findings = snapshot?.catalogue?.issues.length ?? 0;
  const attempts = snapshot?.repairs.length ?? 0;
  const excluded = snapshot?.repairs.filter((repair) => ['Rejected', 'Manual review'].includes(repair.displayStatus)).length ?? 0;

  return (
    <div className={styles.demo}>
      <header className={styles.hero}>
        <div>
          <div className={styles.mode}>
            <strong><CirclePlay size={13} aria-hidden /> DEMO MODE</strong>
            {config && <span>{local ? 'Local proposals and billing' : 'Local proposals · Stripe test billing'}</span>}
          </div>
          <h1>See FixMeter earn each billable unit.</h1>
          <p>Follow a real sample run from finding broken catalogue data to a receipt backed by merchant-approved repairs.</p>
        </div>
        <section className={styles.summary} aria-label="Live demo usage summary">
          <span className={styles.summaryTitle}><Receipt size={15} aria-hidden /> Local usage estimate</span>
          <strong className={styles.amount}>{config ? total : '—'}</strong>
          <dl className={styles.stats}>
            <div><dt>Findings</dt><dd>{snapshot ? findings : '—'}</dd></div>
            <div><dt>Attempts</dt><dd>{snapshot ? attempts : '—'}</dd></div>
            <div><dt>Billable units</dt><dd>{snapshot ? events.reduce((sum, event) => sum + event.units, 0) : '—'}</dd></div>
          </dl>
        </section>
      </header>

      {!snapshot ? (
        error ? <section className={'panel ' + styles.stage}>
          <p className={styles.feedback} role="alert">{error}</p>
          <div className={styles.stageActions}><Button disabled={!!action} onClick={() => void run('reload')}>Retry loading demo</Button></div>
        </section> : <Skeleton />
      ) : !config?.demo ? (
        <section className={'panel ' + styles.stage}>
          <h2>Demo mode is disabled</h2>
          <p className={styles.stageDescription}>Enable the local demo in the server configuration to run the walkthrough.</p>
          <div className={styles.stageActions}><Button asChild variant="secondary"><Link href="/dashboard/settings">Open settings</Link></Button></div>
        </section>
      ) : (
        <>
          <div className={styles.workspace}>
            <nav className={'panel ' + styles.rail} aria-label="Demo progress">
              <div className={styles.railTitle}><h2>Walkthrough</h2><span>{stage}/{steps.length} complete</span></div>
              <div className={styles.progress} role="progressbar" aria-label="Demo steps completed" aria-valuenow={stage} aria-valuemin={0} aria-valuemax={steps.length}>
                <span style={{ width: stage / steps.length * 100 + '%' }} />
              </div>
              <ol className={styles.stepList}>
                {steps.map(({ label, Icon }, index) => (
                  <li key={label} aria-current={index === stage ? 'step' : undefined} className={index < stage ? styles.done : undefined}>
                    {index < stage ? <Check size={16} aria-hidden /> : <Icon size={16} aria-hidden />}
                    {label}
                  </li>
                ))}
              </ol>
            </nav>
            <section className={'panel ' + styles.stage} aria-busy={!!action}>
              <p className={styles.stageMeta}>{complete ? 'Walkthrough complete' : 'Step ' + (stage + 1) + ' of ' + steps.length}</p>
              <h2>{complete ? events.length ? 'Your usage receipt is ready' : 'No new billable outcomes' : steps[stage].label}</h2>
              <p className={styles.stageDescription}>{complete
                ? events.length ? excluded + ' attempts were excluded. The receipt shows the evidence and billing status for every accepted repair.' : 'The proposals in this run produced no new billable units. Open the proposal evidence for details.'
                : steps[stage].detail}</p>
              <div className={styles.stageActions}>
                {local && !complete && stage < 5 && (
                  <Button pending={action === 'full'} disabled={!!action} onClick={() => void run('full')}>{action !== 'full' && <CirclePlay size={16} aria-hidden />} {action === 'full' ? 'Running demo…' : stage === 0 ? 'Run full demo' : 'Finish demo'}</Button>
                )}
                {!complete && (
                  <Button variant={local && stage < 5 ? 'secondary' : 'primary'} pending={action === 'step'} disabled={!!action} onClick={() => void run('step')}>
                    {action === 'step' ? 'Working…' : steps[stage].label}{action !== 'step' && <ArrowRight size={16} aria-hidden />}
                  </Button>
                )}
                {complete && events.length > 0 && <Button asChild variant="secondary"><a href="#demo-receipt">View receipt <ArrowRight size={15} aria-hidden /></a></Button>}
                {complete && local && <Button disabled={!!action} onClick={() => void run('full', true)}><RotateCcw size={15} /> {action === 'full' ? 'Running demo…' : 'Run again'}</Button>}
                {snapshot.catalogue && <Button disabled={!!action} variant="ghost" onClick={() => void run('reset')}><RotateCcw size={15} /> Reset local demo</Button>}
              </div>
              {error && <p className={styles.feedback} role="alert">{error}</p>}
              {!error && message && action !== 'full' && <p className={styles.feedback} role="status">{message}</p>}
              {snapshot.catalogue && findings > 0 && (
                <details className={styles.evidence} open={stage === 2 || undefined}>
                  <summary>Inspect {findings} detected issues</summary>
                  <IssueTable catalogue={snapshot.catalogue} />
                </details>
              )}
            </section>
          </div>

          {events.length > 0 && (
            <section id="demo-receipt" tabIndex={-1} className={'panel scroll-mt-22 ' + styles.ledger}>
              <div className="panel-head">
                <div>
                  <h2>Evidence-backed receipt</h2>
                  <p>{events.length} accepted outcomes · {total} local usage estimate</p>
                </div>
                <Button asChild variant="ghost"><Link href="/dashboard/billing">Open billing <ArrowRight size={15} /></Link></Button>
              </div>
              <Ledger events={events} />
            </section>
          )}

          {attempts > 0 && (
            <section aria-label="Repair proposals">
              <div className="section-line">
                <h2>Repair proposals</h2>
                {excluded ? <Badge label={excluded + ' excluded'} /> : <span>{attempts} attempts</span>}
              </div>
              <RepairList readonly repairs={snapshot.repairs} change={() => {}} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
