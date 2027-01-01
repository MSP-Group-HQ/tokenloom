'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Boxes,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  Menu,
  Moon,
  PlugZap,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useTokenLoom } from './TokenLoomContext';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard },
      { href: '/models', label: 'Models', icon: Boxes },
      { href: '/providers', label: 'Providers', icon: PlugZap },
      { href: '/unified-api', label: 'Unified API', icon: KeyRound },
      { href: '/playground', label: 'Playground & Logs', icon: Activity },
    ],
  },
  {
    label: 'Setup',
    items: [{ href: '/install', label: 'Install locally', icon: Terminal }],
  },
];

const FLAT_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link href="/" className="tl-brand-mark" title="TokenLoom">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.svg" alt="" width={30} height={30} className="tl-brand-logo" />
      {!collapsed && <span>TokenLoom</span>}
    </Link>
  );
}

function SidebarCard() {
  return (
    <div className="tl-sidebar-card">
      <div className="tl-sidebar-card-icon" aria-hidden="true">
        <Terminal size={15} />
      </div>
      <div className="tl-sidebar-card-title">Run TokenLoom locally</div>
      <p>Unlock unified gateway keys and localhost model providers.</p>
      <Link href="/install" className="tl-btn tl-btn-primary tl-btn-sm">
        Setup guide
      </Link>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    health,
    theme,
    toggleTheme,
    hostLabel,
    isStateless,
    isDemo,
    setIsDemo,
  } = useTokenLoom();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const envLabel = isStateless ? `Hosted · ${hostLabel}` : `Local · ${hostLabel}`;
  const currentPage =
    FLAT_NAV_ITEMS.find((item) => isActivePath(pathname, item.href))?.label ?? 'Overview';

  return (
    <div className="tl-shell">
      <aside
        className={`tl-sidebar${collapsed ? ' collapsed' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="tl-brand">
          <BrandMark collapsed={collapsed} />
          <button
            type="button"
            className="tl-btn tl-btn-quiet tl-btn-sm"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav className="tl-nav" aria-label="Workspace">
          {NAV_GROUPS.map((group) => (
            <div className="tl-nav-group" key={group.label}>
              {!collapsed && <div className="tl-nav-group-label">{group.label}</div>}
              <div className="tl-nav-group-items">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActivePath(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`tl-nav-link${active ? ' active' : ''}`}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon size={17} aria-hidden="true" />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {!collapsed && <SidebarCard />}

        {!collapsed && (
          <div className="tl-sidebar-version">
            v{health?.version || '0.1.0'} · MIT Open Source
          </div>
        )}
      </aside>

      <div className="tl-main-wrap">
        <header className="tl-topbar">
          <div className="tl-topbar-left">
            <button
              type="button"
              className="tl-btn tl-btn-secondary tl-btn-sm tl-mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={16} aria-hidden="true" />
              <span>Menu</span>
            </button>
            <div className="tl-topbar-crumb">
              <LayoutDashboard size={15} aria-hidden="true" />
              <span className="tl-crumb-root">Workspace</span>
              <span className="tl-crumb-sep" aria-hidden="true">
                /
              </span>
              <span className="tl-crumb-current">{currentPage}</span>
            </div>
          </div>

          <div className="tl-topbar-right">
            <span
              className="tl-badge tl-badge-neutral mono tl-topbar-env"
              title="Active environment host"
            >
              {envLabel}
            </span>
            {isDemo ? (
              <span className="tl-badge tl-badge-warning">Demo data</span>
            ) : (
              <span className="tl-badge tl-badge-success">
                {isStateless ? 'Live · Browser BYOK' : 'Live data'}
              </span>
            )}
            <span className="tl-badge tl-badge-neutral tl-topbar-health">
              {health?.ok ? 'Healthy' : 'Checking…'}
            </span>

            <div className="tl-segmented" role="group" aria-label="Data mode">
              <button
                type="button"
                className="tl-segmented-btn"
                aria-pressed={!isDemo}
                onClick={() => setIsDemo(false)}
              >
                {isStateless ? 'BYOK Live' : 'Live'}
              </button>
              <button
                type="button"
                className="tl-segmented-btn"
                aria-pressed={isDemo}
                onClick={() => setIsDemo(true)}
              >
                Demo
              </button>
            </div>
            <button
              type="button"
              className="tl-btn tl-btn-secondary tl-btn-sm"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {theme === 'light' ? (
                <Moon size={14} aria-hidden="true" />
              ) : (
                <Sun size={14} aria-hidden="true" />
              )}
              <span className="tl-theme-label">{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </header>

        <main className="tl-content">{children}</main>
      </div>

      {drawerOpen && (
        <div
          className="tl-backdrop"
          style={{ justifyContent: 'flex-start', padding: 0 }}
          onClick={() => setDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="tl-mobile-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tl-mobile-drawer-head">
              <BrandMark />
              <button
                type="button"
                className="tl-btn tl-btn-quiet tl-btn-sm"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={16} />
              </button>
            </div>
            <nav className="tl-nav" aria-label="Mobile navigation">
              {NAV_GROUPS.map((group) => (
                <div className="tl-nav-group" key={group.label}>
                  <div className="tl-nav-group-label">{group.label}</div>
                  <div className="tl-nav-group-items">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActivePath(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`tl-nav-link${active ? ' active' : ''}`}
                          aria-current={active ? 'page' : undefined}
                        >
                          <Icon size={17} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <SidebarCard />
            <div className="tl-sidebar-version">
              v{health?.version || '0.1.0'} · MIT Open Source
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
