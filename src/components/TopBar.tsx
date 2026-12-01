import React, { useState } from 'react';
import {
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
import type { AccentId, ThemeMode } from '../types/tool';

const ACCENT_OPTIONS: { id: AccentId; label: string; swatch: string }[] = [
  { id: 'cobalt', label: 'Cobalt', swatch: '#2563eb' },
  { id: 'emerald', label: 'Emerald', swatch: '#0d7a5f' },
  { id: 'amber', label: 'Amber', swatch: '#b45309' },
  { id: 'crimson', label: 'Crimson', swatch: '#c81e3a' },
  { id: 'indigo', label: 'Indigo', swatch: '#4338ca' },
];

interface TopBarProps {
  breadcrumb: string[];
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

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden lg:inline-flex rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <nav className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--text-muted)]" aria-label="Breadcrumb">
          {breadcrumb.map((part, idx) => (
            <React.Fragment key={`${part}-${idx}`}>
              {idx > 0 && <span>/</span>}
              <span
                className={
                  idx === breadcrumb.length - 1
                    ? 'truncate font-medium text-[var(--text-primary)]'
                    : 'truncate'
                }
              >
                {part}
              </span>
            </React.Fragment>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="lk-interactive flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search tools…</span>
          <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl K
          </kbd>
        </button>

        <div
          title={
            online
              ? swReady
                ? 'Offline cache active — works without internet'
                : 'Connected locally'
              : 'Offline mode active — all tools remain available'
          }
          className={[
            'hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium',
            online
              ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
              : 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]',
          ].join(' ')}
        >
          {online ? (
            <Wifi className="h-3 w-3 text-[var(--success)]" />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          <span>{online ? (swReady ? 'Offline Ready' : 'Local') : 'Offline'}</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setPaletteMenuOpen((v) => !v)}
            aria-label="Choose accent palette"
            title="Accent palette"
            className="lk-interactive inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Palette className="h-4 w-4" />
          </button>
          {paletteMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setPaletteMenuOpen(false)}
              />
              <div
                className="lk-modal-enter absolute right-0 top-10 z-40 w-40 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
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
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium',
                      accent === opt.id
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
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
          className="lk-interactive inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
};
