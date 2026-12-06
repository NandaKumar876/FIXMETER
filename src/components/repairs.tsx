'use client';
import { useState } from 'react';
import { ArrowRight, Check, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { request, useAction, useData } from './data';
import { Badge, Button, Empty, PageHeading, Skeleton } from './ui';
import type { Repair } from './types';

export async function verifyPending(repairs: Repair[]) {
  for (const repair of [...repairs].reverse().filter((entry) => !entry.decision && !entry.status)) {
    await request('repairs/' + repair.id + '/verify', {});
  }
}
export async function acceptVerified(repairs: Repair[]) {
  let accepted = 0;
  let stale = 0;
  for (const repair of [...repairs].reverse().filter((entry) => !entry.decision && entry.status === 'Verified')) {
    try {
      const result = await request<{ idempotent: boolean }>('repairs/' + repair.id + '/accept', {});
      if (!result.idempotent) accepted++;
    } catch {
      stale++;
    }
  }
  return { accepted, stale };
}
function Value({ value }: { value: string | null }) { return <pre>{value === null ? 'Abstained' : value || 'Empty'}</pre>; }
export function RepairList({ repairs, change, readonly }: { repairs: Repair[]; change: () => void; readonly?: boolean }) {
  const { busy, run } = useAction();
  if (!repairs.length) return <Empty title="No proposals in this view" href="/dashboard/catalogues" action="Open catalogues">Scan a catalogue and generate proposals to review them here.</Empty>;
  return <div className="repair-list">{repairs.map((repair) => {
    const { proposal } = repair;
    const apply = (action: string, path = 'repairs/' + repair.id + '/' + action, body = {}) => void run(async () => {
      await request(path, body); change();
    });
    return <article key={repair.id} className="panel repair-card">
      <div className="repair-head"><span className="tile-icon"><Sparkles size={16} /></span><div><h3>{proposal.productId} <span>· {proposal.field.replaceAll('_', ' ')}</span></h3><p>{repair.engine} proposal</p></div><Badge label={repair.displayStatus} /></div>
      <div className="comparison-values"><div><span>Before</span><Value value={proposal.originalValue} /></div><ArrowRight size={16} /><div><span>Proposed</span><Value value={proposal.suggestedValue} /></div></div>
      <p className="repair-explanation">{proposal.explanation}{proposal.abstentionReason && ' ' + proposal.abstentionReason}</p>
      <details className="evidence"><summary>Verification evidence</summary>{repair.evidence.length ? <ul>{repair.evidence.map((line) => <li key={line}>{line}</li>)}</ul> : <p>Independent verification is pending.</p>}
        {proposal.supportingEvidence.length > 0 && <p>Proposal evidence · {proposal.supportingEvidence.join(' · ')}</p>}
        <p>Proposal confidence {Math.round(proposal.confidence * 100)}%. Advisory only.</p>
      </details>
      {!readonly && repair.decision !== 'Accepted' && <div className="actions repair-actions">
        {!repair.status && !repair.decision && <Button disabled={busy} variant="secondary" onClick={() => apply('verify')}><ShieldCheck size={15} /> Verify</Button>}
        {repair.status === 'Verified' && !repair.decision && <Button disabled={busy} onClick={() => apply('accept')}><Check size={15} /> Accept</Button>}
        {!repair.decision && <Button disabled={busy} variant="ghost" onClick={() => apply('reject')}><X size={15} /> Reject</Button>}
        {(repair.displayStatus === 'Rejected' || repair.displayStatus === 'Manual review') && <Button disabled={busy} variant="secondary" onClick={() => apply('repair', 'catalogues/' + repair.catalogue_id + '/repair', { issueId: repair.issue_id })}>Retry proposal</Button>}
      </div>}
    </article>;
  })}</div>;
}
export function Repairs({ catalogue, verification = false }: { catalogue?: string; verification?: boolean }) {
  const { data, error, reload } = useData<Repair[]>('repairs' + (catalogue ? '?catalogue=' + encodeURIComponent(catalogue) : ''));
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const { busy, run } = useAction();
  const [summary, setSummary] = useState('');
  const query = search.trim().toLowerCase();
  const matching = (data ?? []).filter(({ proposal }) =>
    [proposal.productId, proposal.field, proposal.field.replaceAll('_', ' ')].some((value) => value.toLowerCase().includes(query)));
  const visible = matching.filter((row) => filter === 'All' || row.displayStatus === filter);
  const statuses = ['All', 'Pending', 'Verified', 'Manual review', 'Rejected', 'Accepted', 'Billed'];
  return <><PageHeading title={verification ? 'Verification centre' : 'AI repairs'} description={verification ? 'Review independent checks and accept source-backed corrections.' : 'Inspect proposals, source context and repair attempts.'}>
    <div className="actions"><Button variant="secondary" disabled={busy || !data?.some((row) => !row.status && !row.decision)} onClick={() => void run(async () => { try { await verifyPending(data ?? []); } finally { reload(); } }, 'Pending proposals evaluated')}><ShieldCheck size={16} /> Verify pending</Button>
    <Button disabled={busy || !data?.some((row) => row.status === 'Verified' && !row.decision)} onClick={() => void run(async () => {
      const result = await acceptVerified(data ?? []); setSummary(result.accepted + ' accepted · ' + result.stale + ' no longer eligible'); reload();
    })}><Check size={16} /> Accept all verified</Button></div>
  </PageHeading>{summary && <p className="notice" role="status">{summary}</p>}
    <section className="panel p-3" aria-label="Filter repairs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="workspace-search"><Search size={15} aria-hidden /><input type="search" aria-label="Search by product or field" placeholder="Search product or field" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {data && <p className="result-count" role="status">{visible.length} of {data.length} proposals</p>}
      </div>
      <div className="filters mt-2">{statuses.map((status) => {
        const count = status === 'All' ? matching.length : matching.filter((row) => row.displayStatus === status).length;
        return <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)}>
          {status}{data && <span className="ml-1 rounded-full bg-slate-100 px-1.5 text-[10px] tabular-nums text-slate-700">{count}</span>}
        </button>;
      })}</div>
    </section>
    {error ? <p className="error" role="alert">{error}</p> : !data ? <Skeleton label="Loading repair proposals" /> :
      !visible.length && Boolean(search || filter !== 'All') ? <Empty title="No matching proposals"><button type="button" className="font-semibold text-indigo-700 underline" onClick={() => { setSearch(''); setFilter('All'); }}>Clear filters</button></Empty> :
      <RepairList repairs={visible} change={reload} />}
  </>;
}
