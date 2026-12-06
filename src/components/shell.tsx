'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, ArrowUpRight, BarChart3, Boxes, ChevronLeft, ChevronRight, CirclePlay, CreditCard, LayoutDashboard, Menu, ScrollText, Settings, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import { Logo } from './ui';

const groups = [
  { label: 'Workspace', items: [['Overview', '/dashboard', LayoutDashboard], ['Catalogues', '/dashboard/catalogues', Boxes], ['Upload catalogue', '/dashboard/upload', Upload], ['AI repairs', '/dashboard/repairs', Sparkles], ['Verification centre', '/dashboard/verification', ShieldCheck]] },
  { label: 'Finance', items: [['Usage and billing', '/dashboard/billing', CreditCard], ['Analytics', '/dashboard/analytics', BarChart3], ['Activity logs', '/dashboard/activity', ScrollText]] },
  { label: 'System', items: [['Settings', '/dashboard/settings', Settings], ['Demo mode', '/demo', CirclePlay]] },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const path = usePathname();
  const current = groups.flatMap((group) => [...group.items]).find((entry) =>
    entry[1] === path || entry[1] !== '/dashboard' && path.startsWith(entry[1] + '/'));

  function closeNavigation() {
    setMobile(false);
    requestAnimationFrame(() => menu.current?.focus());
  }

  useEffect(() => {
    if (!mobile) return;
    close.current?.focus();
    const desktop = matchMedia('(min-width: 801px)');
    const handleResize = () => { if (desktop.matches) setMobile(false); };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeNavigation();
    };
    document.addEventListener('keydown', handleEscape);
    desktop.addEventListener('change', handleResize);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      desktop.removeEventListener('change', handleResize);
    };
  }, [mobile]);

  return (
    <div className={'app-shell' + (collapsed ? ' collapsed' : '')}>
      <a href="#workspace-main" className="sr-only z-20 rounded-md bg-white p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to workspace content</a>
      {mobile && <div className="mobile-overlay" aria-hidden="true" onClick={closeNavigation} />}
      <aside id="workspace-navigation" aria-label="Workspace navigation"
        className={'sidebar ' + (mobile ? 'sidebar-open' : 'max-[800px]:invisible')}>
        <div className="sidebar-logo">
          <Logo />
          <button type="button" ref={close} aria-label="Close navigation" className="mobile-menu" onClick={closeNavigation}><X size={18} aria-hidden /></button>
          <button type="button" title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="collapse-button" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={16} aria-hidden /> : <ChevronLeft size={16} aria-hidden />}
          </button>
        </div>
        <div className="workspace-switch"><span className="workspace-mark" aria-hidden="true">F</span><span><b>Merchant workspace</b><small>Local workspace</small></span></div>
        {groups.map((group) => (
          <nav key={group.label} aria-label={group.label}>
            <p>{group.label}</p>
            {group.items.map(([label, href, Icon]) => (
              <Link key={href} href={href} title={label} aria-label={label} aria-current={current?.[1] === href ? 'page' : undefined} onClick={() => {
                if (mobile) {
                  setMobile(false);
                  requestAnimationFrame(() => main.current?.focus());
                }
              }}>
                <Icon size={17} aria-hidden /><span>{label}</span>{href === '/demo' && <ArrowUpRight className="nav-external" size={13} aria-hidden />}
              </Link>
            ))}
          </nav>
        ))}
        <div className="sidebar-foot"><Activity size={17} aria-hidden /><span>FixMeter workspace</span></div>
      </aside>
      <div className="main-shell" inert={mobile}>
        <header className="topbar">
          <button type="button" ref={menu} className="mobile-menu" aria-label="Open navigation" aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(true)}><Menu size={20} aria-hidden /></button>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/dashboard" className="hover:underline">Workspace</Link><ChevronRight size={14} aria-hidden /><strong aria-current="page">{current?.[0] ?? 'FixMeter'}</strong>
          </nav>
          {path !== '/demo' && <Link href="/demo" className="top-demo"><CirclePlay size={15} aria-hidden /> Run demo</Link>}
        </header>
        <main ref={main} id="workspace-main" tabIndex={-1} className="workspace-main">{children}</main>
      </div>
    </div>
  );
}
