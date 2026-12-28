import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ALL_TOOLS } from '../registry/catalog';
import type { AccentId, ThemeMode } from '../types/tool';

const ACCENT_OPTIONS: { id: AccentId; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'Sage Green', swatch: '#86B97D' },
  { id: 'cobalt', label: 'Baby Blue', swatch: '#60A5FA' },
  { id: 'indigo', label: 'Indigo Dusk', swatch: '#7A73E8' },
  { id: 'crimson', label: 'Rose Blush', swatch: '#EC5E94' },
  { id: 'amber', label: 'Amber Glow', swatch: '#F59E2B' },
];

export interface BreadcrumbItem {
  label: string;
  href: string;
  onSelect: () => void;
  current?: boolean;
}

interface TopBarProps {
  breadcrumb: BreadcrumbItem[];
  backAction?: { label: string; href: string; onSelect: () => void };
  theme: ThemeMode;
  accent: AccentId;
  sidebarCollapsed: boolean;
  online: boolean;
  swReady: boolean;
  onToggleTheme: () => void;
  onChangeAccent: (accent: AccentId) => void;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  breadcrumb,
  backAction,
  theme,
  accent,
  sidebarCollapsed,
  online,
  swReady,
  onToggleTheme,
  onChangeAccent,
  onToggleSidebar,
  onOpenMobileMenu,
  onOpenCommandPalette,
}) => {
  const [paletteMenuOpen, setPaletteMenuOpen] = useState(false);

  useEffect(() => {
    if (!paletteMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaletteMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteMenuOpen]);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] lg:inline-flex"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {backAction && (
          <a
            href={backAction.href}
            onClick={(e) => {
              e.preventDefault();
              backAction.onSelect();
            }}
            className="lk-interactive inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] sm:hidden"
            title={`Back to ${backAction.label}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="max-w-[115px] truncate">{backAction.label}</span>
          </a>
        )}

        <nav className="lk-breadcrumb hidden min-w-0 sm:block" aria-label="Breadcrumbs">
          <ol className="text-xs">
            {breadcrumb.map((item) => (
              <li key={`${item.href}-${item.label}`}>
                <a
                  href={item.href}
                  aria-current={item.current ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    if (!item.current) item.onSelect();
                  }}
                  className={
                    item.current
                      ? 'truncate font-semibold text-[var(--text-primary)] cursor-default'
                      : 'truncate rounded px-1.5 py-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] hover:underline underline-offset-4'
                  }
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="lk-interactive flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:px-3"
          aria-label="Search tools"
        >
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span className="hidden sm:inline">Search {ALL_TOOLS.length} tools…</span>
          <kbd className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] md:inline-block">
            Ctrl K
          </kbd>
        </button>

        <div
          title={
            online
              ? swReady
                ? 'Offline cache active — works without internet'
                : 'Running locally in browser'
              : 'Offline mode active — all tools available'
          }
          className={[
            'hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium md:inline-flex',
            online
              ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
              : 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]',
          ].join(' ')}
        >
          {online ? (
            <Wifi className="h-3.5 w-3.5 text-[var(--success)]" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
          <span>{online ? (swReady ? 'Offline Ready' : 'Local') : 'Offline'}</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setPaletteMenuOpen((v) => !v)}
            aria-label="Choose accent palette"
            aria-expanded={paletteMenuOpen}
            title="Accent palette"
            className="lk-interactive inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Palette className="h-4 w-4" />
          </button>
          {paletteMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setPaletteMenuOpen(false)} />
              <div
                className="lk-modal-enter absolute right-0 top-11 z-40 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
                style={{ boxShadow: 'var(--shadow-overlay)' }}
              >
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeAccent(opt.id);
                      setPaletteMenuOpen(false);
                    }}
                    className={[
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium',
                      accent === opt.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                    ].join(' ')}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="lk-interactive inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
