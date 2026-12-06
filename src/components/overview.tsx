'use client';
import Link from 'next/link';
import { Activity, ArrowRight, ArrowUpRight, BadgeIndianRupee, Boxes, ChartNoAxesCombined, CircleCheck, CircleDollarSign, ClipboardList, ScanLine, ShieldCheck, Upload } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '@/core/billing';
import { useData } from './data';
import { Comparison } from './finance';
import type { ActivityItem, Metrics, UsageData } from './types';
import { Badge, Button, Empty, PageHeading, Skeleton } from './ui';

export function Timeline({ data }: { data: ActivityItem[] }) {
  if (!data.length) return <Empty title="No workspace activity">Uploads, scans and billing updates will appear here.</Empty>;
  return <ol className="timeline">{data.map((row) => <li key={row.id}><span className="tile-icon"><Activity size={15} /></span><div><strong>{row.action}</strong><p>{row.detail}</p></div><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time></li>)}</ol>;
}
export function Overview({ analytics = false }: { analytics?: boolean }) {
  const result = useData<Metrics>('analytics');
  const activity = useData<ActivityItem[]>('activity');
  const data = result.data;
  const stats = data ? [
    { label: 'Products scanned', value: data.scanned, Icon: ScanLine, tone: 'indigo', href: '/dashboard/catalogues' },
    { label: 'Issues detected', value: data.issues, Icon: ClipboardList, tone: 'amber', href: '/dashboard/catalogues' },
    { label: 'Verified repairs', value: data.verified, Icon: ShieldCheck, tone: 'emerald', href: '/dashboard/verification' },
    { label: 'Verification rate', value: data.successRate + '%', Icon: ChartNoAxesCombined, tone: 'indigo', href: '/dashboard/verification' },
    { label: 'Billable usage', value: data.units, Icon: CircleDollarSign, tone: 'indigo', href: '/dashboard/billing' },
    { label: 'Estimated savings', value: money(data.savings, data.config.currency), Icon: BadgeIndianRupee, tone: 'emerald', href: '/dashboard/billing' },
  ] : [];
  return <><PageHeading title={analytics ? 'Performance analytics' : 'Workspace overview'} description={analytics ? 'Measure verification quality and outcome-based costs.' : 'Track catalogue quality, verified repairs and outcome-based spend.'}><Button asChild><Link href="/dashboard/upload"><Upload size={16} /> Upload catalogue</Link></Button></PageHeading>
    {result.error ? <p role="alert">{result.error}</p> : !data ? <Skeleton /> : <>
      {!analytics && !data.scanned && <div className="onboard"><div className="onboard-icon"><Boxes size={23} /></div><div><h2>Start with a catalogue</h2><p>Upload a CSV or run the guided demo with 20 sample products.</p></div><Button asChild variant="secondary"><Link href="/demo">Try the demo <ArrowRight size={15} /></Link></Button></div>}
      <div className="metric-grid" aria-label="Workspace metrics">{stats.map(({ label, value, Icon, tone, href }) => (
        <Link href={href} className="panel metric group relative hover:border-indigo-300!" key={label}>
          <span><i className={'tile-icon ' + tone} aria-hidden="true"><Icon size={16} /></i>{label}</span>
          <strong>{value}</strong>
          <ArrowUpRight size={14} className="absolute right-3 bottom-3 text-slate-400 group-hover:text-indigo-700" aria-hidden />
        </Link>
      ))}</div>
      <div className="chart-grid">
        <section className="panel"><div className="panel-head"><div><h2>Verified repairs over time</h2><p>Daily independent verification · last 7 days</p></div><Badge label="Verified" /></div>
          <div className="chart" aria-label="Line chart of verified repairs"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.trend} margin={{ left: -22, right: 18, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#e7ebf1" strokeDasharray="4 4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
            <Tooltip /><Area type="monotone" dataKey="verified" name="Verified repairs" fill="#e8e5ff" stroke="#6354e8" strokeWidth={2} /></AreaChart></ResponsiveContainer></div>
          <details className="mx-4 mb-3 text-xs">
            <summary className="w-fit font-semibold text-indigo-700">View daily values</summary>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {data.trend.map((day) => <div key={day.date} className="rounded-md bg-slate-50 p-2"><dt>{day.date}</dt><dd className="font-semibold">{day.verified} verified</dd></div>)}
            </dl>
          </details>
        </section>
        <section className="panel"><div className="panel-head"><div><h2>Repair attempts</h2><p>Evaluated attempts by result</p></div></div>
          <div className="chart donut" aria-label={data.verified + ' verified and ' + data.failed + ' unsuccessful attempts'}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.verified + data.failed ? [{ name: 'Verified', value: data.verified, fill: '#13a777' }, { name: 'Unsuccessful', value: data.failed, fill: '#ed8c88' }] : [{ name: 'No evaluated attempts', value: 1, fill: '#e9edf4' }]} dataKey="value" innerRadius="57%" outerRadius="80%" stroke="none" />{data.verified + data.failed > 0 && <Tooltip />}</PieChart></ResponsiveContainer><div className="donut-caption"><strong>{data.verified + data.failed}</strong><span>Evaluated</span></div></div>
          <div className="chart-key"><span><i className="green-dot" />Verified {data.verified}</span><span><i className="red-dot" />Unsuccessful {data.failed}</span></div>
        </section>
        <section className="panel"><div className="panel-head"><div><h2>Estimated usage costs</h2><p>Based on accepted outcomes in {data.config.currency.toUpperCase()}</p></div></div>
          <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.trend} margin={{ left: -8, right: 14 }}><CartesianGrid vertical={false} stroke="#e7ebf1" strokeDasharray="4 4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11 }} tickFormatter={(value) => money(value, data.config.currency)} /><Tooltip formatter={(value) => money(Number(value), data.config.currency)} /><Bar dataKey="cost" name="Estimated cost" fill="#6354e8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </section>
        <section className="panel"><div className="panel-head"><div><h2>Issues by field</h2><p>Most common catalogue validation findings</p></div></div>
          {!data.categories.length ? <Empty title="No issue categories yet">Scan a catalogue to populate this chart.</Empty> : <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.categories.map((row) => ({ ...row, name: row.name.replaceAll('_', ' ') }))} layout="vertical" margin={{ right: 18 }}><XAxis type="number" hide allowDecimals={false} /><YAxis dataKey="name" type="category" width={97} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="count" name="Issues" fill="#9b8cf6" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>}
        </section>
      </div>
      <section className="panel"><div className="panel-head"><div><h2>Estimated pricing comparison</h2><p>Hypothetical attempt-based pricing using the current configured unit price</p></div></div><div className="comparison-results"><div><span>Attempts at current rate</span><strong>{money(data.attempts * data.config.unitPrice, data.config.currency)}</strong></div><div><span>Stored accepted usage</span><strong>{money(data.costs, data.config.currency)}</strong></div><div><span>Illustrative savings at current rate</span><strong>{money(data.savings, data.config.currency)}</strong></div></div></section>
      {analytics ? <Comparison config={data.config} /> : <section className="panel"><div className="panel-head"><h2>Recent activity</h2><Button asChild variant="ghost"><Link href="/dashboard/activity">View activity <ArrowRight size={15} /></Link></Button></div>{activity.error ? <p role="alert">{activity.error}</p> : !activity.data ? <Skeleton /> : <Timeline data={activity.data.slice(0, 5)} />}</section>}
    </>}
  </>;
}
export function ActivityPage() {
  const { data, error } = useData<ActivityItem[]>('activity');
  return <><PageHeading title="Activity logs" description="An append-only trail of catalogue, verification and billing actions." /><section className="panel">{error ? <p role="alert">{error}</p> : data ? <Timeline data={data} /> : <Skeleton />}</section></>;
}
export function SettingsPage() {
  const { data, error } = useData<UsageData>('billing/usage');
  return <><PageHeading title="Settings" description="Inspect the server-side configuration for this local workspace." />{error ? <p role="alert">{error}</p> : !data ? <Skeleton /> :
    <section className="panel"><div className="panel-head"><h2>Runtime configuration</h2><CircleCheck size={18} /></div><dl className="settings-list">
      <div><dt>Repair provider</dt><dd>{data.config.openai ? 'OpenAI configured' : data.config.demo ? 'Local demonstration engine' : 'Unconfigured'}</dd></div>
      <div><dt>Billing provider</dt><dd>{data.config.provider === 'stripe' ? 'Stripe test mode' : 'Local demo'}</dd></div>
      <div><dt>Unit price</dt><dd>{money(data.config.unitPrice, data.config.currency)} per accepted outcome</dd></div>
      <div><dt>Demo mode</dt><dd>{data.config.demo ? 'Enabled' : 'Disabled'}</dd></div>
    </dl><p className="notice">Update your local environment file and restart FixMeter to change these settings.</p></section>}</>;
}
