'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, ArrowUpRight, BarChart3, Boxes, ChevronLeft, ChevronRight, CirclePlay, CreditCard, LayoutDashboard, Menu, ScrollText, Settings, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { Logo } from './ui';

const groups = [
  { label: 'Workspace', items: [['Overview','/dashboard',LayoutDashboard], ['Catalogues','/dashboard/catalogues',Boxes], ['Upload catalogue','/dashboard/upload',Upload], ['AI repairs','/dashboard/repairs',Sparkles], ['Verification centre','/dashboard/verification',ShieldCheck]] },
  { label: 'Finance', items: [['Usage and billing','/dashboard/billing',CreditCard], ['Analytics','/dashboard/analytics',BarChart3], ['Activity logs','/dashboard/activity',ScrollText]] },
  { label: 'System', items: [['Settings','/dashboard/settings',Settings], ['Demo mode','/demo',CirclePlay]] },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const path = usePathname();
  const current = groups.flatMap((group) => [...group.items]).find((entry) => entry[1] === path || entry[1] !== '/dashboard' && path.startsWith(entry[1] + '/'));
  return <div className={'app-shell' + (collapsed ? ' collapsed' : '')}>
    {mobile && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <aside className={'sidebar' + (mobile ? ' sidebar-open' : '')}>
      <div className="sidebar-logo"><Logo /><button title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="collapse-button" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button></div>
      <div className="workspace-switch"><span className="workspace-mark">F</span><span><b>Merchant workspace</b><small>Local workspace</small></span></div>
      {groups.map((group) => <nav key={group.label} aria-label={group.label}><p>{group.label}</p>{group.items.map(([label, href, Icon]) => <Link key={href} href={href} title={label} onClick={() => setMobile(false)} aria-current={current?.[1] === href ? 'page' : undefined}><Icon size={17} /><span>{label}</span>{href === '/demo' && <ArrowUpRight className="nav-external" size={13} />}</Link>)}</nav>)}
      <div className="sidebar-foot"><Activity size={17} /><span>FixMeter workspace</span></div>
    </aside>
    <div className="main-shell"><div className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{current?.[0] ?? 'FixMeter'}</strong></div><Link href="/demo" className="top-demo"><CirclePlay size={15} /> Run demo</Link></div><main className="workspace-main">{children}</main></div>
  </div>;
}
