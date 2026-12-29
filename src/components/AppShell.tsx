'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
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

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/providers', label: 'Providers', icon: PlugZap },
  { href: '/unified-api', label: 'Unified API', icon: KeyRound },
  { href: '/playground', label: 'Playground & Logs', icon: Activity },
  { href: '/install', label: 'Install locally', icon: Terminal },
];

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

  const envLabel = isStateless
    ? `Hosted · ${hostLabel}`
    : `Local · ${hostLabel}`;

  return (
    <div className="tl-shell">
      <aside
        className={`tl-sidebar${collapsed ? ' collapsed' : ''}`}
        aria-label="Primary navigation"
      >
        <div className="tl-brand">
          <Link href="/" className="tl-brand-mark" title="TokenLoom">
            <span className="tl-brand-glyph" aria-hidden="true">
              TL
            </span>
            {!collapsed && <span>TokenLoom</span>}
          </Link>
          <button
            type="button"
            className="tl-btn tl-btn-quiet tl-btn-sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav className="tl-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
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
        </nav>

        {!collapsed && (
          <div className="tl-meta" style={{ padding: '8px 6px', borderTop: '1px solid var(--border)' }}>
            <div>v{health?.version || '0.1.0'} · MIT Open Source</div>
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
            <span className="tl-badge tl-badge-neutral mono" title="Active environment host">
              {envLabel}
            </span>
            {isDemo ? (
              <span className="tl-badge tl-badge-warning">Demo data</span>
            ) : (
              <span className="tl-badge tl-badge-success">
                {isStateless ? 'Live · Browser BYOK' : 'Live data'}
              </span>
            )}
            <span className="tl-badge tl-badge-neutral">
              {health?.ok ? 'Service healthy' : 'Checking health…'}
            </span>
          </div>

          <div className="tl-topbar-right">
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
              {theme === 'light' ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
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
            style={{
              width: 264,
              height: '100%',
              background: 'var(--surface)',
              borderRight: '1px solid var(--border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="tl-brand-mark">
                <span className="tl-brand-glyph" aria-hidden="true">TL</span>
                <span>TokenLoom</span>
              </span>
              <button
                type="button"
                className="tl-btn tl-btn-quiet tl-btn-sm"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={16} />
              </button>
            </div>
            <nav className="tl-nav">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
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
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
