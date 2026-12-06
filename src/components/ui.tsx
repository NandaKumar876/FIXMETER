import type { ReactNode } from 'react';
import { Activity, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from './ui/button';

export { Button };
export function Logo() {
  return <Link href="/" className="logo"><span><Activity size={20} aria-hidden /></span>FixMeter</Link>;
}
export function Badge({ label }: { label: string }) {
  const tone = ['Verified', 'Accepted', 'Billed', 'Submitted', 'Confirmed', 'Recorded locally', 'Complete', 'Resolved', 'paid'].includes(label) ? 'green' :
    ['Rejected', 'Critical', 'Failed', 'uncollectible'].includes(label) ? 'red' :
    ['Pending', 'Manual review', 'Warning', 'open'].includes(label) ? 'amber' : 'neutral';
  return <span className={'badge ' + tone}><i aria-hidden />{label}</span>;
}
export function Empty({ title, children, href, action }: { title: string; children?: ReactNode; href?: string; action?: string }) {
  return <div className="empty">
    <span className="tile-icon indigo size-11 rounded-xl" aria-hidden="true"><Activity size={21} /></span>
    <h3>{title}</h3>
    {children && <p>{children}</p>}
    {href && action && <Button asChild variant="secondary"><Link href={href}>{action}<ArrowUpRight size={15} aria-hidden /></Link></Button>}
  </div>;
}
export function PageHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{children}</header>;
}
export function Skeleton({ label = 'Loading workspace' }: { label?: string }) {
  return <div className="skeleton panel" role="status">
    <span className="sr-only">{label}</span>
    <div className="grid grid-cols-[2fr_1fr_1fr] gap-2" aria-hidden="true">
      <i className="!h-4" /><i className="!h-4" /><i className="!h-4" />
    </div>
    <i aria-hidden="true" /><i aria-hidden="true" />
  </div>;
}
