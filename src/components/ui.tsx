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
  return <div className="empty"><Activity size={24} aria-hidden /><h3>{title}</h3>{children && <p>{children}</p>}{href && <Button asChild variant="secondary"><Link href={href}>{action}<ArrowUpRight size={15} /></Link></Button>}</div>;
}
export function PageHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{children}</header>;
}
export function Skeleton() {
  return <div className="skeleton" role="status" aria-label="Loading workspace"><i /><i /><i /></div>;
}
